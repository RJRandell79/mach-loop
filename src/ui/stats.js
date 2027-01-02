import { byId } from '../core/dom.js';
import { on } from '../core/events.ts';
import { FlightFrames, RecentFrames } from '../core/frames.ts';
import { formatClock } from '../core/format.js';
import { renderer } from '../core/stage.js';
import { state } from '../core/state.js';
import { world } from '../core/mission.ts';
import { load, save } from '../core/storage.ts';
import { graphics } from '../core/view.js';
/* Performance read-out, off unless you ask for it: the Stats button on the title, P in flight, or ?stats in the address.
   Pause, or finish a run, and it adds a summary of the whole flight since the last start. */
const asked = new URLSearchParams(location.search).has('stats');
let shown = asked || load('stats') === 'on',
  recent = new RecentFrames(),
  work = new RecentFrames(),
  flight = new FlightFrames(),
  title = new FlightFrames(), // what came before the flight, which has frosted glass to draw as well
  over = false,
  wait = 0,
  // What the last frame did. The time since it began is only known once the next one starts
  before = { script: 0, building: 0, shaders: 0 },
  shaders = 0,
  jumped = 0;
const box = byId('stats');

export const statsShown = () => shown;
export function showStats(want) {
  shown = want;
  save('stats', want ? 'on' : 'off');
  apply();
}
function apply() {
  box.hidden = !shown;
  byId('stats-on').setAttribute('aria-pressed', shown);
  // the drawing counts normally start again with every pass, and a frame has several
  renderer.info.autoReset = !shown;
  recent = new RecentFrames();
  work = new RecentFrames();
}
const fresh = () => {
  flight = new FlightFrames();
  over = false;
};
on('restarted', fresh);
on('mission', fresh);
on('run:finish', () => (over = true));
on('covered', (where) => {
  if (where === 'title') title = new FlightFrames();
});
// A jump to somewhere new builds everything there at once, behind a fade. That isn't a stutter
on('cut', () => (jumped = 3));
byId('stats-on').onclick = () => showStats(!shown);

const ms = (v) => v.toFixed(1) + ' ms',
  percent = (v) => (v * 100).toFixed(v > 0.995 || v < 0.0005 ? 0 : 1) + '%';

/** Before anything is drawn. */
export function openFrame() {
  if (shown) renderer.info.reset();
}
const kilometres = (d) => (d < 950 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`);
function where() {
  const { distance, text } = world.target(false);
  return `${kilometres(distance)} ${text}`;
}

/**
 * After it. "Rt" is seconds since the last frame, "spent" the milliseconds of work this one took, not counting the graphics chip, and
 * "building" how much of that went on the world ahead. "Counts" is false for the few frames drawn while paused, which come slowly on
 * purpose.
 */
export function closeFrame(rt, spent, building, counts = true) {
  const did = before,
    { length } = renderer.info.programs;
  before = { script: spent, building, shaders: length - shaders };
  shaders = length;
  if (jumped) jumped--;
  if (!shown) return;
  const g = graphics();
  if (counts) {
    recent.push(rt * 1000);
    work.push(spent);
  }
  const fair = counts && state.playing && !jumped;
  if (fair && !state.flying) title.push(rt * 1000, g.scale);
  if (fair && state.flying && !over) flight.push(rt * 1000, g.scale, g.look, did, where);
  if ((wait -= rt) > 0) return;
  wait = 0.25;
  const now = recent.read(),
    { calls, triangles } = renderer.info.render,
    all = flight.read(),
    waited = title.read();
  const lines = [
    `${now.fps.toFixed(0)} fps   ${ms(now.typical)}, slowest 5% ${ms(now.slow)}`,
    `${g.width} × ${g.height}   ${g.scale.toFixed(2)}× scale`,
    `${calls} draw calls   ${(triangles / 1000).toFixed(0)}k triangles   ${ms(work.read().typical)} script`,
    `${g.profile}${g.note ? ', ' + g.note : ''}`,
    `On: ${g.effects.join(', ') || 'none'}`,
  ];
  if (all && (over || !state.playing))
    lines.push(
      '',
      `${over ? 'Finished' : 'This flight'} ${formatClock(all.seconds)}   ${all.fps.toFixed(1)} fps`,
      `${ms(all.typical)}, slowest 5% ${ms(all.slow)}, late ${percent(all.late)}`,
      `${flight.enough}× or sharper ${percent(all.sharp)}   lowest ${all.least.toFixed(2)}×   changes ${all.changes}`,
      `By the minute: ${all.minutes.map((v) => v.toFixed(1)).join(', ') || 'too short'} fps`,
      `99% within ${ms(all.worst[0])}, 99.9% within ${ms(all.worst[1])}`,
      `Worst ${all.worst[2].toFixed(0)} ms   over 33: ${all.over[0]}, 50: ${all.over[1]}, 100: ${all.over[2]}`,
      `Building ahead: 99.9% within ${ms(all.building[0])}, most ${ms(all.building[1])}`,
      // How the last title ran, all the time it was up
      ...(waited
        ? [
            `On the title for ${formatClock(waited.seconds)}: ${waited.fps.toFixed(1)} fps, slowest 5% ${ms(waited.slow)}`,
          ]
        : []),
      // Auto may have drawn less behind the title or the results. The flight doesn't start from there, but it's worth knowing. The
      // frame rate is the one second that made it act, not an average
      ...(g.before
        ? [
            `Auto eased off on the ${g.before.where}, at ${g.before.fps.toFixed(0)} fps: ${g.before.from.toFixed(2)}× > ${g.before.to.toFixed(2)}×`,
          ]
        : []),
      ...(all.shaders ? [`Shaders prepared in flight: ${all.shaders}`] : []),
      ...(flight.stutters.length ? ['Stutters      script  building'] : []),
      ...flight.stutters.map(
        (s) =>
          `${formatClock(s.at)} ${s.ms.toFixed(0).padStart(4)} ms ${s.script.toFixed(0).padStart(6)} ${s.building.toFixed(0).padStart(7)}   ${s.where}`,
      ),
      // The first two and the last two say enough about why it moved
      ...flight.moves
        .filter((_, i, a) => i < 2 || i >= a.length - 2)
        .map((m) => `${formatClock(m.at)}  ${m.from} > ${m.to}  ${m.fps.toFixed(0)} fps  script ${m.work.toFixed(0)}`),
    );
  box.textContent = lines.join('\n');
}
apply();
