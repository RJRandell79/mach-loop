import { emit, notify } from '../core/events.ts';
import { clamp, damp, wrapA } from '../core/math.js';
import { world } from '../core/mission.ts';
import { _a, _b } from '../core/scratch.js';
import { BASE, pose, state } from '../core/state.js';
import type { Route } from '../core/types.ts';
import { keyIn, stickIn } from '../input/state.js';
import { handPos } from './pilot.js';
import { PULL_TO_CLIMB } from './guided.js';

/*
 * Free flight: a position, a heading and a climb angle, anywhere on the map. Nothing holds the jet away from the
 * ground. Climbing and turning hard cost speed, and letting go of the stick levels the jet.
 */
const MAX_BANK = 1.2,
  TURN = 1000, // radius in metres of a 45 degree bank, whatever the speed. The G rises with speed instead
  MAX_CLIMB = 0.7,
  THRUST = 0.36, // how quickly speed settles to the throttle
  WEIGHT = 0.115, // what a vertical climb would take off, each second
  DRAG = 0.085, // what a turn at full bank takes off, each second
  SKIM = 0.13; // hit the ground at a shallower angle than this and you slide off it

const line = { s: 0 };
let turningBack = 0;

const route = () => world.route as Route;

/** The angle of the ground along the way the jet is going. */
function rise(x: number, z: number, h: number, ahead: number): number {
  return (world.groundAt(x + Math.sin(h) * ahead, z + Math.cos(h) * ahead) - world.groundAt(x, z)) / ahead;
}

function stick(): [number, number] {
  const curve = (a: number) => Math.sign(a) * Math.pow(Math.abs(a), 1.35),
    tip = PULL_TO_CLIMB ? -1 : 1,
    kx = keyIn.r - keyIn.l,
    ky = (keyIn.u - keyIn.d) * tip,
    grip = state.out ? 0 : 1;
  return [
    grip * clamp(kx || (stickIn.on ? curve(stickIn.x) : 0), -1, 1),
    grip * clamp(ky || (stickIn.on ? curve(stickIn.y) * tip : 0), -1, 1),
  ];
}

/** What a careful pilot would do to follow the route, never closer to the ground than it should be. */
function autopilot(): [number, number] {
  const r = route(),
    v = BASE * state.speed,
    P = handPos;
  // keep our place along the route, whatever line was flown
  r.at(line.s, _a);
  r.at(line.s + 60, _b);
  const dx = _b.x - _a.x,
    dz = _b.z - _a.z,
    l = Math.hypot(dx, dz) || 1,
    along = ((P.x - _a.x) * dx + (P.z - _a.z) * dz) / l;
  line.s = r.wrap(line.s + clamp(along, -v * 0.05, v * 0.08));
  const reach = 260 + v * 1.25;
  r.at(line.s + reach, _a);
  const err = wrapA(Math.atan2(_a.x - P.x, _a.z - P.z) - state.h),
    d = Math.hypot(_a.x - P.x, _a.z - P.z),
    bend = (2 * Math.sin(clamp(err, -1.5, 1.5))) / Math.max(200, d);
  let climb = Math.atan2(_a.y - P.y, d);
  // look along the way actually being flown, in case that isn't over the route
  for (const t of [0.8, 1.6, 2.6, 4, 6]) {
    const h = state.h - ((Math.tan(state.roll) / TURN) * v * t) / 2,
      s = v * t,
      need = world.groundAt(P.x + Math.sin(h) * s, P.z + Math.cos(h) * s) + 45 - P.y;
    climb = Math.max(climb, Math.atan2(need, s) * 1.15);
  }
  return [clamp(-Math.atan(bend * TURN) / MAX_BANK, -1, 1), clamp(climb / MAX_CLIMB, -1, 1)];
}

