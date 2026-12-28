import * as THREE from 'three';
import { colour, lerp, rng, TAU, Vector3 } from '../core/math.js';
import { litMaterial } from './material.js';
import { tRock } from './textures.js';
/* ───────────────────────── Trees, scrub and boulders ───────────────────
   Foliage sheet: a fan of pine boughs on the left, a leafy clump on the right, a white patch for trunks. */
const tLeaf = (() => {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const q = c.getContext('2d'),
    r = rng(9);
  q.lineCap = 'round';
  for (let k = 0; k < 64; k++) {
    const f = (k * 0.618) % 1,
      ex = 16 + f * 480,
      ey = 512 - 10 - r() * 70 - Math.abs(f - 0.5) * 30,
      sx = 256 + (ex - 256) * 0.03,
      sy = 4,
      n = 58; // boughs, back to front
    q.strokeStyle = 'rgb(70,52,38)';
    q.lineWidth = 2.5;
    q.beginPath();
    q.moveTo(sx, sy);
    q.lineTo(ex, ey);
    q.stroke();
    for (let i = 2; i < n; i++) {
      const t = i / n,
        x = lerp(sx, ex, t),
        y = lerp(sy, ey, t),
        l = (9 + 17 * Math.sin(Math.min(1, t * 1.3) * 2.6)) * (0.7 + r() * 0.6),
        g = 88 + r() * 92 + t * 34,
        a = Math.atan2(ey - sy, ex - sx);
      for (const s of [-1, 1]) {
        q.strokeStyle = `rgb(${(g * 0.86) | 0},${g | 0},${(g * 0.6) | 0})`;
        q.lineWidth = 1.7 + r() * 1.3;
        const b = a + s * (0.55 + r() * 0.35);
        q.beginPath();
        q.moveTo(x, y);
        q.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l);
        q.stroke();
      }
    }
  }
  const lobes = [
    [0, 0, 120],
    [-105, 30, 88],
    [100, 40, 92],
    [-60, -85, 86],
    [70, -80, 84],
    [0, 95, 90],
    [-140, 95, 54],
    [145, -20, 56],
    [5, -135, 60],
  ];
  for (let k = 0; k < 6200; k++) {
    const [lx, ly, lr] = lobes[(r() * lobes.length) | 0],
      a = r() * TAU,
      R = Math.pow(r(), 0.45) * lr * 1.05,
      x = 768 + lx + Math.cos(a) * R,
      y = 258 + ly + Math.sin(a) * R,
      g = 92 + r() * 62 + (1 - (y - 258 - ly + lr) / (2 * lr)) * 78;
    q.fillStyle = `rgb(${(g * 0.98) | 0},${g | 0},${(g * 0.6) | 0})`;
    q.save();
    q.translate(x, y);
    q.rotate(r() * TAU);
    q.beginPath();
    q.ellipse(0, 0, 4 + r() * 6, 2 + r() * 2.8, 0, 0, TAU);
    q.fill();
    q.restore();
  }
  q.fillStyle = '#fff';
  q.fillRect(0, 0, 40, 40);
  // Bleed colour under the transparent pixels so distant leaves keep their colour
  const d = q.getImageData(0, 0, 1024, 512),
    p = d.data;
  for (let i = 0; i < p.length; i += 4)
    if (p[i + 3] < 8) {
      p[i] = 104;
      p[i + 1] = 112;
      p[i + 2] = 66;
      p[i + 3] = 1;
    }
  q.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
})();
class Leafy {
  constructor() {
    this.p = [];
    this.n = [];
    this.u = [];
    this.c = [];
  }
  v(p, n, u, w, c) {
    this.p.push(p.x, p.y, p.z);
    this.n.push(n.x, n.y, n.z);
    this.u.push(u, w);
    this.c.push(c.r, c.g, c.b);
  }
  trunk(a, b, r0, r1, c) {
    const f = (p, k, r) => new Vector3(p.x + Math.cos((k * TAU) / 5) * r, p.y, p.z + Math.sin((k * TAU) / 5) * r);
    for (let k = 0; k < 5; k++) {
      const n = new Vector3(Math.cos(((k + 0.5) * TAU) / 5), 0.1, Math.sin(((k + 0.5) * TAU) / 5)),
        q = [f(a, k, r0), f(a, k + 1, r0), f(b, k + 1, r1), f(b, k, r1)];
      for (const i of [0, 1, 2, 0, 2, 3]) this.v(q[i], n, 0.018, 0.965, c);
    }
    return this;
  }
  card(m, w, h, yaw, tilt, c, lift = 0.8) {
    const e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tilt, yaw, 0, 'YXZ')),
      q = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([x, y]) => [new Vector3((x * w) / 2, (y * h) / 2, 0).applyMatrix4(e), 0.5 + (x + 1) / 4, (y + 1) / 2]);
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const [p, u, t] = q[i],
        n = p.clone().normalize();
      n.y += lift;
      this.v(p.clone().add(m), n.normalize(), u, t, c);
    }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry(),
      a = (k, d, s) => g.setAttribute(k, new THREE.Float32BufferAttribute(d, s));
    a('position', this.p, 3);
    a('normal', this.n, 3);
    a('uv', this.u, 2);
    a('color', this.c, 3);
    return g;
  }
}
export const pineGeo = (() => {
  const b = new Leafy(),
    r = rng(3),
    T = 9;
  b.trunk(new Vector3(0, -0.6, 0), new Vector3(0, 8.6, 0), 0.24, 0.05, colour('#5a4030'));
  for (let t = 0; t < T; t++) {
    const f = t / (T - 1),
      y = 1.7 + f * 7.6,
      R = lerp(2.25, 0.42, Math.pow(f, 0.85)) * (0.88 + r() * 0.24),
      h = lerp(1.55, 1.25, f),
      n = t < 6 ? 7 : 5,
      o = r() * TAU,
      shade = new THREE.Color().setScalar(lerp(0.62, 1.05, f)),
      rim = (k) => {
        const s = 0.82 + 0.36 * ((k * 7.3 + t * 3.1) % 1),
          a = o + (k / n) * TAU;
        return new Vector3(Math.cos(a) * R * s, y - h * (0.8 + 0.35 * ((k * 3.7 + t) % 1)), Math.sin(a) * R * s);
      },
      P = Array.from({ length: n }, (_, k) => rim(k));
    for (let k = 0; k < n; k++) {
      const A = P[k],
        B = P[(k + 1) % n],
        N = (p) => new Vector3(p.x, R * 0.75, p.z).normalize();
      b.v(new Vector3(0, y + 0.25, 0), new Vector3(0, 1, 0), 0.25, 1, shade);
      b.v(B, N(B), 0.495, 0.01, shade);
      b.v(A, N(A), 0.005, 0.01, shade);
    }
  }
  return b.geometry();
})();
export const poplarGeo = (() => {
  const b = new Leafy(),
    r = rng(8);
  b.trunk(new Vector3(0, -0.6, 0), new Vector3(0.2, 4.2, 0.1), 0.26, 0.12, colour('#7a6650'));
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4,
      f = (i + 0.5) / 13,
      y = 2.5 + f * 4.6,
      d = 1.55 * Math.sin(Math.pow(f, 0.8) * Math.PI),
      w = 2.3 + 0.9 * Math.sin(f * Math.PI);
    b.card(
      new Vector3(Math.cos(a) * d, y, Math.sin(a) * d),
      w,
      w * 0.86,
      a + 1.1 + (r() - 0.5),
      (r() - 0.5) * 0.9,
      new THREE.Color().setScalar(0.62 + 0.42 * f),
      0.8,
    );
  }
  return b.geometry();
})();
export const scrubGeo = (() => {
  const b = new Leafy();
  for (const [y, t] of [
    [0, 0.12],
    [1.05, -0.15],
    [2.1, 0.1],
  ])
    b.card(new Vector3(0, 0.42, 0), 1.9, 1.25, y, t, new THREE.Color(1, 1, 1), 1.1);
  return b.geometry();
})();
export const boulderGeo = (() => {
  const g = new THREE.IcosahedronGeometry(1, 2),
    a = g.attributes.position,
    v = new Vector3(),
    r = rng(21),
    cut = Array.from({ length: 11 }, () => [
      new Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(),
      0.62 + r() * 0.26,
    ]);
  for (let i = 0; i < a.count; i++) {
    v.fromBufferAttribute(a, i);
    for (const [n, d] of cut) {
      const k = v.dot(n) - d;
      if (k > 0) v.addScaledVector(n, -k);
    }
    a.setXYZ(i, v.x, v.y * 0.82, v.z);
  }
  g.computeVertexNormals();
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(a.count * 3).fill(1), 3));
  return g;
})();
export const propMat = litMaterial(
  new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }),
  'prop',
  {
    uniforms: { tRock },
    pars: 'uniform sampler2D tRock;',
    albedo: `{ vec2 q = vec2(vLp.x+vLp.z*.9,vLp.y); vec4 a = texture2D(tRock,q*.09), b = texture2D(tRock,vec2(q.x*.05,q.y*.006)+.3); diffuseColor.rgb *= (.50+.95*a.r)*mix(1.12,.70,smoothstep(.42,.68,b.r))*mix(.8,1.,a.a); }`,
  },
);
export const leafMat = litMaterial(
  new THREE.MeshLambertMaterial({
    map: tLeaf,
    vertexColors: true,
    side: THREE.DoubleSide,
    alphaTest: 0.42,
    alphaToCoverage: true,
  }),
  'leaf',
  { normal: 'normal = normalize(vNormal);' },
);
export const boulderMat = litMaterial(
  new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
  'boulder',
  {
    uniforms: { tRock },
    pars: 'uniform sampler2D tRock;',
    albedo: `{ vec4 b = texture2D(tRock, vec2(vLp.x+vLp.z*.8,vLp.y+vLp.z*.35)*.23); diffuseColor.rgb *= (.42+1.15*b.r)*mix(.7,1.,b.a); }`,
  },
);
