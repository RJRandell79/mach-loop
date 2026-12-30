import * as THREE from 'three';
import type { Region } from '../geography/region.ts';
import { SUN } from '../weather/sun.js';
import {
  CONCRETE,
  COPING,
  Faces,
  type Heights,
  level,
  PATH,
  Path,
  railing,
  Sheet,
  STEEL,
  STONE,
  structure,
  TARMAC,
  type V,
} from './bridge-parts.ts';
import type { Land } from './land.ts';
import { A_ROAD, HALF, type Line } from './roads.ts';
import { type ArchesPlan, buildArches } from './stone-bridge.ts';

/*
 * Bridges, built once from a few figures when the course loads. A viaduct follows the road map's own line, wherever that is marked as
 * raised, so the road runs on to it without a step. The grass banks up to it are drawn with the ground's material, which paints the road and
 * the fields by position alone, so they carry straight on over the banks.
 */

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

const FAR = 5500,
  // Across the viaduct, from the middle of the road. East is negative and west, with the footway, is positive
  EAST = -5.6,
  WEST = 7.5,
  BEAM = 0.35,
  KERB = 4.65,
  SLAB = 0.45,
  RAIL = 1.4,
  /** How far the grass banks go out for each metre down. */
  BANK = 2;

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
  private ready = false;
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
    buildArches(solid, region, old);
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
    // Drawn once wherever you are, behind the loading screen. Otherwise the phone would stop to prepare them when they first come in sight
    for (const m of [mesh, fence, bank, shadow]) {
      m.matrixAutoUpdate = m.frustumCulled = false;
      m.onAfterRender = () => {
        m.frustumCulled = this.ready = true;
        m.onAfterRender = () => {};
      };
    }
    const { x, z } = this.road.at(this.length / 2);
    this.middle.set(x, z);
  }

  /** Leave them out when they're too far off, or behind a hill. */
  update(eye: THREE.Vector3): void {
    if (!this.ready || this.seenFrom.distanceTo(eye) < 40) return;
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
}
