import * as THREE from 'three';
import { lerp } from '../core/math.js';
/* ───────────────────────── The jet ─────────────────────────────────── */
/* A soft white spot. It's worked out here rather than drawn on a canvas, because Safari adds faint noise to anything read
   back from one, as protection against tracking. In the faint outer part of a glow that came out as red and green specks. */
export const glowTex = (() => {
  const n = 64,
    data = new Uint8Array(n * n * 4).fill(255),
    fades = [
      [0, 1],
      [0.25, 0.55],
      [0.6, 0.12],
      [1, 0],
    ];
  for (let i = 0; i < n * n; i++) {
    const r = Math.min(1, Math.hypot((i % n) + 0.5 - n / 2, ((i / n) | 0) + 0.5 - n / 2) / (n / 2)),
      k = Math.max(
        1,
        fades.findIndex(([at]) => at >= r),
      ),
      [a, from] = fades[k - 1],
      [b, to] = fades[k];
    data[i * 4 + 3] = Math.round(255 * lerp(from, to, (r - a) / (b - a)));
  }
  const t = new THREE.DataTexture(data, n, n);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
})();
export const glow = (col, s) => {
  const m = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: col,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      fog: false,
    }),
  );
  m.scale.setScalar(s);
  return m;
};
