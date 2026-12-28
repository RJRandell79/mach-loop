import { loopCentreAt, MOUTH } from './route.js';
/* Ground height around the mouth, on a 5 m grid. Filled in as the coast is built. */
export const GX = 700,
  GZ = 520,
  GS = 5,
  GNX = ((GX * 2) / GS + 1) | 0,
  GNZ = (GZ / GS + 1) | 0,
  coastH = new Float32Array(GNX * GNZ).fill(-7),
  MX0 = loopCentreAt(MOUTH);
export function coastAt(x, z) {
  const u = (x - MX0 + GX) / GS,
    v = (z - MOUTH + GZ) / GS;
  if (u < 0 || v < 0 || u >= GNX - 1) return -7;
  const i = u | 0,
    j = Math.min(v | 0, GNZ - 2),
    a = u - i,
    b = Math.min(v - j, 1),
    k = j * GNX + i;
  return (
    (coastH[k] * (1 - a) + coastH[k + 1] * a) * (1 - b) + (coastH[k + GNX] * (1 - a) + coastH[k + GNX + 1] * a) * b
  );
}
