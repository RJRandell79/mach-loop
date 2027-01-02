import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '../..'),
  read = (f) => fs.readFileSync(path.join(root, f));

/** The jet's mesh, unpacked as model.js does it. */
function mesh() {
  const raw = gunzipSync(read('src/aircraft/f15/strike-eagle.mesh.bin')),
    b = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length),
    [corners, ...sizes] = new Uint32Array(b, 0, 8),
    indices = sizes.reduce((a, n) => a + n, 0),
    at = 32 + corners * 6;
  return {
    length: b.byteLength,
    corners,
    sizes,
    indices,
    places: new Int16Array(b, 32, corners * 3),
    triangles: new Uint16Array(b, at, indices),
    kinds: new Uint8Array(b, at + indices * 2 + corners * 3, corners),
    views: new Uint8Array(b, at + indices * 2 + corners * 4, corners),
  };
}
it('the jet unpacks to what the game expects', () => {
  const m = mesh();
  expect(m.length).toBe(32 + m.corners * 11 + m.indices * 2);
  expect(m.triangles.every((i) => i < m.corners)).toBe(true);
  expect(m.sizes.every((n) => n > 0 && n % 3 === 0)).toBe(true);
  // The kinds and views that surface.js knows
  expect([...new Set(m.kinds)].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 10]);
  expect([...new Set(m.views)].sort()).toEqual([0, 1, 2, 3, 4, 5]);
});
it('the jet is light enough to leave room for its crew', () => {
  expect(mesh().indices / 3).toBeLessThan(24000 - 1500);
});
it('the jet is the right size, with its nose forward', () => {
  const { places } = mesh(),
    along = (k) =>
      Array.from(
        places.filter((_, i) => i % 3 === k),
        (v) => v / 3200,
      ),
    span = (list) => [Math.min(...list), Math.max(...list)];
  const [west, east] = span(along(0)),
    [tail, nose] = span(along(2));
  expect(east - west).toBeCloseTo(13.05, 1);
  expect(nose - tail).toBeCloseTo(19.4, 1);
  expect(nose).toBeGreaterThan(-tail);
});
it('whoever made the jet is credited, as the licence asks', () => {
  for (const f of ['README.md', 'src/aircraft/f15/model.js']) {
    const text = read(f).toString();
    for (const needed of [
      'RaduCarstean',
      'CC BY 4.0',
      '2ccc179201f844fb97ebeefd15183b64',
      'creativecommons.org/licenses/by/4.0',
    ])
      expect(text, f).toContain(needed);
  }
});
