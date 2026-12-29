import { expect, it } from 'vitest';
import { edges, FIELDS, owner } from '../../src/terrain/fields.ts';

it('puts every piece of edge between two different fields', () => {
  let checked = 0,
    corners = 0; // where three fields meet, a piece can run into the middle of one
  for (const [x, z] of [
    [-4000, 8400],
    [2400, -600],
    [7000, 3000],
  ])
    for (const e of edges(x, z, 200)) {
      const long = Math.hypot(e.x1 - e.x0, e.z1 - e.z0),
        side = [-(e.z1 - e.z0) / long, (e.x1 - e.x0) / long],
        mx = (e.x0 + e.x1) / 2,
        mz = (e.z0 + e.z1) / 2;
      if (long < 3) continue; // slivers where a corner is cut
      expect(long).toBeLessThan(15);
      const a = owner(mx + side[0] * 4, mz + side[1] * 4),
        b = owner(mx - side[0] * 4, mz - side[1] * 4);
      if (a === b) corners++;
      checked++;
    }
  expect(checked).toBeGreaterThan(60);
  expect(corners / checked).toBeLessThan(0.05);
});

it('joins up from one square to the next', () => {
  // every end on the shared side has a partner in the next square
  const on = (list: ReturnType<typeof edges>) =>
    list
      .flatMap((e) => [
        [e.x0, e.z0],
        [e.x1, e.z1],
      ])
      .filter(([x]) => Math.abs(x - 200) < 1e-6)
      .map(([, z]) => z.toFixed(3))
      .sort();
  let ends = 0;
  for (let j = 0; j < 8; j++) {
    const left = on(edges(0, j * 200, 200)),
      right = on(edges(200, j * 200, 200));
    expect(left).toEqual(right);
    ends += left.length;
  }
  expect(ends).toBeGreaterThan(3);
});

it('repeats without a break', () => {
  // the pattern is turned, so a step of one whole repeat has to be worked out along both axes
  const a = 0.0056,
    b = 0.0021,
    s = FIELDS / (a * a + b * b);
  for (let i = 0; i < 200; i++) {
    const x = i * 37.3,
      z = i * -21.9;
    expect(owner(x + a * s, z + b * s)).toBe(owner(x, z));
  }
});
