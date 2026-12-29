import * as THREE from 'three';
import { colour, lerp, rng, TAU, Vector3 } from '../core/math.js';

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

const CROWN = 3.9, // height of the middle of a broadleaf's crown
  WIDE = 3.15,
  TALL = 2.75;

/** A lumpy ball of leaves, wider low down than high up, with a dark underside. */
function crown(s: Shape, size: number, seed: number, deep: number): void {
  const r = rng(seed),
    centre = new Vector3(0, CROWN, 0),
    ring = (up: number, sides: number) =>
      Array.from({ length: sides }, (_, k) => {
        const a = ((k + 0.5 * (up > 0 ? 1 : 0) + (r() - 0.5) * 0.35) / sides) * TAU,
          R = size * (0.84 + r() * 0.32),
          flat = Math.cos(up);
        return new Vector3(
          Math.cos(a) * flat * WIDE * R,
          CROWN + Math.sin(up) * TALL * R,
          Math.sin(a) * flat * WIDE * R,
        );
      }),
    rings = [ring(-0.8, 6), ring(-0.12, 6), ring(0.72, 6)],
    top = new Vector3(0.2, CROWN + TALL * size, 0),
    under = new Vector3(0, CROWN - TALL * 0.8 * size, 0);
  const put = (p: Point) => {
    const n = p.clone().sub(centre).normalize(),
      high = (p.y - CROWN) / TALL;
    n.y += 0.35;
    // the thick middle of the leafy clump on the foliage sheet, so a solid part looks leafy too
    s.corner(
      p,
      n.normalize(),
      0.75 + n.x * 0.09,
      0.5 + n.z * 0.17,
      p === under ? 0.2 : deep * lerp(0.42, 1.12, high * 0.5 + 0.5),
    );
  };
  const band = (low: Point[], up: Point[]) => {
    for (let k = 0; k < 6; k++) {
      const a = low[k],
        b = low[(k + 1) % 6],
        c = up[k],
        d = up[(k + 1) % 6];
      for (const p of [a, c, b, b, c, d]) put(p);
    }
  };
  for (let k = 0; k < 6; k++) for (const p of [under, rings[0][k], rings[0][(k + 1) % 6]]) put(p);
  band(rings[0], rings[1]);
  band(rings[1], rings[2]);
  for (let k = 0; k < 6; k++) for (const p of [rings[2][k], top, rings[2][(k + 1) % 6]]) put(p);
}
const bark = colour('#7a6650') as THREE.Color;
function trunk(s: Shape, sides: number, thick: number): void {
  const at = (k: number, y: number, R: number) =>
    new Vector3(Math.cos((k / sides) * TAU) * R, y, Math.sin((k / sides) * TAU) * R);
  for (let k = 0; k < sides; k++) {
    const n = at(k + 0.5, 0.1, 1).normalize(),
      [a, b, c, d] = [at(k, -0.6, thick), at(k + 1, -0.6, thick), at(k + 1, 3, thick * 0.6), at(k, 3, thick * 0.6)];
    for (const p of [a, c, b, a, d, c]) s.corner(p, n, 0.018, 0.965, 0.6, bark);
  }
}
export const farBroad = (() => {
  const s = new Shape();
  trunk(s, 3, 0.45);
  crown(s, 1, 5, 1);
  return s.geometry();
})();

/** The same crown, smaller, with sprays of leaves all round it that break up its outline. */
export const nearBroad = (() => {
  const s = new Shape(),
    r = rng(23),
    centre = new Vector3(0, CROWN, 0);
  trunk(s, 5, 0.32);
  crown(s, 0.8, 5, 0.62);
  const CARDS = 16;
  for (let i = 0; i < CARDS; i++) {
    const up = lerp(-0.55, 0.98, (i + 0.5) / CARDS),
      a = i * 2.39996,
      flat = Math.sqrt(1 - up * up),
      out = new Vector3(Math.cos(a) * flat, up, Math.sin(a) * flat),
      middle = new Vector3(out.x * WIDE, out.y * TALL, out.z * WIDE).multiplyScalar(0.74 + r() * 0.12).add(centre),
      face = out
        .clone()
        .add(new Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.9))
        .normalize(),
      side = new Vector3(0, 1, 0)
        .cross(face)
        .normalize()
        .applyAxisAngle(face, (r() - 0.5) * 2.4),
      light = 0.8 + r() * 0.35,
      rise = face.clone().cross(side),
      half = 1.25 + r() * 0.35;
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const p = middle
          .clone()
          .addScaledVector(side, x * half)
          .addScaledVector(rise, y * half * 0.9),
        n = p.clone().sub(centre).normalize();
      n.y += 0.35;
      s.corner(
        p,
        n.normalize(),
        0.75 + x * 0.25,
        0.5 + y * 0.5,
        light * lerp(0.5, 1.12, (p.y - CROWN) / TALL / 2 + 0.5),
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
