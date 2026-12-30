import fs from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import { builtUp, HOUSE, OUTBUILDING, readHomes, WORKS } from '../../src/terrain/homes.ts';

const read = (name: string) =>
    new Uint8Array(fs.readFileSync(path.resolve(import.meta.dirname, '../../src/missions/mach-loop/data', name))),
  homes = readHomes(read('homes.bin')),
  built = builtUp(read('buildings.bin'), homes);

it('unpacks what tools/prepare_homes.py writes', () => {
  // 100.5 m east and 20 m south of the origin, 12 by 7.5 m, an eighth of a turn, 4.8 m to the eaves and 2.3 m more to the ridge
  const bytes = new Uint8Array(10),
    v = new DataView(bytes.buffer);
  v.setUint16(0, (100.5 + 16384) * 2, true);
  v.setUint16(2, (20 + 16384) * 2, true);
  bytes.set([24, 30, 64, 48, 23, 2], 4);
  const [h] = readHomes(bytes);
  expect(h).toMatchObject({ x: 100.5, z: 20, long: 12, wide: 7.5, eaves: 4.8, rise: 2.3, kind: OUTBUILDING });
  expect(h.turn).toBeCloseTo(Math.PI / 4);
});

it('has a believable size for every building', () => {
  expect(homes.length).toBeGreaterThan(4000);
  for (const h of homes) {
    expect(h.long).toBeGreaterThanOrEqual(3);
    expect(h.wide).toBeGreaterThanOrEqual(3);
    expect(h.eaves).toBeGreaterThanOrEqual(1.8);
    expect(h.eaves + h.rise).toBeLessThan(24);
    expect([HOUSE, WORKS, OUTBUILDING]).toContain(h.kind);
  }
});

it('puts Machynlleth where it is, as houses and not blocks', () => {
  // The clock tower is at SH 745 008, and hundreds of houses stand within 500 m of it
  const x = 274500 - 275000,
    z = 308000 - 300800,
    town = homes.filter((h) => Math.hypot(h.x - x, h.z - z) < 500);
  expect(town.length).toBeGreaterThan(300);
  const wide = town
    .filter((h) => h.kind === HOUSE)
    .map((h) => h.wide)
    .sort((a, b) => a - b);
  expect(wide[wide.length >> 1]).toBeLessThan(10);
});

it('knows inside from outside, whichever way a building faces', () => {
  for (const h of homes.slice(0, 500)) {
    const c = Math.cos(h.turn),
      s = Math.sin(h.turn),
      at = (along: number, across: number): [number, number] => [
        h.x + along * c + across * s,
        h.z - along * s + across * c,
      ];
    expect(built.inside(...at(0, 0))).toBe(true);
    expect(built.inside(...at(h.long / 2 - 0.2, h.wide / 2 - 0.2), 0)).toBe(true);
    expect(builtUp(new Uint8Array(0), [h]).inside(...at(h.long / 2 + 1.5, 0))).toBe(false);
    expect(builtUp(new Uint8Array(0), [h]).inside(...at(0, h.wide / 2 + 1.5))).toBe(false);
  }
});
