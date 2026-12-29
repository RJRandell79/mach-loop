import * as THREE from 'three';
import { TOUCH } from '../core/device.js';
import type { Region } from '../geography/region.ts';
import { leafMat, pineGeo, poplarGeo } from './foliage.js';
import { litMaterial } from './material.js';
import type { Land } from './land.ts';

/*
 * Trees, planted wherever the map says there is a wood. Each 200 m plot is planted when it comes near and cleared when
 * it falls behind, always the same way. Close by they are full trees; further off, simple cones.
 *
 * Each tree changes from one to the other at its own distance. Coming closer, the full tree grows up inside the cone
 * first, and only then does the cone shrink away, so nothing pops and the wood never thins out. Nearer than that there
 * is no cone at all.
 */
const PLOT = 200,
  GAP = TOUCH ? 15 : 13,
  NEAR = TOUCH ? 420 : 560,
  FAR = TOUCH ? 1500 : 2200;

interface Plot {
  key: string;
  trees: Float32Array; // x, y, z, size, turn, kind, light
  count: number;
  full: THREE.InstancedMesh[] | null;
  cones: THREE.InstancedMesh | null;
}

const cone = (() => {
  const g = new THREE.ConeGeometry(2.3, 9.4, 5, 1, true);
  g.translate(0, 5.1, 0);
  return g.toNonIndexed();
})();

// Trees grow out of the ground at the far edge instead of appearing all at once. Cones also shrink back into it near to
const SPREAD = 0.16, // how much the changeover distance varies from tree to tree, as a share of NEAR
  CONE_GONE = 0.78 * NEAR,
  BOTH = 0.87 * NEAR, // the one distance where a tree and its cone are both full size
  TREE_GONE = 0.97 * NEAR;
const size = (body: string) => ({
  vpars: 'uniform vec2 uEye;',
  vert: `{ float away = distance((modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xz, uEye), own = fract(instanceMatrix[3].x*.37); transformed *= ${body}; }`,
});
const ramp = (from: number, to: number, spread: number) =>
  `smoothstep(${from.toFixed(1)}, ${to.toFixed(1)}, away+own*${spread.toFixed(1)})`;
const treeSize = size(`1.-${ramp(BOTH, TREE_GONE, SPREAD * NEAR)}`),
  coneSize = size(`${ramp(CONE_GONE, BOTH, SPREAD * NEAR)}*(1.-${ramp(FAR * 0.8, FAR, FAR * 0.16)})`);
/** From the middle of a plot to its furthest tree. */
const CORNER = PLOT * 0.72;

export class Woods {
  readonly group = new THREE.Group();
  private readonly plots = new Map<string, Plot>();
  private readonly eye = { value: new THREE.Vector2() };
  private readonly coneMat: THREE.Material;
  private readonly leaves: THREE.Material;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly c = new THREE.Color();

  constructor(
    private readonly region: Region,
    private readonly land: Land,
  ) {
    const uniforms = { uEye: this.eye };
    this.coneMat = litMaterial(new THREE.MeshLambertMaterial({ flatShading: true }), 'cone', {
      uniforms,
      ...coneSize,
      albedo: 'diffuseColor.rgb *= .42+.075*vLp.y;',
    });
    this.leaves = litMaterial((leafMat as THREE.MeshLambertMaterial).clone(), 'leaf-far', {
      uniforms,
      ...treeSize,
      normal: 'normal = normalize(vNormal);',
    });
  }

  update(eye: THREE.Vector3, budget: number): number {
    this.eye.value.set(eye.x, eye.z);
    const ci = Math.floor(eye.x / PLOT),
      cj = Math.floor(eye.z / PLOT),
      reach = Math.ceil(FAR / PLOT),
      todo: [number, number, number][] = [];
    for (let j = -reach; j <= reach; j++)
      for (let i = -reach; i <= reach; i++) {
        const d = Math.hypot((ci + i + 0.5) * PLOT - eye.x, (cj + j + 0.5) * PLOT - eye.z);
        if (d < FAR + 60 && !this.plots.has(`${ci + i},${cj + j}`)) todo.push([d, ci + i, cj + j]);
      }
    todo.sort((a, b) => a[0] - b[0]);
    let used = 0,
      n = 0;
    for (const [, i, j] of todo) {
      if (used >= budget) break;
      used += this.plant(i, j) ? 1 : 0.02;
      n++;
    }
    for (const [key, p] of this.plots) {
      const [i, j] = key.split(',').map(Number),
        d = Math.hypot((i + 0.5) * PLOT - eye.x, (j + 0.5) * PLOT - eye.z);
      if (d > FAR + 400) {
        this.clear(p);
        this.plots.delete(key);
      } else if (p.count) {
        const close = d < NEAR + 150;
        if (close && !p.full) this.grow(p);
        else if (!close && p.full && d > NEAR + 350) this.thin(p);
        if (p.cones) p.cones.visible = d + CORNER > CONE_GONE - SPREAD * NEAR;
      }
    }
    return todo.length - n;
  }

