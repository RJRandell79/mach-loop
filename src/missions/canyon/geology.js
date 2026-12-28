import { clamp, lerp, ridge, rng, smoothstep, square, wrapTo } from '../../core/math.js';
import { centreAt, DZ, LOOP, MOUTH, ROWS, seaOn, slopeAt } from './route.js';
import { coastAt } from './shore.js';
import { SUN } from '../../weather/sun.js';
const PERM = new Float32Array(4096);
{
  const r = rng(7);
  for (let i = 0; i < 4096; i++) PERM[i] = r();
}
const lat = (i, j) => PERM[((Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) >>> 4) & 4095];
export function noise(x, z, cells) {
  // cells = lattice cells per world period
  const f = cells / LOOP,
    X = x * f,
    Z = z * f,
    i = Math.floor(X),
    j = Math.floor(Z);
  let u = X - i,
    v = Z - j;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  const a = wrapTo(j, cells),
    b = wrapTo(j + 1, cells);
  return (lat(i, a) * (1 - u) + lat(i + 1, a) * u) * (1 - v) + (lat(i, b) * (1 - u) + lat(i + 1, b) * u) * v;
}
/* ───────────────────────── Canyon geology ──────────────────────────────
   Each row across the canyon is a cross-section: river bed, flood plain, talus, then hard bands that form
   cliffs and soft bands that form benches. Every vertex column follows one feature (a cliff foot, a lip, a
   bench) for the whole length of the canyon, so ledges run on unbroken as they do in real rock.        */
const cols = [];
{
  const half = [0, 8, 15, 20, 24, 28, 32, 36, 40];
  for (let d = 42; d < 132; d += 2.2) half.push(d);
  half.push(136, 146, 160, 178, 200, 228, 262, 306, 360, 430, 520, 600, 680);
  for (let i = half.length - 1; i > 0; i--) cols.push(-half[i]);
  cols.push(...half);
}
const NC = cols.length,
  DMAX = 680;
const LUT = new Float32Array(DMAX * 4 + 2);
{
  let c = 0;
  for (let i = 0; i < LUT.length; i++) {
    const d = i / 2 - DMAX;
    while (c < NC - 2 && cols[c + 1] < d) c++;
    LUT[i] = c + clamp((d - cols[c]) / (cols[c + 1] - cols[c]), 0, 1);
  }
}
export const rimAt = (z, s) => 124 + 50 * noise(s * 3, z, 14) + 12 * noise(s + 5, z, 40);
const PLATEAU = [12, 22, 36, 54, 78, 108, 145, 190, 245, 310, 390, 480];
export function section(z, s, inv, sgn) {
  // one side of one cross-section → [distance, height] pairs
  const D = [],
    Y = [],
    put = (d, y) => {
      D.push(D.length ? Math.max(d, D[D.length - 1] + 0.12) : d);
      Y.push(y);
    };
  const R = rimAt(z, s),
    riv = 23 + 6 * noise(s, z, 24),
    big = noise(s + 7, z, 40),
    mid = noise(s + 31, z, 110),
    cone = noise(s + 77, z, 64);
  const foot = 43 + 9 * big + 5 * mid,
    talW = 12 + 17 * cone,
    talF = 0.085 + 0.125 * cone,
    b1 = 2.5 + 17 * square(noise(s + 11, z, 30)),
    b2 = 2 + 13 * square(noise(s + 19, z, 44));
  // Erosion: broad buttresses, sharp vertical clefts and small-scale roughness
  const wear = (y) =>
    (noise(s + 50 + y * 0.45, z, 58) - 0.5) * 21 +
    11 * Math.pow(ridge(noise(s + 90 + y * 0.3, z, 130)), 5) +
    5 * Math.pow(ridge(noise(s + 170 + y * 0.55, z, 330)), 3) +
    (noise(s + 130 + y * 1.1, z, 560) - 0.5) * 3.2;
  put(0, -7);
  put(riv * 0.55, -6.6);
  put(riv - 7, -4.2);
  put(riv - 2.5, -1.3);
  put(riv + 0.5, 0.6);
  put(riv + 3.5, 2.3);
  const y0 = 5 + 6 * mid;
  for (let i = 1; i <= 4; i++) {
    const t = i / 4;
    put(lerp(riv + 3.5, foot, t), lerp(2.3, y0, t) + (noise(s + i * 37, z, 240) - 0.5) * 1.8 * Math.sin(t * 3));
  }
  for (let i = 1; i <= 5; i++) {
    const t = i / 5,
      y = lerp(y0, talF * R, Math.pow(t, 1.3));
    put(
      foot + talW * t + wear(talF * R) * t * t + (noise(s + i * 53, z, 420) - 0.5) * 2.4 * (t < 1),
      y + (noise(s + i * 71, z, 480) - 0.5) * 2.2 * Math.sin(t * 3.1),
    );
  }
  let x = foot + talW;
  const cliff = (f0, f1, lean, step) => {
    for (const [u, o] of [
      [0.04, 0],
      [0.17, -0.15],
      [0.19, 0.25],
      [0.36, 0.1],
      [0.46, 0.2],
      [0.5, 0.25 + step],
      [0.66, 0.35 + step * 0.8],
      [0.69, 0.75 + step * 0.8],
      [0.86, 0.6 + step * 0.8],
      [0.96, 0.75 + step * 0.8],
      [1, 1.35 + step * 0.8],
    ]) {
      const y = lerp(f0, f1, u) * R;
      put(x + lean * o + wear(y), y);
    }
    x += lean * (1.35 + step * 0.8);
  };
  const bench = (f0, f1, w, n) => {
    for (let i = 1; i <= n; i++) {
      const t = i / n,
        y = lerp(f0, f1, Math.pow(t, 1.25)) * R;
      put(x + w * t + wear(y), y);
    }
    x += w;
  };
  cliff(talF, 0.42, 4.2, 0.9);
  bench(0.42, 0.5, b1, 4);
  cliff(0.5, 0.74, 3.8, 0.8);
  bench(0.74, 0.785, b2, 3);
  cliff(0.785, 0.965, 3.0, 0.6);
  put(x + 2.2 + wear(R * 0.98), R * 0.985);
  put(x + 5.5 + wear(R), R * 1.0);
  x += 5.5;
  const open = smoothstep(Math.abs(wrapTo(z - MOUTH + LOOP / 2, LOOP) - LOOP / 2), 60, 420);
  for (const o of PLATEAU) {
    const d = x + o + wear(R) * Math.exp(-o / 40),
      X = centreAt(z) + sgn * d * inv,
      far = smoothstep(o, 0, 150);
    put(
      d,
      R +
        (noise(X, z, 150) - 0.5) * 4 * smoothstep(o, 0, 30) +
        open *
          (far * (noise(X, z, 60) - 0.35) * 46 +
            smoothstep(noise(X, z, 34), 0.6, 0.68) * smoothstep(o, 70, 160) * 62 +
            Math.pow(clamp((o - 60) / 510, 0, 1), 1.6) * 110) -
        (1 - open) * 26 * smoothstep(o, 30, 160),
    );
  }
  put(Math.max(690, D[D.length - 1] + 60), Y[Y.length - 1] + 22 * open);
  put(D[D.length - 1] + 150, R * 0.55);
  return [D, Y, R];
}
export const KC = section(0, 0, 1, 1)[0].length,
  NM = KC * 2 - 1; // mesh columns
