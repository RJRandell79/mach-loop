import * as THREE from 'three';
import { lerp, rng, TAU } from '../core/math.js';

/*
 * The foliage for trees in open country, drawn once at loading: a fan of drooping spruce boughs on the left, a spray of leaves on
 * the right with its stalk at the bottom, and under that a strip of thick leaves with no gaps for the middle of a crown.
 * The canyon has its own sheet, in foliage.js.
 */
const W = 1024,
  H = 512,
  /** How far up the sheet the strip of thick leaves reaches. */
  THICK = 0.27;
const ALPHA = 0.42;

type At = [u: number, v: number];
/** Where things are on the sheet. */
export const SHEET = {
  bark: [0.018, 0.97] as At,
  /** Across the boughs from 0 to 1, and out from the trunk to the tips. */
  bough: (across: number, out: number): At => [0.01 + across * 0.48, 0.99 - out * 0.98],
  /** Across the spray, and up from its stalk. */
  spray: (across: number, up: number): At => [0.505 + across * 0.49, THICK + 0.01 + up * (0.98 - THICK)],
  /** Anywhere in the thick leaves. */
  thick: (a: number, b: number): At => [0.52 + a * 0.46, 0.02 + b * (THICK - 0.05)],
};

function draw(q: CanvasRenderingContext2D): void {
  const r = rng(9),
    grey = (g: number, warm = 0) => `rgb(${(g * (0.9 + warm)) | 0},${g | 0},${(g * 0.58) | 0})`;
  q.lineCap = 'round';
  // Spruce. Close to the trunk it's thick and dark. The boughs part towards the tips, and no two are the same length
  q.fillStyle = grey(52);
  q.beginPath();
  q.moveTo(256, 4);
  q.lineTo(500, 300);
  q.lineTo(12, 300);
  q.fill();
  for (let layer = 0; layer < 2; layer++)
    for (let k = 0, n = 11; k < n; k++) {
      const f = (k + 0.5 + (layer - 0.5) * 0.5 + (r() - 0.5) * 0.35) / n,
        x1 = 14 + f * 484,
        y1 = 512 - 8 - r() * 125 - (layer ? 40 : 0),
        dark = layer ? 1 : 0.68;
      for (let i = 0, m = 70; i < m; i++) {
        const t = 0.1 + (0.9 * i) / m,
          sag = Math.sin(t * Math.PI) * 14 * (f - 0.5),
          x = lerp(256, x1, t) + sag,
          y = lerp(4, y1, t),
          long = 27 * Math.min(1, t * 1.6) * (1 - Math.pow(t, 5) * 0.72) * (0.75 + r() * 0.5),
          along = Math.atan2(y1 - 4, x1 - 256);
        for (const side of [-1, 1]) {
          const a = along + side * (0.5 + r() * 0.45);
          q.strokeStyle = grey((70 + 118 * t * t + r() * 46) * dark, -0.04);
          q.lineWidth = 2.6 + r() * 2.2;
          q.beginPath();
          q.moveTo(x, y);
          q.lineTo(x + Math.cos(a) * long, y + Math.sin(a) * long);
          q.stroke();
        }
      }
    }
  // Leaves: bunches on twigs that spread from one stalk
  const leaf = (x: number, y: number, size: number, g: number) => {
    q.fillStyle = grey(g, 0.08);
    q.beginPath();
    q.ellipse(x, y, size, size * 0.56, r() * TAU, 0, TAU);
    q.fill();
  };
  const foot = H * (1 - THICK) - 6,
    bunches: number[][] = [];
  q.save();
  q.beginPath();
  q.rect(514, 0, 510, H * (1 - THICK) - 3);
  q.clip();
  q.strokeStyle = 'rgb(74,62,44)';
  for (let k = 0; k < 9; k++) {
    const a = lerp(-1.32, 1.32, k / 8) + (r() - 0.5) * 0.16,
      long = (Math.abs(a) > 0.9 ? 205 : 300) * (0.84 + r() * 0.2),
      x = 768 + Math.sin(a) * long,
      y = foot - Math.cos(a) * long;
    q.lineWidth = 5;
    q.beginPath();
    q.moveTo(768, foot);
    q.lineTo(x, y);
    q.stroke();
    for (const t of [0.4, 0.7, 0.98])
      bunches.push([
        lerp(768, x, t) + (r() - 0.5) * 34,
        lerp(foot, y, t) + (r() - 0.5) * 30,
        (32 + 27 * (1 - Math.abs(t - 0.6))) * (0.85 + r() * 0.4),
        t,
      ]);
  }
  bunches.sort((a, b) => a[3] - b[3]);
  for (const [x, y, size, t] of bunches)
    for (let i = 0; i < 190; i++) {
      const a = r() * TAU,
        d = Math.pow(r(), 0.6) * size * 1.12,
        up = Math.sin(a) * d;
      leaf(x + Math.cos(a) * d, y + up, 4 + r() * 5, 62 + 62 * t + r() * 58 - (up / size) * 40);
    }
  q.restore();
  // Thick leaves in bunches, with dark between them
  q.save();
  q.beginPath();
  q.rect(512, H * (1 - THICK), 512, H * THICK);
  q.clip();
  q.fillStyle = grey(44);
  q.fillRect(512, 0, 512, H);
  for (let k = 0; k < 150; k++) {
    const x = 512 + r() * 512,
      y = H * (1 - THICK * r()),
      size = 12 + r() * 14;
    for (let i = 0; i < 26; i++) {
      const a = r() * TAU,
        d = Math.pow(r(), 0.6) * size,
        up = Math.sin(a) * d;
      leaf(x + Math.cos(a) * d, y + up, 3.5 + r() * 4, 96 + r() * 52 - (up / size) * 48);
    }
  }
  q.restore();
  q.fillStyle = '#fff';
  q.fillRect(0, 0, 40, 30);
}

