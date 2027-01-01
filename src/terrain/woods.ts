import * as THREE from 'three';
import { TOUCH } from '../core/device.js';
import type { Region } from '../geography/region.ts';
import { larch, TREES_TO } from './canopy.ts';
import { type Edge, edges } from './fields.ts';
import { leafSheet } from './leaves.ts';
import { litMaterial } from './material.js';
import type { Built } from './homes.ts';
import type { Land } from './land.ts';
import { farBroad, farPine, FOOT, hedge, nearBroad, nearPine } from './shapes.ts';
import type { Survey } from './survey.ts';
import { B_ROAD, type Roads } from './roads.ts';
import { tSoil } from './textures.js';

/*
 * Everything that grows: woods wherever the map says there is one, hedges and single trees along the field edges, and
 * bushes on the river banks. Where there's a survey, the hedges and trees outside the woods are the real ones. Each 200 m plot is planted when it comes near and cleared when it falls behind, always the
 * same way.
 *
 * Close by they are leafy trees; further off, solid ones with the same outline. Each tree changes from one to the other
 * at its own distance. Coming closer, the leafy tree grows up inside the solid one first, and only then does that shrink
 * away, so nothing pops and the wood never thins out. Hedges sink into the line painted on the ground.
 */
export const PLOT = 200;
const GAP = TOUCH ? 13 : 12,
  NEAR = TOUCH ? 420 : 560,
  FAR = TREES_TO,
  HEDGES = TOUCH ? 900 : 1300,
  // Shadows are drawn up to 190 m from the jet, and the low sun stretches a tall tree's to about 150 m
  SHADED = 500,
  // How far to fly before looking again at what's needed. Every distance here has more than this to spare
  STRIDE = 20,
  // With less than this many metres to spare, building starts to hurry
  HURRY = 120;

const PINE = 0,
  BROAD = 1,
  BUSH = 2,
  LOW = 3; // a bush too small to see from far off, so it has no solid one to take over from, and no shadow
const TREE = 9, // x, y, z, size, turn, kind, light, and for a surveyed one its real height and half its width, or 0
  PIECE = 8; // x, y, z of one end, x, y, z of the other, light, and the height if it's known, or 0

interface Plot {
  x: number;
  z: number;
  trees: Float32Array;
  hedges: Float32Array;
  far: THREE.InstancedMesh[];
  near: THREE.InstancedMesh[] | null;
  row: THREE.InstancedMesh | null;
}
type Steps<T = void> = Generator<undefined, T>;
/** Plots go by one number, which is quicker to look up than a pair, and so do their three jobs: planting, leafy trees and hedges. */
const named = (i: number, j: number) => ((i + 2048) * 4096 + j + 2048) * 4;
/** Something to build. It's done in small steps, so that it can stop when a frame has no more time for it and carry on in the next. */
interface Job {
  what: number;
  x: number;
  z: number;
  /** How much further the jet can fly before it would be missed. */
  spare: number;
  steps: () => Steps;
}

const SPREAD = 0.16, // how much the changeover distance varies from tree to tree, as a share of NEAR
  FAR_GONE = 0.78 * NEAR,
  BOTH = 0.87 * NEAR, // the one distance where both kinds of tree are full size
  NEAR_GONE = 0.97 * NEAR;
const size = (body: string, axis = '', before = '') => ({
  vpars: 'uniform vec2 uEye;',
  vert: `${before}{ float away = distance((modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xz, uEye), own = fract((modelMatrix[3].x+instanceMatrix[3].x)*.37); transformed${axis} *= ${body}; }`,
});
const ramp = (from: number, to: number, spread: number) =>
  `smoothstep(${from.toFixed(1)}, ${to.toFixed(1)}, away+own*${spread.toFixed(1)})`;
/**
 * No two trees alike, from one shape: each is pulled towards a spire or a cone, flattened a little one way, and has its boughs moved up or down.
 * It goes by where the tree stands, so the leafy one, the solid one and its shadow all agree.
 */
