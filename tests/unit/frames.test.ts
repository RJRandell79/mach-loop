import { expect, it } from 'vitest';
import { FlightFrames, RecentFrames } from '../../src/core/frames.ts';

it('reads the frame rate from the latest frames only', () => {
  const f = new RecentFrames(60);
  for (let i = 0; i < 60; i++) f.push(100);
  for (let i = 0; i < 60; i++) f.push(20);
  expect(f.read().fps).toBeCloseTo(50, 3);
  expect(f.read().typical).toBeCloseTo(20, 3);
});

it('finds the slowest frames in a whole flight', () => {
  const f = new FlightFrames();
  for (let i = 0; i < 9000; i++) f.push(i % 10 ? 16.7 : 40, 1.6);
  const r = f.read()!;
  expect(r.typical).toBeCloseTo(16.7, 0);
  expect(r.slow).toBeCloseTo(40, 0);
  expect(r.late).toBeCloseTo(0.1, 3);
});

it('measures time at the wanted scale, not frames', () => {
  const f = new FlightFrames(1.28);
  for (let i = 0; i < 100; i++) f.push(10, 1.6);
  for (let i = 0; i < 100; i++) f.push(30, 1.024);
  const r = f.read()!;
  expect(r.sharp).toBeCloseTo(0.25, 5);
  expect(r.least).toBe(1.024);
  expect(r.changes).toBe(1);
  expect(f.read()!.seconds).toBeCloseTo(4, 5);
});

it('has nothing to say before the first frame', () => {
  expect(new FlightFrames().read()).toBe(null);
  expect(new RecentFrames().read().fps).toBe(0);
});

it('notes when the quality changed, and how it was going just before', () => {
  const f = new FlightFrames();
  for (let i = 0; i < 3000; i++) f.push(20, 1.6, '1.60×', i === 2990 ? 9 : 2);
  for (let i = 0; i < 2000; i++) f.push(10, 1.28, '1.28×', 2);
  expect(f.moves).toHaveLength(1);
  expect(f.moves[0]).toMatchObject({ from: '1.60×', to: '1.28×', work: 9 });
  expect(f.moves[0].at).toBeCloseTo(60, 1);
  expect(f.moves[0].fps).toBeCloseTo(50, 3);
  const { minutes } = f.read()!;
  expect(minutes).toHaveLength(1); // the second minute is too short to count
  expect(minutes[0]).toBeCloseTo(50, 0);
});