export function step(dt: number): { prev: number; climb: number } {
  const P = handPos,
    prev = state.roll,
    q = Math.sqrt(state.speed);
  let [x, y] = state.manual ? stick() : autopilot();

  // Turned round at the edge of the map
  const margin = world.margin?.(P.x, P.z) ?? 1e9;
  if (margin < 900) {
    if (turningBack <= 0) notify('Edge of the map. Turning back', 3000);
    turningBack = 5;
  }
  if (turningBack > 0) {
    turningBack = margin > 1500 ? turningBack - dt : 5;
    r0(P);
    x = clamp(-wrapA(Math.atan2(_a.x - P.x, _a.z - P.z) - state.h) * 1.4, -1, 1);
    y = Math.max(y, clamp((world.groundAt(P.x, P.z) + 220 - P.y) / 200, 0.05, 0.6));
  }
  state.ix = damp(state.ix, x, 9, dt);
  state.iy = damp(state.iy, y, 8, dt);

  // Right is a turn towards smaller headings, because x runs east and z runs south
  state.roll = damp(state.roll, state.ix * MAX_BANK, 3.6 * q, dt);
  const bank = Math.sin(state.roll),
    tighten = 1 + 0.3 * Math.max(0, state.iy) * Math.abs(bank);
  state.turn = (Math.tan(clamp(state.roll, -MAX_BANK, MAX_BANK)) / TURN) * tighten;

  let climb = state.iy * MAX_CLIMB;
  // Close to gentle ground, unless the stick is pushed well forward, ride the cushion of air instead of drifting into it
  const under = world.groundAt(P.x, P.z),
    clear = P.y - under,
    slope = rise(P.x, P.z, state.h, 30);
  if (clear < 26 && Math.abs(slope) < 0.12 && state.iy > -0.4)
    climb = Math.max(climb, slope + (11 - clear) * 0.012 + state.iy * 0.05);
  const before = state.gam;
  state.gam = damp(state.gam, climb, 2.5 * q, dt);

  // Energy: gravity and turning take speed away, the throttle puts it back
  state.speed +=
    dt *
    ((state.want - state.speed) * THRUST - Math.sin(state.gam) * WEIGHT - bank * bank * tighten * DRAG * state.speed);
  state.speed = clamp(state.speed, 0.38, 2.15);

  const v = BASE * state.speed;
  state.h -= state.turn * v * Math.cos(state.gam) * dt;
  _a.copy(P);
  P.x += Math.sin(state.h) * Math.cos(state.gam) * v * dt;
  P.y += Math.sin(state.gam) * v * dt;
  P.z += Math.cos(state.h) * Math.cos(state.gam) * v * dt;
  state.z = P.z;
  state.held = 0;
  touch();
  emit('moved', _b.copy(_a), P);
  pose.pos.copy(P);
  pose.fwd.set(Math.sin(state.h) * Math.cos(state.gam), Math.sin(state.gam), Math.cos(state.h) * Math.cos(state.gam));
  return { prev, climb: dt > 0 ? clamp((state.gam - before) / dt / v, -0.03, 0.03) : 0 };
}
function r0(P: { x: number; z: number }): void {
  route().at(route().nearest(P.x, P.z), _a);
}

/** Meeting the ground: slide off it if the angle is shallow, otherwise that's the end of the flight. */
function touch(): void {
  const P = handPos,
    ground = world.groundAt(P.x, P.z);
  if (P.y > ground + 2.4) return;
  const e = 6,
    nx = world.groundAt(P.x - e, P.z) - world.groundAt(P.x + e, P.z),
    nz = world.groundAt(P.x, P.z - e) - world.groundAt(P.x, P.z + e),
    l = Math.hypot(nx, 2 * e, nz),
    into =
      -(
        Math.sin(state.h) * Math.cos(state.gam) * nx +
        Math.sin(state.gam) * 2 * e +
        Math.cos(state.h) * Math.cos(state.gam) * nz
      ) / l;
  if (into < SKIM || !state.manual) {
    P.y = ground + 2.6;
    state.gam = Math.max(state.gam, Math.atan(rise(P.x, P.z, state.h, 40)) + 0.05);
    state.shake = Math.max(state.shake, 0.9);
    return;
  }
  P.y = ground + 1;
  state.crashed = true;
  emit('crash');
}

export function takeStick(): void {
  handPos.copy(pose.pos);
  state.h = Math.atan2(pose.fwd.x, pose.fwd.z);
  state.gam = Math.asin(clamp(pose.fwd.y, -1, 1));
  state.ix = state.iy = 0;
}
export function letGo(): void {
  line.s = route().nearest(handPos.x, handPos.z);
}

/** Put the jet on the route, flying level and rested. */
export function startLine(s = route().start): void {
  const r = route();
  line.s = s;
  r.at(s, handPos);
  r.at(s + 80, _b);
  _b.sub(handPos).normalize();
  state.h = Math.atan2(_b.x, _b.z);
  state.gam = Math.asin(_b.y);
  state.z = handPos.z;
  state.off = null;
  state.roll =
    state.pitchRate =
    state.rollRate =
    state.turn =
    state.vap =
    state.spray =
    state.strain =
    state.ix =
    state.iy =
      0;
  state.g = 1;
  state.speed = state.want;
  state.out = state.warned = state.crashed = false;
  turningBack = 0;
  pose.pos.copy(handPos);
  pose.fwd.copy(_b);
}
/** Back on the route a little before wherever the jet came to grief. */
export function recover(): void {
  startLine(Math.max(route().start, route().nearest(handPos.x, handPos.z) - 1800));
}

/** How close the jet is to things, for scoring. "Wall" is the nearest hillside level with the wings. */
export function reading(): { offset: number; wall: number; clear: number } {
  const P = handPos,
    rx = -Math.cos(state.h),
    rz = Math.sin(state.h);
  let wall = 99;
  for (const o of [18, 32, 50, 70])
    if (Math.max(world.groundAt(P.x + rx * o, P.z + rz * o), world.groundAt(P.x - rx * o, P.z - rz * o)) > P.y - 4) {
      wall = o;
      break;
    }
  return { offset: 99, wall, clear: P.y - world.groundAt(P.x, P.z) };
}
/** Which way the shake should look for nearby ground. */
export const facing = (out: { set(x: number, y: number, z: number): unknown }): unknown =>
  out.set(Math.sin(state.h), 0, Math.cos(state.h));