export const MX = new Float32Array(ROWS * NM),
  MY = new Float32Array(ROWS * NM),
  MR = new Float32Array(ROWS * 2);
const HEIGHTS = new Float32Array(ROWS * NC);
for (let r = 0; r < ROWS; r++) {
  const z = r * DZ,
    c = centreAt(z),
    inv = Math.sqrt(1 + slopeAt(z) ** 2);
  for (const side of [0, 1]) {
    const sgn = side ? 1 : -1,
      [D, Y, R] = section(z, side ? 900 : 0, inv, sgn);
    MR[r * 2 + side] = R;
    for (let k = 0; k < KC; k++) {
      const i = r * NM + KC - 1 + sgn * k;
      MX[i] = c + sgn * D[k] * inv;
      MY[i] = Y[k];
    }
    // Resample to an even height grid for shadows, planting and camera clearance
    const mid = (NC - 1) / 2;
    let k = 0;
    for (let j = 0; j <= mid; j++) {
      const d = cols[mid + j];
      while (k < KC - 2 && D[k + 1] < d) k++;
      HEIGHTS[r * NC + mid + sgn * j] = lerp(Y[k], Y[k + 1], clamp((d - D[k]) / (D[k + 1] - D[k]), 0, 1));
    }
  }
}
export function groundAt(x, z) {
  // fast bilinear lookup into the mesh grid
  if (seaOn && z < MOUTH) return coastAt(x, z);
  z = wrapTo(z, LOOP);
  const s = slopeAt(z),
    d = clamp((x - centreAt(z)) / Math.sqrt(1 + s * s), -DMAX, DMAX - 0.01);
  const q = LUT[Math.floor((d + DMAX) * 2)],
    c = Math.min(q | 0, NC - 2),
    fc = q - c;
  const R = z / DZ,
    r0 = R | 0,
    fr = R - r0,
    a = (r0 % ROWS) * NC + c,
    b = ((r0 + 1) % ROWS) * NC + c;
  return (HEIGHTS[a] * (1 - fc) + HEIGHTS[a + 1] * fc) * (1 - fr) + (HEIGHTS[b] * (1 - fc) + HEIGHTS[b + 1] * fc) * fr;
}
export function sunlit(x, y, z) {
  // 0 = in cliff shadow, 1 = full sun
  let m = 1;
  const k = SUN.y;
  for (let t = 5; t < 620; t *= 1.24) {
    const hy = y + k * t;
    if (hy > 330) break;
    const g = (hy - groundAt(x + SUN.x * t, z + SUN.z * t)) / (t * 0.035 + 1.2);
    if (g < m) {
      m = g;
      if (m < -1) return 0;
    }
  }
  return smoothstep(m, -1, 1);
}
