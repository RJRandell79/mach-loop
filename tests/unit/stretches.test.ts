import { expect, it } from 'vitest';
import { compareRuns, type Flown } from '../../src/scoring/stretches.ts';

const PAY = { sweep: 3000, clean: 1500, par: 3000, second: 60, target: 210 };
/* Two simulated runs round the Mach Loop, 3:31 and 2:42 long */
const A =
    '681,1183,1684,2183,2666,3154,3624,4088,4526,5757,6239,7089,7627,8097,8376,8836,9301,9515,10050,10472,10960,14345',
  B =
    '771,1344,1916,2487,3039,3595,4133,4663,5167,6333,7121,7677,8235,8771,9089,9662,10210,10489,11259,11761,12267,15651';
const flown = (score: number, splits: string, seconds: number, more: Partial<Flown> = {}): Flown => {
  const s = splits.split(',').map(Number);
  return { score, splits: s, times: s.map((_, i) => ((i + 1) / s.length) * seconds), missed: [], ...more };
};
const a = () => flown(15845, A, 211),
  b = () => flown(22971, B, 162);
const sum = (c: ReturnType<typeof compareRuns>) => c.stretches.reduce((n, s) => n + s.points, 0);

it('keeps the stretches apart from the bonuses, to the point', () => {
  const c = compareRuns(b(), a(), PAY);
  expect(c.stretches).toHaveLength(22);
  expect(sum(c)).toBe(1306);
  expect(c.finish).toBe(5820);
  expect(c.loop.points).toBe(0);
  expect(c.total).toBe(7126);
  expect(c.stretches[0]).toMatchObject({ from: 0, to: 1, points: 90 });
  expect(c.stretches[0].seconds).toBeCloseTo((162 - 211) / 22, 9);
  expect(c.points).toBe(1306);
  expect(c.seconds).toBe(162 - 211);
  expect(c.stretches[11]).toMatchObject({ from: 11, to: 12, points: -294 });
});

it('gives the full loop its own line, naming the marker that was missed', () => {
  // the same run, but wide of marker 9: 400 points less from there on, and no 3,000 at the end
  const less = b().splits.map((v, i) => v - (i >= 8 ? 400 : 0) - (i === 21 ? 3000 : 0)),
    now = { ...b(), splits: less, score: 22971 - 3400, missed: [9] },
    c = compareRuns(now, b(), PAY);
  expect(c.loop).toEqual({ points: -3000, missed: [9] });
  expect(c.stretches.filter((s) => s.points)).toMatchObject([{ from: 8, to: 9, points: -400 }]);
  expect(c.stretches[21].points).toBe(0);
  expect(c.total).toBe(-3400);
  // and the other way round
  expect(compareRuns(b(), now, PAY).loop).toEqual({ points: 3000, missed: [9] });
});

it('works out whether an older run flew the full loop, when it doesn’t say', () => {
  const old = { ...a(), missed: undefined },
    short = { ...old, splits: a().splits.map((v, i) => v - (i === 21 ? 3000 : 0)), score: 12845 };
  expect(compareRuns(b(), old, PAY).loop.points).toBe(0);
  expect(compareRuns(b(), short, PAY).loop).toEqual({ points: 3000, missed: [] });
});

it('joins a stretch to the next when a marker’s line was never crossed', () => {
  const was = a();
  was.times[14] = null;
  const c = compareRuns(b(), was, PAY);
  expect(c.stretches).toHaveLength(21);
  expect(c.stretches[14]).toMatchObject({ from: 14, to: 16, points: 9662 - 8771 - (8836 - 8097) });
  expect(c.stretches[14].seconds).toBeCloseTo((2 * (162 - 211)) / 22, 9);
  expect(sum(c)).toBe(1306);
});

it('compares a crash up to the last marker passed, with no bonuses', () => {
  const now = {
      ...b(),
      score: 5400,
      splits: b().splits.slice(0, 9),
      times: b().times.slice(0, 9),
      ended: 'crash' as const,
    },
    c = compareRuns(now, a(), PAY);
  expect(c.stretches).toHaveLength(9);
  expect(sum(c)).toBe(5167 - 4526);
  expect(c.total).toBe(5167 - 4526);
  expect(c.finish).toBe(null);
  expect(c.loop.points).toBe(0);
  // the other run cut that last corner, so there are points but no time to give
  const was = a();
  was.times[8] = null;
  expect(compareRuns(now, was, PAY).stretches[8]).toMatchObject({ from: 8, to: 9, seconds: null });
});

it('never lets rounding build up', () => {
  // too little to show on any one stretch, but not over the whole loop
  for (const each of [0.04, 0.06]) {
    const now = b();
    now.times = now.times.map((t, i) => t! + each * (i + 1));
    now.splits = now.splits.map((v, i) => v + 0.3 * (i + 1));
    const c = compareRuns(now, b(), PAY);
    expect(c.seconds).toBeCloseTo(22 * each, 9);
    c.stretches.forEach((s) => {
      expect(s.seconds).toBeCloseTo(each, 9);
      expect(s.points).toBeCloseTo(0.3, 9);
    });
  }
});
it('takes the overall time from the last marker both runs were timed at, or says nothing', () => {
  const half = (n: number, r = b()) => ({
      ...r,
      splits: r.splits.slice(0, n),
      times: r.times.slice(0, n),
      ended: 'crash' as const,
    }),
    was = a();
  expect(compareRuns(half(9), was, PAY).seconds).toBeCloseTo((9 * (162 - 211)) / 22, 9);
  was.times[8] = null;
  expect(compareRuns(half(9), was, PAY).seconds).toBe(null);
});

