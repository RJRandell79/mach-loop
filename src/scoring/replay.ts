import { call } from '../career/callsign.js';
import { emit, on } from '../core/events.ts';
import { mission, world } from '../core/mission.ts';
import { state } from '../core/state.js';
import { load, remove, save } from '../core/storage.ts';
import { handPos } from '../flight/pilot.js';
import { run } from './run.js';
import { compareRuns, type Comparison, type Pay } from './stretches.ts';

/*
 * Your best run, kept so that you can race it. The jet's position is noted six times a second from the start line to
 * the finish, along with the score at every marker. A run round the Mach Loop packs into about 12 KB.
 */
const STEP = 1 / 6,
  VERSION = 1;

export interface Replay {
  score: number;
  /** x, y, z and bank, four numbers for each step. z carries on through a world that repeats. */
  path: Float32Array;
  /** The score at each marker, in the order they're passed. */
  splits: number[];
  /** Which markers earned nothing, counting from 1. Only kept where results are compared by stretch, and missing from older runs. */
  missed?: number[];
}

export let bestRun: Replay | null = null;
/** Whether to show it. */
export let raceBest = load('ghost') !== 'off';
export function setRaceBest(on: boolean): void {
  raceBest = on;
  save('ghost', on ? 'on' : 'off');
}

let path: number[] = [],
  splits: number[] = [],
  times: number[] = [],
  missed: number[] = [],
  blackouts: number[] = [],
  outs = 0,
  /** The best run as it was at the start. Beating it replaces it before the results are shown. */
  against: Replay | null = null,
  before: number[] | null = null,
  beforeT = 0;

const here = () => [handPos.x, handPos.y, handPos.z + run.lap * (world.guide?.loop ?? 0), state.roll];

/** Call after each step of the run. Positions are worked out for exact times, so the replay is smooth. */
export function record(): void {
  if (!run.on) return;
  const now = here(),
    t = run.t;
  before ??= now;
  for (let next = (path.length / 4) * STEP; next <= t; next += STEP) {
    const u = t > beforeT ? Math.min(1, Math.max(0, (next - beforeT) / (t - beforeT))) : 1;
    for (let k = 0; k < 4; k++) path.push(before[k] + (now[k] - before[k]) * u);
  }
  before = now;
  beforeT = t;
}

on('run:start', () => {
  path = [];
  splits = [];
  times = [];
  missed = [];
  blackouts = [];
  outs = 0;
  against = bestRun;
  before = null;
  beforeT = 0;
});
// At each marker, say how this run compares with the best one
on('run:split', (score: number, paid = true) => {
  splits.push(score);
  times.push(run.t);
  if (!paid) missed.push(splits.length);
  if (run.outs > outs) blackouts.push(splits.length);
  outs = run.outs;
  const was = bestRun?.splits[splits.length - 1];
  if (was !== undefined && raceBest) emit('compare', Math.round(score - was));
});
on('run:finish', ({ total }: { total: number }) => {
  if (!call || total <= (bestRun?.score ?? 0)) return;
  bestRun = { score: total, path: Float32Array.from(path), splits, ...(mission.stretches && { missed }) };
  save(name(), pack(bestRun));
});

/**
 * How the run just flown compares with the best one before it, stretch by stretch. Leave out the total for a run that ended in a crash.
 * Null if there's nothing to compare, or nowhere to compare it.
 */
export function comparison(total?: number): (Comparison & { against: number }) | null {
  const { stretches, pay, rules } = mission;
  if (!stretches || !against || !splits.length || against.splits.length !== stretches.names.length - 1) return null;
  const now = {
    score: total ?? 0,
    splits,
    // Markers that were cut past are all counted at the moment the next one is reached
    times: times.map((t, i) => (t === times[i + 1] ? null : t)),
    missed,
    blackouts,
    ...(total === undefined && { ended: 'crash' as const }),
  };
  return {
    against: against.score,
    ...compareRuns(
      now,
      { ...against, times: stretches.crossings(against.path, STEP) },
      {
        ...(pay as Omit<Pay, 'target'>),
        target: rules.par,
      },
    ),
  };
}

/** The run that comparison() goes by, and how many markers the latest attempt passed. */
export const attempt = () => ({ against, passed: splits.length });

