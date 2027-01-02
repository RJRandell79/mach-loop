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
  land = { sunlit: () => 1, drawnAt: (x: number, z: number) => region.groundAt(x, z) } as unknown as Land,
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
const woods = cover((u, v) => 128 + 60 * Math.sin(u / 7) * Math.sin(v / 9));
Object.assign(region, {
  woods,
  standing: woods,
  tall: new Uint8Array((size * size) / 4).fill(16),
  kinds: cover((u) => (u % 50 < 25 ? 1 : 6)).subarray(0, (size * size) / 4),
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

it('leaves clearings empty, and grows woods as tall as the survey says', () => {
  const at = places[1],
    // Everything more than 300 m east of here is felled, and the map still calls it a wood
    felled = (x: number) => x > at.x + 300,
    { west, texel } = info.cover,
    count = (r: Region) => {
      const found: { x: number; z: number; y: number; high: number }[] = [],
        m = new THREE.Matrix4(),
        p = new THREE.Vector3(),
        s = new THREE.Vector3(),
        wood = new Woods(r, land, built, roads);
      wood.update(at, Infinity);
      for (const mesh of wood.group.children as THREE.InstancedMesh[]) {
        if (mesh.renderOrder || !mesh.customDepthMaterial) continue; // the solid trees, one for every tree
        mesh.geometry.computeBoundingBox();
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, m);
          m.decompose(p, new THREE.Quaternion(), s);
          found.push({
            x: p.x + mesh.position.x,
            z: p.z + mesh.position.z,
            y: p.y,
            high: s.y * mesh.geometry.boundingBox!.max.y,
          });
        }
      }
      return found.filter((t) => region.treesAt(t.x, t.z) > 2);
    },
    cleared = Object.assign(new Region(info, heights), region, {
      standing: cover((u, v) => (felled(west + (u + 0.5) * texel) ? 96 : woods[v * size + u])),
    }),
    all = count(region),
    left = count(cleared);
  expect(all.filter((t) => felled(t.x - 16)).length).toBeGreaterThan(1000);
  // but for the small trees on river banks, which were never part of the wood
  expect(left.filter((t) => felled(t.x - 16) && t.high > 9)).toEqual([]);
  // and nothing but low growth where there was wood
  const low = left.filter((t) => felled(t.x - 16) && t.high < 7);
  expect(low.length).toBeGreaterThan(300);
  expect(low.length).toBeLessThan(all.filter((t) => felled(t.x - 16)).length / 2);
  expect(left.filter((t) => !felled(t.x + 16))).toEqual(all.filter((t) => !felled(t.x + 16)));
  const high = all.map((t) => t.high).sort((a, b) => a - b);
  expect(high[high.length >> 1]).toBeGreaterThan(14);
  expect(high[high.length >> 1]).toBeLessThan(19);
});

it('plants the kind of tree the forest inventory gives', () => {
  const half = size / 2,
    at = places[1],
    wood = (kind: number) => {
      const woods = new Woods(
        Object.assign(new Region(info, heights), region, { kinds: new Uint8Array(half * half).fill(kind) }),
        land,
        built,
        roads,
      );
      woods.update(at, Infinity);
      // A conifer is 16 triangles and a broadleaf 26
      const all = (woods.group.children as THREE.InstancedMesh[]).filter((m) => m.customDepthMaterial),
        of = (broad: boolean) =>
          all.filter((m) => m.geometry.attributes.position.count > 60 === broad).reduce((n, m) => n + m.count, 0);
      return { pines: of(false), broad: of(true) };
    };
  const conifers = wood(1),
    leafy = wood(6);
  expect(conifers.pines).toBeGreaterThan(3000);
  expect(leafy.pines).toBe(0);
  // What's left are the trees and bushes along hedges and rivers, which aren't in a wood
  expect(leafy.broad - conifers.broad).toBe(conifers.pines);
});
