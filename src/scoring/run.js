import { emit, notify, on } from '../core/events.ts';
import { formatClock, formatNumber } from '../core/format.js';
import { lerp, smoothstep } from '../core/math.js';
import { mission } from '../core/mission.ts';
import { BASE, state } from '../core/state.js';
import { controls } from '../flight/index.js';
import { G_LIMIT } from '../flight/load.js';
import { best, enterRun } from './leaderboard.js';
import { rankOf } from './ranks.js';
/* ───────────────────────── The scored run ──────────────────────────────
   Points for flying low, close and hard, and for passing under gates. What earns what, how long the course is
   and where the clock starts all come from the run itself. Nothing here measures the world: flight says what
   happened, and this decides what it was worth.                                                            */
const SPEED_PAY = 0.5; // how much going faster pays: 1 would be in full, 0 not at all
export const FRESH = 700,
  STALE = 1800,
  CHAIN = 3,
  HOLD = 7; // metres before one move starts to pay less, metres until it pays least, seconds at 1× to link the next, seconds at 1× a multiplier lasts without a new link
export const KINDS = ['low', 'rock', 'turn'];
export const run = {
  on: false,
  ready: false,
  lap: 0,
  t: 0,
  score: 0,
  mult: 1,
  links: 0,
  link: [],
  age: 0,
  hx: 0,
  hy: 0,
  idle: 0,
  outs: 0,
  under: 0,
  sweep: 0,
  sweeps: 0,
  was: false,
  cat: {},
  live: {},
};

export function resetRun() {
  Object.assign(run, {
    on: false,
    ready: true,
    lap: 0,
    t: 0,
    score: 0,
    mult: 1,
    links: 0,
    link: [],
    age: 0,
    hx: 0,
    hy: 0,
    idle: 0,
    outs: 0,
    under: 0,
    sweep: 0,
    sweeps: 0,
    was: false,
    cat: { low: 0, rock: 0, turn: 0, bridge: 0, tight: 0, sweep: 0 },
    live: {},
  });
  for (const k of KINDS) run.live[k] = { on: false, sum: 0, hold: 0, worn: 0, off: 9, linked: false };
  emit('run:reset');
}
export function beginRun() {
  run.on = true;
  run.ready = false;
  state.count = 0;
  emit('run:start');
}
export function dropRun(why) {
  if (!run.on && !run.ready) return;
  const was = run.on;
  run.on = run.ready = false;
  emit('run:drop');
  if (was && why) notify(why, 2600);
}
function chain(kind) {
  // a move unlike the last two adds a link; two links raise the multiplier
  run.idle = 0;
  if (run.link.includes(kind) || Math.hypot(state.ix - run.hx, state.iy - run.hy) < 0.35) return;
  run.hx = state.ix;
  run.hy = state.iy; // and the stick has to have moved
  run.link = [kind, ...run.link].slice(0, 2);
  run.age = 0;
  run.links = Math.min(8, run.links + 1);
  run.mult = 1 + (run.links >> 1);
}
function breakChain() {
  run.mult = 1;
  run.links = 0;
  run.link = [];
  run.age = 0;
}
function earn(cat, base, flat) {
  const n = base * Math.pow(state.speed, SPEED_PAY) * (flat ? 1 : run.mult);
  run.cat[cat] += n;
  run.score += n;
  return n;
}

function scoreGate({ gate, under, out, ...pass }) {
  // called as the jet passes a gate
  const { rules, pay, words } = mission;
  if (gate.index === 0) run.sweep = 0;
  if (out) emit('pop', 'bridge', 'Blacked out. No points', 1800);
  else if (under) {
    run.under++;
    run.sweep++;
    chain('bridge');
    const tight = rules.isTight(pass);
    let n = earn('bridge', pay.bridge);
    if (tight) n += earn('tight', pay.tight);
    emit('pop', 'bridge', `${tight ? words.tight(gate) : words.passed(gate)} +${formatNumber(n)}`, 1800);
    if (gate.index === rules.set - 1 && run.sweep === rules.set) {
      run.sweeps++;
      run.cat.sweep += pay.sweep;
      run.score += pay.sweep;
      emit('pop', 'sweep', `${words.sweep} +${formatNumber(pay.sweep)}`, 2400);
    }
  } else {
    run.links = Math.max(0, run.links - 2);
    run.mult = 1 + (run.links >> 1);
    run.sweep = -9;
    emit('pop', 'bridge', `${words.missed(gate)}. No points`, 1800);
  }
  emit('run:split', run.score, under && !out);
  if (rules.isFinish(gate, run.lap)) finishRun();
}
on('gate', (g) => {
  if (!run.on) {
    if (g.under) state.count++;
    emit('gate:free', g);
    return;
  }
  if (g.under && !g.out) {
    state.count++;
    emit('tally');
  }
  scoreGate(g);
});
on('lap', () => {
  if (run.on) run.lap++;
});

