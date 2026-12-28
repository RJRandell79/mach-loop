import { clamp, lerp, smoothstep, wrapTo } from '../../core/math.js';
import { seaFloor } from './coast.js';
import { groundAt, KC, MX, MY, NM, rimAt } from './geology.js';
import { centreAt, DZ, LOOP, MOUTH, ROWS, seaOn, slopeAt } from './route.js';
/* The safe corridor: for every stretch of canyon and every height, how far the jet may stray to starboard
   and to port before rock. Worked out once from the terrain, then narrowed and smoothed along the canyon. */
export const CZ = 360,
  CH = 20,
  CSTEP = 10,
  OUT = 74,
  corridor = [0, 1].map((side) => {
    let a = new Float32Array(CZ * CH);
    const per = ROWS / CZ,
      sgn = side ? 1 : -1;
    for (let i = 0; i < CZ; i++)
      for (let h = 0; h < CH; h++) {
        const y = h * CSTEP - 3.5;
        let m = OUT;
        for (let r = 0; r < per; r++) {
          const R = i * per + r,
            z = R * DZ,
            inv = Math.sqrt(1 + slopeAt(z) ** 2);
          for (let k = 5; k < KC; k++) {
            const q = R * NM + KC - 1 + sgn * k;
            if (MY[q] > y) {
              const p = q - sgn,
                d1 = Math.abs(MX[q] - centreAt(z)) / inv,
                d0 = Math.abs(MX[p] - centreAt(z)) / inv;
              m = Math.min(m, MY[p] > y ? d0 : lerp(d0, d1, (y - MY[p]) / (MY[q] - MY[p])));
              break;
            }
          }
        }
        a[i * CH + h] = m;
      }
    const pass = (f) => {
      const b = new Float32Array(a.length);
      for (let i = 0; i < CZ; i++)
        for (let h = 0; h < CH; h++) b[i * CH + h] = f((o) => a[((i + o + CZ) % CZ) * CH + h]);
      a = b;
    };
    pass((g) => Math.min(g(-4), g(-3), g(-2), g(-1), g(0), g(1), g(2), g(3), g(4)));
    for (let k = 0; k < 4; k++) pass((g) => (g(-2) + 2 * g(-1) + 2 * g(0) + 2 * g(1) + g(2)) / 8);
    return a;
  });
export function roomTo(side, z, y) {
  if (seaOn && z < MOUTH) {
    const u = MOUTH - z;
    return Math.min(900, roomTo(side, MOUTH, y) + 0.55 * (Math.sqrt(u * u + 62500) - 250));
  }
  return canyonRoom(side, z, y);
}
function canyonRoom(side, z, y) {
  const a = corridor[side],
    u = (wrapTo(z, LOOP) / LOOP) * CZ,
    i = u | 0,
    f = u - i,
    w = clamp(y / CSTEP, 0, CH - 1.001),
    h = w | 0,
    e = w - h,
    j = ((i + 1) % CZ) * CH,
    k = (i % CZ) * CH;
  return (a[k + h] * (1 - e) + a[k + h + 1] * e) * (1 - f) + (a[j + h] * (1 - e) + a[j + h + 1] * e) * f - 8.5;
}

// The limits at one point before any bridge is counted: rock either side, the rim above, river and ground below
export function edges(z, y, X, bank, lim) {
  lim.lo = -roomTo(0, z, y);
  lim.hi = roomTo(1, z, y);
  if (lim.lo > lim.hi) lim.lo = lim.hi = (lim.lo + lim.hi) / 2;
  lim.top = Math.min(rimAt(wrapTo(z, LOOP), 0), rimAt(wrapTo(z, LOOP), 900)) - 6;
  const x = centreAt(z) + X * Math.sqrt(1 + slopeAt(z) ** 2);
  lim.floor = Math.max(0, groundAt(x, z), groundAt(x, z + 15), groundAt(x, z + 32) - 3) + 4.8 + bank;
  if (seaOn && z < MOUTH) {
    lim.top = lerp(
      rimAt(MOUTH + LOOP, 0) < rimAt(MOUTH + LOOP, 900) ? rimAt(MOUTH + LOOP, 0) - 6 : rimAt(MOUTH + LOOP, 900) - 6,
      104,
      smoothstep(MOUTH - z, 0, 500),
    );
    lim.floor += seaFloor(x, z);
  }
}
