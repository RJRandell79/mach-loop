import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { expect, it, vi } from 'vitest';
vi.hoisted(() => {
  (globalThis as any).matchMedia = () => ({ matches: false });
});
import { Region } from '../../src/geography/region.ts';
import { LIMIT, markers, route } from '../../src/missions/mach-loop/course.ts';
import info from '../../src/missions/mach-loop/data/region.json';
import * as THREE from 'three';

const file = gunzipSync(
  fs.readFileSync(path.resolve(import.meta.dirname, '../../src/missions/mach-loop/data/height.bin')),
);
const n = info.cols * info.rows,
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
  at = (east: number, north: number): [number, number] => [east - 275000, 308000 - north],
  highest = (east: number, north: number, reach: number) => {
    let top = 0;
    for (let e = -reach; e <= reach; e += 10)
      for (let m = -reach; m <= reach; m += 10) top = Math.max(top, region.groundAt(...at(east + e, north + m)));
    return top;
  };

// Heights from Ordnance Survey maps. A 50 m grid rounds the very tops off by a few metres
it('has the real mountains in the right places', () => {
  expect(highest(271100, 313000, 150)).toBeGreaterThan(880); // Penygadair, Cadair Idris, 893 m
  expect(highest(271100, 313000, 150)).toBeLessThan(900);
  expect(highest(286200, 322400, 200)).toBeGreaterThan(890); // Aran Fawddwy, 905 m
  expect(highest(286200, 322400, 200)).toBeLessThan(912);
});
it('has Tal-y-llyn lake flat, at about 84 m', () => {
  const samples = [0, 100, 200, 300].map((d) => region.rough(...at(271600 + d * 0.7, 309900 + d * 0.7)));
  expect(Math.max(...samples) - Math.min(...samples)).toBeLessThan(1);
  expect(samples[0]).toBeGreaterThan(80);
  expect(samples[0]).toBeLessThan(88);
});
it('keeps the ground without breaks', () => {
  for (let i = 0, x = -4000, z = 2000; i < 4000; i++, x += 3.1, z -= 2.3)
    expect(Math.abs(region.groundAt(x + 0.05, z) - region.groundAt(x, z))).toBeLessThan(0.5);
});
it('keeps the route clear of the ground all the way round', () => {
  const p = new THREE.Vector3();
  for (let s = 0; s < route.length; s += 25) {
    route.at(s, p);
    expect(p.y - region.groundAt(p.x, p.z), `${s} m along`).toBeGreaterThan(38);
  }
});
it('shows you each marker from the one before it', () => {
  expect(markers).toHaveLength(23);
  for (let i = 1; i < markers.length; i++) {
    const a = markers[i - 1],
      b = markers[i],
      ya = region.rough(a.x, a.z) + LIMIT,
      yb = region.rough(b.x, b.z) + LIMIT;
    let clear = 1e9;
    for (let t = 0.02; t < 0.98; t += 0.005)
      clear = Math.min(clear, ya + (yb - ya) * t - region.groundAt(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t));
    expect(clear, `${a.name} to ${b.name}`).toBeGreaterThan(5);
    expect(b.s - a.s).toBeLessThan(2700);
  }
});
it('takes water from the map, and from sea level only beyond it', () => {
  const small = new Region({ ...info, cover: { west: 0, north: 0, texel: 16, size: 4 } }, new Float32Array(n)); // all at sea level
  const water = new Uint8Array(16).fill(0);
  water[5] = 255; // one wet square, centred 24 m in
  Object.assign(small, { water });
  expect(small.isWater(24, 24)).toBe(true);
  expect(small.isWater(50, 50)).toBe(false); // low, but the map says land
  expect(small.isWater(3, 3)).toBe(false); // right at the edge of the map
  expect(small.isWater(-20, 24)).toBe(true); // off the map: the sea
});
