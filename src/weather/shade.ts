/*
 * Shadows of passing cloud on the ground, from soft noise. They're worked into the light as the land and trees are built, so they cost
 * nothing to draw, but stay where they are.
 */
const TABLE = new Float32Array(4096);
for (let i = 0, s = 4111; i < TABLE.length; i++) TABLE[i] = (s = (s * 48271) % 2147483647) / 2147483647;
const at = (i: number, j: number) => TABLE[((Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) >>> 5) & 4095];

function soft(x: number, z: number): number {
  const i = Math.floor(x),
    j = Math.floor(z);
  let u = x - i,
    v = z - j;
  u *= u * (3 - 2 * u);
  v *= v * (3 - 2 * v);
  const a = at(i, j) * (1 - u) + at(i + 1, j) * u;
  return a + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u - a) * v;
}
/** The sun that gets through: 1 in the clear, and never less than this. */
export const DIMMEST = 0.46;

// Moved along so that the river bend near Machynlleth is in the sun, with shadows on the hills round it
const EAST = 4200,
  SOUTH = 1400;

export function cloudShade(x: number, z: number): number {
  x += EAST;
  z += SOUTH;
  const n =
      soft(x / 1500 + 7.3, z / 1150 + 2.1) * 0.6 +
      soft(x / 640 + 3.7, z / 540 + 9.4) * 0.28 +
      soft(x / 270, z / 240) * 0.12,
    t = Math.min(1, Math.max(0, (n - 0.53) / 0.15));
  return 1 - (1 - DIMMEST) * t * t * (3 - 2 * t);
}
