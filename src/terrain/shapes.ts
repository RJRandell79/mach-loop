import * as THREE from 'three';
import { colour, lerp, rng, TAU, Vector3 } from '../core/math.js';
import { SHEET } from './leaves.ts';

/*
 * Trees and hedges for open country, seen from a jet. The far ones are solid, with no see-through leaves, because those
 * shimmer when they're small and are slow to draw. A near tree has the same outline as the far one it takes over from.
 */
type Point = THREE.Vector3;

class Shape {
  private readonly p: number[] = [];
  private readonly n: number[] = [];
  private readonly u: number[] = [];
  private readonly c: number[] = [];

  /** One corner: where it is, which way it faces, where it is on the foliage sheet, and how light it is. */
  corner(p: Point, n: Point, u: number, v: number, shade: number, tint?: THREE.Color): void {
    this.p.push(p.x, p.y, p.z);
    this.n.push(n.x, n.y, n.z);
    this.u.push(u, v);
    this.c.push(shade * (tint?.r ?? 1), shade * (tint?.g ?? 1), shade * (tint?.b ?? 1));
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(),
      set = (name: string, data: number[], size: number) =>
        g.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
    set('position', this.p, 3);
    set('normal', this.n, 3);
    set('uv', this.u, 2);
    set('color', this.c, 3);
    return g;
  }
}

/** Three ragged skirts, one above the other. */
export const farPine = (() => {
  const s = new Shape(),
    r = rng(17);
  const skirts = [
    { rim: 0.7, tip: 5.4, wide: 2.55, sides: 6, dark: 0.34, light: 0.86 },
    { rim: 3.4, tip: 7.9, wide: 1.95, sides: 5, dark: 0.5, light: 1.05 },
    { rim: 6.0, tip: 10.0, wide: 1.2, sides: 5, dark: 1.3, light: 1.15 },
  ];
  for (const { rim, tip, wide, sides, dark, light } of skirts) {
    const turn = r() * TAU,
      top = new Vector3(0, tip, 0),
      edge = Array.from({ length: sides }, (_, k) => {
        const a = turn + ((k + (r() - 0.5) * 0.4) / sides) * TAU,
          R = wide * (0.8 + r() * 0.4);
        return new Vector3(Math.cos(a) * R, rim + (r() - 0.5) * 0.9, Math.sin(a) * R);
      }),
      out = (p: Point) => new Vector3(p.x, wide * 0.75, p.z).normalize();
    for (let k = 0; k < sides; k++) {
      const a = edge[k],
        b = edge[(k + 1) % sides],
        middle = out(a.clone().add(b));
      s.corner(top, middle, 0, 0, dark);
      s.corner(b, out(b), 0, 0, light);
      s.corner(a, out(a), 0, 0, light * 0.92);
    }
  }
  return s.geometry();
})();

const bark = colour('#7a6650') as THREE.Color;
function trunk(s: Shape, sides: number, thick: number, high = 3.4): void {
  const at = (k: number, y: number, R: number) =>
    new Vector3(Math.cos((k / sides) * TAU) * R, y, Math.sin((k / sides) * TAU) * R);
  for (let k = 0; k < sides; k++) {
    const n = at(k + 0.5, 0.1, 1).normalize(),
      [a, b, c, d] = [
        at(k, -0.6, thick),
        at(k + 1, -0.6, thick),
        at(k + 1, high, thick * 0.6),
        at(k, high, thick * 0.6),
      ];
    for (const p of [a, c, b, a, d, c]) s.corner(p, n, SHEET.bark[0], SHEET.bark[1], 0.6, bark);
  }
}

/**
 * A spruce close to: the same height and spread as the far one, but with more skirts, and gaps between the boughs at their tips.
 * Each skirt droops, is dark by the trunk, and is lighter where the boughs reach the light.
 */
