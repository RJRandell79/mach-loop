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
  /** Half the width between the brackets, and how far above the ground they reach. */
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
    half: Math.min(g.half, 260),
    top: 170,
    deck: 170,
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

/** Watch the jet go by. Between the brackets counts; anywhere else across the valley is a miss. */
export function followCourse(region: Region): void {
  on('moved', (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => {
    const m = markers[next];
    if (!m) return;
    const sin = Math.sin(m.h),
      cos = Math.cos(m.h),
      d0 = (a.x - m.x) * sin + (a.z - m.z) * cos,
      d1 = (b.x - m.x) * sin + (b.z - m.z) * cos;
    if (d0 >= 0 || d1 < 0) return skipAhead(b);
    const side = Math.abs((b.x - m.x) * cos - (b.z - m.z) * sin);
    if (side > 2200) return;
    const clear = b.y - region.groundAt(b.x, b.z);
    advance(m, side < m.half && b.y - region.groundAt(m.x, m.z) < m.top, clear, side);
  });
}
function advance(m: Marker, under: boolean, clear: number, side: number): void {
  next = m.place + 1 < markers.length ? m.place + 1 : 0;
  if (m.place === 0 && run.ready) return; // crossing the line starts the clock
  emit('gate', { gate: m, under, out: state.out, above: m.top - clear, side: m.half - side, clear });
}
/** Cutting a corner can bypass a marker altogether. Reaching the next one counts the first as missed. */
function skipAhead(p: { x: number; z: number }): void {
  const m = markers[next + 1];
  if (m && Math.hypot(p.x - m.x, p.z - m.z) < m.half + 60) advance(markers[next], false, 999, 0);
}
