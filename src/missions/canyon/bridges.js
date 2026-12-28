import * as THREE from 'three';
import { Build } from '../../core/build.js';
import { colour, lerp, Vector3 } from '../../core/math.js';
import { groundAt, sunlit } from './geology.js';
import { chunks } from './rock.js';
import { centreAt, CHUNK, slopeAt } from './route.js';
import { propMat } from '../../terrain/foliage.js';
/* ───────────────────────── Bridges ─────────────────────────────────── */
export const beacons = [];
export let train;
export function buildBridge(B) {
  const th = Math.atan2(slopeAt(B.z), 1),
    co = Math.cos(th),
    si = Math.sin(th),
    bx = centreAt(B.z),
    D = B.deck,
    b = new Build();
  const wx = (X, Z) => bx + X * co + Z * si,
    wz = (X, Z) => B.z - X * si + Z * co,
    g = (X, Z = 0) => groundAt(wx(X, Z), wz(X, Z));
  const reach = (y, s) => {
    for (let X = 30; X < 230; X += 1) if (g(s * X) > y) return s * X;
    return s * 230;
  };
  const p = (x, y, z) => new Vector3(x, y, z);
  const xL = reach(D + 1, -1) - 7,
    xR = reach(D + 1, 1) + 7;
  const span = (x0, x1, step, f) => {
    const n = Math.max(1, Math.round((x1 - x0) / step));
    for (let i = 0; i < n; i++) f(lerp(x0, x1, i / n), lerp(x0, x1, (i + 1) / n), i, n);
  };
  const deck = (w, h, col, rail) =>
    span(xL, xR, 8, (a, c) => {
      b.box(c - a, h, w, (a + c) / 2, D - h / 2, 0, col);
      for (const s of [-1, 1]) {
        b.box(c - a, 0.18, 0.18, (a + c) / 2, D + 1.25, s * (w / 2 - 0.2), rail);
        b.box(0.18, 1.3, 0.18, a, D + 0.6, s * (w / 2 - 0.2), rail);
      }
    });
  const pier = (x, w, d, top, col, flare = 1.35) => {
    const lo = Math.min(g(x), g(x, 4), g(x, -4)) - 5;
    b.taper(w * flare, d * flare, w, d, top - lo, x, (top + lo) / 2, 0, col);
  };

  if (B.type === 'arch') {
    const steel = colour('#2f6a68'),
      hi = colour('#3f8580'),
      road = colour('#5b5452'),
      sp = 24,
      crown = D - 4.5;
    deck(13, 1.6, road, hi);
    const SL = reach(sp, -1) - 2,
      SR = reach(sp, 1) + 2,
      mid = (SL + SR) / 2,
      hw = (SR - SL) / 2;
    const arc = (x, o) => sp + (crown - sp) * (1 - ((x - mid) / hw) ** 2) - o * (1 + 0.9 * ((x - mid) / hw) ** 2);
    const n = 22;
    for (let i = 0; i < n; i++) {
      const x0 = lerp(SL, SR, i / n),
        x1 = lerp(SL, SR, (i + 1) / n);
      for (const s of [-5, 5]) {
        b.beam(p(x0, arc(x0, 0), s), p(x1, arc(x1, 0), s), 1.1, 1.1, steel).beam(
          p(x0, arc(x0, 4.6), s),
          p(x1, arc(x1, 4.6), s),
          1.1,
          1.1,
          steel,
        );
        b.beam(p(x0, arc(x0, 4.6), s), p(x0, arc(x0, 0), s), 0.5, 0.5, hi);
        b.beam(p(x0, arc(x0, i % 2 ? 4.6 : 0), s), p(x1, arc(x1, i % 2 ? 0 : 4.6), s), 0.5, 0.5, hi);
        if (i % 2 === 0 && D - 1.6 - arc(x0, 0) > 2) b.beam(p(x0, arc(x0, 0), s), p(x0, D - 1.4, s), 0.8, 0.8, steel);
      }
      b.beam(p(x0, arc(x0, 4.6), -5), p(x0, arc(x0, 4.6), 5), 0.5, 0.5, hi);
      b.beam(p(x0, arc(x0, 0), i % 2 ? -5 : 5), p(x1, arc(x1, 0), i % 2 ? 5 : -5), 0.4, 0.4, hi);
    }
    for (const x of [SL, SR]) b.box(7, 12, 15, x, sp - 4, 0, colour('#8d7a68'));
  }
  if (B.type === 'suspension') {
    const red = colour('#b23a1e'),
      dark = colour('#8a2c18'),
      road = colour('#564c4a'),
      T = 47,
      top = D + 42,
      sag = D + 4;
    deck(12, 1.3, road, red);
    span(xL, xR, 8, (a, c) => {
      for (const s of [-6, 6])
        b.beam(p(a, D - 3.4, s), p(c, D - 3.4, s), 0.5, 0.5, red)
          .beam(p(a, D - 3.4, s), p((a + c) / 2, D - 1, s), 0.35, 0.35, red)
          .beam(p((a + c) / 2, D - 1, s), p(c, D - 3.4, s), 0.35, 0.35, red);
    });
    for (const x of [-T, T]) {
      for (const s of [-7, 7]) {
        const lo = g(x, s) - 4;
        b.taper(4.4, 3.2, 2.8, 2.2, top - lo, x, (top + lo) / 2, s, red);
        b.box(3.4, 1, 2.8, x, top + 0.4, s, dark);
        beacons.push([B, x, top + 1.6, s, wx(x, s), wz(x, s)]);
      }
      for (const y of [D - 9, D + 13, D + 27, top - 2]) b.box(2.2, 2.4, 14, x, y, 0, red);
      b.beam(p(x, D + 14, -7), p(x, D + 26, 7), 0.8, 0.8, dark).beam(p(x, D + 14, 7), p(x, D + 26, -7), 0.8, 0.8, dark);
      b.box(9, 7, 21, x, Math.max(1.5, g(x)), 0, colour('#9b8772'));
    }
    const cab = (x) =>
      Math.abs(x) <= T
        ? sag + (top - sag) * (x / T) ** 2
        : lerp(top, D + 2, Math.min(1, (Math.abs(x) - T) / ((x < 0 ? -xL : xR) - T)));
    for (const s of [-7, 7]) {
      span(-T, T, 5, (a, c) => {
        b.beam(p(a, cab(a), s), p(c, cab(c), s), 0.62, 0.62, red);
        if (a > -T) b.beam(p(a, D, s * 0.86), p(a, cab(a), s), 0.17, 0.17, dark);
      });
      for (const e of [
        [xL, -T],
        [T, xR],
      ])
        span(e[0], e[1], 7, (a, c) => {
          b.beam(p(a, cab(a), s), p(c, cab(c), s), 0.62, 0.62, red);
          if (cab(a) > D + 3) b.beam(p(a, D, s * 0.86), p(a, cab(a), s), 0.17, 0.17, dark);
        });
    }
  }
  if (B.type === 'viaduct') {
    const st = colour('#c2a283'),
      st2 = colour('#b89879'),
      cap = colour('#d8bd9c'),
      W = 9;
    const piers = [-86, -58, -29, 29, 58, 86].filter((x) => g(x) < D - 6),
      cs = [...piers];
    const soffit = (x) => {
      for (let i = 0; i < cs.length - 1; i++) {
        const a = cs[i] + 3,
          c = cs[i + 1] - 3;
        if (x > a && x < c) {
          const m = (a + c) / 2,
            r = (c - a) / 2,
            rise = Math.min(r, 24),
            k = (x - m) / r;
          return D - 5 - rise + rise * Math.sqrt(Math.max(0, 1 - k * k));
        }
      }
      if (x <= cs[0] - 3 || x >= cs[cs.length - 1] + 3) {
        const e = x < 0 ? cs[0] - 3 : cs[cs.length - 1] + 3,
          k = Math.min(1, Math.abs(x - e) / 14);
        return D - 19 + 14 * Math.sqrt(Math.max(0, 1 - (1 - k) ** 2));
      }
      return D - 20;
    };
    span(xL, xR, 1.5, (a, c) => {
      const y0 = soffit(a),
        y1 = soffit(c),
        z = W / 2,
        t = D - 1.2;
      b.hexa(
        [p(a, y0, -z), p(c, y1, -z), p(c, y1, z), p(a, y0, z), p(a, t, -z), p(c, t, -z), p(c, t, z), p(a, t, z)],
        st,
      );
      for (const s of [-1, 1])
        b.hexa(
          [
            p(a, y0 - 0.05, s * z),
            p(c, y1 - 0.05, s * z),
            p(c, y1 + 1.3, s * z),
            p(a, y0 + 1.3, s * z),
            p(a, y0 - 0.05, s * (z + 0.35)),
            p(c, y1 - 0.05, s * (z + 0.35)),
            p(c, y1 + 1.3, s * (z + 0.35)),
            p(a, y0 + 1.3, s * (z + 0.35)),
          ],
          cap,
        );
    });
    span(xL, xR, 5, (a, c, i) => {
      b.box(c - a, 1.4, W + 1.6, (a + c) / 2, D - 0.7, 0, cap);
      for (const s of [-1, 1])
        b.box((c - a) * 0.86, 1.5, 0.7, (a + c) / 2, D + 0.7, s * (W / 2 + 0.4), i % 2 ? st : st2);
    });
    for (const x of piers) {
      const lo = Math.min(g(x), g(x, 5), g(x, -5)) - 5,
        hiY = D - 17;
      let y = lo,
        k = 0;
      while (y < hiY) {
        const h = Math.min(7, hiY - y),
          f0 = 1 + (0.5 * (hiY - y)) / 80,
          f1 = 1 + (0.5 * (hiY - y - h)) / 80;
        b.taper(6 * f0, W * f0, 6 * f1, W * f1, h, x, y + h / 2, 0, k++ % 2 ? st : st2);
        y += h;
      }
      b.box(8, 1.6, W + 1.8, x, hiY, 0, cap);
    }
    // A little train that crosses overhead
    const t = new Build(),
      cab = colour('#7d2230'),
      win = colour('#ffd9a0');
    for (let i = 0; i < 4; i++) {
      const x = i * 13.2;
      t.box(12.4, 3.1, 3, x, 2.6, 0, i ? cab : colour('#33424f'));
      t.box(12.6, 0.4, 3.2, x, 4.3, 0, colour('#d9c9b4'));
      t.box(11, 0.7, 2.4, x, 0.7, 0, colour('#2b2526'));
    }
    train = new THREE.Group();
    const tg = t.geometry();
    tg.setAttribute(
      'aLight',
      new THREE.Float32BufferAttribute(new Float32Array(tg.attributes.position.count * 2).fill(0.9), 2),
    );
    const w = new Build();
    for (let i = 1; i < 4; i++)
      for (let j = 0; j < 6; j++)
        for (const s of [-1, 1]) w.box(1.2, 1, 0.05, i * 13.2 - 4.7 + j * 1.9, 3, s * 1.53, win);
    const body = new THREE.Mesh(tg, propMat);
    body.castShadow = true;
    train.add(
      body,
      new THREE.Mesh(w.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })),
    );
    train.userData = { a: xL - 50, b: xR + 10, y: D };
  }
  if (B.type === 'stayed') {
    const wh = colour('#e6ddd0'),
      gr = colour('#b7aea4'),
      road = colour('#5a5452'),
      T = -44,
      top = D + 66;
    deck(12, 1.8, road, wh);
    for (const s of [-1, 1]) {
      const lo = g(T, s * 9) - 5;
      b.beam(p(T, lo, s * 9.5), p(T, D, s * 8), 4, 3.4, wh).beam(p(T, D, s * 8), p(T, D + 36, s * 1.2), 3.4, 3, wh);
    }
    b.taper(3.6, 4.4, 2.2, 2.6, top - D - 32, T, (top + D + 32) / 2, 0, wh).box(3, 2.4, 16, T, D - 4, 0, gr);
    beacons.push([B, T, top + 1.2, 0, wx(T, 0), wz(T, 0)]);
    for (const s of [-1, 1])
      for (let i = 1; i <= 10; i++) {
        const y = D + 36 + i * 2.7,
          r = T + i * Math.min(9.2, (xR - T - 6) / 10),
          l = T - i * Math.max(1, (T - xL - 4) / 10);
        b.beam(p(T, y, s * 0.8), p(r, D, s * 5.6), 0.24, 0.24, wh).beam(
          p(T, y, s * 0.8),
          p(l, D, s * 5.6),
          0.24,
          0.24,
          wh,
        );
      }
    b.box(9, 7, 24, T, Math.max(1.5, g(T)), 0, colour('#9b8772'));
  }
  if (B.type === 'truss') {
    const ir = colour('#5b3327'),
      rust = colour('#8a4a2c'),
      wood = colour('#6d5138'),
      PX2 = 33,
      h = 11;
    deck(9, 1.1, wood, ir);
    const x0 = -PX2 - 22,
      x1 = PX2 + 22,
      n = Math.round((x1 - x0) / 8.5),
      s8 = (x1 - x0) / n;
    for (const s of [-4.8, 4.8]) {
      for (let i = 0; i < n; i++) {
        const a = x0 + i * s8,
          c = a + s8,
          m = (a + c) / 2,
          inA = i > 0,
          inC = i < n - 1;
        b.beam(p(a, D - 1.6, s), p(c, D - 1.6, s), 0.9, 0.9, ir);
        if (inA || inC) b.beam(p(a, inA ? D + h : D, s), p(c, inC ? D + h : D, s), 0.9, 0.9, ir);
        if (inA) b.beam(p(a, D - 1.6, s), p(a, D + h, s), 0.6, 0.6, rust);
        if (inA && inC) b.beam(p(a, i % 2 ? D + h : D - 1.6, s), p(c, i % 2 ? D - 1.6 : D + h, s), 0.55, 0.55, rust);
      }
    }
    for (let i = 1; i < n; i++) {
      const a = x0 + i * s8;
      b.beam(p(a, D + h, -4.8), p(a, D + h, 4.8), 0.6, 0.6, ir);
      if (i < n - 1) b.beam(p(a, D + h, -4.8), p(a + s8, D + h, 4.8), 0.35, 0.35, rust);
    }
    for (const x of [-PX2 - 22, -PX2, PX2, PX2 + 22])
      if (g(x) < D - 5) pier(x, 5, 11, D - 2, colour(x & 1 ? '#a48c74' : '#98806a'));
  }
  const geo = b.geometry(),
    P = geo.attributes.position,
    li = new Float32Array(P.count * 2),
    cache = new Map();
  for (let i = 0; i < P.count; i++) {
    const X = P.getX(i),
      Y = P.getY(i),
      Z = P.getZ(i),
      key = ((X * 2) | 0) + ',' + ((Y * 2) | 0) + ',' + (Z | 0);
    let s = cache.get(key);
    if (s === undefined) {
      const x = wx(X, Z),
        z = wz(X, Z);
      s = Y < g(X, Z) + 0.5 ? 0.5 : sunlit(x, Y, z);
      cache.set(key, s);
    }
    li[i * 2] = s;
    li[i * 2 + 1] = 0.95;
  }
  geo.setAttribute('aLight', new THREE.BufferAttribute(li, 2));
  const grp = new THREE.Group(),
    m = new THREE.Mesh(geo, propMat);
  m.castShadow = m.receiveShadow = true;
  grp.position.set(bx, 0, B.z);
  grp.rotation.y = th;
  grp.add(m);
  if (B.type === 'viaduct') grp.add(train);
  chunks[Math.floor(B.z / CHUNK)].add(grp);
}
export const beaconSprites = [];
