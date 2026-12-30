/* Where the buildings are: every house, barn and shed near the route, from the laser survey. village.ts draws them. */
const RECORD = 10; // bytes for each building in homes.bin
export const HOUSE = 0,
  WORKS = 1,
  OUTBUILDING = 2;

export interface Home {
  x: number;
  z: number;
  /** Along the ridge, and across it. */
  long: number;
  wide: number;
  turn: number;
  /** Above the ground, and from there up to the ridge. */
  eaves: number;
  rise: number;
  kind: number;
}
/** Unpack homes.bin. tools/prepare_homes.py says what's in it. */
export function readHomes(bytes: Uint8Array<ArrayBuffer>): Home[] {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  return Array.from({ length: Math.floor(bytes.length / RECORD) }, (_, i) => {
    const at = i * RECORD;
    return {
      x: v.getUint16(at, true) / 2 - 16384,
      z: v.getUint16(at + 2, true) / 2 - 16384,
      long: v.getUint8(at + 4) / 2,
      wide: v.getUint8(at + 5) / 4,
      turn: (v.getUint8(at + 6) / 256) * Math.PI,
      eaves: v.getUint8(at + 7) / 10,
      rise: v.getUint8(at + 8) / 10,
      kind: v.getUint8(at + 9),
    };
  });
}

const CELL = 20;
/**
 * Whether somewhere is in or right beside a building. The blocks on the map keep made-up trees out of whole streets, and real trees and
 * hedges only have to stay out of the real houses.
 */
export function builtUp(blocks: Uint8Array<ArrayBuffer>, homes: Home[]) {
  const view = new DataView(blocks.buffer, blocks.byteOffset),
    taken = new Set<number>(),
    near = new Map<number, Home[]>(),
    key = (i: number, j: number) => (i + 4096) * 8192 + j + 4096;
  for (let i = 0; i + 8 <= blocks.length; i += 8) {
    const c = Math.floor((view.getUint16(i, true) - 32768) / CELL),
      r = Math.floor((view.getUint16(i + 2, true) - 32768) / CELL);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) taken.add(key(c + a, r + b));
  }
  for (const h of homes) {
    const reach = Math.hypot(h.long, h.wide) / 2 + 3;
    for (let c = Math.floor((h.x - reach) / CELL); c <= Math.floor((h.x + reach) / CELL); c++)
      for (let r = Math.floor((h.z - reach) / CELL); r <= Math.floor((h.z + reach) / CELL); r++) {
        const k = key(c, r);
        near.set(k, [...(near.get(k) || []), h]);
      }
  }
  /** Within this many metres of a real house, or in it. */
  const inside = (x: number, z: number, room = 1): boolean =>
    !!near.get(key(Math.floor(x / CELL), Math.floor(z / CELL)))?.some((h) => {
      const c = Math.cos(h.turn),
        s = Math.sin(h.turn),
        dx = x - h.x,
        dz = z - h.z;
      return Math.abs(dx * c - dz * s) < h.long / 2 + room && Math.abs(dx * s + dz * c) < h.wide / 2 + room;
    });
  return {
    inside,
    block: (x: number, z: number) => taken.has(key(Math.floor(x / CELL), Math.floor(z / CELL))) || inside(x, z, 6),
  };
}
export type Built = ReturnType<typeof builtUp>;
