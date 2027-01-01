import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import info from '../../src/missions/mach-loop/data/survey.json';
import { edges } from '../../src/terrain/fields.ts';
import { Survey } from '../../src/terrain/survey.ts';

const PLOT = 200,
  read = (name: string) =>
    gunzipSync(fs.readFileSync(path.resolve(import.meta.dirname, '../../src/missions/mach-loop/data', name))),
  bytes = read('survey.bin'),
  banks = read('banks.bin'),
  survey = new Survey(info, bytes, PLOT),
  { west, north, tile } = info,
  hedges: ReturnType<Survey['standing']>['hedges'] = [],
  trees: ReturnType<Survey['standing']>['trees'] = [],
  low: ReturnType<Survey['standing']>['low'] = [];
survey.sow(banks);
const plots = new Set<string>();
for (const [i, j] of survey.tiles)
  for (let z = north + j * tile - 100; z <= north + (j + 1) * tile; z += PLOT / 2)
    for (let x = west + i * tile - 100; x <= west + (i + 1) * tile; x += PLOT / 2) {
      const px = Math.floor(x / PLOT) * PLOT,
        pz = Math.floor(z / PLOT) * PLOT;
      if (plots.has(`${px},${pz}`)) continue;
      plots.add(`${px},${pz}`);
      const plot = survey.standing(px, pz);
      hedges.push(...plot.hedges);
      trees.push(...plot.trees);
      low.push(...plot.low);
      if (plot.trees.length || plot.hedges.length) expect(survey.touches(px, pz)).toBe(true);
      for (const t of plot.trees) expect(t.x >= px && t.x < px + PLOT && t.z >= pz && t.z < pz + PLOT).toBe(true);
    }

it('still covers all of Machynlleth: E 269500 to 274500, N 297500 to 302500', () => {
  const has = new Set(survey.tiles.map(String));
  expect([west + 275000, 308000 - north]).toEqual([269500, 302500]);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) expect(has.has(`${i},${j}`), `${i},${j}`).toBe(true);
});
it('gives every tile a layer of its own', () => {
  const { data, width } = survey.layers.image as { data: Uint8Array; width: number };
  survey.tiles.forEach(([i, j], n) => expect(data[(j - survey.first[1]) * width + i - survey.first[0]]).toBe(n + 1));
  expect(data.filter((v) => v > 0)).toHaveLength(survey.tiles.length);
  expect(survey.tiles.length).toBeLessThan(256); // the layer has to fit in a byte
});
it('hands out everything in the file, each thing once', () => {
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  expect(hedges.length).toBe(view.getUint32(12, true));
  expect(trees.length).toBe(view.getUint32(16, true));
  expect(hedges.length).toBeGreaterThan(8000);
  expect(trees.length).toBeGreaterThan(8000);
});
it('gives hedges and trees believable sizes', () => {
  for (const h of hedges) {
    expect(Math.hypot(h.x1 - h.x0, h.z1 - h.z0)).toBeLessThan(12);
    expect(h.tall).toBeGreaterThan(0.9);
    expect(h.tall).toBeLessThan(4);
  }
  for (const t of trees) {
    expect(t.tall).toBeGreaterThan(1);
    expect(t.tall).toBeLessThan(51); // the survey has stands of conifers over 40 m
    expect(t.wide).toBeGreaterThan(0.8);
    expect(t.wide).toBeLessThan(9);
  }
});
it('hands out the low growth on the banks, and keeps it low', () => {
  const all = new DataView(banks.buffer, banks.byteOffset).getUint32(0, true);
  expect(banks.length).toBe(4 + all * 7);
  // all but the few in the invented fields round the edge
  expect(low.length).toBeGreaterThan(all * 0.9);
  expect(low.length).toBeLessThanOrEqual(all);
  for (const t of low) {
    expect(t.tall).toBeGreaterThanOrEqual(0.5);
    expect(t.tall).toBeLessThan(1.35);
    expect(t.wide).toBeGreaterThan(0.8);
    expect(t.wide).toBeLessThan(1.5);
    expect(survey.real(t.x, t.z)).toBe(true);
  }
});
it('plants nothing real in the invented fields that reach across the edge', () => {
  expect(hedges.filter((h) => !survey.real((h.x0 + h.x1) / 2, (h.z0 + h.z1) / 2))).toHaveLength(0);
  expect(trees.filter((t) => !survey.real(t.x, t.z))).toHaveLength(0);
});
it('keeps the join away from the edge of the surveyed country', () => {
  // so that it always runs along a field edge, never along the straight side of a tile
  const has = new Set(survey.tiles.map(String));
  let looked = 0;
  for (const [i, j] of survey.tiles)
    for (const [a, b] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ])
      if (!has.has(`${i + a},${j + b}`))
        for (let d = 0.5; d < tile; d += 7) {
          const x = west + i * tile + (a ? (a > 0 ? tile - 0.5 : 0.5) : d),
            z = north + j * tile + (b ? (b > 0 ? tile - 0.5 : 0.5) : d);
          expect(survey.real(x, z), `${x}, ${z}`).toBe(false);
          looked++;
        }
  expect(looked).toBeGreaterThan(1000);
  expect(survey.real(-3979, 8502)).toBe(true);
  expect(edges(-3900, 8400, PLOT).every((e) => survey.real(e.x0, e.z0))).toBe(true);
});