export const nearPine = (() => {
  const s = new Shape(),
    r = rng(3),
    TIERS = 8;
  trunk(s, 4, 0.24, 7);
  for (let t = 0; t < TIERS; t++) {
    const f = t / (TIERS - 1),
      top = lerp(2.5, 10.1, Math.pow(f, 0.94)),
      wide = lerp(2.35, 0.5, Math.pow(f, 0.85)) * (0.9 + r() * 0.2),
      drop = lerp(1.85, 1.7, f),
      sides = t < 5 ? 7 : 5,
      turn = r() * TAU,
      light = lerp(0.72, 1.1, f),
      apex = new Vector3(0, top, 0),
      rim = Array.from({ length: sides }, (_, k) => {
        const a = turn + ((k + (r() - 0.5) * 0.35) / sides) * TAU,
          R = wide * (0.82 + r() * 0.36);
        return new Vector3(Math.cos(a) * R, top - drop * (0.85 + r() * 0.3), Math.sin(a) * R);
      }),
      out = (p: Point) => new Vector3(p.x, wide * 0.7, p.z).normalize();
    for (let k = 0; k < sides; k++) {
      const a = rim[k],
        b = rim[(k + 1) % sides],
        // Each skirt shows half the boughs on the sheet, not always the same half
        from = r() * 0.5;
      s.corner(apex, out(a.clone().add(b)), ...SHEET.bough(0.5, 0), light * 0.42);
      s.corner(b, out(b), ...SHEET.bough(from + 0.5, 0.99), light * 1.1);
      s.corner(a, out(a), ...SHEET.bough(from, 0.99), light);
    }
  }
  return s.geometry();
})();

/*
 * A broadleaf's crown is three lobes, one standing over the other two, so it has hollows with shade in them and no two sides
 * alike. The near and far trees share them. Each is x, y, z of its middle, how wide and how tall.
 */
const LOBES = [
    [0.1, 4.45, 0.35, 2.3, 2.2],
    [1.25, 3.35, -0.85, 2.0, 1.95],
    [-1.35, 3.2, -0.55, 1.95, 1.8],
  ],
  TOP = 6.65;
/** The lowest leaves. The crown alone, from here up, does for a bush. */
export const FOOT = 1.55;

/**
 * One lobe: a rough dome, light on top and dark below and where it meets the others. It has five corners round the bottom and two or
 * three at the top, which is 7 or 9 triangles. Woods near the route are mostly broadleaved, so every one counts.
 */
function lobe(
  s: Shape,
  [cx, cy, cz, wide, tall]: number[],
  seed: number,
  size: number,
  deep: number,
  peaks: number,
): void {
  const r = rng(seed),
    centre = new Vector3(cx, cy, cz),
    turn = r() * TAU,
    // Corners in order round the lobe: how far round, and where
    ring = (n: number, up: number, reach: number, twist: number): [number, Point][] =>
      Array.from({ length: n }, (_, k) => {
        const round = (k + twist + (r() - 0.5) * 0.4) / n,
          R = wide * size * reach * (0.88 + r() * 0.26);
        return [
          round,
          new Vector3(
            cx + Math.cos(turn + round * TAU) * R,
            Math.min(TOP, Math.max(FOOT, cy + tall * size * (up + (r() - 0.5) * 0.24))),
            cz + Math.sin(turn + round * TAU) * R,
          ),
        ];
      }),
    low = ring(5, -0.42, 1.02, 0),
    high = ring(peaks, 0.86, 0.5, 0.35),
    put = (p: Point, a: number, b: number) => {
      const n = p.clone().sub(centre).normalize(),
        open = Math.min(1, Math.hypot(p.x, (p.y - 3.4) * 1.1, p.z) / 2.9); // how near the outside of the crown
      n.y += 0.3;
      s.corner(
        p,
        n.normalize(),
        ...SHEET.thick(a, b),
        deep * lerp(0.35, 1, open) * lerp(0.42, 1.18, (p.y - FOOT) / (TOP - FOOT)),
      );
    },
    at = (list: [number, Point][], i: number): [number, Point] => {
      const [round, p] = list[i % list.length];
      return [round + Math.floor(i / list.length), p];
    };
  // Go round both at once, each time moving on along whichever is behind
  for (let i = 0, j = 0; i < 5 || j < peaks;) {
    const a = at(low, i)[1],
      b = at(high, j)[1],
      u = r() * 0.6;
    put(a, u, 0);
    put(b, u + 0.18, 1);
    if (j >= peaks || (i < 5 && at(low, i + 1)[0] < at(high, j + 1)[0])) put(at(low, ++i)[1], u + 0.36, 0);
    else put(at(high, ++j)[1], u + 0.36, 1);
  }
  if (peaks > 2) for (const k of [0, 2, 1]) put(high[k][1], 0.3 + k * 0.2, k * 0.45);
}
/** How many corners each lobe has at the top. The one that stands over the others needs more. */
const PEAKS = [3, 2, 2];
export const farBroad = (() => {
  const s = new Shape();
  // One triangle to a side is enough of a trunk from this far
  for (let k = 0; k < 3; k++) {
    const at = (q: number) => new Vector3(Math.cos((q / 3) * TAU) * 0.45, -0.6, Math.sin((q / 3) * TAU) * 0.45),
      n = at(k + 0.5)
        .setY(0.1)
        .normalize();
    for (const p of [at(k), new Vector3(0, 4, 0), at(k + 1)]) s.corner(p, n, SHEET.bark[0], SHEET.bark[1], 0.6, bark);
  }
  LOBES.forEach((l, i) => lobe(s, l, 5 + i, 1, 1.1, PEAKS[i]));
  return s.geometry();
})();

