import { byId } from '../core/dom.js';
import { on } from '../core/events.ts';
import { FlightFrames, RecentFrames } from '../core/frames.ts';
import { formatClock } from '../core/format.js';
import { renderer } from '../core/stage.js';
import { state } from '../core/state.js';
import { load, save } from '../core/storage.ts';
import { graphics } from '../core/view.js';
/* Performance read-out, off unless you ask for it: the Stats button on the title, P in flight, or ?stats in the address.
   Pause, or finish a run, and it adds a summary of the whole flight since the last start. */
const asked = new URLSearchParams(location.search).has('stats');
let shown = asked || load('stats') === 'on',
  recent = new RecentFrames(),
  work = new RecentFrames(),
  flight = new FlightFrames(),
  over = false,
  wait = 0;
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
byId('stats-on').onclick = () => showStats(!shown);

const ms = (v) => v.toFixed(1) + ' ms',
  percent = (v) => (v * 100).toFixed(v > 0.995 || v < 0.0005 ? 0 : 1) + '%';

/** Before anything is drawn. */
export function openFrame() {
  if (shown) renderer.info.reset();
}
/** After it. "Rt" is seconds since the last frame, "spent" the milliseconds of work this one took, not counting the graphics chip. */
export function closeFrame(rt, spent) {
  if (!shown) return;
  const g = graphics();
  recent.push(rt * 1000);
  work.push(spent);
  if (state.playing && state.flying && !over) flight.push(rt * 1000, g.scale, g.look, spent);
  if ((wait -= rt) > 0) return;
  wait = 0.25;
  const now = recent.read(),
    { calls, triangles } = renderer.info.render,
    all = flight.read();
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
      // The first few and the last few say enough about why it moved
      ...flight.moves
        .filter((_, i, a) => i < 3 || i >= a.length - 3)
        .map(
          (m) => `${formatClock(m.at)}  ${m.from} to ${m.to}, at ${m.fps.toFixed(0)} fps, script up to ${ms(m.work)}`,
        ),
    );
  box.textContent = lines.join('\n');
}
apply();