const OWN = `{ vec2 own = fract((modelMatrix[3].xz+instanceMatrix[3].xz)*vec2(.53,.71)); float up = position.y;
  transformed.xz *= (1.+(own.x-.5)*(.5-up*.11))*(1.+vec2(.36,-.36)*(own.y-.5));
  transformed.y += sin(up*1.15+own.y*6.283)*.34*clamp(up*.5,0.,1.); }
`;
const nearSize = size(`1.-${ramp(BOTH, NEAR_GONE, SPREAD * NEAR)}`, '', OWN),
  farSize = size(`${ramp(FAR_GONE, BOTH, SPREAD * NEAR)}*(1.-${ramp(FAR * 0.8, FAR, FAR * 0.16)})`, '', OWN),
  hedgeSize = size(`1.-${ramp(HEDGES * 0.7, HEDGES * 0.95, HEDGES * 0.1)}`, '.y');
/** A guess at how much is broadleaved, for the odd clump of trees too far from any wood for the forest inventory to say. */
const guess = (x: number, z: number, y: number) => {
  const stand = Math.sin(x * 0.0043 + 1.4 * Math.sin(z * 0.0031 + 2)) + Math.sin(z * 0.0052 + 0.7);
  return y > 190 ? 0.02 : stand > 0.55 ? 0.85 : 0.1;
};
/**
 * How far a tree in a wood reaches from its trunk. One here stands for several real ones, so a young wood's are wider than they would be, or
 * it would be all gaps.
 */
const spreadOf = (tall: number) => Math.min(7.2, 4.1 + tall * 0.115);
/** What's after the decimal point, from 0 to 1 for negative numbers too. */
const fraction = (v: number) => v - Math.floor(v);
/** Whether the ground on both sides of an invented field edge is surveyed. */
const bothSides = (survey: Survey, { x0, z0, x1, z1 }: Edge) => {
  const x = (x0 + x1) / 2,
    z = (z0 + z1) / 2,
    long = Math.max(0.1, Math.hypot(x1 - x0, z1 - z0)),
    a = ((z1 - z0) / long) * 3,
    b = ((x1 - x0) / long) * 3;
  return survey.real(x + a, z - b) && survey.real(x - a, z + b);
};
/** From the middle of a plot to its furthest corner. */
const CORNER = PLOT * 0.72;