const name = (c = call) => `${mission.id}/ghost/${c}`;
export const hasReplay = (c: string): boolean => (c === call ? !!bestRun : load(name(c)) !== null);
export function openReplay(): void {
  bestRun = call ? unpack(load(name())) : null;
}
on('mission', openReplay);
on('callsign', (changed: boolean) => changed && openReplay());
on('board:clear', (callsigns: string[]) => {
  for (const c of callsigns) remove(name(c));
  bestRun = null;
});

/** Where the best run was at this moment, in this lap's coordinates. Returns false once it has finished. */
export function whereWas(
  t: number,
  out: { x: number; y: number; z: number; h: number; climb: number; roll: number },
): boolean {
  if (!bestRun) return false;
  const p = bestRun.path,
    last = p.length / 4 - 1,
    u = t / STEP;
  if (u >= last || last < 3) return false;
  const i = Math.floor(u),
    f = u - i,
    a = Math.max(0, i - 1) * 4,
    b = i * 4,
    c = (i + 1) * 4,
    d = Math.min(last, i + 2) * 4,
    curve = (k: number) =>
      0.5 *
      (2 * p[b + k] +
        (p[c + k] - p[a + k]) * f +
        (2 * p[a + k] - 5 * p[b + k] + 4 * p[c + k] - p[d + k]) * f * f +
        (3 * p[b + k] - p[a + k] - 3 * p[c + k] + p[d + k]) * f * f * f),
    speed = (k: number) =>
      0.5 *
      (p[c + k] -
        p[a + k] +
        2 * (2 * p[a + k] - 5 * p[b + k] + 4 * p[c + k] - p[d + k]) * f +
        3 * (3 * p[b + k] - p[a + k] - 3 * p[c + k] + p[d + k]) * f * f),
    dx = speed(0),
    dy = speed(1),
    dz = speed(2);
  out.x = curve(0);
  out.y = curve(1);
  out.z = curve(2) - run.lap * (world.guide?.loop ?? 0);
  out.roll = p[b + 3] + (p[c + 3] - p[b + 3]) * f;
  out.h = Math.atan2(dx, dz);
  out.climb = Math.atan2(dy, Math.hypot(dx, dz));
  return true;
}

/* Packed as whole centimetres from one step to the next, which fit in two bytes each */
export function pack(r: Replay): string {
  const n = r.path.length,
    ints = new Int16Array(n),
    at = [0, 0, 0, 0],
    first = [r.path[0], r.path[1], r.path[2]].map((v) => Math.round(v * 100));
  at[0] = first[0];
  at[1] = first[1];
  at[2] = first[2];
  for (let i = 0; i < n; i++) {
    const k = i % 4;
    if (k === 3) ints[i] = Math.round(r.path[i] * 10000);
    else {
      const v = Math.round(r.path[i] * 100);
      ints[i] = v - at[k];
      at[k] = v;
    }
  }
  const bytes = new Uint8Array(ints.buffer);
  let text = '';
  for (let i = 0; i < bytes.length; i += 4096) text += String.fromCharCode(...bytes.subarray(i, i + 4096));
  return JSON.stringify({
    v: VERSION,
    score: r.score,
    first,
    splits: r.splits.map(Math.round),
    ...(r.missed && { missed: r.missed }),
    path: btoa(text),
  });
}
export function unpack(text: string | null): Replay | null {
  try {
    const o = JSON.parse(text || 'null');
    if (!o || o.v !== VERSION || !(o.score > 0) || !Array.isArray(o.splits)) return null;
    const bytes = Uint8Array.from(atob(o.path), (c) => c.charCodeAt(0)),
      ints = new Int16Array(bytes.buffer),
      path = new Float32Array(ints.length),
      at = [...o.first, 0];
    if (ints.length < 16 || ints.length % 4) return null;
    for (let i = 0; i < ints.length; i++) {
      const k = i % 4;
      if (k === 3) path[i] = ints[i] / 10000;
      else path[i] = (at[k] += ints[i]) / 100;
    }
    if (!path.every(Number.isFinite)) return null;
    return { score: o.score, splits: o.splits, path, ...(Array.isArray(o.missed) && { missed: o.missed }) };
  } catch {
    return null;
  }
}
