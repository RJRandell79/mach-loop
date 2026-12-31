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
  const f = new FlightFrames(),
    did = (script: number) => ({ script, building: 0, shaders: 0 });
  for (let i = 0; i < 3000; i++) f.push(20, 1.6, '1.60×', did(i === 2990 ? 9 : 2));
  for (let i = 0; i < 2000; i++) f.push(10, 1.28, '1.28×', did(2));
  expect(f.moves).toHaveLength(1);
  expect(f.moves[0]).toMatchObject({ from: '1.60×', to: '1.28×', work: 9 });
  expect(f.moves[0].at).toBeCloseTo(60, 1);
  expect(f.moves[0].fps).toBeCloseTo(50, 3);
  const { minutes } = f.read()!;
  expect(minutes).toHaveLength(1); // the second minute is too short to count
  expect(minutes[0]).toBeCloseTo(50, 0);
});

it('finds the rare long frames that an average hides', () => {
  const f = new FlightFrames();
  for (let i = 0; i < 10000; i++) f.push(i === 4000 ? 120 : i % 2000 === 7 ? 60 : i % 200 === 5 ? 34 : 16.7, 1.28);
  const r = f.read()!;
  expect(r.fps).toBeGreaterThan(59);
  expect(r.slow).toBeLessThan(17);
  expect(r.worst[0]).toBeLessThan(17);
  expect(r.worst[1]).toBeCloseTo(34, 0);
  expect(r.worst[2]).toBe(120);
  expect(r.over).toEqual([56, 6, 1]);
});

it('never says that frames came in within more than the longest of them', () => {
  const f = new FlightFrames();
  for (let i = 0; i < 100; i++) f.push(16, 1.28, '', { script: 2, building: 2, shaders: 0 });
  const r = f.read()!;
  expect(r.building).toEqual([2, 2]);
  expect(r.worst).toEqual([16, 16, 16]);
  expect(r.slow).toBe(16);
});

it('has no ceiling: a freeze reads as long as it was', () => {
  const f = new FlightFrames();
  for (let i = 0; i < 1000; i++)
    f.push(i === 400 ? 2000 : i % 100 === 7 ? 700 + i / 10 : 16, 1.28, '', {
      script: 1,
      building: i === 400 ? 900 : 1,
      shaders: 0,
    });
  const r = f.read()!;
  expect(r.worst[2]).toBe(2000);
  expect(r.worst[1]).toBeCloseTo(790.7, 1);
  expect(r.building[1]).toBe(900);
  expect(r.over).toEqual([11, 11, 11]);
  expect(f.stutters[0].ms).toBe(2000);
  const half = new FlightFrames();
  for (let i = 0; i < 100; i++) half.push(i < 50 ? 900 : 16, 1.28);
  expect(half.read()!.slow).toBe(900);
});

it('says where the worst stutters were and what the script was doing, and counts neighbours as one', () => {
  const f = new FlightFrames(),
    asked: number[] = [];
  let second = 0;
  for (let i = 0; i < 6000; i++) {
    const s = i / 60,
      ms = { 600: 40, 610: 70, 615: 45, 1800: 50, 3000: 90, 4200: 30 }[i] ?? 1000 / 60;
    second = Math.floor(s);
    f.push(ms, 1.28, '', { script: ms / 10, building: ms / 20, shaders: i === 3000 ? 2 : 0 }, () => {
      asked.push(i);
      return `${second} s in`;
    });
  }
  expect(f.stutters.map((s) => [s.ms, s.where])).toEqual([
    [90, '50 s in'],
    [70, '10 s in'],
    [50, '30 s in'],
  ]);
  expect(f.stutters[0]).toMatchObject({ script: 9, building: 4.5, shaders: 2 });
  expect(asked).toEqual([600, 610, 615, 1800, 3000, 4200]);
  expect(f.read()!.building[1]).toBe(4.5);
  expect(f.read()!.shaders).toBe(2);
});
