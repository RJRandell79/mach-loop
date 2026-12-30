import type { Region } from '../geography/region.ts';
import { type Faces, type Heights, LANE, level, Path, RING, STONE, type V } from './bridge-parts.ts';

/** A stone bridge of equal round arches. Distances run along the line from its first point. */
export interface ArchesPlan {
  line: [x: number, z: number][];
  heights: Heights;
  arches: number;
  /** Between the parapets. */
  width: number;
}

/** Walls with the arches cut out of them, a ring of dressed stone round each, and a buttress and cutwater between. */
export function buildArches(solid: Faces, region: Region, { line, heights, arches, width }: ArchesPlan): void {
  const path = new Path(line, 0, 4),
    long = path.end,
    WALL = 0.42,
    half = width / 2 + WALL,
    pier = 2.3,
    end = 1.4,
    span = (long - end * 2 - pier * (arches - 1)) / arches,
    r = span / 2,
    on = (t: number, u: number, y: number): V => {
      const q = path.at(t);
      return [q.x + q.rx * u, y, q.z + q.rz * u];
    },
    road = (t: number) => level(heights, t, 5),
    // The parapet and roadway carry on past the arches, to where the road meets the ground
    from = heights[0][0],
    to = heights[heights.length - 1][0],
    foot = (t: number) => Math.min(...[-half, half].map((u) => region.groundAt(on(t, u, 0)[0], on(t, u, 0)[2]))) - 1.2;
  /** A wall face on both sides, "out" from the middle, between two distances. */
  const both = (
    stuff: number,
    t0: number,
    t1: number,
    out: number,
    low: [number, number],
    high: [number, number],
    shade = 0.9,
  ) => {
    for (const s of [1, -1]) {
      const [a, b, la, lb, ha, hb] =
        s > 0 ? [t0, t1, low[0], low[1], high[0], high[1]] : [t1, t0, low[1], low[0], high[1], high[0]];
      // The right-hand side faces right: going along the bridge, that's from far to near
      solid.quad(
        stuff,
        [on(b, out * s, lb), on(a, out * s, la), on(a, out * s, ha), on(b, out * s, hb)],
        [
          [b, lb],
          [a, la],
          [a, ha],
          [b, hb],
        ],
        shade,
      );
    }
  };
  /** A flat strip from "u0" out to "u1" on both sides, facing up. */
  const ledge = (
    stuff: number,
    t0: number,
    t1: number,
    u0: number,
    u1: number,
    y0: number,
    y1: number,
    shade = 0.95,
  ) => {
    for (const s of [1, -1]) {
      const [i, o] = s > 0 ? [u0, u1] : [-u1, -u0];
      solid.quad(
        stuff,
        [on(t0, i, y0), on(t1, i, y1), on(t1, o, y1), on(t0, o, y0)],
        [
          [t0, i],
          [t1, i],
          [t1, o],
          [t0, o],
        ],
        shade,
      );
    }
  };
  const PARAPET = 0.85,
    n = 36;
  for (let i = 0; i < n; i++) {
    const [a, b] = [i, i + 1].map((k) => from + ((to - from) * k) / n),
      [ya, yb] = [road(a), road(b)],
      // The parapets come down to nothing at the ends
      up = (t: number) => PARAPET * Math.min(1, (t - from) / 2.5 + 0.15, (to - t) / 2.5 + 0.15),
      [pa, pb] = [up(a), up(b)];
    solid.quad(
      LANE,
      [on(a, -width / 2, ya), on(b, -width / 2, yb), on(b, width / 2, yb), on(a, width / 2, ya)],
      [
        [a, -width / 2],
        [b, -width / 2],
        [b, width / 2],
        [a, width / 2],
      ],
    );
    both(STONE, a, b, half, [ya - 0.1, yb - 0.1], [ya + pa, yb + pb]);
    for (const s of [1, -1]) {
      const [q, w] = s > 0 ? [a, b] : [b, a];
      solid.quad(
        STONE,
        [
          on(q, (width / 2) * s, road(q)),
          on(w, (width / 2) * s, road(w)),
          on(w, (width / 2) * s, road(w) + up(w)),
          on(q, (width / 2) * s, road(q) + up(q)),
        ],
        [
          [q, 0],
          [w, 0],
          [w, up(w)],
          [q, up(q)],
        ],
        0.85,
      );
    }
    ledge(RING, a, b, width / 2, half, ya + pa, yb + pb);
    // The stringcourse under the parapet
    both(RING, a, b, half + 0.1, [ya - 0.28, yb - 0.28], [ya - 0.08, yb - 0.08]);
    ledge(RING, a, b, half, half + 0.1, ya - 0.08, yb - 0.08);
    // Wall down to the ground beyond the arches
    for (const [t0, t1] of [
      [a, Math.min(b, end)],
      [Math.max(a, long - end), b],
    ])
      if (t0 < t1) both(STONE, t0, t1, half, [foot(t0), foot(t1)], [road(t0) - 0.1, road(t1) - 0.1]);
  }
  for (let i = 0; i < arches; i++) {
    const mid = end + r + i * (span + pier),
      crown = Math.min(road(mid - 2), road(mid + 2)) - 0.75,
      spring = crown - r,
      N = 14,
      point = (k: number, rad: number): [number, number] => [
        mid - Math.cos((k / N) * Math.PI) * rad,
        spring + Math.sin((k / N) * Math.PI) * rad,
      ];
    for (let k = 0; k < N; k++) {
      const [a, ya] = point(k, r),
        [b, yb] = point(k + 1, r),
        [c, yc] = point(k, r + 0.5),
        [d, yd] = point(k + 1, r + 0.5);
      both(STONE, a, b, half, [ya, yb], [road(a) - 0.1, road(b) - 0.1]);
      // Dressed stones round the arch, standing out a little
      for (const s of [1, -1]) {
        const o = (half + 0.06) * s,
          ring: V[] = [on(a, o, ya), on(c, o, yc), on(d, o, yd), on(b, o, yb)],
          at: [number, number][] = [
            [(k * Math.PI * r) / N, 0],
            [(k * Math.PI * r) / N, 0.5],
            [((k + 1) * Math.PI * r) / N, 0.5],
            [((k + 1) * Math.PI * r) / N, 0],
          ];
        solid.quad(RING, s > 0 ? ring : [...ring].reverse(), s > 0 ? at : [...at].reverse());
      }
      const w = half + 0.06;
      solid.quad(
        STONE,
        [on(a, w, ya), on(b, w, yb), on(b, -w, yb), on(a, -w, ya)],
        [
          [w, k * 0.8],
          [w, k * 0.8 + 0.8],
          [-w, k * 0.8 + 0.8],
          [-w, k * 0.8],
        ],
        0.45,
      );
    }
    // What's between this arch and the next
    if (i === arches - 1) continue;
    const [left, right] = [mid + r, mid + r + pier];
    both(STONE, left, right, half, [foot(left), foot(right)], [road(left) - 0.1, road(right) - 0.1]);
    const m = (left + right) / 2,
      base = foot(m),
      water = base + 1.2;
    // A thin buttress up to the stringcourse, on a low pointed cutwater
    both(STONE, m - 0.55, m + 0.55, half + 0.3, [base, base], [road(m) - 0.28, road(m) - 0.28]);
    for (const s of [1, -1])
      for (const e of [-0.55, 0.55]) {
        const t = m + e,
          y = road(m) - 0.28,
          face: V[] = [
            on(t, half * s, base),
            on(t, (half + 0.3) * s, base),
            on(t, (half + 0.3) * s, y),
            on(t, half * s, y),
          ];
        solid.quad(STONE, e * s < 0 ? [...face].reverse() : face, [
          [0, base],
          [0.3, base],
          [0.3, y],
          [0, y],
        ]);
      }
    for (const s of [1, -1])
      for (const e of [-1, 1]) {
        const t = m + e * pier * 0.5,
          tip = half + 1.5,
          low: V[] = [
            on(t, half * s, base),
            on(m, tip * s, base),
            on(m, tip * s, water + 0.5),
            on(t, half * s, water + 0.5),
          ],
          cap: V[] = [
            on(t, half * s, water + 0.5),
            on(m, tip * s, water + 0.5),
            on(m, half * s, water + 1.2),
            on(m, half * s, water + 1.2),
          ],
          flip = e * s < 0;
        solid.quad(STONE, flip ? [...low].reverse() : low, [
          [0, 0],
          [1.9, 0],
          [1.9, 2],
          [0, 2],
        ]);
        solid.quad(STONE, flip ? [...cap].reverse() : cap, [
          [0, 0],
          [1.9, 0],
          [1, 1.5],
          [1, 1.5],
        ]);
      }
  }
}
