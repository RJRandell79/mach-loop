import { emit } from '../core/events.ts';
import { clamp, damp, lerp, smoothstep, square, wrapA } from '../core/math.js';
import { world } from '../core/mission.ts';
import { _a, _f, _g } from '../core/scratch.js';
import { BASE, pose, state } from '../core/state.js';
import { gate, handPos } from './pilot.js';
import { keyIn, stickIn } from '../input/state.js';
/* ───────────────────────── Guided flight ───────────────────────────────
   On autopilot the jet follows the planned line. By hand, it has its own position, heading and climb angle;
   the walls, the ground and the sides of each gate lean it away gently, so there is nothing to crash into. */
export const PULL_TO_CLIMB = true; // like a real stick: back (down) climbs, forward (up) dives. false swaps them

// Everything that bounds the jet at one point: the world's own edges, then the opening at the next gate
const lim = { lo: 0, hi: 0, top: 0, floor: 0 };
function limits(z, y, X, bank) {
  const v = BASE * state.speed,
    R = Math.max(210, v * 1.55),
    OUT = world.guide.reach;
  world.guide.edges(z, y, X, bank, lim);
  if (gate.B) {
    const B = gate.B,
      g = world.past(z, B),
      w = g > 15 ? 1 - smoothstep(g, 15, 60) : smoothstep(g, -R, -26);
    if (w > 0) {
      const r = B.room;
      if (gate.over) {
        const o = r.over(r.wide ? clamp(X, -r.wide, r.wide) : X) + bank;
        lim.floor = Math.max(lim.floor, lerp(Math.min(gate.y0 - 4, o - 8), o, w));
        if (r.wide) {
          lim.lo = Math.max(lim.lo, lerp(-OUT - 6, -r.wide, w));
          lim.hi = Math.min(lim.hi, lerp(OUT + 6, r.wide, w));
        }
      } else {
        lim.lo = Math.max(lim.lo, lerp(-OUT - 6, r.lo, w));
        lim.hi = Math.min(lim.hi, lerp(OUT + 6, r.hi, w));
        const o = r.top(clamp(X, r.lo, r.hi)) - bank;
        lim.top = Math.min(lim.top, lerp(Math.max(gate.y0 + 4, o + 8), o, w));
      }
    }
  }
  return lim;
}
function chooseGate(p, rise) {
  // under or over? Decided early enough to ease either way
  const v = BASE * state.speed,
    R = Math.max(210, v * 1.55);
  if (gate.B) {
    const g = world.past(p.z, gate.B);
    if (g > 60 || g < -R - 30) gate.B = null;
    else if (g > -R * 0.9) return;
  }
  for (const B of world.gates) {
    const g = world.past(p.z, B);
    if (g < -R || g > 15) continue;
    if (gate.B !== B) gate.y0 = p.y;
    gate.B = B;
    gate.over = p.y + rise * Math.max(0, -g) * 0.4 > lerp(B.deck, B.room.over(world.guide.across(p)), 0.45);
  }
}
function hold(p, bank, ds = 0.22) {
  // put a position back inside the limits
  const inv = Math.sqrt(1 + world.guide.slope(p.z) ** 2),
    X = world.guide.across(p);
  limits(p.z, p.y, X, bank);
  const t = clamp(X, lim.lo, lim.hi);
  const y = Math.max(lim.floor, Math.min(p.y, Math.max(lim.top, lim.floor))),
    ease = (e) => {
      const m = Math.abs(e);
      return Math.sign(e) * Math.min(m * clamp(ds + m * 0.05, 0, 1), m > 16 ? m : BASE * state.speed * 0.5 * hold.dt);
    };
  p.x += ease(t - X) * inv;
  p.y += ease(y - p.y);
  return t - X;
}
hold.dt = 1 / 60;
export function flyByHand(dt) {
  hold.dt = dt;
  const v = BASE * state.speed,
    q = Math.sqrt(state.speed),
    kx = keyIn.r - keyIn.l,
    tip = PULL_TO_CLIMB ? -1 : 1,
    ky = (keyIn.u - keyIn.d) * tip,
    grip = state.out ? 0 : 1,
    curve1 = (a) => Math.sign(a) * Math.pow(Math.abs(a), 1.35),
    bank = 5.6 * Math.abs(Math.sin(state.roll));
  state.ix = damp(state.ix, grip * clamp(kx || (stickIn.on ? curve1(stickIn.x) : 0), -1, 1), 9, dt);
  state.iy = damp(state.iy, grip * clamp(ky || (stickIn.on ? curve1(stickIn.y) * tip : 0), -1, 1), 8, dt); // out cold, the hand comes off the stick and the jet levels itself
  chooseGate(handPos, Math.tan(state.gam));
  // Look a little ahead: how close are the edges of the corridor? The nearer they are, the more they outrank the pilot
  let port = 99,
    star = 99,
    up = 999,
    down = -999;
  for (const k of [0.1, 0.28, 0.5, 0.75]) {
    const T = v * k,
      z = handPos.z + Math.cos(state.h) * T,
      X = (handPos.x + Math.sin(state.h) * T - world.guide.at(z)) / Math.sqrt(1 + world.guide.slope(z) ** 2),
      y = handPos.y + Math.sin(state.gam) * T;
    limits(z, clamp(y, 5, 150), clamp(X, -70, 70), bank);
    port = Math.min(port, lim.hi - X);
    star = Math.min(star, X - lim.lo);
    up = Math.min(up, lim.top - handPos.y);
    down = Math.max(down, lim.floor - handPos.y);
  }
  const press = (m) => square(clamp(1 - m / 27, 0, 1)),
    push = press(port) - press(star),
    will = state.ix * push < 0 ? state.ix * Math.pow(1 - Math.abs(push), 1.5) : state.ix;
  // Left alone, the jet drifts back into line with the canyon; turned too far across it, it is brought round
  const line = Math.atan(world.guide.slope(handPos.z + v * 0.3)),
    off = wrapA(state.h - line),
    idle = 1 - Math.min(1, Math.abs(state.ix) * 1.6),
    bend =
      -(
        Math.atan(world.guide.slope(handPos.z + v * 0.25 + 20)) -
        Math.atan(world.guide.slope(handPos.z + v * 0.25 - 20))
      ) / 40;
  const roll =
      will * 1.2 +
      push * 1.35 +
      Math.max(idle, Math.abs(push)) * (Math.atan(bend * 430) + off * 1.1) +
      Math.sign(off) * Math.max(0, Math.abs(off) - 0.72) * 4,
    was = state.roll;
  state.roll = damp(state.roll, clamp(roll, -1.28, 1.28), 4.4 * q, dt);
  const turn = Math.tan(state.roll) / 430;
  state.turn = turn;
  let climb = state.iy * 0.6;
  climb = Math.max(climb, Math.min(0.55, (down + 5) * 0.03));
  climb = Math.min(climb, Math.max(-0.55, (up - 3) * 0.03));
  const g0 = state.gam;
  state.gam = damp(state.gam, climb, 2.9 * q, dt);
  state.h -= turn * v * Math.cos(state.gam) * dt;
  const z0 = handPos.z,
    y0 = handPos.y;
  handPos.x += Math.sin(state.h) * Math.cos(state.gam) * v * dt;
  handPos.y += Math.sin(state.gam) * v * dt;
  handPos.z += Math.cos(state.h) * Math.cos(state.gam) * v * dt;
  const held = hold(handPos, bank);
  state.held = held;
  if (Math.abs(held) > 0.02) {
    const e = wrapA(state.h - Math.atan(world.guide.slope(handPos.z)));
    if (e * held < 0) state.h -= e * (1 - Math.exp(-5 * dt));
  } // sliding along an edge turns the nose along it too
  state.z = handPos.z;
  for (const B of world.gates) {
    const a = world.past(z0, B),
      b = world.past(handPos.z, B);
    if (a < 0 && b >= 0 && b < 60) passed(B);
  }
  if (state.z >= world.guide.loop) wrap();
  pose.pos.copy(handPos);
  pose.fwd.set(Math.sin(state.h) * Math.cos(state.gam), Math.sin(state.gam), Math.cos(state.h) * Math.cos(state.gam));
  return { prev: was, climb: dt > 0 ? clamp((state.gam - g0) / dt / v, -0.03, 0.03) : 0 };
}

