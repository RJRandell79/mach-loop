import { emit, on } from '../../core/events.ts';
import { state } from '../../core/state.js';
import type { Gate, Route } from '../../core/types.ts';
import type { Region } from '../../geography/region.ts';
import { run } from '../../scoring/run.js';
import data from './data/route.json';

/*
 * The way round: up the Dyfi from the estuary, over the Bwlch, down the Cad pass and out through Corris. The points
 * come from tools/prepare_region.py, which finds the lowest way along the valleys, 100 m at a time.
 */
export interface Marker extends Gate {
  x: number;
  /** Its place in the list. */
  place: number;
  /** Heading of the route here, and how far along it is. */
  h: number;
  s: number;
  /** The brackets make a square centred on 250 ft. Half its width, and the height of its top edge. */
  half: number;
  top: number;
}
const { step, points } = data as unknown as { step: number; points: [number, number, number][] },
  last = points.length - 1;

export const route: Route = {
  length: last * step,
  start: 3600,
  at(s, out) {
    const u = Math.min(last - 0.001, Math.max(0, s / step)),
      i = u | 0,
      t = u - i,
      p = points[Math.max(0, i - 1)],
      a = points[i],
      b = points[i + 1],
      c = points[Math.min(last, i + 2)],
      f = (k: number) =>
        0.5 *
        (2 * a[k] +
          (b[k] - p[k]) * t +
          (2 * p[k] - 5 * a[k] + 4 * b[k] - c[k]) * t * t +
          (3 * a[k] - p[k] - 3 * b[k] + c[k]) * t * t * t);
    return out.set(f(0), f(1), f(2));
  },
  nearest(x, z) {
    let best = 1e18,
      at = 0;
    for (let i = 0; i <= last; i++) {
      const d = (points[i][0] - x) ** 2 + (points[i][2] - z) ** 2;
      if (d < best) {
        best = d;
        at = i;
      }
    }
    return at * step;
  },
  // the end of the loop comes out beside Machynlleth, where the climb up the valley began
  wrap: (s) => (s > last * step - 700 ? s - (last * step - 700) + 10300 : s),
};

/** 250 ft, in metres: how low jets normally go in Wales. Here, going under it is how you score. */
export const LIMIT = 76;

export const markers: Marker[] = data.gates.map((g, index) => {
  const i = g.s / step,
    a = points[i - 1],
    b = points[i + 1];
  return {
    index: index - 1, // the first is the start line, and the scoring starts with the one after it
    place: index,
    name: g.name,
    label: g.name.replace(/^The /, 'the '),
    s: g.s,
    x: points[i][0],
    z: points[i][2],
    h: Math.atan2(b[0] - a[0], b[2] - a[2]),
    half: data.gateSize / 2,
    top: LIMIT + data.gateSize / 2,
    deck: LIMIT + data.gateSize / 2,
  };
});

/** The marker to fly for next. */
export let next = 0;
export function resetCourse(): void {
  next = 0;
}
/** Aim for whichever marker is ahead of this point on the route. */
export function aimFrom(s: number): void {
  const i = markers.findIndex((m) => m.s > s + 300);
  next = i < 0 ? 0 : i;
}

type Point = { x: number; y: number; z: number };
/** How far past a marker's line a point is, in metres. Negative before it. */
const past = (m: Marker, p: Point) => (p.x - m.x) * Math.sin(m.h) + (p.z - m.z) * Math.cos(m.h);
/** Where a move from a to b crossed a marker's line, if it did: how far through the move, and how far to the side of the marker. */
function crossing(m: Marker, a: Point, b: Point): { t: number; x: number; z: number; side: number } | null {
  const d0 = past(m, a),
    d1 = past(m, b);
  if (d0 >= 0 || d1 < 0) return null;
  const t = d0 / (d0 - d1),
    x = a.x + (b.x - a.x) * t,
    z = a.z + (b.z - a.z) * t,
    side = Math.abs((x - m.x) * Math.cos(m.h) - (z - m.z) * Math.sin(m.h));
  return side > 700 ? null : { t, x, z, side }; // further out is somewhere else entirely, not flying past
}
/** How many markers can be cut past at once and still count as following the course. */
const AHEAD = 4;

/**
 * Watch the jet go by. Through the square counts, and so does below it; crossing level with it but outside is a miss. Cutting a corner can
 * bypass a marker altogether, so reaching a later one counts those in between as missed.
 */
export function followCourse(region: Region): void {
  on('moved', (a: Point, b: Point) => {
    for (let i = next; i < Math.min(markers.length, next + AHEAD); i++) {
      const m = markers[i],
        c = crossing(m, a, b);
      if (!c) continue;
      const { t, x, z, side } = c,
        y = a.y + (b.y - a.y) * t;
      while (next < i) advance(markers[next], false, 999, 0);
      const clear = y - region.groundAt(x, z);
      return advance(m, side < m.half && y - region.groundAt(m.x, m.z) < m.top, clear, side);
    }
  });
}

/**
 * When a recorded flight reached each marker after the start line, in seconds, by the same rules as above. Null for a marker it cut past.
 * The recording stops up to one step before the finish, so the last is found by carrying on at the same speed.
 */
export function crossings(path: Float32Array, step: number): (number | null)[] {
  const times: (number | null)[] = markers.slice(1).map(() => null),
    end = path.length / 4 - 1,
    at = (k: number): Point => ({ x: path[k * 4], y: path[k * 4 + 1], z: path[k * 4 + 2] });
  let ahead = 1;
  for (let k = 0; k < end && ahead < markers.length; k++) {
    const a = at(k),
      b = at(k + 1);
    for (let i = ahead; i < Math.min(markers.length, ahead + AHEAD); i++) {
      const c = crossing(markers[i], a, b);
      if (!c) continue;
      times[i - 1] = (k + c.t) * step;
      ahead = i + 1;
      break;
    }
  }
  if (end > 0 && times[times.length - 1] === null) {
    const m = markers[markers.length - 1],
      left = -past(m, at(end)),
      gained = -past(m, at(end - 1)) - left;
    times[times.length - 1] = (end + (left > 0 && gained > 0 ? Math.min(1, left / gained) : 0)) * step;
  }
  return times;
}
function advance(m: Marker, under: boolean, clear: number, side: number): void {
  next = m.place + 1 < markers.length ? m.place + 1 : 0;
  if (m.place === 0 && run.ready) return; // crossing the line starts the clock
  emit('gate', { gate: m, under, out: state.out, above: m.top - clear, side: m.half - side, clear });
}
