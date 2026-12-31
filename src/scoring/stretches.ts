/*
 * Where one run beat another. A stretch runs from one marker to the next. Whole points throughout, as shown on screen,
 * so the stretches, the full loop and the finish bonuses always add up to the difference between the two scores.
 */
export interface Flown {
  /** The final score. */
  score: number;
  /** The running total at each marker after the start line. */
  splits: number[];
  /** Seconds from the start line to each of them, or null for one whose line was never crossed. */
  times: (number | null)[];
  /** Which markers earned nothing, counting from 1. Runs saved before Sprint 9 don't say. */
  missed?: number[];
  /** Left out for a run that got to the finish. */
  ended?: 'crash';
}
export interface Stretch {
  /** Marker numbers. 0 is the start line. */
  from: number;
  to: number;
  /** More than the other run. */
  points: number;
  /** Longer than the other run took, to a tenth. Null if it can't be told. */
  seconds: number | null;
  /** The two together, counting a second as what it's worth under the target time. */
  worth: number;
}
export interface Comparison {
  stretches: Stretch[];
  /** The bonus for the full loop, and what was missed by whichever run went without it. */
  loop: { points: number; missed: number[] };
  /** Bonuses for time and for no blackouts. Null after a crash. */
  finish: number | null;
  total: number;
}

const tenths = (s: number) => Math.round(s * 10) / 10 || 0;

export function compareRuns(now: Flown, was: Flown, pay: Record<string, number>): Comparison {
  const finish = was.splits.length,
    count = now.splits.length,
    // The full loop is paid at the last marker. An older run doesn't say if it was, but no last stretch earns that much by itself
    full = (r: Flown, whole: number[]) =>
      whole.length === finish &&
      (r.missed ? !r.missed.length : whole[finish - 1] - (whole[finish - 2] ?? 0) >= pay.sweep),
    read = (r: Flown) => {
      const whole = r.splits.map(Math.round),
        loop = full(r, whole),
        bonus = r.score - whole[whole.length - 1];
      if (loop) whole[finish - 1] -= pay.sweep;
      return { totals: [0, ...whole], loop, bonus };
    },
    a = read(now),
    b = read(was),
    stretches: Stretch[] = [];
  let from = 0,
    began = 0;
  for (let to = 1; to <= count; to++) {
    const t = now.times[to - 1],
      u = was.times[to - 1],
      timed = t != null && u != null;
    if (!timed && to < count) continue;
    const points = a.totals[to] - a.totals[from] - (b.totals[to] - b.totals[from]),
      seconds = timed ? tenths(t - u - began) : null;
    stretches.push({ from, to, points, seconds, worth: points - pay.second * (seconds ?? 0) });
    if (timed) began = t - u;
    from = to;
  }
  const done = !now.ended,
    loop = done ? pay.sweep * (+a.loop - +b.loop) : 0,
    extra = done ? a.bonus - b.bonus : null;
  return {
    stretches,
    loop: { points: loop, missed: (loop && (a.loop ? was : now).missed) || [] },
    finish: extra,
    total: stretches.reduce((n, s) => n + s.points, 0) + loop + (extra ?? 0),
  };
}