  private plant(i: number, j: number): boolean {
    const key = `${i},${j}`,
      { region } = this,
      x0 = i * PLOT,
      z0 = j * PLOT,
      plot: Plot = { key, trees: new Float32Array(0), count: 0, full: null, cones: null };
    this.plots.set(key, plot);
    // most plots have no wood at all, so look before planting
    let any = false;
    for (let a = 0; a <= 4 && !any; a++)
      for (let b = 0; b <= 4 && !any; b++) any = region.woodsAt(x0 + a * 50, z0 + b * 50) > -30;
    if (!any) return false;
    let seed = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) >>> 0 || 1;
    const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
      out: number[] = [];
    for (let z = 0; z < PLOT; z += GAP)
      for (let x = 0; x < PLOT; x += GAP) {
        const px = x0 + x + r() * GAP * 0.9,
          pz = z0 + z + r() * GAP * 0.9,
          size = r(),
          turn = r(),
          hue = r();
        if (region.woodsAt(px, pz) < 2 || region.isWater(px, pz)) continue;
        const y = region.groundAt(px, pz),
          broad = y < 170 && hue > 0.3 + y / 260;
        out.push(px, y - 0.4, pz, broad ? 1.5 + size * 0.9 : 1.35 + size * 1.0, turn, broad ? 1 : 0, 0);
      }
    plot.count = out.length / 7;
    if (!plot.count) return true;
    const light = this.land.sunlit(x0 + PLOT / 2, region.rough(x0 + PLOT / 2, z0 + PLOT / 2) + 14, z0 + PLOT / 2);
    for (let k = 6; k < out.length; k += 7) out[k] = light;
    plot.trees = Float32Array.from(out);
    plot.cones = this.instances(plot, cone, this.coneMat, null, false);
    return true;
  }

  private instances(
    plot: Plot,
    shape: THREE.BufferGeometry,
    material: THREE.Material,
    kind: number | null,
    shadow: boolean,
  ) {
    const { trees, count } = plot,
      pick: number[] = [];
    for (let i = 0; i < count; i++) if (kind === null || trees[i * 7 + 5] === kind) pick.push(i * 7);
    if (!pick.length) return null;
    const g = new THREE.BufferGeometry();
    for (const k in shape.attributes) g.setAttribute(k, shape.attributes[k]);
    const mesh = new THREE.InstancedMesh(g, material, pick.length),
      light = new Float32Array(pick.length * 2);
    pick.forEach((t, i) => {
      const s = trees[t + 3],
        turn = trees[t + 4],
        broad = trees[t + 5] === 1;
      this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, turn * 6.283);
      this.m.compose(
        new THREE.Vector3(trees[t], trees[t + 1], trees[t + 2]),
        this.q,
        new THREE.Vector3(s, s * (0.9 + ((turn * 7) % 1) * 0.35), s),
      );
      mesh.setMatrixAt(i, this.m);
      const v = (turn * 13) % 1;
      if (material === this.coneMat)
        broad
          ? this.c.setRGB(0.085 + v * 0.1, 0.085 + v * 0.02, 0.03)
          : v > 0.94
            ? this.c.setRGB(0.2, 0.135, 0.04)
            : this.c.setRGB(0.036 + v * 0.018, 0.056 + v * 0.02, 0.026);
      else
        broad
          ? this.c.setHSL(0.21 - v * v * 0.11, 0.3 + v * 0.22, 0.44 + v * 0.12)
          : v > 0.94
            ? this.c.setHSL(0.12, 0.5, 0.56)
            : this.c.setHSL(0.22 + v * 0.07, 0.2, 0.36 + v * 0.14);
      mesh.setColorAt(i, this.c);
      light[i * 2] = trees[t + 6];
      light[i * 2 + 1] = 0.85;
    });
    g.setAttribute('aLight', new THREE.InstancedBufferAttribute(light, 2));
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    mesh.computeBoundingSphere();
    mesh.matrixAutoUpdate = false;
    this.group.add(mesh);
    return mesh;
  }

  private grow(plot: Plot): void {
    plot.full = [
      this.instances(plot, pineGeo, this.leaves, 0, true),
      this.instances(plot, poplarGeo, this.leaves, 1, true),
    ].filter((m) => m !== null);
  }
  private thin(plot: Plot): void {
    for (const m of plot.full || []) this.drop(m);
    plot.full = null;
  }
  private drop(mesh: THREE.InstancedMesh): void {
    this.group.remove(mesh);
    for (const name of Object.keys(mesh.geometry.attributes))
      if (name !== 'aLight') mesh.geometry.deleteAttribute(name); // the shape itself is shared by every plot
    mesh.geometry.dispose();
    mesh.dispose();
  }
  private clear(plot: Plot): void {
    this.thin(plot);
    if (plot.cones) this.drop(plot.cones);
  }
}
