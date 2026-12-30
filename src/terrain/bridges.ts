import * as THREE from 'three';
import type { Region } from '../geography/region.ts';
import type { Land } from './land.ts';
import { SUN } from '../weather/sun.js';
import { litMaterial } from './material.js';
import { A_ROAD, HALF, type Line } from './roads.ts';
import { tSoil } from './textures.js';

/*
 * Bridges, built once from a few figures when the course loads. A viaduct follows the road map's own line, wherever that is marked as
 * raised, so the road runs on to it without a step. The grass banks up to it are drawn with the ground's material, which paints the road and
 * the fields by position alone, so they carry straight on over the banks.
 */
type Heights = [along: number, height: number][];

/** Distances run along the road from the first abutment. */
export interface ViaductPlan {
  spans: number[];
  /** Straight slopes between these, eased where they meet. The road is on the ground at the first and last. */
  heights: Heights;
  /** How much of it, from the start, is on four deep girders and not two. */
  river: number;
  /** Half the width of the stone or concrete face at each end. */
  abutments: [number, number];
}
/** A stone bridge of equal round arches. Distances run along the line from its first point. */
export interface ArchesPlan {
  line: [x: number, z: number][];
  heights: Heights;
  arches: number;
  /** Between the parapets. */
  width: number;
}

const FAR = 5500,
  CONCRETE = 0,
  STEEL = 1,
  STONE = 2,
  TARMAC = 3,
  PATH = 4,
  RING = 5,
  LANE = 6,
  COPING = 7,
  // Across the viaduct, from the middle of the road. East is negative and west, with the footway, is positive
  EAST = -5.6,
  WEST = 7.5,
  BEAM = 0.35,
  KERB = 4.65,
  SLAB = 0.45,
  RAIL = 1.4,
  /** How far the grass banks go out for each metre down. */
  BANK = 2;

type V = [number, number, number];
/** Gathers four-cornered faces into one mesh. */
class Faces {
  private readonly p: number[] = [];
  private readonly n: number[] = [];
  private readonly a: number[] = [];
  private readonly shade: number[] = [];
  private readonly sun: number[] = [];
  private readonly index: number[] = [];

  /** Corners go clockwise as you look at the face. "at" is where each is on the surface, in metres, for the pattern on it. */
  quad(
    stuff: number,
    corners: V[],
    at: [number, number][],
    shade: number | number[] = 0.92,
    normals?: V[],
    sun = 1,
  ): void {
    const [a, b, c, d] = corners,
      first = this.p.length / 3;
    // Across the diagonals, which still works where two corners meet
    const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
      v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]],
      n = [u[2] * v[1] - u[1] * v[2], u[0] * v[2] - u[2] * v[0], u[1] * v[0] - u[0] * v[1]],
      long = Math.hypot(...n) || 1;
    corners.forEach((corner, i) => {
      this.p.push(...corner);
      this.n.push(...(normals?.[i] ?? n.map((k) => k / long)));
      this.a.push(...at[i], stuff);
      this.shade.push(typeof shade === 'number' ? shade : shade[i]);
      this.sun.push(sun);
    });
    this.index.push(first, first + 2, first + 1, first, first + 3, first + 2);
  }

  geometry(land: Land): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(),
      light: number[] = [];
    for (let i = 0; i < this.shade.length; i++)
      light.push(this.sun[i] && land.sunlit(this.p[i * 3], this.p[i * 3 + 1] + 2, this.p[i * 3 + 2]), this.shade[i]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('aAt', new THREE.Float32BufferAttribute(this.a, 3));
    g.setAttribute('aLight', new THREE.Float32BufferAttribute(light, 2));
    g.setIndex(this.index);
    return g;
  }
}

/** Gathers rows of points into a surface to be drawn with the ground's material. */
class Sheet {
  private readonly p: number[] = [];
  private readonly light: number[] = [];
  private readonly coarse: number[] = [];
  private readonly index: number[] = [];

  /** Points go from left to right as you look along the rows, with how sunny each one is. "joined" fills in from the row before. */
  row(points: V[], sun: number[], joined: boolean): void {
    const at = this.p.length / 3,
      wide = points.length;
    points.forEach((p, i) => {
      this.p.push(...p);
      this.light.push(sun[i], 0.92);
      this.coarse.push(p[1], 1e9); // it has only the one level of detail
      const a = at + i;
      if (joined && i) this.index.push(a - wide - 1, a - wide, a, a - wide - 1, a, a - 1);
    });
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('aLight', new THREE.Float32BufferAttribute(this.light, 2));
    g.setAttribute('aCoarse', new THREE.Float32BufferAttribute(this.coarse, 2));
    g.setIndex(this.index);
    g.computeVertexNormals();
    return g;
  }
}

