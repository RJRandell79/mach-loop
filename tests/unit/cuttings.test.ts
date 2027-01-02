import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { expect, it, vi } from 'vitest';
vi.hoisted(() => {
  (globalThis as any).matchMedia = () => ({ matches: false });
});
import { Region } from '../../src/geography/region.ts';
import info from '../../src/missions/mach-loop/data/region.json';
import { ALL, Cuttings, FEW } from '../../src/terrain/cuttings.ts';
import { readHeights } from './heights.ts';

const read = (name: string) =>
    gunzipSync(fs.readFileSync(path.resolve(import.meta.dirname, '../../src/missions/mach-loop/data', name))),
  region = new Region(info, readHeights(read('height.bin'), info)),
  cuttings = new Cuttings(region, read('cuttings.bin')),
  { rows, use, roads } = cuttings,
  WIDE = cuttings.heights.length / rows,
  ACROSS = [-30, -22, -15, -11, -8.5, -6.5, -5, 5, 6.5, 8.5, 11, 15, 22, 30],
  middle = (list: number[], at = 0.5) => list.sort((a, b) => a - b)[Math.floor(list.length * at)];
const dry = Array.from({ length: rows }, (_, r) => r).filter((r) => use[r] === 1);

/** Up and down against a smooth line, as a standard deviation in metres. Leaves out river crossings, where the road isn't changed. */
function waves(height: (row: number) => number): number {
  const off: number[] = [];
  for (const [from, to] of roads)
    for (let r = from + 6; r < to - 6; r++) {
      if (use.subarray(r - 6, r + 7).some((u) => u < 1)) continue;
      let sum = 0,
        all = 0;
      for (let d = -6; d <= 6; d++) {
        const w = Math.exp(-(d * d) / 18);
        sum += w * height(r + d);
        all += w;
      }
      off.push(height(r) - sum / all);
    }
  return Math.sqrt(off.reduce((a, b) => a + b * b, 0) / off.length);
}

it('covers the A roads near the route', () => {
  expect(WIDE).toBe(ACROSS.length);
  expect(rows * 16).toBeGreaterThan(60000);
  expect(dry.length / rows).toBeGreaterThan(0.95);
});

it('lays the roads level and smooth', () => {
  const at = (r: number, off: number) => cuttings.heightAt(...cuttings.point(r, off)),
    ground = (r: number, off: number) => region.groundAt(...cuttings.point(r, off)),
    tilt = dry.map((r) => Math.abs(at(r, 4)! - at(r, -4)!) / 8);
  expect(middle(tilt)).toBeLessThan(0.03);
  expect(middle(tilt, 0.9)).toBeLessThan(0.06);
  expect(waves((r) => at(r, 0) ?? ground(r, 0))).toBeLessThan(0.35);
  // as they'd be without this
  expect(middle(dry.map((r) => Math.abs(ground(r, 4) - ground(r, -4)) / 8))).toBeGreaterThan(0.12);
  expect(waves((r) => ground(r, 0))).toBeGreaterThan(0.7);
});

it('has a height everywhere on a road', () => {
  for (const r of dry)
    for (const off of [-5, 0, 5]) expect(cuttings.heightAt(...cuttings.point(r, off)), `${r} ${off}`).not.toBeNull();
});

it('has real banks', () => {
  const level = (r: number, c: number) =>
      cuttings.heights[r * WIDE + c] - (cuttings.heights[r * WIDE + 6] + cuttings.heights[r * WIDE + 7]) / 2,
    beside = dry.map((r) => [3, 4, 5, 8, 9, 10].map((c) => level(r, c)));
  expect(beside.filter((l) => Math.max(...l) > 1).length / dry.length).toBeGreaterThan(0.5);
  expect(beside.filter((l) => Math.min(...l) < -1).length / dry.length).toBeGreaterThan(0.5);
});

