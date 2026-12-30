import fs from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import info from '../../src/missions/mach-loop/data/region.json';
import { onRoad, readHomes } from '../../src/terrain/homes.ts';
import { A_ROAD, B_ROAD, HALF, readLines, Roads } from '../../src/terrain/roads.ts';

const read = (name: string) =>
    new Uint8Array(fs.readFileSync(path.resolve(import.meta.dirname, '../../src/missions/mach-loop/data', name))),
  lines = readLines(read('roads.bin')),
  roads = new Roads(info.cover, lines);

it('puts the three main junctions where they are', () => {
  // Cemmaes Road (A489 and A470), Cross Foxes (A470 and A487) and the clock tower in Machynlleth (A487 and A489)
  for (const [x, z] of [
    [7163, 3565],
    [1651, -8739],
    [-448, 7192],
  ])
    expect(roads.clear(x, z, A_ROAD)).toBeLessThan(-HALF[A_ROAD] + 1);
});

it('has pieces a whole number of dashes long on the bigger roads', () => {
  const off: number[] = [];
  for (const { kind, points: p } of lines) {
    if (kind < B_ROAD) continue;
    // The last piece is whatever is left over
    for (let i = 0; i + 5 < p.length; i += 2) {
      const long = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]);
      off.push(Math.abs(long - Math.round(long / 9) * 9));
    }
  }
  // Round the sharpest corners the straight line between two points is a little short
  expect(off.filter((d) => d > 0.5).length / off.length).toBeLessThan(0.01);
  expect(Math.max(...off)).toBeLessThan(3);
});

it('finds the nearest road from the lists as it would by looking at all of them', () => {
  const { cover } = info,
    every: number[][] = lines.flatMap(({ kind, points: p }) =>
      Array.from({ length: p.length / 2 - 1 }, (_, i) => [kind, p[i * 2], p[i * 2 + 1], p[i * 2 + 2], p[i * 2 + 3]]),
    );
  for (let n = 0; n < 60; n++) {
    // Somewhere within 12 m of a piece picked at random
    const [, ax, az, bx, bz] = every[(n * 6131) % every.length],
      x = (ax + bx) / 2 + Math.sin(n) * 8,
      z = (az + bz) / 2 + Math.cos(n * 2.3) * 8;
    if (x < cover.west || z < cover.north || x > cover.west + 32768 || z > cover.north + 32768) continue;
    let best = 99;
    for (const [kind, ax, az, bx, bz] of every) {
      const dx = bx - ax,
        dz = bz - az,
        t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t) - HALF[kind]);
    }
    expect(roads.clear(x, z)).toBeCloseTo(best, 0);
  }
});

it('keeps every list short enough to count', () => {
  expect(roads.longest).toBeLessThan(64);
});

it('leaves out only the few buildings that stand on a road', () => {
  const homes = readHomes(read('homes.bin')),
    out = homes.filter((h) => onRoad(h, (x, z) => roads.clear(x, z)));
  expect(out.length).toBeGreaterThan(5);
  expect(out.length).toBeLessThan(40);
  // The A470's bridge over the railway at Cemmaes Road, which the survey sees as a long roof
  expect(out.some((h) => Math.hypot(h.x - 7183, h.z - 3532) < 5)).toBe(true);
});