/** Height at a distance, along straight slopes. */
function slope(heights: Heights, t: number): number {
  const i = Math.max(
      1,
      Math.min(
        heights.length - 1,
        heights.findIndex(([at]) => at >= t),
      ),
    ),
    k = heights.findIndex(([at]) => at >= t) < 0 ? heights.length - 1 : i,
    [a, ya] = heights[k - 1],
    [b, yb] = heights[k];
  return ya + ((yb - ya) * (t - a)) / (b - a);
}
/** The same, eased over "ease" metres each side of every corner. */
export function level(heights: Heights, t: number, ease: number): number {
  let sum = 0;
  for (let i = -4; i <= 4; i++) sum += slope(heights, t + (i / 4) * ease) * (Math.abs(i) === 4 ? 0.5 : 1);
  return sum / 8;
}

/** A line you can walk along, with corners rounded off. It runs straight on past its ends. */
export class Path {
  private readonly along: number[] = [];
  constructor(
    private readonly points: [number, number][],
    /** The distance at the first point. */
    from = 0,
    private readonly round = 9,
  ) {
    let t = from;
    points.forEach(([x, z], i) => {
      if (i) t += Math.hypot(x - points[i - 1][0], z - points[i - 1][1]);
      this.along.push(t);
    });
  }
  get end(): number {
    return this.along[this.along.length - 1];
  }
  private sharp(t: number): [number, number] {
    const { along, points } = this;
    let i = along.findIndex((v) => v > t);
    i = i < 0 ? along.length - 1 : Math.max(1, i);
    const k = (t - along[i - 1]) / (along[i] - along[i - 1]),
      [a, b] = [points[i - 1], points[i]];
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  }
  /** The point "u" metres to the right of the line, and which way right is. */
  at(t: number): { x: number; z: number; rx: number; rz: number } {
    let [x, z, bx, bz, cx, cz] = [0, 0, 0, 0, 0, 0];
    for (let i = -3; i <= 3; i++) {
      const p = this.sharp(t + (i / 3) * this.round);
      x += p[0] / 7;
      z += p[1] / 7;
      if (i < 0) [bx, bz] = [bx + p[0], bz + p[1]];
      if (i > 0) [cx, cz] = [cx + p[0], cz + p[1]];
    }
    const [dx, dz] = [cx - bx, cz - bz],
      l = Math.hypot(dx, dz);
    // The way right is the way ahead turned clockwise, seen from above with north (-z) up
    return { x, z, rx: -dz / l, rz: dx / l };
  }
}

/** The line of the raised road, with the road on the ground at each end of it joined on. */
export function raisedPath(lines: Line[]): Path {
  const i = lines.findIndex((l) => l.raised),
    pairs = ({ points: p }: Line): [number, number][] =>
      Array.from({ length: p.length / 2 }, (_, k) => [p[k * 2], p[k * 2 + 1]]),
    // The road's list has the piece before, the raised one and the piece after next to each other
    [before, up, after] = [lines[i - 1], lines[i], lines[i + 1]].map(pairs),
    lead = before.slice(-60, -1),
    points = [...lead, ...up, ...after.slice(1, 60)];
  let from = 0;
  for (let k = 0; k < lead.length; k++)
    from -= Math.hypot(points[k + 1][0] - points[k][0], points[k + 1][1] - points[k][1]);
  return new Path(points, from);
}

const mix = (a: number, b: number, k: number) => a + (b - a) * Math.min(1, Math.max(0, k));

export class Bridges {
  readonly group = new THREE.Group();
  private readonly road: Path;
  private readonly middle = new THREE.Vector2();
  private readonly seenFrom = new THREE.Vector3(Infinity, 0, 0);
  private readonly length: number;
  /** Eleven points along the viaduct itself. */
  private readonly sights: { x: number; z: number }[];
  /** A point every 8 m, from the foot of one bank to the foot of the other. */
  private readonly along: { x: number; z: number }[] = [];