// Tell whoever is interested that a gate has gone by, and how closely
function passed(B) {
  gate.last = B;
  gate.under = handPos.y < B.deck;
  const X = world.guide.across(handPos),
    r = B.room;
  emit('gate', {
    gate: B,
    under: gate.under,
    out: state.out,
    above: r.top(clamp(X, r.lo, r.hi)) - handPos.y,
    side: Math.min(X - r.lo, r.hi - X),
  });
}

function rejoin(dt, v) {
  if (!state.off) return 0;
  const e0 = smoothstep(state.offT, 0, 1);
  state.offT = Math.max(0, state.offT - dt * Math.min(0.55, 40 / (state.off.length() + 8)) * Math.sqrt(state.speed));
  const e1 = smoothstep(state.offT, 0, 1),
    rate = dt > 0 ? (e1 - e0) / dt / v : 0;
  pose.pos.addScaledVector(state.off, e1);
  pose.fwd.addScaledVector(state.off, rate).normalize();
  chooseGate(pose.pos, -0.05);
  hold(pose.pos, 5.6 * Math.abs(Math.sin(state.roll)));
  const lean = clamp(state.off.x * rate * -1.4, -0.7, 0.7);
  if (state.offT <= 0) state.off = null;
  return lean;
}

// The autopilot: along the planned line, banking from the change of heading over the next stretch
export function flyTheLine(dt) {
  const v = BASE * state.speed,
    prev = state.roll,
    { dir, path, loop } = world.guide;
  dir(state.z, _f);
  state.z += v * dt * _f.z;
  if (state.z >= loop) wrap();
  path(state.z, pose.pos);
  dir(state.z, pose.fwd, 5);
  dir(state.z - 8, _f, 8);
  dir(state.z + 46, _g, 8);
  const turn = -(Math.atan2(_g.x, _g.z) - Math.atan2(_f.x, _f.z)) / 54,
    climb = (_g.y - _f.y) / 54;
  state.turn = turn;
  state.roll = damp(state.roll, clamp(Math.atan(turn * 430) + rejoin(dt, v), -1.25, 1.25), 4.2, dt);
  return { prev, climb };
}

