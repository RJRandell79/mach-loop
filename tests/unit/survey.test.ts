import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import info from '../../src/missions/mach-loop/data/survey.json';
import { edges } from '../../src/terrain/fields.ts';
import { Survey } from '../../src/terrain/survey.ts';

const PLOT = 200,
  bytes = gunzipSync(
    fs.readFileSync(path.resolve(import.meta.dirname, '../../src/missions/mach-loop/data/survey.bin')),
  ),
  survey = new Survey(info, bytes, PLOT),
  { west, north, size } = info,
  hedges: ReturnType<Survey['standing']>['hedges'] = [],
  trees: ReturnType<Survey['standing']>['trees'] = [];
for (let z = Math.floor(north / PLOT) * PLOT; z < north + size; z += PLOT)
  for (let x = Math.floor(west / PLOT) * PLOT; x < west + size; x += PLOT) {
    const plot = survey.standing(x, z);
    hedges.push(...plot.hedges);
    trees.push(...plot.trees);
    for (const t of plot.trees) expect(t.x >= x && t.x < x + PLOT && t.z >= z && t.z < z + PLOT).toBe(true);
  }

it('covers the square agreed: E 269500 to 274500, N 297500 to 302500', () => {
  expect([west + 275000, west + size + 275000, 308000 - north - size, 308000 - north]).toEqual([
    269500, 274500, 297500, 302500,
  ]);
});
it('hands out everything in the file, each thing once', () => {
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  expect(hedges.length).toBe(view.getUint32(8, true));
  expect(trees.length).toBe(view.getUint32(12, true));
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
    expect(t.tall).toBeLessThan(45);
    expect(t.wide).toBeGreaterThan(0.8);
    expect(t.wide).toBeLessThan(9);
  }
});
it('plants nothing real in the invented fields that reach across the edge', () => {
  expect(hedges.filter((h) => !survey.real((h.x0 + h.x1) / 2, (h.z0 + h.z1) / 2))).toHaveLength(0);
  expect(trees.filter((t) => !survey.real(t.x, t.z))).toHaveLength(0);
});
it('leaves every field that touches the edge of the square invented', () => {
  for (let d = 0; d <= size; d += 7)
    for (const [x, z] of [
      [west + d, north + 0.5],
      [west + d, north + size - 0.5],
      [west + 0.5, north + d],
      [west + size - 0.5, north + d],
    ])
      expect(survey.real(x, z), `${x}, ${z}`).toBe(false);
  // so no invented edge crosses into the real country without being the join itself
  expect(survey.real(-3979, 8502)).toBe(true);
  expect(edges(-3900, 8400, PLOT).every((e) => survey.real(e.x0, e.z0))).toBe(true);
});
