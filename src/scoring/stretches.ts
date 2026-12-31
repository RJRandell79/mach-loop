/*
 * Where one run beat another. A stretch runs from one marker to the next. Everything here keeps its full precision, and what
 * covers the whole run is worked out from the running totals rather than by adding up stretches, so no rounding can build up.
 * Final scores and the bonuses are whole numbers already, so the three parts always add up to the difference between the scores.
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
  /** Which markers came next after a blackout. Only known for the run just flown. */
  blackouts?: number[];
  /** Left out for a run that got to the finish. */
  ended?: 'crash';
}
/** What the course pays: for the full loop, for no blackouts, for beating the target, and for each second under it. */
export interface Pay {
  sweep: number;
  clean: number;
  par: number;
  second: number;
  /** The target itself, in seconds. */
  target: number;
}
export interface Stretch {
  /** Marker numbers. 0 is the start line. */
  from: number;
  to: number;
  /** More than the other run. */
  points: number;
  /** Longer than the other run took. Null if it can't be told. */
  seconds: number | null;
  /** Its share of the full loop and of the bonus for no blackouts, if one run lost them here and the other didn't. */
  loop: number;
  clean: number;
  /** All of it together, in points, with time counted as what it paid. This says which stretch mattered most. */
  worth: number;
}
export interface Comparison {
  stretches: Stretch[];
  /** All the stretches, without the bonuses. */
  points: number;
  /** The difference in time when both had reached the last marker compared. Null if it can't be told. */
  seconds: number | null;
  /** The bonus for the full loop, and what was missed by whichever run went without it. */
  loop: { points: number; missed: number[] };
  /** Bonuses for time and for no blackouts. Null after a crash. */
  finish: number | null;
  total: number;
}

const sum = (list: number[]) => list.reduce((n, v) => n + v, 0);

/** What a second was worth between these two runs. */
function price(stretches: Stretch[], now: number | null, was: number | null, crashed: boolean, pay: Pay): number {
  if (now === null || was === null) return pay.second;
  const under = [now, was].filter((t) => t <= pay.target).length;
  if (under === 2) return pay.second;
  if (!under) return 0; // neither got under the target, so time earned nothing
  if (crashed) return pay.second;
  // One did and one didn't. That's worth the whole time bonus, which is shared out among the seconds that decided it
  const swing = pay.par + pay.second * (pay.target - Math.min(now, was)),
    side = Math.sign(now - was),
    decided = sum(stretches.map((s) => Math.max(0, side * (s.seconds ?? 0))));
  return Math.max(pay.second, decided ? swing / decided : 0);
}

export function compareRuns(now: Flown, was: Flown, pay: Pay): Comparison {
  const all = was.splits.length,
    count = now.splits.length,
    done = !now.ended,
    read = (r: Flown) => {
      const totals = [0, ...r.splits],
        last = Math.round(r.splits[r.splits.length - 1]),
        // The full loop is paid at the last marker. An older run doesn't say if it was, but no last stretch earns that much by itself
        loop = r.splits.length === all && (r.missed ? !r.missed.length : totals[all] - totals[all - 1] >= pay.sweep);
      if (loop) totals[all] -= pay.sweep;
      // What's left of the score is the bonuses for time and for no blackouts, and the time says how much of it was which
      const bonus = r.score - last,
        spare = pay.target - (r.times[r.times.length - 1] ?? 0),
        time = bonus < pay.par ? 0 : pay.par + pay.second * Math.max(0, spare);
      return { totals, loop, bonus, clean: bonus - time > pay.clean / 2 };
    },
    a = read(now),
    b = read(was),
    gap = (i: number) => {
      const t = now.times[i - 1],
        u = was.times[i - 1];
      return t == null || u == null ? null : t - u;
    },
    stretches: Stretch[] = [];
  let from = 0;
  for (let to = 1; to <= count; to++) {
    const here = gap(to);
    if (here === null && to < count) continue;
    const before = from ? gap(from)! : 0;
    stretches.push({
      from,
      to,
      points: a.totals[to] - a.totals[from] - (b.totals[to] - b.totals[from]),
      seconds: here === null ? null : here - before,
      loop: 0,
      clean: 0,
      worth: 0,
    });
    from = to;
  }

  // A bonus that only one run got is charged to where the other lost it
  const loop = done ? pay.sweep * (+a.loop - +b.loop) : 0,
    missed = (loop && (a.loop ? was : now).missed) || [],
    blackouts = (done && b.clean && !a.clean && now.blackouts) || [],
    within = (s: Stretch, places: number[]) =>
      places.filter((m) => m > s.from && m <= s.to).length / places.length || 0,
    seconds = count ? gap(count) : null,
    end = was.times[all - 1],
    second = price(stretches, end != null && seconds !== null ? end + seconds : null, end, !done, pay);
  for (const s of stretches) {
    s.loop = loop * within(s, missed);
    s.clean = -pay.clean * within(s, blackouts) || 0;
    s.worth = s.points - second * (s.seconds ?? 0) + s.loop + s.clean;
  }
  const finish = done ? a.bonus - b.bonus : null,
    // From the totals as they're shown, less the full loop
    whole = (r: Flown, looped: boolean) => Math.round(r.splits[count - 1]) - (looped && count === all ? pay.sweep : 0),
    points = whole(now, a.loop) - whole(was, b.loop);
  return { stretches, points, seconds, loop: { points: loop, missed }, finish, total: points + loop + (finish ?? 0) };
}
