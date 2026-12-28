import * as THREE from 'three';
import { Build } from '../../core/build.js';
import { TOUCH } from '../../core/device.js';
import { clamp, colour, lerp, matrix, rng, smoothstep, TAU, Vector3 } from '../../core/math.js';
import { scene } from '../../core/stage.js';
import { glow } from '../../effects/glow.js';
import { groundAt, KC, MX, MY, NM, noise, section, sunlit } from './geology.js';
import { waterMat, waterU } from './river.js';
import { rockMat } from './rock.js';
import { centreAt, DZ, LOOP, loopCentreAt, loopSlopeAt, MOUTH, ROWS, slopeAt } from './route.js';
import { seaU } from './sea.js';
import { coastAt, coastH, GNX, GNZ, GS, GX, GZ, MX0 } from './shore.js';
import { boulderGeo, boulderMat, leafMat, pineGeo, scrubGeo } from '../../terrain/foliage.js';
/* ───────────────────────── The sea and the coast ───────────────────────
   A one-off opening, laid in front of the first lap. The canyon's own cross-section is swept round two
   headlands and along the shore, so the same beds of rock run out of the gorge and into the sea cliffs.  */
function stampTri(a, b, c) {
  // record the highest ground in each grid cell
  const X = (p) => (p[0] - MX0 + GX) / GS,
    Z = (p) => (p[2] - MOUTH + GZ) / GS,
    x0 = X(a),
    z0 = Z(a),
    x1 = X(b),
    z1 = Z(b),
    x2 = X(c),
    z2 = Z(c),
    D = (z1 - z2) * (x0 - x2) + (x2 - x1) * (z0 - z2);
  if (Math.abs(D) < 1e-6) return;
  for (
    let j = Math.max(0, Math.ceil(Math.min(z0, z1, z2) - 0.01));
    j <= Math.min(GNZ - 1, Math.max(z0, z1, z2) + 0.01);
    j++
  )
    for (
      let i = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.01));
      i <= Math.min(GNX - 1, Math.max(x0, x1, x2) + 0.01);
      i++
    ) {
      const u = ((z1 - z2) * (i - x2) + (x2 - x1) * (j - z2)) / D,
        v = ((z2 - z0) * (i - x2) + (x0 - x2) * (j - z2)) / D,
        w = 1 - u - v;
      if (u < -0.01 || v < -0.01 || w < -0.01) continue;
      const y = u * a[1] + v * b[1] + w * c[1],
        k = j * GNX + i;
      if (y > coastH[k]) coastH[k] = y;
    }
}
export const coast = new THREE.Group();
export let lampBeam = null;
export const boats = [];
function sweepSide(sgn) {
  // rows of [x,y,z] from the mouth, round the headland and along the shore
  const rows = [],
    z0 = MOUTH,
    s0 = loopSlopeAt(z0),
    inv = Math.sqrt(1 + s0 * s0),
    R = sgn > 0 ? 175 : 150,
    goal = sgn * (Math.PI / 2 + 0.05),
    D0 = 30;
  let phi = Math.atan(-s0),
    x = loopCentreAt(z0) + sgn * D0 * inv,
    z = z0,
    t = 0,
    next = 0,
    step = DZ,
    k = 0;
  while (t < 3700) {
    if (t >= next) {
      const [D, Y, rim] = section(z0 + LOOP - t, sgn > 0 ? 900 : 0, inv, sgn),
        nx = sgn * Math.cos(phi),
        nz = sgn * Math.sin(phi),
        m = smoothstep(t, 0, 90),
        ox = lerp(sgn * inv, nx, m),
        oz = lerp(0, nz, m),
        back = oz > 0.05 ? lerp((MOUTH - 3 - z) / oz, 1e9, smoothstep(Math.abs(x - MX0), 1300, 1700) ** 6) : 1e9,
        lim = Math.min(k > 1e-4 ? 0.93 / k : 1e9, back), // stop at the line of the mouth, where the canyon's own rim takes over
        shore = smoothstep(t, 50, 230),
        row = [];
      for (let i = 0; i < KC; i++) {
        let e = D[i] - D0,
          y = Y[i];
        if (e > 0.6 * lim) {
          const q = 0.6 * lim + 0.4 * lim * (1 - Math.exp(-(e - 0.6 * lim) / (0.4 * lim)));
          if (y > rim) y = rim + (y - rim) * clamp((q - 90) / Math.max(1, e - 90), 0, 1);
          e = q;
        }
        if (y > rim) y = lerp(y, rim + (y - rim) * 0.45, shore);
        if (y > 0 && y < 14) y *= lerp(1, lerp(0.4, 1, smoothstep(y, 5, 14)), shore);
        row.push([x + ox * e, y, z + oz * e]);
      }
      row.rim = rim;
      row.t = t;
      row.back = back;
      rows.push(row);
      next = t + step;
      if (t > 420) step = Math.min(46, step * 1.055);
    }
    const bend = clamp((t - 26) / 40, 0, 1),
      wave = smoothstep(t, 330, 620) * (0.52 * Math.sin(t / 118 + (sgn > 0 ? 0.4 : 2.1)) + 0.24 * Math.sin(t / 47 + 1)),
      want = goal + wave,
      p0 = phi;
    phi += clamp(want - phi, -bend / R, bend / R);
    k = Math.max(0, (phi - p0) * sgn);
    x += Math.sin(phi);
    z -= Math.cos(phi);
    t += 1;
  }
  return rows;
}
function rockMesh(rows, close) {
  // rows of points → a mesh in the canyon's rock
  const n = rows.length,
    w = rows[0].length,
    pos = [],
    nor = [],
    light = [],
    strat = [],
    idx = [],
    a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    N = new Vector3();
  let up = 0;
  const P = (r, i) => rows[close ? (r + n) % n : clamp(r, 0, n - 1)][clamp(i, 0, w - 1)];
  for (let r = 0; r < n; r++)
    for (let i = 0; i < w; i++) {
      const p = P(r, i),
        i0 = P(r, i - 1),
        i1 = P(r, i + 1),
        r0 = r === 0 && rows.before ? rows.before[i] : P(r - 1, i),
        r1 = P(r + 1, i);
      N.crossVectors(
        a.set(i1[0] - i0[0], i1[1] - i0[1], i1[2] - i0[2]),
        b.set(r1[0] - r0[0], r1[1] - r0[1], r1[2] - r0[2]),
      ).normalize();
      up += N.y;
      pos.push(...p);
      nor.push(N.x, N.y, N.z);
      const near = Math.abs(p[0] - MX0) < GX - 20,
        hi = clamp(p[1] / 115, 0, 1),
        around = near
          ? (groundAt(p[0] - 8, p[2]) +
              groundAt(p[0] + 8, p[2]) +
              groundAt(p[0], p[2] - 9) +
              groundAt(p[0], Math.min(p[2] + 9, MOUTH + 30))) /
            4
          : p[1];
      light.push(
        near ? sunlit(p[0], p[1] + 1, p[2]) : smoothstep(p[1] / rows[r].rim, 0.93, 1.0),
        clamp(1 - (around - p[1]) / 46, 0.5, 1.1) * (0.76 + 0.24 * hi),
      );
      strat.push(Math.min(p[1] / rows[r].rim, 1.05));
    }
  const s = up < 0 ? -1 : 1;
  for (let i = 0; i < nor.length; i++) nor[i] *= s;
  for (let r = 0; r < (close ? n : n - 1); r++)
    for (let i = 0; i < w - 1; i++) {
      const p = r * w + i,
        q = ((r + 1) % n) * w + i,
        f = (A, B, C) => (s > 0 ? idx.push(A, B, C) : idx.push(A, C, B));
      if ((r + i) & 1) {
        f(p, p + 1, q);
        f(p + 1, q + 1, q);
      } else {
        f(p, q + 1, q);
        f(p, p + 1, q + 1);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aLight', new THREE.Float32BufferAttribute(light, 2));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(strat, 1));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, rockMat);
  m.receiveShadow = true;
  coast.add(m);
  return m;
}
const stampRows = (rows, close) => {
  const n = rows.length;
  for (let r = 0; r < (close ? n : n - 1); r++)
    for (let i = 0; i < rows[0].length - 1; i++) {
      const a = rows[r][i],
        b = rows[r][i + 1],
        c = rows[(r + 1) % n][i],
        d = rows[(r + 1) % n][i + 1];
      if (Math.min(a[2], c[2]) > MOUTH + 4 || Math.max(a[1], b[1], c[1], d[1]) < -6.5) continue;
      stampTri(a, b, c);
      stampTri(b, d, c);
    }
};
function stackRows(u, d, rad, h, seed) {
  // a sea stack: rock rings rising out of the water
  const z = MOUTH - u,
    X = centreAt(z) + d * Math.sqrt(1 + slopeAt(z) ** 2),
    rows = [],
    n = 26,
    prof = [
      [2.1, -7],
      [1.75, -1],
      [1.5, 1.2],
      [1.22, 5],
      [1.1, 0.1 * h + 4],
      [1.02, 0.24 * h],
      [0.98, 0.4 * h],
      [1.05, 0.43 * h],
      [0.9, 0.6 * h],
      [0.94, 0.63 * h],
      [0.8, 0.8 * h],
      [0.83, 0.84 * h],
      [0.74, 0.95 * h],
      [0.58, h],
      [0.3, h * 1.02],
      [0, h * 1.03],
    ];
  for (let r = 0; r < n; r++) {
    const a = (r / n) * TAU,
      row = prof.map(([f, y]) => {
        const q =
          1 +
          0.34 * (noise(seed + Math.cos(a) * 30 + y * 0.3, seed * 7 + Math.sin(a) * 30, 160) - 0.5) * 2 +
          0.16 * (noise(seed + Math.cos(a) * 30, seed * 3 + Math.sin(a) * 30 + y * 0.8, 420) - 0.5) * 2;
        return [X + Math.cos(a) * rad * f * q * 1.15, y, z + Math.sin(a) * rad * f * q * 0.9];
      });
    row.rim = 150;
    rows.push(row);
  }
  return rows;
}
function buildBoat() {
  // a small trawler, bow along +Z
  const b = new Build(),
    hull = colour('#1f3b52'),
    white = colour('#d9d2c4'),
    rust = colour('#8d3b26'),
    wood = colour('#7a5a3e'),
    dark = colour('#23262a'),
    ring = (z, w, y0, y1) => [
      new Vector3(-w * 0.72, y0, z),
      new Vector3(w * 0.72, y0, z),
      new Vector3(w, y1, z),
      new Vector3(-w, y1, z),
    ];
  const secs = [
    ring(-8, 2.2, -0.6, 1.9),
    ring(-3, 2.7, -0.7, 1.7),
    ring(3, 2.6, -0.7, 2.0),
    ring(7, 1.5, -0.5, 2.7),
    ring(9.6, 0.12, 0.4, 3.4),
  ];
  for (let i = 0; i < 4; i++) {
    const p = secs[i],
      q = secs[i + 1];
    b.quad(p[1], p[2], q[2], q[1], hull);
    b.quad(p[3], p[0], q[0], q[3], hull);
    b.quad(p[2], p[3], q[3], q[2], wood);
  }
  b.quad(secs[0][0], secs[0][3], secs[0][2], secs[0][1], hull);
  b.box(3.4, 2.6, 3.6, 0, 3.1, 2.2, white);
  b.box(3.7, 0.25, 4.1, 0, 4.5, 2.2, rust);
  b.box(3.0, 0.8, 0.1, 0, 3.6, 4.05, dark);
  b.box(0.1, 0.8, 2.6, 1.72, 3.6, 2.3, dark);
  b.box(0.1, 0.8, 2.6, -1.72, 3.6, 2.3, dark);
  b.box(0.9, 1.5, 0.9, 0, 5.2, 1.2, rust);
  b.box(0.22, 7, 0.22, 0, 6.4, -0.6, white);
  b.beam(new Vector3(0, 3.2, -0.8), new Vector3(0, 8.2, -6.8), 0.18, 0.18, white);
  b.box(2.6, 1.0, 1.6, 0, 2.3, -5, rust);
  b.box(0.12, 3.4, 0.12, 0, 3.9, -7.6, white);
  return new THREE.Mesh(b.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
}
export async function buildCoast(nextFrame) {
  const sides = [-1, 1].map(sweepSide),
    r = rng(77);
  for (const [k, s] of sides.entries()) {
    const sg = k ? 1 : -1;
    s.before = s[0].map((_, i) => {
      const q = (((ROWS * 0.9) | 0) + 1) * NM + KC - 1 + sg * i;
      return [MX[q], MY[q], MOUTH + DZ];
    });
    stampRows(s);
  }
  const stacks = [
    [215, 168, 21, 74, 3],
    [318, 228, 12, 43, 9],
    [268, -205, 17, 58, 15],
    [372, -262, 9, 30, 22],
    [130, -128, 7, 17, 31],
  ].map((a) => stackRows(...a));
  for (const s of stacks) stampRows(s, true);
  // Join the grid to the canyon's own floor along the line of the mouth
  for (let i = 0; i < GNX; i++) coastH[(GNZ - 1) * GNX + i] = groundAt(MX0 - GX + i * GS, MOUTH + 0.01);
  await nextFrame();
  for (const s of sides) {
    rockMesh(s);
    await nextFrame();
  }
  for (const s of stacks) rockMesh(s, true);
  const shore = new Uint8Array(GNX * GNZ * 4);
  for (let k = 0; k < GNX * GNZ; k++) shore[k * 4] = clamp((coastH[k] + 4 + 0) / 12, 0, 1) * 255;
  const tx = new THREE.DataTexture(shore, GNX, GNZ);
  tx.minFilter = tx.magFilter = THREE.LinearFilter;
  tx.needsUpdate = true;
  seaU.tShore.value = tx;
  // The river's own water carries on past the mouth and thins out into the sea
  {
    const w = 15,
      n = 40,
      pos = [],
      att = [],
      al = [],
      idx = [];
    for (let j = 0; j <= n; j++) {
      const u = (j / n) * 250,
        z = MOUTH - u,
        s = slopeAt(z),
        inv = Math.sqrt(1 + s * s),
        W = 42;
      for (let i = 0; i < w; i++) {
        const d = ((i / (w - 1)) * 2 - 1) * W,
          x = centreAt(z) + d * inv;
        pos.push(x, 0.05, z);
        att.push(s, Math.min(7, -coastAt(x, z)), sunlit(x, 1, z), d);
        al.push((1 - smoothstep(u, 20, 240)) * lerp(1, 1 - smoothstep(Math.abs(d), 12, 40), smoothstep(u, 10, 60)));
        if (j < n && i < w - 1) {
          const p = j * w + i;
          idx.push(p, p + 1, p + w, p + 1, p + w + 1, p + w);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aW', new THREE.Float32BufferAttribute(att, 4));
    g.setAttribute('aA', new THREE.Float32BufferAttribute(al, 1));
    g.setIndex(idx);
    const m = new THREE.ShaderMaterial({
      fog: true,
      uniforms: waterU,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: waterMat.vertexShader
        .replace('attribute vec4 aW;', 'attribute vec4 aW; attribute float aA; varying float vAl;')
        .replace('vW=aW;', 'vW=aW; vAl=aA;'),
      fragmentShader: waterMat.fragmentShader
        .replace('varying vec4 vW;', 'varying vec4 vW; varying float vAl;')
        .replace('gl_FragColor = vec4(col,1.);', 'gl_FragColor = vec4(col,clamp(vAl,0.,1.));'),
    });
    coast.add(new THREE.Mesh(g, m));
  }
  // Boulders along the tide line, pines and scrub on the headlands
  const list = { rock: [], pine: [], scrub: [] },
    few = TOUCH ? 0.6 : 1;
  for (const s of sides)
    for (let k = 0; k < 9000; k++) {
      const row = s[(r() * s.length * 0.86) | 0],
        p = row[(2 + r() * (KC - 6)) | 0],
        y = p[1],
        X = p[0] + (r() - 0.5) * 5,
        Z = Math.min(p[2] + (r() - 0.5) * 5, MOUTH - 1);
      if (Math.abs(X - MX0) > GX - 20 || Z < MOUTH - GZ + 10) continue;
      const g = coastAt(X, Z),
        sl = Math.hypot(coastAt(X + 4, Z) - coastAt(X - 4, Z), coastAt(X, Z + 4) - coastAt(X, Z - 4)) / 8;
      if (Math.abs(g - y) > 7) continue;
      if (g > -2 && g < 7 && list.rock.length < 150 * few) list.rock.push([X, g, Z, 0.6 + Math.pow(r(), 4) * 6]);
      else if (g > 100 && sl < 0.7 && list.pine.length < 150 * few && noise(X, Z, 110) > 0.42)
        list.pine.push([X, g, Z, 0.55 + r() * 0.8]);
      else if (g > 4 && sl < 1 && list.scrub.length < 260 * few) list.scrub.push([X, g, Z, 0.8 + r() * 1.6]);
    }
  const inst = (geo, mat, l, place) => {
    if (!l.length) return;
    const g = new THREE.BufferGeometry();
    for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    const li = new Float32Array(l.length * 2),
      m = new THREE.InstancedMesh(g, mat, l.length);
    l.forEach((t, i) => {
      li[i * 2] = sunlit(t[0], t[1] + 3, t[2]);
      li[i * 2 + 1] = 0.6 + 0.35 * clamp(t[1] / 110, 0, 1);
      place(m, t, i);
    });
    g.setAttribute('aLight', new THREE.InstancedBufferAttribute(li, 2));
    m.receiveShadow = true;
    m.computeBoundingSphere();
    coast.add(m);
  };
  inst(boulderGeo, boulderMat, list.rock, (m, t, i) => {
    m.setMatrixAt(
      i,
      matrix(
        t[0],
        t[1] + t[3] * 0.1,
        t[2],
        r() * 3,
        r() * 6,
        r() * 3,
        t[3] * (0.8 + r() * 0.6),
        t[3] * (0.6 + r() * 0.5),
        t[3],
      ),
    );
    m.setColorAt(i, new THREE.Color(0.3, 0.21, 0.16).multiplyScalar(0.6 + r() * 0.5));
  });
  inst(pineGeo, leafMat, list.pine, (m, t, i) => {
    m.setMatrixAt(i, matrix(t[0], t[1] - 0.3, t[2], (r() - 0.5) * 0.1, r() * 6.3, (r() - 0.5) * 0.1, t[3]));
    m.setColorAt(i, new THREE.Color().setHSL(0.2 + r() * 0.08, 0.18 + r() * 0.16, 0.5 + r() * 0.2));
  });
  inst(scrubGeo, leafMat, list.scrub, (m, t, i) => {
    m.setMatrixAt(i, matrix(t[0], t[1] - 0.1, t[2], 0, r() * 6.3, 0, t[3]));
    m.setColorAt(i, new THREE.Color().setHSL(0.12 + r() * 0.12, 0.14 + r() * 0.2, 0.4 + r() * 0.24));
  });
  // Lighthouse on the headland to port
  {
    const row = sides[1].reduce((a, b) => (Math.abs(b.t - 150) < Math.abs(a.t - 150) ? b : a)),
      i = row.findIndex((p) => p[1] >= row.rim * 0.999),
      p = row[Math.min(KC - 1, i + 1)],
      b = new Build(),
      w = colour('#e9e0d0'),
      red = colour('#a5392b'),
      dk = colour('#2b2f33');
    for (let k = 0; k < 5; k++) {
      const r0 = 3.6 - k * 0.34,
        r1 = r0 - 0.34;
      b.add(new THREE.CylinderGeometry(r1, r0, 5, 18, 1, true), k % 2 ? red : w, matrix(0, k * 5 + 1.5, 0));
    }
    b.add(new THREE.CylinderGeometry(3, 2.4, 0.7, 18), dk, matrix(0, 24.3, 0));
    b.add(new THREE.CylinderGeometry(1.5, 1.5, 2.8, 12), colour('#ffd9a0'), matrix(0, 26, 0));
    b.add(new THREE.ConeGeometry(2.3, 2.2, 18), red, matrix(0, 28.5, 0));
    b.box(9, 4, 6, 7, 1, 2, w);
    b.box(9.6, 1, 6.6, 7, 3.4, 2, red);
    const m = new THREE.Mesh(
      b.geometry(),
      new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    );
    m.position.set(p[0], p[1] - 1, p[2]);
    m.castShadow = true;
    coast.add(m);
    const lamp = glow(new THREE.Color(5, 3.6, 2), 15);
    lamp.position.set(p[0], p[1] + 25, p[2]);
    coast.add(lamp);
    const g = new THREE.CylinderGeometry(15, 0.8, 190, 20, 1, true).translate(0, 95, 0).rotateX(Math.PI / 2);
    lampBeam = new THREE.Group();
    for (const a of [0, Math.PI]) {
      const k = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          vertexShader: `varying float vD; void main(){ vD=position.z/190.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
          fragmentShader: `varying float vD; void main(){ float k=clamp(1.-vD,0.,1.); gl_FragColor=vec4(vec3(1.,.78,.5)*.20*k*k,1.); }`,
        }),
      );
      k.rotation.y = a;
      lampBeam.add(k);
    }
    lampBeam.position.copy(lamp.position);
    coast.add(lampBeam);
  }
  for (const [u, d, h] of [
    [1720, 95, 0.9],
    [980, -120, -2.2],
    [2300, -210, 1.7],
  ]) {
    const m = buildBoat(),
      z = MOUTH - u;
    m.position.set(centreAt(z) + d * Math.sqrt(1 + slopeAt(z) ** 2), 0, z);
    m.rotation.y = h;
    coast.add(m);
    boats.push(m);
  }
  scene.add(coast);
}
export const seaFloor = (x, z) => {
  let f = 0;
  for (const b of boats) {
    const q = Math.hypot(x - b.position.x, (z - b.position.z) * 0.45);
    if (q < 26) f = Math.max(f, 13.5 * (1 - smoothstep(q, 9, 26)));
  }
  return f;
}; // lifts the jet clear of a mast
