import * as THREE from 'three';
import { clamp, smoothstep, TAU, wrapTo } from '../../core/math.js';
import { scene } from '../../core/stage.js';
import { state } from '../../core/state.js';
/* ───────────────────────── World constants ─────────────────────────
   The canyon runs along +Z and repeats seamlessly every L metres, so the
   flight never ends and never visibly resets.                            */
export const LOOP = 5000,
  CHUNKS = 10,
  CHUNK = LOOP / CHUNKS,
  ROWS = 1440,
  DZ = LOOP / ROWS;
export const BRIDGES = [
  { z: 480, type: 'arch', name: 'Steel arch', deck: 80 },
  { z: 1420, type: 'suspension', name: 'Suspension', deck: 62 },
  { z: 2500, type: 'viaduct', name: 'Viaduct', deck: 88 },
  { z: 3560, type: 'stayed', name: 'Cable-stayed', deck: 58 },
  { z: 4460, type: 'truss', name: 'Truss', deck: 46 },
];
// Altitude (y) and sideways offset (o) the jet aims for. Bridges are the low points.
export const KEYS = [
  { z: 0, y: 92, o: 10 },
  { z: 480, y: 44, o: 0 },
  { z: 960, y: 104, o: -12 },
  { z: 1420, y: 35, o: 0 },
  { z: 1960, y: 13, o: 12 },
  { z: 2500, y: 40, o: 0 },
  { z: 3020, y: 112, o: -10 },
  { z: 3560, y: 32, o: 0 },
  { z: 4000, y: 80, o: 14 },
  { z: 4460, y: 20, o: 0 },
  { z: 5000, y: 92, o: 10 },
];
// Canyon centreline and its slope
export const loopCentreAt = (z) =>
  150 * Math.sin((TAU * 2 * z) / LOOP) +
  75 * Math.sin((TAU * 5 * z) / LOOP + 1) +
  22 * Math.sin((TAU * 9 * z) / LOOP + 2);
export const loopSlopeAt = (z) =>
  (TAU / LOOP) *
  (300 * Math.cos((TAU * 2 * z) / LOOP) +
    375 * Math.cos((TAU * 5 * z) / LOOP + 1) +
    198 * Math.cos((TAU * 9 * z) / LOOP + 2));
// Seaward of the mouth the line swings round to run in from the direction opposite the sun
export let seaOn = false;
export const MOUTH = -500,
  SEA_START = -3450,
  SEA_BEND = 1150,
  SEA_SLOPE = 0.47;
export const slopeAt = (z) => {
  if (!seaOn || z >= MOUTH) return loopSlopeAt(z);
  const s = loopSlopeAt(MOUTH);
  return s + (SEA_SLOPE - s) * smoothstep(MOUTH - z, 0, SEA_BEND);
};
export const centreAt = (z) => {
  if (!seaOn || z >= MOUTH) return loopCentreAt(z);
  const u = MOUTH - z,
    s = loopSlopeAt(MOUTH),
    t = Math.min(u / SEA_BEND, 1);
  return (
    loopCentreAt(MOUTH) -
    s * u -
    (SEA_SLOPE - s) * (SEA_BEND * (t * t * t - (t * t * t * t) / 2) + Math.max(0, u - SEA_BEND))
  );
};
export const past = (z, B) => (seaOn && z < 900 ? z - B.z : wrapTo(z - B.z + LOOP / 2, LOOP) - LOOP / 2); // metres beyond a bridge
export const COAST = { name: 'Coast', type: 'coast', z: MOUTH, deck: 46 },
  bridgeGap = (B) => (seaOn && state.z < 0 ? B.z - state.z : wrapTo(B.z - state.z, LOOP));
// Room for the jet at each bridge: sideways limits, highest line underneath, lowest line over the top.
// X is metres to port of the river's centre.
const ROOM = {
  arch: { lo: -31, hi: 31, top: (X) => 66 - 52 * ((Math.abs(X) + 6) / 59) ** 2, over: () => 87, wide: 42 },
  suspension: {
    lo: -33,
    hi: 33,
    top: () => 54.5,
    over: (X) => 73 + 38 * Math.min(1, ((Math.abs(X) + 7) / 47) ** 2),
    wide: 29,
  },
  viaduct: {
    lo: -16,
    hi: 16,
    top: (X) => Math.min(73, 55 + 24 * Math.sqrt(Math.max(0, 1 - ((Math.abs(X) + 6.5) / 26) ** 2))),
    over: () => 100,
    wide: 42,
  },
  stayed: {
    lo: -31.5,
    hi: 37,
    top: () => 51,
    over: (X) => Math.max(67, 129 - 63 * clamp((X + 37) / 88, 0, 1)),
    wide: 34,
  },
  truss: { lo: -20.5, hi: 20.5, top: () => 39.5, over: () => 64, wide: 36 },
};
const fullName = (B) => B.name.toLowerCase() + (B.type === 'viaduct' ? '' : ' bridge');
for (const [i, B] of BRIDGES.entries()) Object.assign(B, { index: i, room: ROOM[B.type], label: fullName(B) });
/* Whether the one-off approach over the sea is laid out in front of the first lap */
export const setSea = (on) => {
  seaOn = on;
};
export const overSea = () => seaOn && state.z < MOUTH;
export const across = (p) => (p.x - centreAt(p.z)) / Math.sqrt(1 + slopeAt(p.z) ** 2); // metres to port of the river's centre
export const canyonRoot = new THREE.Group();
canyonRoot.userData.world = true;
scene.add(canyonRoot);
