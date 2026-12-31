import { expect, it, vi } from 'vitest';
vi.hoisted(() => {
  Object.assign(globalThis, {
    matchMedia: () => ({ matches: false }),
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  });
});
import { emit, on } from '../../src/core/events.ts';
import { crossings, followCourse, markers, resetCourse } from '../../src/missions/mach-loop/course.ts';
import { run } from '../../src/scoring/run.js';

const STEP = 1 / 6;
type Point = [number, number, number];
/** A flight straight from one point to the next at a steady speed, noted the way a best run is. */
function fly(points: Point[], speed: number) {
  const path: number[] = [];
  let left = 0;
  points.slice(1).forEach((b, i) => {
    const a = points[i],
      long = Math.hypot(b[0] - a[0], b[2] - a[2]);
    for (; left < long; left += speed * STEP)
      path.push(a[0] + ((b[0] - a[0]) * left) / long, 100, a[2] + ((b[2] - a[2]) * left) / long, 0);
    left -= long;
  });
  return Float32Array.from(path);
}
const along = markers.map((m): Point => [m.x, 100, m.z]);

/** What the game itself says, following the same flight frame by frame. */
const seen: { place: number; under: boolean; t: number }[] = [];
let t = 0;
on('gate', ({ gate, under }) => seen.push({ place: gate.place, under, t }));
followCourse({ groundAt: () => 0 } as never);
function follow(path: Float32Array) {
  seen.length = 0;
  resetCourse();
  Object.assign(run, { ready: true, on: false });
  const at = (k: number) => ({ x: path[k * 4], y: path[k * 4 + 1], z: path[k * 4 + 2] });
  for (let k = 0; k < path.length / 4 - 1; k++) {
    t = k * STEP;
    emit('moved', at(k), at(k + 1));
  }
}

it('finds when a recorded run reached each marker', () => {
  const path = fly(along, 250),
    found = crossings(path, STEP);
  expect(found).toHaveLength(22);
  let far = 0;
  for (let i = 1; i < markers.length; i++) {
    far += Math.hypot(markers[i].x - markers[i - 1].x, markers[i].z - markers[i - 1].z);
    expect(Math.abs(found[i - 1]! - far / 250)).toBeLessThan(0.02);
  }
});
it('agrees with the game about which markers were passed, corners cut included', () => {
  // straight from marker 12 to marker 16, over the top of the hills
  const path = fly([...along.slice(0, 13), ...along.slice(16)], 250),
    found = crossings(path, STEP);
  follow(path);
  const cut = seen.filter((s, i) => seen[i + 1]?.t === s.t).map((s) => s.place);
  expect(cut.length).toBeGreaterThan(0);
  found.slice(0, 21).forEach((v, i) => {
    if (cut.includes(i + 1)) expect(v).toBe(null);
    else expect(Math.abs(v! - seen.find((s) => s.place === i + 1)!.t)).toBeLessThan(STEP);
  });
});
it('carries on from the last note to the finish, which comes up to a sixth of a second later', () => {
  const path = fly(along, 250),
    short = path.slice(0, -4),
    whole = crossings(fly([...along, [along[22][0] + 1, 100, along[22][2]]], 250), STEP)[21]!;
  expect(Math.abs(crossings(path, STEP)[21]! - whole)).toBeLessThan(0.03);
  // but never further than one step
  expect(crossings(short, STEP)[21]!).toBeLessThanOrEqual((short.length / 4) * STEP + 1e-6);
});
