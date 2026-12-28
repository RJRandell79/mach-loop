import * as THREE from 'three';
export const Vector3 = THREE.Vector3,
  { clamp, lerp, smoothstep } = THREE.MathUtils;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const TAU = Math.PI * 2;
export const wrapTo = (a, n) => ((a % n) + n) % n;
/* ───────────────────────── Noise (periodic in Z) ───────────────────── */
export function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const square = (v) => v * v,
  ridge = (n) => 1 - Math.abs(2 * n - 1);
/* ───────────────────────── Shared shader code ──────────────────────── */
export const glslVec3 = (v) => `vec3(${v.x.toFixed(5)},${v.y.toFixed(5)},${v.z.toFixed(5)})`;
export const colour = (h) => new THREE.Color(h);
export const matrix = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(
    new Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new Vector3(sx, sy, sz),
  );
export const wobble = (t, k) =>
  Math.sin(t * 1.7 + k) * 0.5 + Math.sin(t * 2.9 + k * 2.3) * 0.3 + Math.sin(t * 5.3 + k * 4.1) * 0.2;
export const rightOf = (h, o) => o.set(-Math.cos(h), 0, Math.sin(h)),
  wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // a heading's right-hand side; an angle brought back to ±180°
