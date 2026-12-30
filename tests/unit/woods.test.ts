import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { expect, it, vi } from 'vitest';
vi.hoisted(() => {
  (globalThis as any).matchMedia = () => ({ matches: true });
});
vi.mock('../../src/terrain/textures.js', () => ({ tSoil: null }));
vi.mock(import('../../src/terrain/leaves.ts'), async (actual) => ({
  ...(await actual()),
  leafSheet: () => null as never,
}));
vi.mock('../../src/terrain/material.js', () => ({ litMaterial: (m: unknown) => m }));
import * as THREE from 'three';
import { Region } from '../../src/geography/region.ts';
import { route } from '../../src/missions/mach-loop/course.ts';
import info from '../../src/missions/mach-loop/data/region.json';
import surveyed from '../../src/missions/mach-loop/data/survey.json';
import type { Land } from '../../src/terrain/land.ts';
import { readLines, Roads } from '../../src/terrain/roads.ts';
import { Survey } from '../../src/terrain/survey.ts';
import { PLOT, Woods } from '../../src/terrain/woods.ts';

const read = (name: string) =>
    new Uint8Array(fs.readFileSync(path.resolve(import.meta.dirname, '../../src/missions/mach-loop/data', name))),
  file = gunzipSync(read('height.bin')),
  n = info.cols * info.rows,
  heights = new Float32Array(n);
for (let r = 0, i = 0, first = 0; r < info.rows; r++) {
  let v = first;
  for (let c = 0; c < info.cols; c++, i++) {
    v += ((file[i] | (file[i + n] << 8)) << 16) >> 16;
    if (!c) first = v;
    heights[i] = v / 10;
  }
}
const region = new Region(info, heights),
  { size } = info.cover,
  survey = new Survey(surveyed, gunzipSync(read('survey.bin')), PLOT),
  roads = new Roads(info.cover, readLines(read('roads.bin'))),
  land = { sunlit: () => 1 } as unknown as Land,
  built = { inside: () => false, block: () => false },
  // The river at Machynlleth, with real trees and hedges, and the forest
  places = [8800, 51000].map((s) => route.at(s, new THREE.Vector3())),
  planted = () => new Woods(region, land, built, roads, survey),
  plants = (woods: Woods) =>
    (woods.group.children as THREE.InstancedMesh[])
      .map((m) =>
        [m.position.x, m.position.z, m.count, m.castShadow, m.visible, m.renderOrder, sum(m.instanceMatrix.array)].join(
          ' ',
        ),
      )
      .sort(),
  sum = (a: ArrayLike<number>) => {
    let t = 0;
    for (let i = 0; i < a.length; i++) t += a[i] * ((i % 97) + 1);
    return t;
  };

// The map of woods is a picture, which can't be read here. So woods of about 300 m, streams between them, and no roads
const cover = (value: (u: number, v: number) => number) =>
  Uint8Array.from({ length: size * size }, (_, i) => value(i % size, Math.floor(i / size)));
Object.assign(region, {
  woods: cover((u, v) => 128 + 60 * Math.sin(u / 7) * Math.sin(v / 9)),
  water: cover((u) => 128 - 2 * Math.min(60, 8 * Math.abs((u % 80) - 40))),
  roads: cover(() => 0),
});

it.each([0, 1])('plants the same things in many small steps as all at once, at place %i', (k) => {
  const whole = planted(),
    bit = planted();
  expect(whole.update(places[k], Infinity)).toBe(0);
  let frames = 0,
    left = Infinity;
  for (; left > 0 && frames < 100000; frames++) left = bit.update(places[k], 0);
  expect(left).toBe(0);
  expect(frames).toBeGreaterThan(1000);
  expect(plants(whole).length).toBeGreaterThan(200);
  expect(plants(bit)).toEqual(plants(whole));
});

it('leaves nothing behind when it is called away in the middle', () => {
  const [here, there] = places,
    woods = planted(),
    fresh = planted();
  fresh.update(there, Infinity);
  // Stop at different points, so as to be caught planting, growing and laying hedges
  for (const steps of [3, 50, 400, 5000]) {
    for (let i = 0; i < steps; i++) woods.update(here, 0);
    woods.update(there, Infinity);
    expect(plants(woods)).toEqual(plants(fresh));
  }
});
