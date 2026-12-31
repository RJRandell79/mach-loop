import { expect, it } from 'vitest';
import { compareRuns, type Flown } from '../../src/scoring/stretches.ts';

const PAY = { sweep: 3000, second: 60 };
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
  expect(c.stretches[0]).toMatchObject({ from: 0, to: 1, points: 90, seconds: -2.2 });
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
  expect(c.stretches[14].seconds).toBeCloseTo((2 * (162 - 211)) / 22, 1);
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

it('calls a stretch level when nothing that would be shown has changed', () => {
  const was = b();
  was.times = was.times.map((t, i) => t! + (i % 2 ? 0.02 : -0.02));
  const c = compareRuns(b(), was, PAY);
  expect(c.stretches.every((s) => s.points === 0 && s.seconds === 0 && s.worth === 0)).toBe(true);
});

it('ranks a second as the points it would earn under the target time', () => {
  const was = b();
  was.times = was.times.map((t, i) => t! - (i >= 5 ? 1.5 : 0));
  expect(compareRuns(b(), was, PAY).stretches[5]).toMatchObject({ points: 0, seconds: 1.5, worth: -90 });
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
    expect(sum(c) + c.loop.points + c.finish!).toBe(now.score - was.score);
    expect(c.total).toBe(now.score - was.score);
  }
});
