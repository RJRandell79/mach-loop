import * as THREE from 'three';
import type { Region } from '../geography/region.ts';
import type { Land } from './land.ts';
import { litMaterial } from './material.js';

const CELL = 20;
/** Whether a building stands within about 20 m, so that nothing is planted through one. */
export function builtUp(bytes: Uint8Array<ArrayBuffer>): (x: number, z: number) => boolean {
  const view = new DataView(bytes.buffer, bytes.byteOffset),
    taken = new Set<number>(),
    key = (i: number, j: number) => (i + 4096) * 8192 + j + 4096;
  for (let i = 0; i + 8 <= bytes.length; i += 8) {
    const c = Math.floor((view.getUint16(i, true) - 32768) / CELL),
      r = Math.floor((view.getUint16(i + 2, true) - 32768) / CELL);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) taken.add(key(c + a, r + b));
  }
  return (x, z) => taken.has(key(Math.floor(x / CELL), Math.floor(z / CELL)));
}

/** Every building near the route, at its real position, size and angle. The height and roof are invented. */
export function buildVillages(region: Region, land: Land, bytes: Uint8Array<ArrayBuffer>): THREE.Mesh {
  const view = new DataView(bytes.buffer, bytes.byteOffset),
    count = (bytes.length / 8) | 0;
  // a unit house: walls from 0 to 1, a pitched roof from 1 to 1.7, along x
  const walls = [
      [-1, -1, 1, -1],
      [1, -1, 1, 1],
      [1, 1, -1, 1],
      [-1, 1, -1, -1],
    ],
    p: number[] = [],
    roof: number[] = [],
    tri = (a: number[], b: number[], c: number[], r: number) => {
      p.push(...a, ...b, ...c);
      roof.push(r, r, r);
    };
  for (const [ax, az, bx, bz] of walls) {
    const a = [ax / 2, -1, az / 2],
      b = [bx / 2, -1, bz / 2],
      c = [bx / 2, 1, bz / 2],
      d = [ax / 2, 1, az / 2];
    tri(a, c, b, 0);
    tri(a, d, c, 0);
  }
  for (const s of [-1, 1]) tri([s / 2, 1, 0.5 * s], [s / 2, 1, -0.5 * s], [s / 2, 1.7, 0], 0);
  for (const s of [-1, 1]) {
    const a = [-0.52 * s, 0.95, 0.56 * s],
      b = [0.52 * s, 0.95, 0.56 * s],
      c = [0.52 * s, 1.7, 0],
      d = [-0.52 * s, 1.7, 0];
    tri(a, b, c, 1);
    tri(a, c, d, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('aRoof', new THREE.Float32BufferAttribute(roof, 1));
  g.computeVertexNormals();
  const material = litMaterial(new THREE.MeshLambertMaterial({ flatShading: true, side: THREE.DoubleSide }), 'house', {
      vpars: 'attribute float aRoof; varying float vRoof;',
      vert: 'vRoof = aRoof;',
      pars: 'varying float vRoof;',
      albedo:
        'diffuseColor.rgb = vRoof > .5 ? vec3(.075,.075,.088)*(.8+.5*diffuseColor.g) : diffuseColor.rgb*(1.-.75*step(.18,vLp.y)*step(vLp.y,.62)*step(.55,fract(vLp.x*3.+.27))*step(.55,fract(vLp.z*2.+.27)));',
    }),
    mesh = new THREE.InstancedMesh(g, material, count),
    light = new Float32Array(count * 2),
    m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const x = view.getUint16(i * 8, true) - 32768,
      z = view.getUint16(i * 8 + 2, true) - 32768,
      l = view.getUint8(i * 8 + 4),
      w = view.getUint8(i * 8 + 5),
      turn = (view.getUint8(i * 8 + 6) / 255) * Math.PI,
      pick = ((i * 7919) % 97) / 97,
      tall = Math.min(9, 3.2 + w * 0.16 + pick * 1.6),
      y = region.groundAt(x, z);
    m.compose(
      new THREE.Vector3(x, y, z),
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, turn),
      new THREE.Vector3(l, tall, w),
    );
    mesh.setMatrixAt(i, m);
    // slate stone, whitewash and the odd render
    mesh.setColorAt(
      i,
      pick < 0.55
        ? c.setRGB(0.2 + pick * 0.1, 0.185 + pick * 0.1, 0.175 + pick * 0.09)
        : pick < 0.9
          ? c.setRGB(0.68, 0.65, 0.58)
          : c.setRGB(0.5, 0.38, 0.27),
    );
    light[i * 2] = land.sunlit(x, y + 5, z);
    light[i * 2 + 1] = 0.9;
  }
  g.setAttribute('aLight', new THREE.InstancedBufferAttribute(light, 2));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  mesh.matrixAutoUpdate = false;
  return mesh;
}