  constructor(
    private readonly region: Region,
    private readonly land: Land,
    lines: Line[],
    private readonly plan: ViaductPlan,
    old: ArchesPlan,
  ) {
    this.road = raisedPath(lines);
    this.length = plan.spans.reduce((a, b) => a + b, 0);
    this.sights = Array.from({ length: 11 }, (_, i) => this.road.at((this.length * i) / 10));
    for (let t = plan.heights[0][0]; t <= plan.heights[plan.heights.length - 1][0]; t += 8)
      this.along.push(this.road.at(t));
    const solid = new Faces(),
      rails = new Faces();
    this.viaduct(solid, rails);
    this.arches(solid, old);
    const mesh = new THREE.Mesh(solid.geometry(land), structure());
    mesh.castShadow = mesh.receiveShadow = true;
    const fence = new THREE.Mesh(rails.geometry(land), railing()),
      bank = new THREE.Mesh(this.banks(), land.material);
    bank.receiveShadow = bank.castShadow = true;
    // The same as the ground, but pulled forward so that it always covers it
    const over = land.material.clone();
    over.onBeforeCompile = land.material.onBeforeCompile;
    over.customProgramCacheKey = land.material.customProgramCacheKey;
    Object.assign(over, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
    const shadow = new THREE.Mesh(this.shadow(), over);
    shadow.receiveShadow = true;
    this.group.add(mesh, fence, bank, shadow);
    for (const m of [mesh, fence, bank, shadow]) m.matrixAutoUpdate = false;
    const { x, z } = this.road.at(this.length / 2);
    this.middle.set(x, z);
  }

  /** Leave them out when they're too far off, or behind a hill. */
  update(eye: THREE.Vector3): void {
    if (this.seenFrom.distanceTo(eye) < 40) return;
    this.seenFrom.copy(eye);
    this.group.visible =
      Math.hypot(eye.x - this.middle.x, eye.z - this.middle.y) < FAR && this.sights.some((p) => this.inSight(eye, p));
  }

  /** Whether you can see 15 m above this point, a little over the top of the bridge, so that it's there just before it's needed. */
  private inSight(eye: THREE.Vector3, { x, z }: { x: number; z: number }): boolean {
    const top = this.region.rough(x, z) + 15,
      n = Math.ceil(Math.hypot(x - eye.x, z - eye.z) / 50);
    for (let i = 1; i < n; i++) {
      const k = i / n;
      if (this.region.rough(mix(eye.x, x, k), mix(eye.z, z, k)) > mix(eye.y, top, k)) return false;
    }
    return true;
  }

  /** Whether the viaduct or its banks take up this spot, with room to work round them. Nothing tall can grow there. */
  taken(x: number, z: number): boolean {
    if (Math.hypot(x - this.middle.x, z - this.middle.y) > this.length) return false;
    const { along } = this;
    for (let i = 0; i < along.length;) {
      const off = Math.hypot(x - along[i].x, z - along[i].z) - 13;
      if (off < 0) return true;
      i += Math.max(1, Math.floor(off / 8)); // the ones between are too far off to matter
    }
    return false;
  }

  /** Height of the road. On the ground beyond the banks. */
  private height(t: number): number {
    const { heights } = this.plan,
      first = heights[0][0],
      last = heights[heights.length - 1][0],
      y = level(heights, t, 30),
      { x, z } = this.road.at(t),
      up = Math.min((t - first) / 40, (last - t) / 40);
    return up >= 1 ? y : mix(this.region.groundAt(x, z), y, up);
  }

  private viaduct(solid: Faces, rails: Faces): void {
    const { spans, river, abutments } = this.plan,
      { road, length } = this,
      stops = new Set([0, length]);
    for (let t = 0, i = 0; i < spans.length; t += spans[i++]) stops.add(t);
    const piers = [...stops].sort((a, b) => a - b).slice(1, -1);
    // Cut at every pier, and about every 8 m between
    const cuts: number[] = [0];
    for (const stop of [...piers, length]) {
      const from = cuts[cuts.length - 1],
        n = Math.ceil((stop - from) / 8);
      for (let k = 1; k <= n; k++) cuts.push(from + ((stop - from) * k) / n);
    }
    /** Depth of the girders: deeper over the river, and deepest at the pier on its bank. */
    const deep = (t: number) => {
      if (t > river) return 1.5;
      const k = Math.max(0, 1 - Math.abs(t - spans[0]) / (t < spans[0] ? 40 : 30));
      return 1.7 + 1.5 * k * k;
    };
    const slice = (t: number) => {
      const p = road.at(t),
        y = this.height(t),
        kerb = mix(HALF[A_ROAD], KERB, Math.min(t, length - t) / 40);
      return {
        t,
        kerb,
        y,
        rx: p.rx,
        rz: p.rz,
        deep: deep(t),
        on: (u: number, v: number): V => [p.x + p.rx * u, y + v, p.z + p.rz * u],
      };
    };
    const under = 0.42;
    for (let i = 1; i < cuts.length; i++) {
      const a = slice(cuts[i - 1]),
        b = slice(cuts[i]);
      /** A strip along the bridge from (u, v) to (u, v) across it. Its outside is on the left, going from the first to the second. */
      const strip = (
        stuff: number,
        u0: number,
        v0: number,
        u1: number,
        v1: number,
        shade = 0.95,
        dv = 0,
        w0 = u0,
        w1 = u1,
      ) => {
        const wide = Math.hypot(u1 - u0, v1 - v0) || 1,
          flat = stuff === TARMAC;
        solid.quad(
          stuff,
          [a.on(u0, v0 - dv * a.deep), b.on(w0, v0 - dv * b.deep), b.on(w1, v1), a.on(u1, v1)],
          [
            [a.t, flat ? u0 : 0],
            [b.t, flat ? w0 : 0],
            [b.t, flat ? w1 : wide],
            [a.t, flat ? u1 : wide],
          ],
          shade,
        );
      };
      const inner = WEST - BEAM,
        outer = EAST + BEAM;
      // On top: edge beams, footway, road and verge
      strip(TARMAC, -a.kerb, 0, a.kerb, 0, 0.95, 0, -b.kerb, b.kerb);
      strip(PATH, a.kerb, 0.1, inner, 0.1, 0.95, 0, b.kerb, inner);
      strip(PATH, outer, 0.1, -a.kerb, 0.1, 0.95, 0, outer, -b.kerb);
      strip(COPING, inner, 0.2, WEST, 0.2);
      strip(COPING, EAST, 0.2, outer, 0.2);
      strip(COPING, WEST, 0.2, WEST, -0.6);
      strip(COPING, EAST, -0.6, EAST, 0.2);
      // Underneath, where hardly any sky gets in
      strip(CONCRETE, WEST, -SLAB, EAST, -SLAB, under);
      const four = b.t <= river,
        girders = four ? [-4, -1.1, 1.8, 4.9] : [-2.4, 3.7];
      for (const u of girders) {
        const w = 0.3,
          [la, lb] = [a, b].map((q) => -SLAB - q.deep);
        for (const side of [-1, 1]) {
          const face = u + w * side,
            outside = !four || u === girders[side < 0 ? 0 : 3],
            // The deck keeps the sun off the top of each one, or all of it. It nearly runs along them, and a shadow map can't draw that cleanly
            facing = Math.max(0.05, (a.rx * SUN.x + a.rz * SUN.z) * side),
            over = (side > 0 ? WEST - face : face - EAST) * SUN.y,
            shaded = outside ? 0.6 + over / facing + 0.2 : 99,
            cut = (low: number) => Math.max(low, -shaded);
          for (const [ta, tb, ba, bb, sun] of [
            [-SLAB, -SLAB, cut(la), cut(lb), 0],
            [cut(la), cut(lb), la, lb, 1],
          ]) {
            if (ta <= ba && tb <= bb) continue;
            const corners: V[] = [a.on(face, ta), b.on(face, tb), b.on(face, bb), a.on(face, ba)],
              at: [number, number][] = [
                [a.t, -ta],
                [b.t, -tb],
                [b.t, -bb],
                [a.t, -ba],
              ];
            solid.quad(
              STEEL,
              side > 0 ? corners : corners.reverse(),
              side > 0 ? at : at.reverse(),
              outside ? 0.8 : under,
              undefined,
              sun,
            );
          }
        }
        solid.quad(
          STEEL,
          [a.on(u + w, la), b.on(u + w, lb), b.on(u - w, lb), a.on(u - w, la)],
          [
            [a.t, 0],
            [b.t, 0],
            [b.t, 0.6],
            [a.t, 0.6],
          ],
          under,
          undefined,
          0,
        );
      }
      for (const u of [EAST + 0.17, WEST - 0.17])
        rails.quad(
          0,
          [a.on(u, 0.2), b.on(u, 0.2), b.on(u, 0.2 + RAIL), a.on(u, 0.2 + RAIL)],
          [
            [a.t, 0],
            [b.t, 0],
            [b.t, RAIL],
            [a.t, RAIL],
          ],
        );
    }

    for (const t of piers) {
      const p = road.at(t),
        s = slice(t),
        four = t <= river,
        top = -SLAB - s.deep;
      if (four) {
        // A cross-girder carries the four on to two columns
        const e = 0.45,
          at = (u: number, v: number, k: number): V => {
            const [x, y, z] = s.on(u, v);
            return [x + p.rz * k, y, z - p.rx * k];
          };
        for (const k of [-e, e])
          solid.quad(
            STEEL,
            k > 0
              ? [at(-4, top, k), at(4.9, top, k), at(4.9, -SLAB, k), at(-4, -SLAB, k)]
              : [at(4.9, top, k), at(-4, top, k), at(-4, -SLAB, k), at(4.9, -SLAB, k)],
            [
              [0, 0],
              [9, 0],
              [9, 2],
              [0, 2],
            ],
            0.6,
          );
      }
      for (const u of four ? [-2.55, 3.35] : [-2.4, 3.7])
        this.column(solid, p.x + p.rx * u, p.z + p.rz * u, s.y + top, four ? 0.9 : 0.75);
    }

    // The two ends: a wall right across the bank, falling away with it on each side
    for (const [t, half, way, stuff] of [
      [0, abutments[0], 1, STONE],
      [length, abutments[1], -1, CONCRETE],
    ] as const) {
      const p = road.at(t),
        y = this.height(t),
        on = (u: number, v: number, k: number): V => [
          p.x + p.rx * u + p.rz * k * way,
          v,
          p.z + p.rz * u - p.rx * k * way,
        ],
        edge = (u: number) => y + 0.35 - Math.max(0, Math.abs(u) - half) / BANK,
        wing = [0, 2, 4, 6, 8, 10, 12, 14].map((k) => half + k),
        us = [...new Set([...wing.map((u) => -u).reverse(), EAST, WEST, ...wing])];
      for (let i = 1; i < us.length; i++) {
        const [a, b] = way > 0 ? [us[i - 1], us[i]] : [us[i], us[i - 1]],
          foot = (u: number) => this.region.groundAt(on(u, 0, 0.6)[0], on(u, 0, 0.6)[2]) - 0.6,
          [fa, fb] = [foot(a), foot(b)],
          middle = Math.min(a, b) >= EAST && Math.max(a, b) <= WEST,
          // Below the deck in the middle, or it would stand up through the road
          [ta, tb] = middle ? [y - SLAB, y - SLAB] : [Math.max(fa, edge(a)), Math.max(fb, edge(b))];
        if (ta <= fa && tb <= fb) continue;
        solid.quad(
          stuff,
          [on(a, fa, 0.6), on(b, fb, 0.6), on(b, tb, 0.6), on(a, ta, 0.6)],
          [
            [a, fa],
            [b, fb],
            [b, tb],
            [a, ta],
          ],
          middle ? 0.6 : 0.9,
        );
        if (middle) continue;
        solid.quad(
          CONCRETE,
          [on(a, ta, 0.6), on(b, tb, 0.6), on(b, tb, 0), on(a, ta, 0)],
          [
            [a, 0],
            [b, 0],
            [b, 0.6],
            [a, 0.6],
          ],
        );
        solid.quad(
          stuff,
          [on(b, fb, 0), on(a, fa, 0), on(a, ta, 0), on(b, tb, 0)],
          [
            [b, fb],
            [a, fa],
            [a, ta],
            [b, tb],
          ],
        );
      }
    }
  }

  private column(solid: Faces, x: number, z: number, top: number, r: number): void {
    const foot = this.region.groundAt(x, z) - 1.5,
      sides = 12;
    for (let k = 0; k < sides; k++) {
      const [a, b] = [k + 1, k].map((i) => (i / sides) * Math.PI * 2),
        n = [a, b].map((q): V => [Math.cos(q), 0, -Math.sin(q)]),
        on = (i: number, y: number): V => [x + n[i][0] * r, y, z + n[i][2] * r],
        at = (i: number, y: number): [number, number] => [(i ? b : a) * r, y];
      solid.quad(
        CONCRETE,
        [on(0, foot), on(1, foot), on(1, top), on(0, top)],
        [at(0, foot), at(1, foot), at(1, top), at(0, top)],
        [0.85, 0.85, 0.5, 0.5],
        [n[0], n[1], n[1], n[0]],
      );
    }
  }

  /**
   * The viaduct's shadow. Real shadows are drawn only close to the jet, and from further off the viaduct would seem to float. So this is
   * another piece of ground, right where the shadow falls, with no sunlight on it. Close to, the real shadow lies on top of it.
   */
  private shadow(): THREE.BufferGeometry {
    const sheet = new Sheet(),
      n = Math.ceil(this.length / 8);
    for (let i = 0; i <= n; i++) {
      const t = (this.length * i) / n,
        p = this.road.at(t),
        y = this.height(t),
        row: [V, number][] = [];
      // From the underside of one edge to the top of the other. The rims are soft, or they'd flicker far off, and nearly all inside the
      // real shadow, so that close to they don't show
      const sunny = p.rx * SUN.x + p.rz * SUN.z > 0 ? 1 : -1;
      for (const [u, soft] of [
        [EAST, -0.5],
        [EAST, 3],
        [WEST, -3],
        [WEST, 0.5],
      ]) {
        const v = Math.sign(u) === sunny ? 0.2 : -0.6;
        let [x, z] = [p.x + p.rx * u, p.z + p.rz * u];
        const [x0, z0] = [x, z];
        for (let k = 0; k < 3; k++) {
          const fall = (y + v - this.region.groundAt(x, z)) / SUN.y;
          [x, z] = [x0 - SUN.x * fall, z0 - SUN.z * fall];
        }
        [x, z] = [x + p.rx * soft, z + p.rz * soft];
        row.push([[x, this.region.groundAt(x, z) + 0.15, z], u < 0 === soft < 0 ? 1 : 0]);
      }
      sheet.row(
        row.map(([at]) => at),
        row.map(([[x, h, z], sun]) => sun * this.land.sunlit(x, h + 2, z)),
        i > 0,
      );
    }
    return sheet.geometry();
  }

  /** The grass banks that take the road up at each end, over whatever ground is there. */
  private banks(): THREE.BufferGeometry {
    const { heights, abutments } = this.plan,
      sheet = new Sheet(),
      // Metres out from the edge of the flat top, on each side
      out = [16, 12, 8, 4, 0],
      across = [...out.map((d) => [-1, d]), [0, 0], ...out.map((d) => [1, d]).reverse()];
    for (const [from, to, half] of [
      [heights[0][0], 0, abutments[0]],
      [this.length, heights[heights.length - 1][0], abutments[1]],
    ]) {
      const n = Math.ceil((to - from) / 6);
      for (let i = 0; i <= n; i++) {
        const t = from + ((to - from) * i) / n,
          { x, z, rx, rz } = this.road.at(t),
          y = this.height(t),
          row = across.map(([side, d]): V => {
            const px = x + rx * side * (half + d),
              pz = z + rz * side * (half + d),
              ground = this.region.groundAt(px, pz);
            // The sides go under the ground where they meet it, so there's no edge to see
            return [px, d ? Math.max(y - d / BANK, ground - 0.35) : Math.max(y, ground + 0.02), pz];
          });
        sheet.row(
          row,
          row.map((at) => this.land.sunlit(at[0], at[1] + 2, at[2])),
          i > 0,
        );
      }
    }
    return sheet.geometry();
  }

  /** The old bridge: walls with the arches cut out of them, a ring of dressed stone round each, and a buttress and cutwater between. */
  private arches(solid: Faces, { line, heights, arches, width }: ArchesPlan): void {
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
      foot = (t: number) =>
        Math.min(...[-half, half].map((u) => this.region.groundAt(on(t, u, 0)[0], on(t, u, 0)[2]))) - 1.2;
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
}
const structure = () =>
  litMaterial(new THREE.MeshLambertMaterial(), 'bridge', {
    uniforms: { tSoil },
    vpars: 'attribute vec3 aAt; varying vec3 vAt, vB;',
    vert: 'vAt = aAt; vB = position;',
    pars: `uniform sampler2D tSoil; varying vec3 vAt, vB;
      float band(float d, float w, float f){ return max(0., min(d+f*.5,w)-max(d-f*.5,-w))/f; }`,
    albedo: `{
      vec2 A = vAt.xy, f = max(vec2(.02), fwidth(A)); float stuff = floor(vAt.z+.5), fine = 1.-smoothstep(.15,.6,max(f.x,f.y));
      vec3 far = texture2D(tSoil, vB.xz*.0043+.4).rgb; float grain = texture2D(tSoil, A*.11+vB.y*.013).r, streak = texture2D(tSoil, vec2(A.x*.21,A.y*.02)).r;
      vec3 c;
      if (stuff < .5 || stuff > 6.5) {
        c = vec3(.40,.385,.355)*(.80+.40*grain)*(.86+.28*streak);
        // The edge beams are so thin that far off they'd break up into bright dots, so they fade into the road and girders
        if (stuff > 6.5) c = mix(c, vec3(.11,.105,.10), .8*smoothstep(.2,1.,f.y));
      }
      else if (stuff < 1.5) c = mix(vec3(.098,.050,.034), vec3(.140,.076,.050), streak)*(.75+.5*grain);
      else if (stuff < 2.5 || (stuff > 4.5 && stuff < 5.5)) {
        // Rubble in rough courses, and dressed stone round the arches
        bool ring = stuff > 4.5; vec2 size = ring ? vec2(.34,.9) : vec2(.62,.27), g = A/size; g.x += ring ? 0. : h21(vec2(floor(g.y),3.))*7.;
        vec2 e = abs(fract(g)-.5); float own = h21(floor(g)), joint = max(band(.5-e.x,.03,f.x/size.x), ring ? 0. : band(.5-e.y,.06,f.y/size.y));
        c = mix(vec3(.170,.160,.150), vec3(.265,.245,.215), mix(.5,own,fine)*.6+grain*.4)*(.72+.56*grain);
        if (ring) c *= 1.22; c *= 1.-.45*joint*fine;
      } else {
        float t1 = texture2D(tSoil, vB.xz*.041).r, tar = (.74+.52*t1)*(.85+.3*texture2D(tSoil, vB.xz*.0043+.4).a);
        c = (stuff < 3.5 ? vec3(.070,.070,.075) : stuff > 5.5 ? vec3(.118,.112,.104) : vec3(.150,.146,.140))*tar;
        if (stuff < 3.5) {
          // The same dashes and side lines as the road at each end (see roads.ts)
          float dash = abs(fract(A.x/9.+.5)-.5)*9., fl = max(f.x,3.), side = abs(A.y);
          float paint = band(side,.1,f.y)*mix(band(dash,1.5,fl), .333, smoothstep(5.,9.,fl));
          paint += band(side-SIDE,.08,f.y); c = mix(c, vec3(.52,.51,.48), min(1.,paint)*.85);
        }
      }
      diffuseColor.rgb = c;
    }`.replace('SIDE', '3.55'),
  }) as THREE.Material;

/** Galvanised posts and rails with mesh between. How much of each pixel they cover is worked out exactly, so they thin out and never flicker. */
const railing = () =>
  litMaterial(
    new THREE.MeshLambertMaterial({ color: 0x8d9294, transparent: true, side: THREE.DoubleSide, depthWrite: false }),
    'railing',
    {
      vpars: 'attribute vec3 aAt; varying vec3 vAt;',
      vert: 'vAt = aAt;',
      pars: `varying vec3 vAt;
        // The share of a stretch f long that's covered by bars w wide, one every "gap", with one at 0
        float upTo(float x, float w){ return floor(x)*w+min(fract(x),w); }
        float bars(float x, float gap, float w, float f){ x = x/gap+w/gap*.5; f = max(f/gap,.001); return (upTo(x+f*.5,w/gap)-upTo(x-f*.5,w/gap))/f; }`,
      albedo: `{
        vec2 f = max(vec2(.01), fwidth(vAt.xy)); float open = 1.-bars(vAt.x,2.,.10,f.x);
        open *= 1.-bars(vAt.y-.03,.44,.06,f.y); open *= 1.-bars(vAt.x,.1,.012,f.x);
        diffuseColor.a = (1.-open)*(1.-smoothstep(.35,1.1,f.y)); // gone by the time it's a pixel high, or it would flicker
      }`,
    },
  ) as THREE.Material;
