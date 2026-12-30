import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { expect, it, vi } from 'vitest';
vi.hoisted(() => {
  (globalThis as any).matchMedia = () => ({ matches: false });
});
vi.mock('../../src/terrain/textures.js', () => ({ tSoil: null }));
vi.mock('../../src/terrain/material.js', () => ({ litMaterial: (m: unknown) => m }));
vi.mock('../../src/weather/sun.js', () => ({ SUN: { x: 0.49, y: 0.39, z: -0.78 } }));
import * as THREE from 'three';
import { Region } from '../../src/geography/region.ts';
import { oldBridge, viaduct } from '../../src/missions/mach-loop/bridges.ts';
import { route } from '../../src/missions/mach-loop/course.ts';
import info from '../../src/missions/mach-loop/data/region.json';
import { level } from '../../src/terrain/bridge-parts.ts';
import { Bridges, raisedPath } from '../../src/terrain/bridges.ts';
import type { Land } from '../../src/terrain/land.ts';
import { readLines, Roads } from '../../src/terrain/roads.ts';

const read = (name: string) =>
    new Uint8Array(fs.readFileSync(path.resolve(import.meta.dirname, '../../src/missions/mach-loop/data', name))),
  lines = readLines(read('roads.bin')),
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
  land = { sunlit: () => 1, material: new THREE.MeshBasicMaterial() } as unknown as Land,
  bridges = new Bridges(region, land, lines, viaduct, oldBridge),
  long = viaduct.spans.reduce((a, b) => a + b, 0),
  road = raisedPath(lines);

it('has the viaduct just as long as the raised road', () => {
  const [{ points: p }] = lines.filter((l) => l.raised);
  let map = 0;
  for (let i = 2; i < p.length; i += 2) map += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
  expect(viaduct.spans.length).toBe(20);
  expect(Math.abs(map - long)).toBeLessThan(1.5);
  expect(Math.hypot(road.at(0).x - p[0], road.at(0).z - p[1])).toBeLessThan(0.5);
  expect(Math.hypot(road.at(map).x - p[p.length - 2], road.at(map).z - p[p.length - 1])).toBeLessThan(1);
});

it('clears the fields under the viaduct and comes down to the ground at each end', () => {
  for (let t = 0; t <= long; t += 10) {
    const { x, z } = road.at(t),
      under = level(viaduct.heights, t, 30) - region.groundAt(x, z);
    expect(under).toBeGreaterThan(2);
    expect(under).toBeLessThan(12);
  }
  for (const [t, y] of [viaduct.heights[0], viaduct.heights[viaduct.heights.length - 1]])
    expect(Math.abs(region.groundAt(road.at(t).x, road.at(t).z) - y)).toBeLessThan(1);
});

it('is never painted on the ground, but still keeps trees off', () => {
  const roads = new Roads(info.cover, lines),
    { x, z } = road.at(400);
  expect(roads.clear(x, z)).toBeLessThan(0);
  const painted = new Roads(
    info.cover,
    lines.filter((l) => !l.raised),
  );
  expect(painted.clear(x, z)).toBeGreaterThan(10);
  expect(roads.longest).toBe(painted.longest);
  expect(bridges.taken(x + 8, z)).toBe(true);
  expect(bridges.taken(x + 60, z)).toBe(false);
});

it('has every face of both bridges the right way round', () => {
  // From above, the first thing under any point on a deck should be a face that looks up
  const [solid] = bridges.group.children as THREE.Mesh[],
    ray = new THREE.Raycaster();
  (solid.material as THREE.Material).side = THREE.DoubleSide;
  solid.updateMatrixWorld();
  for (const [x, z, y] of [
    ...[20, 200, 400, 700].map((t) => [road.at(t).x, road.at(t).z, level(viaduct.heights, t, 30)]),
    [-584.7, 6073, 10.9],
  ]) {
    ray.set(new THREE.Vector3(x, 200, z), new THREE.Vector3(0, -1, 0));
    const [top] = ray.intersectObject(solid);
    expect(top.point.y).toBeCloseTo(y, 0);
    expect(top.face!.normal.y).toBeGreaterThan(0.9);
  }
});

it('leaves the river open under the old bridge', () => {
  // A line across the river through the middle of each arch meets no stone, and one through a pier does
  const [solid] = bridges.group.children as THREE.Mesh[],
    ray = new THREE.Raycaster(),
    hits = (z: number, x: number) => {
      ray.set(new THREE.Vector3(x + 40, 8, z), new THREE.Vector3(-1, 0, 0));
      return ray.intersectObject(solid).filter((h) => h.distance < 60).length;
    };
  expect(hits(6084, -584)).toBe(0);
  expect(hits(6090.3, -583.4)).toBeGreaterThan(0);
});

it('is left out behind the hills, and there whenever it could be seen', () => {
  const shown = (s: number) => {
    const at = route.at(s, new THREE.Vector3());
    at.y = region.groundAt(at.x, at.z) + 90;
    bridges.update(at);
    return bridges.group.visible;
  };
  // They stay until they've been drawn once, which prepares them before the flight
  expect(shown(51000)).toBe(true);
  for (const m of bridges.group.children as THREE.Mesh[]) (m.onAfterRender as () => void)();
  // The forest at Esgairgeiliog is the heaviest place on the loop, so nothing may be added there
  for (let s = 50000; s <= 52500; s += 100) expect(shown(s)).toBe(false);
  for (let s = 7000; s <= 11000; s += 100) expect(shown(s)).toBe(true);
});
