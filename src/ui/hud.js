import { byId } from '../core/dom.js';
import { on } from '../core/events.ts';
import { formatClock, formatNumber } from '../core/format.js';
import { clamp, damp, lerp } from '../core/math.js';
import { mission, world } from '../core/mission.ts';
import { _a } from '../core/scratch.js';
import { camera } from '../core/stage.js';
import { BASE, pose, state } from '../core/state.js';
import { G_LIMIT } from '../flight/load.js';
import { CHAIN, HOLD, KINDS, run } from '../scoring/run.js';
import { toast } from './toast.js';
const NAMES = { low: 'Low', rock: 'Close to rock', turn: 'Hard turn' };
const popT = {};
function pop(id, text, ms = 1500) {
  const e = byId('p-' + id);
  e.textContent = text;
  e.classList.add('on');
  clearTimeout(popT[id]);
  popT[id] = setTimeout(() => e.classList.remove('on'), ms);
}
function showClock(t) {
  const left = mission.rules.par - t;
  byId('time').textContent = left >= 0 ? formatClock(Math.ceil(left)) : '+' + formatClock(-left);
  byId('over').textContent = left >= 0 ? 'left' : 'over';
  byId('time').className = left < 0 ? 'late' : left < 15 ? 'soon' : '';
}
let shown = 0;
// While racing, only what you need in the moment is on screen. Pausing brings everything else back
// (and after a crash, nothing at all until the dust settles)
export const racing = () =>
  state.crashed ||
  (state.manual && state.playing && (run.on || run.ready) && state.flying && !byId('card').classList.contains('on'));
const popAt = { x: 0, y: 0, on: false };
export function placePops(rt) {
  // points appear just under the jet, where you are already looking
  const near = run.on && state.mode === 'chase' && racing();
  if (!near) {
    if (popAt.on) {
      popAt.on = false;
      byId('pops').classList.remove('near');
      byId('pops').style.transform = '';
    }
    return;
  }
  const w = innerWidth,
    h = innerHeight,
    p = _a.copy(pose.pos).project(camera),
    half = Math.min(150, w / 2),
    x = clamp((p.x * 0.5 + 0.5) * w, half, w - half),
    y = clamp((0.5 - p.y * 0.5) * h + clamp(h * 0.128, 40, 112), h * 0.3, h - (h < 520 ? 138 : 178));
  if (!popAt.on) {
    popAt.on = true;
    popAt.x = x;
    popAt.y = y;
    byId('pops').classList.add('near');
  }
  popAt.x = damp(popAt.x, x, 5, rt);
  popAt.y = damp(popAt.y, y, 5, rt);
  byId('pops').style.transform = `translate(${popAt.x.toFixed(1)}px,${popAt.y.toFixed(1)}px) translateX(-50%)`;
}
function showRun() {
  document.body.classList.toggle('racing', racing());
  byId('nb').textContent = run.on ? `, ${run.under} of ${mission.rules.bridges}` : ''; // ten times a second, with the other read-outs
  byId('start').lastChild.textContent = run.on || (run.ready && state.manual) ? 'Restart' : 'Ranked run';
  const wait = run.ready && state.manual;
  byId('run').classList.toggle('on', run.on || wait);
  if (wait) showClock(0);
  if (!run.on) {
    if (wait) {
      byId('pts').textContent = 0;
      byId('mul').textContent = '×1';
      byId('mul').className = '';
      byId('fuse').style.transform = 'scaleX(0)';
    }
    shown = 0;
    return;
  }
  shown = run.score - shown < 2 ? run.score : lerp(shown, run.score, 0.45);
  byId('pts').textContent = formatNumber(shown);
  byId('mul').textContent = '×' + run.mult;
  byId('mul').className = run.mult > 1 ? 'up' : '';
  byId('fuse').style.transform =
    `scaleX(${run.links ? clamp(Math.min(1 - run.idle / CHAIN, run.mult > 1 ? 1 - run.age / HOLD : 1), 0, 1).toFixed(3) : 0})`;
  showClock(run.t);
  for (const k of KINDS) {
    const m = run.live[k];
    if (m.on && m.sum >= 5) pop(k, `${NAMES[k]} +${formatNumber(m.sum)}`, 900);
  }
}
/* ───────────────────────── Read-outs ───────────────────────────────── */
let hudT = 0,
  wasOver = '';
export function readouts(rt) {
  hudT -= rt;
  if (hudT > 0) return;
  hudT = 0.1;
  showRun();
  byId('gval').textContent = state.g.toFixed(1);
  byId('gbar').style.transform = `scaleX(${clamp(state.g / 10, 0.02, 1).toFixed(3)})`;
  byId('gee').className = state.g > 7 || state.strain > 0.5 ? 'over' : state.g > G_LIMIT ? 'hot' : '';
  byId('spd').textContent = state.crashed ? 0 : Math.round(BASE * state.speed * 3.6);
  byId('alt').textContent = Math.max(0, Math.round(world.heightNow()));
  const over = world.surface(),
    card = byId('card').classList.contains('on'),
    next = world.target(racing());
  if (over !== wasOver) {
    wasOver = over;
    byId('above').textContent = 'm above ' + over;
  }
  byId('way').toggleAttribute('hidden', next.bearing === undefined);
  if (next.bearing !== undefined) byId('way').style.transform = `rotate(${next.bearing.toFixed(2)}rad)`;
  byId('menu').classList.toggle('on', !card && (!run.on || !state.playing));
  byId('sea').classList.toggle('on', !run.on && !card && world.canRestart());
  byId('start').classList.toggle('on', !card);
  byId('dist').textContent =
    next.distance >= 9995 ? (next.distance / 1000).toFixed(1) + ' km' : Math.round(next.distance / 10) * 10 + ' m';
  byId('bname').textContent = next.text;
}

const units = () => {
    byId('unit').textContent = state.count === 1 ? mission.words.gate : mission.words.gates;
  },
  tally = () => {
    byId('count').textContent = state.count;
  };
let toldOver = false;
on('pop', pop);
on('tally', tally);
on('run:start', () => {
  tally();
  byId('unit').textContent = `of ${mission.rules.bridges}`;
  byId('run').classList.add('on');
  pop('go', 'Go');
});
on('run:drop', () => {
  byId('run').classList.remove('on');
  units();
});
for (const e of ['run:finish', 'run:crash']) on(e, () => byId('run').classList.remove('on'));
on('mission', () => {
  state.count = 0;
  toldOver = false;
  tally();
  units();
});
on('gate:free', ({ gate, under }) => {
  if (under) {
    tally();
    units();
    toast(mission.words.passed(gate));
  } else {
    toast(state.count || toldOver ? mission.words.missed(gate) : mission.words.hint, 2600);
    toldOver = true;
  }
});
// How this run's score compares with the ghost's at the same marker. It's your best recorded run, which may not be your
// best score: runs flown before recording began have none
on('compare', (points) => {
  const e = byId('versus');
  e.textContent = points
    ? `${formatNumber(Math.abs(points))} ${points > 0 ? 'ahead of' : 'behind'} ghost`
    : 'Level with ghost';
  e.className = points < 0 ? 'behind' : '';
});
for (const e of ['run:reset', 'run:start', 'mission']) on(e, () => (byId('versus').textContent = ''));
// Radio subtitles
on('radio', (who, said, base) => {
  byId('who').textContent = who;
  byId('said').textContent = said;
  byId('radio').className = base ? 'on base' : 'on';
});
on('radio:end', () => byId('radio').classList.remove('on'));
