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
import { onAir, setCall, tidy } from '../../src/career/callsign.js';
import { board, openBoard } from '../../src/scoring/leaderboard.js';
import { rankOf } from '../../src/scoring/ranks.js';
import { beginRun, resetRun, run } from '../../src/scoring/run.js';

// A made-up run in a made-up place: scoring must work without the canyon
const gates = [0, 1].map((index) => ({ index, z: index * 100, name: 'Pylon', label: 'pylon', deck: 40 }));
const mission = {
  id: 'test',
  name: 'Test',
  flight: 'guided',
  world: { gates },
  rules: {
    started: () => true,
    low: [20, 10],
    rock: 15,
    isTight: (p) => p.above < 9 || p.side < 7,
    laps: 2,
    bridges: 4,
    set: 2,
    minimum: 3,
    par: 60,
    isFinish: (g, lap) => lap >= 1 && g.index === 1,
  },
  pay: {
    low: 15,
    deck: 35,
    rock: 60,
    turn: 50,
    hard: 90,
    bridge: 250,
    tight: 150,
    sweep: 1000,
    clean: 1000,
    par: 2500,
    second: 50,
  },
  ranks: [
    [0, 'Low'],
    [5000, 'Middle'],
    [9000, 'High'],
  ],
  radio: {},
  words: {
    passed: (g) => g.name,
    missed: (g) => g.name,
    tight: (g) => g.name,
    sweep: 'All',
    rows: { gates: () => 'Gates', tight: 'Tight', sweeps: () => 'Sweeps' },
  },
};
const pass = (gate, how = {}) => emit('gate', { gate, under: true, out: false, above: 20, side: 20, ...how });
let result;
on('run:finish', (r) => (result = r));
beforeEach(() => {
  localStorage.clear();
  setMission(mission);
  openBoard();
  setCall('HAVOC');
  resetRun();
  beginRun();
  Object.assign(state, { speed: 1, ix: 0, iy: 0 });
  result = null;
});

it('pays for a gate, and more for a tight one', () => {
  pass(gates[0]);
  expect(run.score).toBe(250);
  pass(gates[0], { above: 5 });
  expect(run.score).toBe(250 + 400);
});
it('pays the square root of speed', () => {
  state.speed = 4;
  pass(gates[0]);
  expect(run.score).toBe(500);
});
it('pays nothing over the top or blacked out', () => {
  pass(gates[0], { under: false });
  pass(gates[0], { out: true });
  expect(run.score).toBe(0);
});
it('finishes a clean run with every bonus', () => {
  run.t = 50.5;
  pass(gates[0]);
  pass(gates[1]);
  emit('lap');
  pass(gates[0]);
  pass(gates[1]);
  expect(result.total).toBe(4 * 250 + 2 * 1000 + 1000 + 2500 + 9 * 50);
  expect(result).toMatchObject({ place: 1, record: true, rank: rankOf(result.total) });
  expect(run.on).toBe(false);
});
it('says at each gate whether it was paid for', () => {
  const paid = [];
  on('run:split', (_, ok) => paid.push(ok));
  pass(gates[0]);
  pass(gates[0], { under: false });
  pass(gates[0], { out: true });
  expect(paid).toEqual([true, false, false]);
});
it('holds back the bonuses if too few gates were flown under', () => {
  pass(gates[0]);
  emit('lap');
  pass(gates[1]);
  expect(result.total).toBe(2 * 250 + 1000); // the gates and one clean sweep, but no clean flying or time bonus
});
it('keeps ten scores, best first, for each run separately', () => {
  for (let i = 1; i <= 12; i++) {
    resetRun();
    beginRun();
    run.score = i * 100;
    run.lap = 1;
    pass(gates[1], { under: false });
  }
  expect(board.map((r) => r.s)).toEqual([1200, 1100, 1000, 900, 800, 700, 600, 500, 400, 300]);
  openBoard();
  expect(board).toHaveLength(10);
  setMission({ ...mission, id: 'other' });
  openBoard();
  expect(board).toHaveLength(0);
});
it('ignores damaged saved scores', () => {
  localStorage.setItem('mach-loop/test/board', '{nope');
  openBoard();
  expect(board).toEqual([]);
});
it('reads the single-file version’s scores', () => {
  localStorage.setItem('canyon-board', JSON.stringify([{ c: 'HAVOC', s: 21571, t: 134 }]));
  setMission({ ...mission, id: 'canyon' });
  openBoard();
  expect(board).toEqual([{ c: 'HAVOC', s: 21571, t: 134 }]);
});
it('ends a run at a crash without keeping the score', () => {
  pass(gates[0]);
  let crashed = null;
  on('run:crash', (r) => (crashed = r));
  emit('crash');
  expect(crashed.total).toBe(250);
  expect(run.on).toBe(false);
  expect(board).toHaveLength(0);
});
it('ranks at the exact threshold', () => {
  expect([0, 4999, 5000, 9000].map(rankOf)).toEqual([0, 0, 1, 2]);
});
it('tidies callsigns', () => {
  expect(tidy('Zoë 7!')).toBe('ZOE');
  expect(tidy('abcdefghijk')).toBe('ABCDEFGH');
  expect(onAir('HAVOC')).toBe('Hotel Alpha Victor');
});
