import * as THREE from 'three';
import { lerp, smoothstep, square, Vector3, wrapTo } from '../../core/math.js';
import { _a, _b } from '../../core/scratch.js';
import { centreAt, KEYS, LOOP, loopCentreAt, MOUTH, SEA_START, seaOn, slopeAt } from './route.js';
/* ───────────────────────── Flight path ───────────────────────────────
   One CatmullRomCurve3 for the whole canyon. Control points are evenly spaced
   in Z and padded past both ends, so it is continuous where the world wraps. */
const CP = 40,
  SP = LOOP / CP,
  PAD = 3,
  pts = [];
for (let i = -PAD; i <= CP + PAD; i++) {
  const z = wrapTo(i * SP, LOOP);
  let k = 0;
  while (KEYS[k + 1].z < z) k++;
  const a = KEYS[k],
    b = KEYS[k + 1],
    t = smoothstep(z, a.z, b.z),
    c = Math.sqrt(1 + slopeAt(z) ** 2);
  pts.push(new Vector3(centreAt(z) + lerp(a.o, b.o, t) * c, lerp(a.y, b.y, t), i * SP));
}
const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
const seaEnd = new Vector3();
let seaDy = 0;
export function pathAt(z, out) {
  if (seaOn && z < MOUTH) return seaPath(z, out);
  return canyonPath(z, out);
}
function seaPath(z, out) {
  // dive to the wave tops, skim in, then lift through the gap
  if (!seaDy) {
    canyonPath(MOUTH + 1, out);
    seaDy = out.y;
    canyonPath(MOUTH, seaEnd);
    seaDy -= seaEnd.y;
  }
  const u = MOUTH - z,
    t = Math.min(u / 520, 1),
    y0 = seaEnd.y,
    low = 10.5,
    h = (1 + 2 * t) * square(1 - t),
    h1 = t * square(1 - t) * 520;
  return out.set(
    centreAt(z) + (seaEnd.x - loopCentreAt(MOUTH)) * (1 - smoothstep(u, 0, 300)),
    low + (y0 - low) * h - seaDy * h1 + 78 * Math.pow(smoothstep(u, 1500, MOUTH - SEA_START), 1.2),
    z,
  );
}
function canyonPath(z, out) {
  const k = Math.floor(z / LOOP);
  curve.getPoint(((z - k * LOOP) / SP + PAD) / (pts.length - 1), out);
  out.z = z;
  return out;
}
export function dirAt(z, out, h = 2) {
  pathAt(z - h, _a);
  pathAt(z + h, _b);
  return out.subVectors(_b, _a).normalize();
}