export function stepRun(dt) {
  const { rules, pay } = mission;
  if (dt <= 0) return;
  if (run.ready) {
    if (state.manual && rules.started() && run.was) beginRun();
    else if (rules.started()) run.ready = false;
    run.was = state.manual && !rules.started();
  }
  if (!run.on) return;
  run.t += dt;
  const d = (BASE * state.speed * dt) / 100,
    will = Math.abs(state.ix) > 0.3 || state.iy > 0.5; // the jet's own steering earns nothing
  if (state.out) {
    if (!run.outs || run.awake) {
      run.outs++;
      run.awake = false;
    }
    breakChain();
    for (const k of KINDS) run.live[k].on = false;
    run.idle = 0;
    return;
  }
  run.awake = true;
  const { offset, wall, clear } = controls().reading();
  const rate = {
    low: clear < rules.low[1] ? pay.deck : clear < rules.low[0] ? pay.low : 0,
    rock:
      wall < rules.rock && Math.abs(offset) > 16 && Math.abs(state.ix) > 0.12 && Math.abs(state.held) < 0.02
        ? pay.rock
        : 0,
    turn: will && state.g > 7 ? pay.hard : will && state.g > G_LIMIT ? pay.turn : 0,
  };
  let busy = false;
  for (const k of KINDS) {
    const m = run.live[k],
      r = rate[k];
    if (r) {
      if (!m.on && m.off > 0.7) {
        m.sum = 0;
        m.hold = 0;
        m.linked = false;
      }
      m.on = true;
      m.off = 0;
      m.hold += dt;
      m.worn = Math.min(STALE, m.worn + d * 100);
      if (m.hold > 0.35) {
        busy = true;
        if (!m.linked) {
          m.linked = true;
          chain(k);
          for (const o of KINDS) if (o !== k) run.live[o].worn = Math.max(0, run.live[o].worn - FRESH);
        }
        m.sum += earn(k, r * d * lerp(1, 0.2, smoothstep(m.worn, FRESH, STALE)));
      }
    } else {
      m.on = false;
      m.off += dt;
      m.worn = Math.max(0, m.worn - d * 100 * 1.2);
    }
  }
  const lap = dt * state.speed;
  run.idle = busy ? 0 : run.idle + lap; // measured along the route, so going faster doesn't stretch the chain
  if (run.idle > CHAIN && run.links) breakChain();
  if (run.mult > 1 && (run.age += lap) > HOLD) {
    run.age = HOLD - 3;
    run.links -= 2;
    run.mult = 1 + (run.links >> 1);
  }
}

// What the run earned, line by line
function breakdown() {
  const { rules, words } = mission;
  return [
    ['Low flying', run.cat.low],
    ['Close to rock', run.cat.rock],
    ['Hard turns', run.cat.turn],
    [words.rows.gates(run.under, rules.bridges), run.cat.bridge],
    [words.rows.tight, run.cat.tight],
    [words.rows.sweeps(run.sweeps, rules.laps), run.cat.sweep],
  ];
}
// Add the bonuses, put the run on the leaderboard and hand over the breakdown
function finishRun() {
  const { rules, pay } = mission;
  run.on = false;
  const rows = breakdown(),
    enough = run.under >= rules.minimum,
    clean = run.outs || !enough ? 0 : pay.clean,
    spare = Math.floor(rules.par - run.t + 0.0001),
    time = spare >= 0 && enough ? pay.par + spare * pay.second : 0;
  rows.push(
    [run.outs ? `Blackouts: ${run.outs}` : 'No blackouts', clean],
    [`Time ${formatClock(run.t)}, target ${formatClock(rules.par)}`, time],
  );
  run.score += clean + time;
  const total = Math.round(run.score),
    old = best.score,
    record = total > old,
    place = enterRun(total, run.t);
  emit('run:finish', { rows, total, old, record, best: best.score, place, rank: rankOf(total), outs: run.outs });
}

// Hitting the ground ends the run where it is. The score is shown but not kept
on('crash', () => {
  if (!run.on && !run.ready) return;
  const flown = run.on;
  run.on = run.ready = false;
  if (flown) emit('run:crash', { rows: breakdown(), total: Math.round(run.score), best: best.score });
  else emit('run:drop');
});
