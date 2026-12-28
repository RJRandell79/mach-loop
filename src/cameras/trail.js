import { on } from '../core/events.ts';
import { Vector3 } from '../core/math.js';
import { pose } from '../core/state.js';
export const trailPts = [];
// The jet's recent track, so the chase camera can follow the line actually flown
function leaveTrail(p) {
  if (trailPts.length && trailPts[0].distanceTo(p) > 70) trailPts.length = 0;
  if (!trailPts.length || trailPts[0].distanceTo(p) > 2.2) {
    const v = trailPts.length > 40 ? trailPts.pop() : new Vector3();
    trailPts.unshift(v.copy(p));
  }
}
export function behind(dist, from, out) {
  let a = from,
    left = dist;
  for (const b of trailPts) {
    const s = a.distanceTo(b);
    if (s >= left) return out.copy(a).lerp(b, s ? left / s : 0);
    left -= s;
    a = b;
  }
  return out.copy(a).addScaledVector(pose.fwd, -left);
}
on('track', leaveTrail);
on('cut', () => {
  trailPts.length = 0;
});
on('shift', (dz) => {
  for (const q of trailPts) q.z += dz;
});