export function takeStick() {
  state.off = null;
  handPos.copy(pose.pos);
  state.h = Math.atan2(pose.fwd.x, pose.fwd.z);
  state.gam = Math.asin(clamp(pose.fwd.y, -1, 1));
  state.ix = state.iy = 0;
}
export function letGo() {
  world.guide.path(state.z, _a);
  state.off = handPos.clone().sub(_a).setZ(0);
  state.offT = 1;
}

// Put the jet at the start of the line, flying level and rested
export function startLine() {
  state.z = world.guide.start;
  state.off = null;
  state.roll = state.pitchRate = state.rollRate = state.turn = state.gam = state.vap = state.spray = state.strain = 0;
  state.g = 1;
  state.out = state.warned = false;
  gate.B = gate.last = null;
  world.guide.path(state.z, handPos);
  world.guide.dir(state.z, _f, 5);
  state.h = Math.atan2(_f.x, _f.z);
  state.gam = Math.asin(_f.y);
  pose.pos.copy(handPos);
  pose.fwd.copy(_f);
}

// A world that repeats steps everything back by one lap. Anything holding a position listens for "shift"
function wrap() {
  const L = world.guide.loop;
  emit('lap');
  state.z -= L;
  handPos.z -= L;
  pose.pos.z -= L;
  emit('shift', -L);
}
/* How close the jet is to things, for scoring */
export function reading() {
  const X = world.guide.across(handPos),
    wall = world.overSea()
      ? 99
      : Math.min(world.guide.room(1, state.z, handPos.y) - X, world.guide.room(0, state.z, handPos.y) + X);
  return { offset: X, wall, clear: handPos.y - Math.max(0, world.groundAt(handPos.x, handPos.z)) };
}

export const step = (dt) => (state.manual ? flyByHand(dt) : flyTheLine(dt));
export const facing = (out) => world.guide.dir(state.z, out);