export class Woods {
  readonly group = new THREE.Group();
  private readonly plots = new Map<number, Plot>();
  private readonly looked = new THREE.Vector2(Infinity, Infinity);
  /** What there is to build, with the most urgent last. */
  private jobs: Job[] = [];
  private busy: { job: Job; steps: Steps } | null = null;
  private readonly eye = { value: new THREE.Vector2() };
  private readonly solid: THREE.Material;
  private readonly leaves: THREE.Material;
  private readonly hedging: THREE.Material;
  /**
   * The solid trees cast the shadows for the leafy ones too. Drawing thousands of see-through leaves again just for their
   * shadow cost more than drawing the trees. It's a little slimmer than the tree, so the sunny side isn't in its own shadow.
   */
  private readonly shade = Object.assign(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), {
    onBeforeCompile(shader: { vertexShader: string }) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\n${OWN}transformed.xz *= .8;`,
      );
    },
    customProgramCacheKey: () => 'tree-shade',
  });
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly c = new THREE.Color();

  constructor(
    private readonly region: Region,
    private readonly land: Land,
    private readonly built: Built,
    private readonly roads: Roads,
    private readonly survey?: Survey,
  ) {
    const uniforms = { uEye: this.eye, tSoil },
      // A patch of soil, stood on end, passes for leaves with light and shade between them
      leafy = (scale: number, shade: string) => ({
        pars: 'uniform sampler2D tSoil;',
        albedo: `{ float a = texture2D(tSoil, vec2(vLp.x+vLp.z*.7, vLp.y+vLp.z*.4)*${scale}).r; diffuseColor.rgb *= ${shade}; }`,
      });
    this.solid = litMaterial(new THREE.MeshLambertMaterial({ vertexColors: true }), 'cone', {
      uniforms,
      ...leafy(0.16, '.12+3.4*a*a'),
      ...farSize,
    });
    this.hedging = litMaterial(new THREE.MeshLambertMaterial({ vertexColors: true }), 'leaf-hedge', {
      uniforms,
      ...leafy(0.12, '.25+1.55*a'),
      ...hedgeSize,
    });
    this.leaves = litMaterial(
      new THREE.MeshLambertMaterial({
        map: leafSheet(),
        vertexColors: true,
        side: THREE.DoubleSide,
        alphaTest: 0.42,
        alphaToCoverage: true,
      }),
      'leaf-far',
      { uniforms, ...nearSize, normal: 'normal = normalize(vNormal);' },
    );
  }

  /**
   * Build whatever is most urgent, for up to this many milliseconds. A slow phone, or a fast jet, can fall behind at that, so it takes up to
   * five times as long as something comes close to being missed. Returns how many things are still to do.
   */
  update(eye: THREE.Vector3, budget: number): number {
    const began = performance.now();
    this.eye.value.set(eye.x, eye.z);
    if (this.looked.distanceTo(this.eye.value) >= STRIDE) this.look();
    const spare = Math.min(this.busy?.job.spare ?? Infinity, this.jobs.at(-1)?.spare ?? Infinity),
      end = began + budget * Math.min(5, Math.max(1, 1 + (HURRY - spare) / 30));
    while (this.busy || this.jobs.length) {
      if (!this.busy) {
        const job = this.jobs.pop()!;
        this.busy = { job, steps: job.steps() };
      }
      if (this.busy.steps.next().done) this.busy = null;
      if (performance.now() >= end) break;
    }
    return this.jobs.length + (this.busy ? 1 : 0);
  }

  private away(p: { x: number; z: number }): number {
    return Math.hypot(p.x - this.eye.value.x, p.z - this.eye.value.y);
  }

  /** See what's needed from here, and clear what's been left behind. */
  private look(): void {
    const { plots, eye } = this,
      ci = Math.floor(eye.value.x / PLOT),
      cj = Math.floor(eye.value.y / PLOT),
      reach = Math.ceil(FAR / PLOT);
    this.looked.copy(eye.value);
    this.jobs = [];
    if (this.busy && this.away(this.busy.job) > FAR + 400) this.busy = null; // nothing is on show until it's finished
    for (const [key, p] of plots) {
      const d = this.away(p);
      if (d > FAR + 400) {
        this.clear(p);
        plots.delete(key);
        continue;
      }
      if (p.near && d > NEAR + 350) p.near = this.drop(p.near);
      if (p.row && d > HEDGES + 350) p.row = this.drop([p.row]);
      this.dress(p);
      this.detail(key, p);
    }
    for (let j = cj - reach; j <= cj + reach; j++)
      for (let i = ci - reach; i <= ci + reach; i++) {
        const key = named(i, j);
        if (plots.has(key)) continue;
        const at = { x: (i + 0.5) * PLOT, z: (j + 0.5) * PLOT },
          d = this.away(at);
        // The solid trees grow from nothing at FAR to full size at 0.8 of it, so a late one wouldn't show much until about halfway
        if (d < FAR + 60) this.want({ what: key, ...at, spare: d - FAR * 0.92, steps: () => this.plant(i, j) });
      }
    this.jobs.sort((a, b) => b.spare - a.spare);
  }

  private want(job: Job): void {
    if (this.busy?.job.what !== job.what) this.jobs.push(job);
  }

  /** The leafy trees and hedges of a plot that's near enough to need them. There are 150 m to spare before either could be missed. */
  private detail(key: number, p: Plot): void {
    const d = this.away(p),
      { x, z } = p;
    if (!p.near && p.trees.length && d < NEAR + 150)
      this.want({ what: key + 1, x, z, spare: d - NEAR, steps: () => this.grow(p) });
    if (!p.row && p.hedges.length && d < HEDGES + 150)
      this.want({ what: key + 2, x, z, spare: d - HEDGES, steps: () => this.lay(p) });
  }

  /** Close to the jet the solid trees only cast shadows, and far from it nothing here does. */
  private dress(p: Plot): void {
    const d = this.away(p),
      shaded = d < SHADED,
      seen = d + CORNER + STRIDE > FAR_GONE - SPREAD * NEAR;
    if (p.row) p.row.castShadow = shaded;
    for (const m of p.far) {
      m.castShadow = shaded;
      m.visible = shaded || seen;
      m.userData.seen = seen;
    }
  }

  private *plant(i: number, j: number): Steps {
    const { region, built, roads, survey } = this,
      x0 = i * PLOT,
      z0 = j * PLOT,
      key = named(i, j),
      plot: Plot = {
        x: x0 + PLOT / 2,
        z: z0 + PLOT / 2,
        trees: new Float32Array(0),
        hedges: new Float32Array(0),
        far: [],
        near: null,
        row: null,
      };
    // most plots have no wood at all, and many no fields either, so look before planting
    let wood = false,
      low = 1e9,
      water = -64;
    for (let a = 0; a <= 4; a++)
      for (let b = 0; b <= 4; b++) {
        const x = x0 + a * 50,
          z = z0 + b * 50;
        wood ||= region.woodsAt(x, z) > -30;
        low = Math.min(low, region.rough(x, z));
        water = Math.max(water, region.waterAt(x, z));
      }
    const fields = low < 230;
    const here = survey?.touches(x0, z0) ? survey : null;
    if (!wood && !fields && !here) return void this.plots.set(key, plot);
    yield;
    let seed = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) >>> 0 || 1;
    const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
      trees: number[] = [],
      hedges: number[] = [],
      light = new Float32Array(16).fill(-1),
      // how sunny it is, worked out once for each 50 m
      sun = (x: number, z: number) => {
        const a = Math.min(3, Math.max(0, Math.floor((x - x0) / 50))),
          b = Math.min(3, Math.max(0, Math.floor((z - z0) / 50))),
          k = b * 4 + a,
          cx = x0 + a * 50 + 25,
          cz = z0 + b * 50 + 25;
        return light[k] < 0 ? (light[k] = this.land.sunlit(cx, region.rough(cx, cz) + 10, cz)) : light[k];
      };
    if (wood)
      for (let z = 0; z < PLOT; z += GAP, yield)
        for (let x = 0; x < PLOT; x += GAP) {
          const px = x0 + x + r() * GAP * 0.9,
            pz = z0 + z + r() * GAP * 0.9,
            size = r(),
            turn = r(),
            hue = r();
          const felled = region.treesAt(px, pz) < 2;
          if (felled && (region.woodsAt(px, pz) < 4 || region.treesAt(px, pz) > -5)) continue;
          if (region.isWater(px, pz) || built.inside(px, pz, 3)) continue;
          // Branches can reach over a lane, but the bigger roads have a verge
          const clear = roads.clear(px, pz);
          if (clear < 1.5 || (clear < 4 && roads.clear(px, pz, B_ROAD) < 4)) continue;
          const y = region.groundAt(px, pz);
          if (felled) {
            // Birch seeds itself in a clearing, in drifts. The survey saw nothing here over 3 m, and that was in 2022. This is a guess at
            // what it has come to since
            const drift = Math.sin(px * 0.031 + 1.9 * Math.sin(pz * 0.023)) * Math.sin(pz * 0.037 + 0.6),
              small = size < 0.6;
            if (hue < 0.07 + 1.9 * Math.max(0, drift - 0.25)) {
              const tall = small ? 1 + size * 2.5 : 1.5 + size * 3;
              trees.push(px, y, pz, 1, turn, small ? BUSH : BROAD, sun(px, pz), tall, 1.1 + tall * 0.3);
            }
            continue;
          }
          const // The inventory comes in 32 m squares, so look a little to one side or the other, or they'd show
            broad = hue < (region.broadAt(px + (turn - 0.5) * 28, pz + (size - 0.5) * 28) ?? guess(px, pz, y)),
            // No wood is all one height. Planted ones are close to it
            tall = region.tallAt(px, pz) * (broad ? 0.78 + size * 0.4 : 0.86 + size * 0.28);
          trees.push(px, y - 0.4, pz, 1, turn, broad ? BROAD : PINE, sun(px, pz), Math.max(3, tall), spreadOf(tall));
        }
    if (fields) {
      const clear = (x: number, z: number) =>
        region.woodsAt(x, z) < -3 && region.waterAt(x, z) < -4 && !region.onRoad(x, z) && !built.block(x, z);
      let n = 0;
      for (const e of edges(x0, z0, PLOT)) {
        if (++n % 8 === 0) yield;
        const gap = r(),
          single = r(),
          size = r(),
          x = (e.x0 + e.x1) / 2,
          z = (e.z0 + e.z1) / 2,
          y = region.groundAt(x, z);
        // Fields give way to open hill where the ground shader stops drawing them. Most edges are hedged, some have only
        // the odd bush and tree, and all have gaps for gates
        if (y > 165 + e.kind * 60 || !clear(x, z)) continue;
        if (here && bothSides(here, e)) continue;
        const slope = Math.hypot(
          region.rough(x + 25, z) - region.rough(x - 25, z),
          region.rough(x, z + 25) - region.rough(x, z - 25),
        );
        if (slope > 50 * (0.2 + 0.1 * e.kind)) continue;
        const bare = e.kind > 0.72;
        if (!bare && gap > 0.06)
          hedges.push(e.x0, region.groundAt(e.x0, e.z0), e.z0, e.x1, region.groundAt(e.x1, e.z1), e.z1, sun(x, z), 0);
        if (single < 0.055) trees.push(x, y - 0.4, z, 0.9 + size * 0.8, single * 18, BROAD, sun(x, z), 0, 0);
        else if (bare && single < 0.3) trees.push(x, y, z, 0.35 + size * 0.35, size, BUSH, sun(x, z), 0, 0);
      }
      // Bushes and small trees lean over the water in places
      if (water > -45)
        for (let z = 0; z < PLOT; z += 9, yield)
          for (let x = 0; x < PLOT; x += 9) {
            const px = x0 + x + r() * 8,
              pz = z0 + z + r() * 8,
              chance = r(),
              size = r(),
              w = region.waterAt(px, pz);
            if (w < -11 || w > -3.5 || region.onRoad(px, pz) || built.block(px, pz) || here?.real(px, pz)) continue;
            // in clumps, not evenly
            const clump = 0.5 + 0.5 * Math.sin(px * 0.021 + 1.7 * Math.sin(pz * 0.017)) * Math.sin(pz * 0.026);
            if (chance > (clump - 0.12) * 0.75) continue;
            const tree = size > 0.86;
            trees.push(
              px,
              region.groundAt(px, pz) - (tree ? 0.4 : 0),
              pz,
              tree ? 1 : 0.35 + size * 0.45,
              chance * 9,
              tree ? BROAD : BUSH,
              sun(px, pz),
              0,
              0,
            );
          }
    }
    if (here) {
      const real = here.standing(x0, z0);
      let n = 0;
      yield;
      // The survey tool only knew the map's blocks, so it took some houses outside them for trees or hedges
      for (const { x0: ax, z0: az, x1: bx, z1: bz, tall } of real.hedges) {
        if (++n % 16 === 0) yield;
        if (built.inside((ax + bx) / 2, (az + bz) / 2)) continue;
        hedges.push(
          ax,
          region.groundAt(ax, az),
          az,
          bx,
          region.groundAt(bx, bz),
          bz,
          sun((ax + bx) / 2, (az + bz) / 2),
          tall,
        );
      }
      for (const { x, z, tall, wide, full } of real.trees) {
        if (++n % 16 === 0) yield;
        if (built.inside(x, z)) continue;
        // The survey gives the height and spread. It can't tell an oak from a spruce, so that's a guess: open ones are
        // broadleaved, and close-packed ones are like the wood nearby, if there is one
        const turn = (x * 0.37 + z * 0.73) % 1,
          y = region.groundAt(x, z),
          kind =
            tall < 3.6
              ? BUSH
              : full > 0.7 && fraction(x * 0.61 + z * 0.29) > Math.max(0.6, region.broadAt(x, z) ?? guess(x, z, y))
                ? PINE
                : BROAD;
        // Its foot goes well into the ground, because the trees here are leafy nearly all the way down
        trees.push(
          x,
          y - (kind === BROAD ? 0.4 + tall * 0.06 : kind === PINE ? 0.4 : 0),
          z,
          1,
          Math.abs(turn),
          kind,
          sun(x, z),
          tall,
          wide,
        );
      }
    }
    if (here)
      for (const { x, z, tall, wide } of here.standing(x0, z0).low)
        if (!built.inside(x, z))
          trees.push(x, region.groundAt(x, z), z, 1, fraction(x * 0.37 + z * 0.73), LOW, sun(x, z), tall, wide);
    plot.trees = Float32Array.from(trees);
    plot.hedges = Float32Array.from(hedges);
    if (trees.length) plot.far = yield* this.stand(plot, farPine, farBroad, this.solid);
    for (const m of plot.far) {
      const { count } = m;
      m.customDepthMaterial = this.shade;
      // Close to the jet these only cast shadows, so leave them out of the picture itself
      m.onBeforeRender = () => void (m.count = m.userData.seen === false ? 0 : count);
      m.onAfterRender = () => void (m.count = count);
      this.group.add(m);
    }
    this.plots.set(key, plot);
    this.dress(plot);
    this.detail(key, plot);
  }

  private *grow(plot: Plot): Steps {
    const near = yield* this.stand(plot, nearPine, nearBroad, this.leaves);
    for (const m of near) {
      m.receiveShadow = true;
      m.renderOrder = 1; // after everything solid, so that hidden leaves are never worked out
      this.group.add(m);
    }
    plot.near = near;
  }

  /** One lot of conifers and one of broadleaves and bushes. */
  private *stand(
    plot: Plot,
    pine: THREE.BufferGeometry,
    broad: THREE.BufferGeometry,
    material: THREE.Material,
  ): Steps<THREE.InstancedMesh[]> {
    const { trees } = plot,
      pick: number[][] = [[], []],
      meshes: THREE.InstancedMesh[] = [];
    for (let t = 0; t < trees.length; t += TREE)
      if (trees[t + 5] !== LOW || material === this.leaves) pick[trees[t + 5] === PINE ? 0 : 1].push(t);
    for (const [n, list] of pick.entries()) {
      if (!list.length) continue;
      const mesh = this.instances(n ? broad : pine, material, list.length, (i) => trees[list[i] + 6]);
      for (const [i, t] of list.entries()) {
        if (i % 32 === 31) yield;
        const s = trees[t + 3],
          turn = trees[t + 4] % 1,
          kind = trees[t + 5],
          known = trees[t + 7],
          // The shapes are 10 m tall for a conifer, and 6.65 m for a broadleaf or its crown alone
          tall = known
            ? (known * (kind === BROAD ? 1.06 : 1) + (kind === LOW ? 0.1 : 0.4)) /
              [10, 6.65, 6.65 - FOOT, 6.65 - FOOT][kind]
            : kind === BUSH
              ? 0.7
              : 0.9 + ((turn * 7) % 1) * 0.35,
          wide = known ? trees[t + 8] / (kind === PINE ? 2.55 : 3.15) : kind === BROAD ? 1 : 1.25;
        this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, turn * 6.283);
        this.m.compose(
          // a bush is a broadleaf's crown, with the trunk below ground
          new THREE.Vector3(trees[t], trees[t + 1] - (kind >= BUSH ? FOOT * s * tall : 0), trees[t + 2]),
          this.q,
          new THREE.Vector3(s * wide, s * tall, s * wide),
        );
        mesh.setMatrixAt(i, this.m);
        mesh.setColorAt(i, this.tint(kind, trees[t], trees[t + 2], (turn * 13) % 1, material === this.solid));
      }
      meshes.push(this.place(mesh, plot));
      yield;
    }
    return meshes;
  }

  /** Late autumn: dark spruce, stands of larch turning gold, and broadleaves from green to russet. */
  private tint(kind: number, x: number, z: number, v: number, solid: boolean): THREE.Color {
    const { c } = this,
      stand = larch(x, z);
    if (kind === PINE)
      stand > 0.62 + v * 0.35 || v > 0.97
        ? c.setRGB(0.21 + v * 0.05, 0.15 + v * 0.03, 0.035)
        : c.setRGB(0.03 + v * 0.022, 0.062 + v * 0.026, 0.024 + v * 0.008);
    else if (kind === LOW)
      c.setRGB(0.062 + v * 0.1, 0.085 + v * 0.06, 0.03); // from bramble to dry rushes
    else if (v > 0.86) c.setRGB(0.17, 0.1 + (v - 0.86) * 0.35, 0.03);
    else c.setRGB(0.05 + v * 0.075, 0.09 + v * 0.045, 0.026);
    // The leafy ones are multiplied by the colour of the foliage sheet, dark and rather green, so they start out lighter and less so
    const k = solid ? 0 : kind === PINE ? 4.1 : 5.3;
    return k ? c.setRGB(c.r * k * 1.12, c.g * k, c.b * k * 1.8) : c;
  }

  /** A row of hedge, each piece laid along the ground from end to end. */
  private *lay(plot: Plot): Steps {
    const { hedges } = plot,
      n = hedges.length / PIECE,
      mesh = this.instances(hedge, this.hedging, n, (i) => hedges[i * PIECE + 6]),
      x = new THREE.Vector3(),
      y = new THREE.Vector3(0, 1, 0),
      z = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      if (i % 32 === 31) yield;
      const [x0, y0, z0, x1, y1, z1, , known] = hedges.subarray(i * PIECE, i * PIECE + PIECE),
        long = Math.max(1, Math.hypot(x1 - x0, z1 - z0)),
        // Height, width and colour drift along the row, so that no piece stands out from the next
        v = 0.5 + 0.5 * Math.sin(x0 * 0.043 + z0 * 0.031) * Math.cos(z0 * 0.057 - x0 * 0.012),
        w = 0.5 + 0.5 * Math.sin(x0 * 0.019 - z0 * 0.027 + 2),
        tall = known ? known / 1.9 : 0.9 + v * 0.5,
        thick = known ? 0.6 + known * 0.22 + v * 0.2 : 0.95 + v * 0.55;
      x.set(x1 - x0, y1 - y0, z1 - z0).multiplyScalar((long + 1.4) / long / 10);
      z.set(z0 - z1, 0, x1 - x0).multiplyScalar(thick / long);
      this.m.makeBasis(x, y.setLength(tall), z);
      this.m.setPosition((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      mesh.setMatrixAt(i, this.m);
      mesh.setColorAt(i, this.c.setRGB(0.055 + w * w * 0.075, 0.084 + w * 0.02, 0.026));
    }
    mesh.receiveShadow = true;
    plot.row = this.place(mesh, plot);
    this.group.add(mesh);
    this.dress(plot);
  }

  private instances(
    shape: THREE.BufferGeometry,
    material: THREE.Material,
    count: number,
    sun: (i: number) => number,
  ): THREE.InstancedMesh {
    const g = new THREE.BufferGeometry(),
      light = new Float32Array(count * 2);
    for (const k in shape.attributes) g.setAttribute(k, shape.attributes[k]);
    for (let i = 0; i < count; i++) {
      light[i * 2] = sun(i);
      light[i * 2 + 1] = 0.85;
    }
    g.setAttribute('aLight', new THREE.InstancedBufferAttribute(light, 2));
    return new THREE.InstancedMesh(g, material, count);
  }
  /** Stand a mesh in the middle of its plot. Plots are drawn nearest first, and that goes by where each mesh stands. */
  private place(mesh: THREE.InstancedMesh, { x, z }: Plot): THREE.InstancedMesh {
    const m = mesh.instanceMatrix.array;
    for (let i = 0; i < m.length; i += 16) {
      m[i + 12] -= x;
      m[i + 14] -= z;
    }
    mesh.position.set(x, 0, z);
    mesh.updateMatrix();
    mesh.computeBoundingSphere();
    mesh.matrixAutoUpdate = false;
    return mesh;
  }

  private drop(meshes: THREE.InstancedMesh[]): null {
    for (const mesh of meshes) {
      this.group.remove(mesh);
      for (const name of Object.keys(mesh.geometry.attributes))
        if (name !== 'aLight') mesh.geometry.deleteAttribute(name); // the shape itself is shared by every plot
      mesh.geometry.dispose();
      mesh.dispose();
    }
    return null;
  }
  private clear(plot: Plot): void {
    this.drop([...plot.far, ...(plot.near || []), ...(plot.row ? [plot.row] : [])]);
  }
}
