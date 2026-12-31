import { beforeEach, expect, it, vi } from 'vitest';
vi.hoisted(() => {
  globalThis.matchMedia = () => ({ matches: false });
  const kept = new Map();
  globalThis.localStorage = {
    getItem: (k) => kept.get(k) ?? null,
    setItem: (k, v) => kept.set(k, String(v)),
    removeItem: (k) => kept.delete(k),
    clear: () => kept.clear(),
  };
});
import { emit, on } from '../../src/core/events.ts';
import { setMission } from '../../src/core/mission.ts';
import { state } from '../../src/core/state.js';
import { handPos } from '../../src/flight/pilot.js';
import { setCall } from '../../src/career/callsign.js';
import {
  bestRun,
  comparison,
  hasReplay,
  openReplay,
  pack,
  record,
  setRaceBest,
  unpack,
  whereWas,
} from '../../src/scoring/replay.ts';
import { run } from '../../src/scoring/run.js';

const LOOP = 1000;
// A curving flight at 200 m/s through a place that repeats every kilometre
const line = (t) => [40 * Math.sin(t / 3), 60 + 10 * Math.cos(t), 200 * t];
const compared = [];
on('compare', (points) => compared.push(points));
/** Fly for some seconds at a given frame rate, passing a marker every second, and finish with a score */
function fly(seconds, rate, total, perMarker = 100) {
  Object.assign(run, { on: true, t: 0, lap: 0, score: 0 });
  emit('run:start');
  for (let i = 0; i <= seconds * rate; i++) {
    run.t = i / rate;
    const [x, y, z] = line(run.t);
    run.lap = Math.floor(z / LOOP);
    handPos.set(x, y, z - run.lap * LOOP);
    state.roll = Math.sin(run.t);
    record();
    if (i && i % rate === 0) emit('run:split', (run.score += perMarker));
  }
  run.on = false;
  emit('run:finish', { total });
}
beforeEach(() => {
  localStorage.clear();
  setMission({ id: 'test', world: { guide: { loop: LOOP } } });
  setCall('HAVOC');
  openReplay();
  setRaceBest(true);
  compared.length = 0;
});

it('replays the flight to within half a metre, whatever the frame rate', () => {
  for (const [rate, total] of [
    [60, 1000],
    [23, 2000],
  ]) {
    fly(20, rate, total);
    for (let t = 0.5; t < 19; t += 0.37) {
      const at = {},
        [x, y, z] = line(t);
      run.lap = Math.floor(z / LOOP);
      expect(whereWas(t, at)).toBe(true);
      expect(Math.hypot(at.x - x, at.y - y, at.z + run.lap * LOOP - z)).toBeLessThan(0.5);
      expect(at.roll).toBeCloseTo(Math.sin(t), 1);
      expect(at.h).toBeCloseTo(Math.atan2((40 / 3) * Math.cos(t / 3), 200), 1);
    }
    expect(whereWas(21, {})).toBe(false);
  }
});
it('keeps the best run only, for each callsign', () => {
  fly(5, 60, 3000);
  fly(5, 60, 2000);
  expect(bestRun.score).toBe(3000);
  setCall('ROBX');
  expect(bestRun).toBe(null);
  expect(hasReplay('HAVOC')).toBe(true);
  expect(hasReplay('ROBX')).toBe(false);
  setCall('HAVOC');
  expect(bestRun.score).toBe(3000);
});
it('compares the score at each marker with the best run', () => {
  fly(3, 60, 1000, 100);
  expect(compared).toEqual([]);
  fly(3, 60, 900, 90);
  expect(compared).toEqual([-10, -20, -30]);
  setRaceBest(false);
  fly(3, 60, 900, 90);
  expect(compared.length).toBe(3);
});
it('survives being saved, and ignores anything damaged', () => {
  fly(10, 60, 1500);
  const text = pack(bestRun),
    back = unpack(text);
  expect(back.splits).toEqual(bestRun.splits);
  expect(Math.max(...back.path.map((v, i) => Math.abs(v - bestRun.path[i])))).toBeLessThan(0.02);
  for (const bad of [
    null,
    '',
    'x',
    '{}',
    '{"v":1,"score":5,"splits":[],"first":[0,0,0],"path":"!!"}',
    text.slice(0, -9),
  ])
    expect(unpack(bad)).toBe(null);
});
it('goes when the leaderboard is cleared', () => {
  fly(5, 60, 3000);
  emit('board:clear', ['HAVOC']);
  expect(bestRun).toBe(null);
  expect(localStorage.getItem('mach-loop/test/ghost/HAVOC')).toBe(null);
});