it('stays near what the jet hits', () => {
  const off = (list: number[]) =>
    dry.flatMap((r) =>
      list.map((c) => Math.abs(cuttings.heights[r * WIDE + c] - region.groundAt(...cuttings.point(r, ACROSS[c])))),
    );
  expect(
    middle(
      dry.map((r) => Math.abs(cuttings.heightAt(...cuttings.point(r, 0))! - region.groundAt(...cuttings.point(r, 0)))),
      0.999,
    ),
  ).toBeLessThan(3.7);
  for (const list of [off([6, 7]), off([2, 3, 4, 5, 8, 9, 10, 11])]) {
    expect(middle(list)).toBeLessThan(1);
    expect(middle(list, 0.99)).toBeLessThan(5.5);
    expect(middle(list, 0.99999)).toBeLessThan(8);
  }
});

it.each([
  ['near to', ALL, 0.004],
  ['far off', FEW, 0.12],
])('keeps the land out of sight under the strips, %s', (_, columns, most) => {
  // Every triangle of every strip, listed under each square of 8 m that it touches
  const SQUARE = 8,
    found = new Map<number, number[][]>(),
    key = (c: number, r: number) => c * 16384 + r,
    spot = (r: number, c: number) => {
      const [x, z] = cuttings.point(r, ACROSS[c]);
      return [x, cuttings.drawn(r, c), z];
    };
  for (const [from, to] of cuttings.pieces())
    for (let r = from; r < to; r++)
      for (let k = 0; k < columns.length - 1; k++) {
        const [c, n] = [columns[k], columns[k + 1]],
          [a, b, d, e] = [spot(r, c), spot(r, n), spot(r + 1, c), spot(r + 1, n)];
        for (const t of [
          [...a, ...b, ...d],
          [...b, ...e, ...d],
        ]) {
          const range = (k: number) =>
            [Math.min, Math.max].map((f) => Math.floor(f(t[k], t[k + 3], t[k + 6]) / SQUARE));
          for (let i = range(0)[0]; i <= range(0)[1]; i++)
            for (let j = range(2)[0]; j <= range(2)[1]; j++) {
              const list = found.get(key(i, j));
              if (list) list.push(t);
              else found.set(key(i, j), [t]);
            }
        }
      }
  const strip = (x: number, z: number) => {
    let top = -Infinity;
    for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of found.get(key(Math.floor(x / SQUARE), Math.floor(z / SQUARE))) ??
      []) {
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz),
        u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d,
        v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
      if (u >= -1e-4 && v >= -1e-4 && u + v <= 1.0001) top = Math.max(top, u * ay + v * by + (1 - u - v) * cy);
    }
    return top;
  };
  const through: number[] = [],
    gaps: number[] = [],
    rims: number[] = [];
  let looked = 0,
    floats = 0;
  for (const [from, to] of roads)
    for (let r = from; r < to - 1; r++) {
      if (!(use[r] + use[r + 1])) continue;
      for (const t of [0.05, 0.5])
        for (let off = -30; off <= 30; off += 1) {
          const [a, b] = [cuttings.point(r, off), cuttings.point(r + 1, off)],
            x = a[0] + (b[0] - a[0]) * t,
            z = a[1] + (b[1] - a[1]) * t,
            land = cuttings.land(x, z, true),
            top = strip(x, z),
            wanted = Math.min(cuttings.land(x, z), cuttings.heightAt(x, z) ?? Infinity);
          looked++;
          if (Math.abs(off) < 15 && land > top + 0.1) through.push(land - top);
          if (Math.abs(off) === 30) {
            const c = off < 0 ? 0 : WIDE - 1,
              rim = cuttings.drawn(r, c) * (1 - t) + cuttings.drawn(r + 1, c) * t;
            if (rim > land) rims.push(rim - land);
          } else if (land > top && land < wanted - 0.4) gaps.push(wanted - land);
          // What stands here is put at heightAt
          else if (Math.abs(off) < 22 && Math.abs(Math.max(top, land) - (cuttings.heightAt(x, z) ?? top)) > 0.5)
            floats++;
        }
    }
  // A few are left where one road joins another, all of them under a metre
  expect(through.length).toBeLessThan(5);
  expect(Math.max(0, ...through)).toBeLessThan(0.2);
  expect(gaps.length).toBeLessThan(10);
  expect(Math.max(0, ...gaps)).toBeLessThan(0.7);
  expect(rims).toEqual([]);
  expect(floats / looked).toBeLessThan(most);
});