/** The same crown, smaller and darker, with sprays of leaves growing out of it that make its outline. */
export const nearBroad = (() => {
  const s = new Shape(),
    r = rng(23);
  trunk(s, 3, 0.32);
  LOBES.forEach((l, i) => lobe(s, l, 5 + i, 0.66, 0.5, PEAKS[i]));
  const SPRAYS = 16;
  for (let i = 0; i < SPRAYS; i++) {
    const [cx, cy, cz, wide, tall] = LOBES[i % 3],
      own = new Vector3(cx, cy, cz),
      up = lerp(-0.4, 0.95, (Math.floor(i / 3) + r()) / 6),
      // round the lobe, but on its outer side
      a = Math.atan2(cz, cx) + (i % 3 === 0 ? i * 2.4 : (r() - 0.5) * 3.8),
      flat = Math.sqrt(1 - up * up),
      out = new Vector3(Math.cos(a) * flat, up, Math.sin(a) * flat),
      along = new Vector3(-Math.sin(a), 0, Math.cos(a)).applyAxisAngle(out, (r() - 0.5) * 1.6),
      // Neither flat against the crown, which looks like a cabbage, nor straight out of it, which can't be seen from in front
      rise = out
        .clone()
        .multiplyScalar(lerp(0.65, 0.35, Math.max(0, up)))
        .add(new Vector3(0, 0.4 * (1 - Math.abs(up)), 0))
        .add(
          out
            .clone()
            .cross(along)
            .multiplyScalar(0.65 * (r() < 0.5 ? -1 : 1)),
        )
        .normalize(),
      side = along.addScaledVector(rise, -along.dot(rise)).normalize(),
      foot = own
        .clone()
        .add(new Vector3(out.x * wide, out.y * tall, out.z * wide).multiplyScalar(lerp(0.3, 0.62, Math.max(0, up)))),
      long = 1.95 + r() * 0.35,
      half = 1.5 + r() * 0.3,
      light = 0.85 + r() * 0.35;
    for (const [x, y] of [
      [-1, 0],
      [1, 0],
      [1, 1],
      [-1, 0],
      [1, 1],
      [-1, 1],
    ]) {
      const p = foot
          .clone()
          .addScaledVector(side, x * half)
          .addScaledVector(rise, y * long),
        n = p.clone().sub(own).normalize();
      n.y += 0.35;
      s.corner(
        p,
        n.normalize(),
        ...SHEET.spray((x + 1) / 2, y),
        light * lerp(0.62, 1.15, Math.min(1, Math.max(0, (p.y - FOOT) / 5))) * (y ? 1 : 0.6),
      );
    }
  }
  return s.geometry();
})();

/** Ten metres of hedge along x, about two metres high and wide, ragged along the top. Its foot goes below the ground. */
export const hedge = (() => {
  const s = new Shape(),
    r = rng(41),
    ALONG = 4,
    // across: out at the foot, widest at the waist, and over the top
    outline = [
      [-0.75, -0.8],
      [-1.05, 0.85],
      [-0.5, 1.8],
      [0.5, 1.8],
      [1.05, 0.85],
      [0.75, -0.8],
    ];
  const at = Array.from({ length: ALONG + 1 }, (_, i) =>
    outline.map(([z, y], k) => {
      const end = i === 0 || i === ALONG, // the ends match, so that one piece runs into the next
        loose = k === 0 || k === 5 || end ? 0 : 1;
      return new Vector3(
        -5 + (i / ALONG) * 10,
        y * (1 + loose * (r() - 0.45) * 0.55),
        z * (1 + loose * (r() - 0.4) * 0.6),
      );
    }),
  );
  const put = (p: Point) => {
    const n = new Vector3((r() - 0.5) * 0.5, p.y * 0.75, p.z).normalize();
    s.corner(p, n, 0.75 + p.x * 0.02, 0.5 + p.z * 0.1, lerp(0.3, 1.12, Math.min(1, Math.max(0, p.y / 2))));
  };
  for (let i = 0; i < ALONG; i++)
    for (let k = 0; k < 5; k++)
      for (const p of [at[i][k], at[i + 1][k + 1], at[i][k + 1], at[i][k], at[i + 1][k], at[i + 1][k + 1]]) put(p);
  return s.geometry();
})();
