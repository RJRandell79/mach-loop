import { expect, it, vi } from 'vitest';
vi.hoisted(() => {
  Object.assign(globalThis, {
    matchMedia: () => ({ matches: false }),
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  });
});
import { crossings } from '../../src/missions/mach-loop/course.ts';
import { unpack } from '../../src/scoring/replay.ts';
import { compareRuns, type Flown } from '../../src/scoring/stretches.ts';
/* Two simulated runs, saved by the version before results were compared by stretch (08cdd8a), and when they really reached each marker */
import a from './runs/run-a.json';
import b from './runs/run-b.json';

const flown = ({ run, times }: typeof a, known: boolean): Flown => {
  const r = unpack(JSON.stringify(run))!;
  return { ...r, times: known ? times : crossings(r.path, 1 / 6) };
};
it('loads a run saved before Sprint 9, and works out when it reached every marker', () => {
  for (const r of [a, b]) {
    const found = flown(r, false);
    expect(found.missed).toBe(undefined);
    found.times.forEach((t, i) => expect(Math.abs(t! - r.times[i])).toBeLessThan(0.02));
  }
});
const pay = { sweep: 3000, clean: 1500, par: 3000, second: 60, target: 210 };
it('compares with it, whichever is the older', () => {
  const c = compareRuns(flown(b, true), flown(a, false), pay),
    back = compareRuns(flown(a, true), flown(b, false), pay);
  expect(c.stretches).toHaveLength(22);
  expect([c.loop.points, c.finish, c.total]).toEqual([0, 5820, b.run.score - a.run.score]);
  expect(c.seconds).toBeCloseTo(b.times[21] - a.times[21], 1);
  expect(back.total).toBe(-c.total);
  c.stretches.forEach((s, i) => {
    expect(back.stretches[i].points + s.points).toBe(0);
    expect(Math.abs(back.stretches[i].seconds! + s.seconds!)).toBeLessThan(0.05);
  });
});
it('calls a run level with itself', () => {
  const c = compareRuns(flown(a, true), flown(a, false), pay);
  expect(c.points).toBe(0);
  expect(Math.abs(c.seconds!)).toBeLessThan(0.02);
  expect(c.stretches.every((s) => Math.abs(s.worth) < 2.4)).toBe(true); // 0.02 s at each end
});
