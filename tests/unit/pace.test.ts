import { expect, it } from 'vitest';
import { Pace } from '../../src/core/pace.ts';

/** Go through a number of screen refreshes, and say which were drawn and for how long each counted. */
function screen(hz = 60) {
  const pace = new Pace(0);
  let now = 0;
  const run = (seconds: number, still: boolean, turning = false) => {
    const drawn: { rt: number; even: boolean }[] = [];
    for (let i = 0; i < Math.round(seconds * hz); i++) {
      now += 1000 / hz;
      const rt = pace.step(now, still, turning);
      if (rt) drawn.push({ rt, even: pace.even });
    }
    return drawn;
  };
  return { pace, run, now: () => now };
}
it('draws every refresh while flying', () => {
  const { run } = screen(),
    drawn = run(2, false);
  expect(drawn).toHaveLength(120);
  expect(drawn.every((d) => Math.abs(d.rt - 1 / 60) < 1e-6)).toBe(true);
  expect(drawn.slice(1).every((d) => d.even)).toBe(true);
});
it('drops to about ten a second once paused, after the camera has settled', () => {
  for (const hz of [60, 120]) {
    const { run } = screen(hz);
    run(1, false);
    expect(run(0.9, true).length).toBeCloseTo(0.9 * hz, 0);
    run(0.3, true);
    const n = run(10, true).length;
    expect(n).toBeGreaterThanOrEqual(95);
    expect(n).toBeLessThanOrEqual(105);
  }
});
it('keeps up while the camera is turned, and until it settles', () => {
  const { run } = screen();
  run(1, false);
  run(5, true);
  expect(run(2, true, true)).toHaveLength(120);
  expect(run(0.9, true)).toHaveLength(54);
  run(0.3, true);
  expect(run(1, true).length).toBeLessThan(12);
});
it('draws on the next refresh when something changes', () => {
  const { pace, run, now } = screen();
  run(1, false);
  run(5, true);
  pace.wake(now());
  expect(run(1 / 60, true)).toHaveLength(1);
  expect(run(0.5, true)).toHaveLength(30);
});
it('doesn’t count the first frame after resuming as a long one', () => {
  for (let k = 0; k < 7; k++) {
    const { run } = screen();
    run(1, false);
    run(3 + k / 60, true);
    const [first, second] = run(1, false);
    expect(first.rt).toBeCloseTo(1 / 60, 6);
    expect(second).toEqual({ rt: expect.closeTo(1 / 60, 6), even: true });
  }
});
it('leaves the gaps between slow frames out of the count', () => {
  const { run } = screen();
  run(1, false);
  run(2, true);
  expect(run(2, true).every((d) => !d.even)).toBe(true);
});
it('forgets time spent in the background, and never counts more than a quarter of a second', () => {
  const pace = new Pace(0);
  pace.step(16, false, false);
  pace.skip(60000);
  expect(pace.step(60016, false, false)).toBeCloseTo(0.016, 6);
  expect(pace.step(70000, false, false)).toBe(0.25);
  expect(pace.step(70000, false, false)).toBe(0);
});
it('keeps the real length of a long frame for the read-out, though the game only moves on a little', () => {
  const pace = new Pace(0);
  pace.step(16, false, false);
  expect(pace.step(2016, false, false)).toBe(0.25);
  expect(pace.took).toBeCloseTo(2, 9);
  pace.skip(60000); // but not time spent in the background
  pace.step(60020, false, false);
  expect(pace.took).toBeCloseTo(0.02, 9);
});