/** Run B with some points and seconds lost on the way to certain markers. */
const lapse = (lost: Record<number, [points: number, seconds: number]>, seconds = 162, more: Partial<Flown> = {}) => {
  const r = flown(22971, B, seconds);
  let p = 0,
    t = 0;
  r.splits = r.splits.map((v, i) => v - (p += lost[i + 1]?.[0] ?? 0));
  r.times = r.times.map((v, i) => v! + (t += lost[i + 1]?.[1] ?? 0));
  const end = r.times[21]!,
    loop = more.missed?.length ? 3000 : 0,
    clean = more.blackouts?.length ? 0 : 1500;
  r.splits[21] -= loop;
  r.score = r.splits[21] + clean + (end <= 210 ? 3000 + 60 * Math.floor(210 - end) : 0);
  return { ...r, ...more };
};
const worst = (now: Flown, was: Flown) =>
  [...compareRuns(now, was, PAY).stretches].sort((x, y) => x.worth - y.worth || y.seconds! - x.seconds!)[0];

it('counts a second as what it earns under the target time', () => {
  expect(worst(lapse({ 6: [0, 1.5], 9: [80, 0] }), lapse({}))).toMatchObject({ to: 6, worth: expect.closeTo(-90, 6) });
  expect(worst(lapse({ 6: [0, 1.5], 9: [100, 0] }), lapse({}))).toMatchObject({
    to: 9,
    worth: expect.closeTo(-100, 6),
  });
});
it('counts a second as nothing when neither run got under the target', () => {
  const s = worst(lapse({ 4: [0, 3], 9: [150, 0] }, 264), lapse({}, 264));
  expect(s).toMatchObject({ to: 9, worth: expect.closeTo(-150, 6) });
});
it('charges the lost time bonus to the seconds that lost it', () => {
  // 3:29 became 3:31, and 3,060 points went with it
  const c = compareRuns(lapse({ 4: [0, 2], 9: [500, 0] }, 209), lapse({}, 209), PAY);
  expect(c.finish).toBe(-3060);
  expect(c.stretches[3].worth).toBeCloseTo(-3060, 0);
  expect(worst(lapse({ 4: [0, 2], 9: [500, 0] }, 209), lapse({}, 209)).to).toBe(4);
});
it('charges the full loop to the marker that lost it', () => {
  const now = lapse({ 5: [400, 0], 9: [600, 0] }, 162, { missed: [5] }),
    s = worst(now, lapse({}));
  expect(s).toMatchObject({ to: 5, points: -400, loop: -3000, worth: -3400 });
  // two misses share it, and it isn't charged at all when the best run went without it too
  expect(compareRuns({ ...now, missed: [5, 7] }, lapse({}), PAY).stretches[6].loop).toBe(-1500);
  expect(worst(now, lapse({}, 162, { missed: [2] }))).toMatchObject({ to: 9, worth: -600 });
});
it('charges the bonus for no blackouts to where the blackout was', () => {
  const now = lapse({ 5: [90, 0], 9: [600, 0] }, 162, { blackouts: [5] });
  expect(worst(now, lapse({}))).toMatchObject({ to: 5, clean: -1500, worth: -1590 });
  // the best run had one as well, so nothing was lost by this one
  expect(worst(now, lapse({}, 162, { blackouts: [3] }))).toMatchObject({ to: 9, clean: 0 });
});
it('leaves the bonuses out of it after a crash', () => {
  const r = lapse({ 5: [400, 0] }, 162, { missed: [5], blackouts: [5] }),
    now = { ...r, splits: r.splits.slice(0, 9), times: r.times.slice(0, 9), ended: 'crash' as const };
  expect(worst(now, lapse({}))).toMatchObject({ to: 5, loop: 0, clean: 0, worth: -400 });
});

it('always adds up to the difference in the scores shown', () => {
  let q = 7;
  const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647;
  /* Any run at all: fractions of a point, markers missed or cut, blackouts, over the target time, saved before "missed" was */
  const any = (): Flown => {
    const missed = rnd() < 0.5 ? [] : [1 + Math.floor(rnd() * 22)],
      splits: number[] = [],
      times: (number | null)[] = [];
    let score = 0,
      t = 0;
    for (let i = 1; i <= 22; i++) {
      score += rnd() * 700 + (i === 22 && !missed.length ? 3000 : 0);
      t += 6 + rnd() * 9;
      splits.push(score);
      times.push(i < 22 && rnd() < 0.1 ? null : t);
    }
    score += (rnd() < 0.5 ? 1500 : 0) + (t < 210 ? 3000 + 60 * Math.floor(210 - t) : 0);
    return { score: Math.round(score), splits, times, missed: rnd() < 0.3 ? undefined : missed };
  };
  for (let i = 0; i < 2000; i++) {
    const now = any(),
      was = any(),
      c = compareRuns(now, was, PAY);
    expect(c.points + c.loop.points + c.finish!).toBe(now.score - was.score);
    expect(Math.abs(sum(c) - c.points)).toBeLessThanOrEqual(1);
    expect(c.seconds).toBe(now.times[21]! - was.times[21]!);
    expect(c.stretches.every((s) => Number.isFinite(s.worth))).toBe(true);
    expect(c.total).toBe(now.score - was.score);
  }
});