/**
 * The sheet with its smaller sizes worked out here instead of on the graphics chip. Averaging the gaps away makes leaves thin out with
 * distance, so each size is made a little more solid, until as much of it shows as in the first.
 */
export function leafSheet(): THREE.DataTexture {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const q = canvas.getContext('2d', { willReadFrequently: true })!;
  draw(q);
  const from = q.getImageData(0, 0, W, H).data;
  let w = W,
    h = H,
    big = new Uint8Array(new ArrayBuffer(W * H * 4));
  // The right way up for the graphics chip, and with leaf colour under the gaps so that no edge has a dark line round it
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4,
        o = ((H - 1 - y) * W + x) * 4,
        a = from[i + 3];
      big[o] = a > 40 ? from[i] : 92;
      big[o + 1] = a > 40 ? from[i + 1] : 100;
      big[o + 2] = a > 40 ? from[i + 2] : 58;
      big[o + 3] = a;
    }
  const shown = (d: Uint8Array, gain: number) => {
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] * gain > ALPHA * 255) n++;
    return n / (d.length / 4);
  };
  const want = shown(big, 1),
    sizes: { data: Uint8Array<ArrayBuffer>; width: number; height: number }[] = [{ data: big, width: w, height: h }];
  let raw = big;
  while (w > 1 || h > 1) {
    const w2 = Math.max(1, w >> 1),
      h2 = Math.max(1, h >> 1),
      small = new Uint8Array(new ArrayBuffer(w2 * h2 * 4));
    for (let y = 0; y < h2; y++)
      for (let x = 0; x < w2; x++)
        for (let c = 0; c < 4; c++) {
          const x1 = Math.min(w - 1, x * 2 + 1),
            y1 = Math.min(h - 1, y * 2 + 1);
          small[(y * w2 + x) * 4 + c] =
            (raw[(y * 2 * w + x * 2) * 4 + c] +
              raw[(y * 2 * w + x1) * 4 + c] +
              raw[(y1 * w + x * 2) * 4 + c] +
              raw[(y1 * w + x1) * 4 + c] +
              2) >>
            2;
        }
    raw = small;
    w = w2;
    h = h2;
    let low = 0.5,
      high = 4;
    for (let k = 0; k < 9; k++) {
      const gain = (low + high) / 2;
      if (shown(small, gain) < want) low = gain;
      else high = gain;
    }
    big = small.slice();
    for (let i = 3; i < big.length; i += 4) big[i] = Math.min(255, small[i] * high);
    sizes.push({ data: big, width: w, height: h });
  }
  const t = new THREE.DataTexture(sizes[0].data, W, H);
  t.mipmaps = sizes as unknown as THREE.DataTexture['mipmaps'];
  t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