/* A place with markers to compare at. The jet reaches one a second, so the crossings are easy */
const marked = (at = (i) => i + 1) => ({
  id: 'marked',
  world: { guide: { loop: LOOP } },
  pay: { sweep: 3000, clean: 1500, par: 3000, second: 60 },
  rules: { par: 210 },
  stretches: { names: ['Start', 'a', 'b', 'c'], crossings: () => [0, 1, 2].map(at) },
});
it('compares with the best run as it was at the start, even once it has been beaten', () => {
  setMission(marked());
  openReplay();
  fly(3, 60, 1000, 100);
  expect(comparison(1000)).toBe(null); // nothing to compare the first run with
  fly(3, 60, 1500, 150);
  expect(bestRun.score).toBe(1500);
  const c = comparison(1500);
  expect(c.against).toBe(1000);
  expect(c.stretches.map((s) => s.points)).toEqual([50, 50, 50]);
  expect(c.seconds).toBeCloseTo(0, 9);
  expect(c.finish).toBe(350);
  expect(c.total).toBe(500);
});
it('compares with racing the ghost switched off', () => {
  setMission(marked());
  openReplay();
  setRaceBest(false);
  fly(3, 60, 1000, 100);
  fly(3, 60, 900, 90);
  expect(comparison(900).total).toBe(-100);
  expect(comparison().finish).toBe(null); // a crash has no final score
});
it('has nothing to say where there are no stretches, or the best run went another way round', () => {
  fly(3, 60, 1000, 100);
  fly(3, 60, 900, 90);
  expect(comparison(900)).toBe(null);
  setMission(marked());
  openReplay();
  fly(2, 60, 1000, 100); // two markers, where there are now three
  fly(3, 60, 900, 90);
  expect(comparison(900)).toBe(null);
});
it('remembers which markers were missed, and still reads runs that don’t say', () => {
  setMission(marked());
  openReplay();
  Object.assign(run, { on: true, t: 0, lap: 0, score: 0 });
  emit('run:start');
  for (const [i, paid] of [true, false, true].entries()) {
    for (let k = 0; k < 60; k++) {
      run.t += 1 / 60;
      record();
    }
    emit('run:split', (i + 1) * 100, paid);
  }
  run.on = false;
  emit('run:finish', { total: 300 });
  expect(bestRun.missed).toEqual([2]);
  const text = pack(bestRun),
    { missed, ...old } = JSON.parse(text);
  expect(old.v).toBe(1);
  expect(unpack(text).missed).toEqual([2]);
  expect(unpack(JSON.stringify(old)).missed).toBe(undefined);
  expect(unpack(JSON.stringify({ ...old, missed: 'x' })).missed).toBe(undefined);
});
it('knows on which stretch a blackout began', () => {
  setMission(marked());
  openReplay();
  fly(3, 60, 10500, 3000); // three times 3,000, and 1,500 for no blackouts
  Object.assign(run, { on: true, t: 0, lap: 0, score: 0, outs: 0 });
  emit('run:start');
  for (const outs of [0, 1, 1]) {
    run.t += 1;
    run.outs = outs;
    emit('run:split', (run.score += 3000), true);
  }
  run.on = false;
  run.outs = 0;
  expect(comparison(9000).stretches.map((s) => s.clean)).toEqual([0, -1500, 0]);
});
it('saves nothing new for a run without stretches', () => {
  fly(5, 60, 3000);
  expect(Object.keys(JSON.parse(pack(bestRun)))).toEqual(['v', 'score', 'first', 'splits', 'path']);
});
