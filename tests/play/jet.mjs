/* How well you can see the jet from behind, and how steady its surface is, at seven places round the Mach Loop, beside another version.

   CONTROL=/path/to/other/dist-test node tests/play/jet.mjs [out-folder] [metres-along-route ...]

   Standing out: all round the jet's outline, how much brighter or darker it is than what's just behind it. 0 would be invisible. It fails
   if the jet stands out less than half as much as the other one anywhere. Its brightness and that of what's round it are out of 100.
   Steadiness: seven pictures a sixtieth of a second apart, each compared with the same moment drawn three times sharper. The difference is
   what this many pixels get wrong, and the figure is how much that changes from one picture to the next, so the jet can move and roll without
   it counting. It fails if the jet is over a tenth less steady than the other one anywhere, or less steady over all. Only the jet counts,
   without its outline. The worst 1% is there to read, and can't fail it.
   The engines' fire, the vapour and the lights are left out, and so is the motion blur. Give a folder to save a picture of each, and of
   what was taken to be the jet, brighter where it's less steady. This can't say whether a player would notice. */
import fs from 'node:fs';
import path from 'node:path';
import { browser, buildForTest, open } from './pages.mjs';

const [out, ...rest] = process.argv.slice(2),
  spots = rest.length ? rest : ['view', '28900', '33900', '42900', '45800', '50100', '53800'],
  size = { width: 393, height: 739, phone: true, run: 'mach-loop' };
if (!process.env.CONTROL) throw new Error('CONTROL must point at a test build to compare with');
if (out) fs.mkdirSync(out, { recursive: true });
if (!process.env.DIST && !process.env.NO_BUILD) buildForTest();
const chrome = await browser(),
  before = await open(chrome, 'new', { ...size, from: path.resolve(process.env.CONTROL) }),
  after = await open(chrome, 'new', size);

function look([spot, width, height, pictures]) {
  const G = window.__game,
    dt = 1 / 60,
    { renderer, composer } = G;
  let q = 5;
  Math.random = () => (q = (q * 48271) % 2147483647) / 2147483647;
  const render = (G.render ??= composer.render.bind(composer));
  composer.render = () => {};
  if (!window.craft) {
    const { scene } = composer.passes[0],
      engines = new Set(),
      hide = new Set();
    scene.traverse((o) => {
      if (o.material?.uniforms?.uP && o.geometry.type === 'CylinderGeometry' && o.parent.children.length === 4)
        engines.add(o.parent);
      if (o.isPoints && o.geometry.attributes.aAge && o.material.uniforms?.uMap) hide.add(o);
      if (o.isMesh && ((o.geometry.attributes.aA && o.geometry.attributes.aE) || o.geometry.attributes.aL)) hide.add(o); // vapour off the wingtips, and over the wings
    });
    const body = [...engines][0].parent,
      parts = body.parent.children;
    if (engines.size !== 2 || parts.length !== 3 || parts[0] !== body)
      throw new Error('the jet is not put together as expected');
    for (const o of [...engines, ...body.children.filter((o) => o.isSprite)]) hide.add(o);
    const disc = [...engines][0].children.find((o) => o.geometry?.type === 'CircleGeometry'),
      flat = new disc.material.constructor({ color: 0xff00ff, fog: false, side: 2 }),
      meshes = [];
    const inFire = (o) => o && (engines.has(o) || inFire(o.parent));
    for (const part of parts.slice(0, 2))
      part.traverse((o) => o.isMesh && !inFire(o) && !hide.has(o) && meshes.push(o));
    window.craft = { hide, flat, meshes };
  }
  const { hide, flat, meshes } = window.craft;
  composer.passes[1].enabled = true;
  G.showTitle(false);
  G.setManual(false, true);
  const gate = G.world.gates.find((g) => g.name === 'Machynlleth');
  G.S.t = 0;
  G.setSpeed(1);
  G.S.speed = 1;
  G.startLine(spot === 'view' ? gate.s - 3980 - 1500 : +spot);
  G.emit('cut');
  G.setCam('chase');
  for (let i = 0; i < (spot === 'view' ? 3000 : 70); i++) {
    G.tick(dt);
    const [left, next] = G.world.next();
    if (spot === 'view' && next.name === gate.name && left <= 3980) break;
  }
  renderer.setPixelRatio(1.28);
  renderer.setSize(width, height, false);
  composer.setPixelRatio(1.28);
  composer.setSize(width, height);
  G.emit('resize', height * 1.28);
  composer.passes[1].enabled = false;
  const gl = renderer.getContext(),
    w = gl.drawingBufferWidth,
    h = gl.drawingBufferHeight,
    shoot = () => {
      for (const o of hide) o.visible = false;
      render();
      const p = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, p);
      return p;
    },
    /** Which pixels are the jet: it's drawn in flat pink, which nothing else is. */
    jet = () => {
      const was = meshes.map((m) => m.material);
      for (const m of meshes) m.material = flat;
      const p = shoot();
      meshes.forEach((m, i) => (m.material = was[i]));
      return Uint8Array.from({ length: w * h }, (_, k) =>
        Math.min(p[k * 4], p[k * 4 + 2]) - p[k * 4 + 1] > 90 ? 1 : 0,
      );
    };
  const picture = shoot(),
    data = pictures && renderer.domElement.toDataURL('image/png'),
    mask = jet();
  const line = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4),
    lum = Float32Array.from(
      { length: w * h },
      (_, k) => 0.2126 * line(picture[k * 4]) + 0.7152 * line(picture[k * 4 + 1]) + 0.0722 * line(picture[k * 4 + 2]),
    );
  // All along the outline, the jet's side of a small square against the other side
  const R = 4,
    edge = [],
    sum = [0, 0],
    count = [0, 0],
    ring = new Uint8Array(w * h);
  for (let y = R; y < h - R; y++)
    for (let x = R; x < w - R; x++) {
      const k = y * w + x;
      if (!mask[k] || (mask[k - 1] && mask[k + 1] && mask[k - w] && mask[k + w])) continue;
      const s = [0, 0],
        n = [0, 0];
      for (let b = -R; b <= R; b++)
        for (let a = -R; a <= R; a++) {
          const j = k + b * w + a;
          s[mask[j]] += lum[j];
          n[mask[j]]++;
          if (!mask[j]) ring[j] = 1;
        }
      const [far, near] = s.map((v, i) => v / n[i] + 0.05);
      edge.push(Math.max(far, near) / Math.min(far, near) - 1);
    }
  for (let k = 0; k < w * h; k++)
    if (mask[k] || ring[k]) {
      sum[mask[k]] += lum[k];
      count[mask[k]]++;
    }
  // Then how steady it is
  const SHARP = 3,
    frames = [],
    always = mask.slice(),
    sizeTo = (ratio, across, down) => {
      renderer.setPixelRatio(ratio);
      renderer.setSize(across, down, false);
      composer.setPixelRatio(ratio);
      composer.setSize(across, down);
    };
  for (let i = 0; i < 7; i++) {
    G.tick(dt);
    const p = shoot(),
      m = jet();
    sizeTo(1, w * SHARP, h * SHARP);
    for (const o of hide) o.visible = false;
    render();
    const fine = new Uint8Array(w * h * SHARP * SHARP * 4),
      wrong = new Float32Array(w * h);
    gl.readPixels(0, 0, w * SHARP, h * SHARP, gl.RGBA, gl.UNSIGNED_BYTE, fine);
    for (let y = 0, k = 0; y < h; y++)
      for (let x = 0; x < w; x++, k++) {
        if (!(always[k] &= m[k])) continue;
        let t = 0;
        for (let b = 0; b < SHARP; b++)
          for (let a = 0; a < SHARP; a++) t += fine[((y * SHARP + b) * w * SHARP + x * SHARP + a) * 4 + 1];
        wrong[k] = p[k * 4 + 1] - t / SHARP ** 2;
      }
    frames.push(wrong);
    sizeTo(1.28, width, height);
  }
  for (const o of hide) o.visible = true;
  const jumps = [],
    heat = new Uint8Array(w * h);
  for (let y = 2; y < h - 2; y++)
    for (let x = 2; x < w - 2; x++) {
      const k = y * w + x;
      if (!(always[k] && always[k - 2] && always[k + 2] && always[k - 2 * w] && always[k + 2 * w])) continue;
      let t = 0;
      for (let i = 1; i < 7; i++) t += Math.abs(frames[i][k] - frames[i - 1][k]);
      jumps.push(t / 6);
      heat[k] = Math.min(255, t * 2);
    }
  jumps.sort((a, b) => a - b);
  let shape;
  if (pictures) {
    const c = document.createElement('canvas');
    [c.width, c.height] = [w, h];
    const d = new ImageData(w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const k = (h - 1 - y) * w + x,
          i = (y * w + x) * 4;
        d.data.set(mask[k] ? [heat[k], heat[k], 90, 255] : ring[k] ? [255, 150, 0, 255] : [0, 0, 0, 255], i);
      }
    c.getContext('2d').putImageData(d, 0, 0);
    shape = c.toDataURL('image/png');
  }
  return {
    data,
    shape,
    pixels: count[1],
    bright: (sum[1] / count[1]) * 100,
    round: (sum[0] / count[0]) * 100,
    stands: edge.reduce((a, b) => a + b) / edge.length,
    judged: jumps.length,
    average: jumps.reduce((a, b) => a + b) / jumps.length,
    worst: jumps[Math.floor(jumps.length * 0.99)],
  };
}
let wrong = 0;
const total = [0, 0];
console.log(
  'place, then before and after: pixels of jet; its brightness / what is round it; how far it stands out; how unsteady it is, average and worst 1%, in levels of 255',
);
for (const spot of spots) {
  const seen = [];
  for (const [name, { page }] of [
    ['before', before],
    ['after', after],
  ]) {
    const { data, shape, ...info } = await page.evaluate(look, [spot, size.width, size.height, !!out]);
    if (out)
      for (const [what, url] of [
        ['', data],
        ['-shape', shape],
      ])
        fs.writeFileSync(`${out}/${spot}-${name}${what}.png`, Buffer.from(url.split(',')[1], 'base64'));
    seen.push(info);
  }
  const [a, b] = seen,
    faults = [];
  if (!(b.pixels > 1000 && a.pixels > 1000)) faults.push('NO JET FOUND');
  if (!(b.stands >= a.stands / 2)) faults.push('HARD TO SEE');
  if (!(b.average <= a.average * 1.1)) faults.push('FLICKERS MORE');
  total[0] += a.average / spots.length;
  total[1] += b.average / spots.length;
  wrong += faults.length;
  const pair = (f) => seen.map(f).join(' → ');
  console.log(
    [
      spot,
      pair((v) => v.pixels),
      pair((v) => `${v.bright.toFixed(1)}/${v.round.toFixed(1)}`),
      pair((v) => v.stands.toFixed(2)),
      pair((v) => v.average.toFixed(2)),
      pair((v) => v.worst.toFixed(1)),
      faults.join(', ') || 'ok',
    ].join('\t'),
  );
}
if (total[1] > total[0]) wrong++;
console.log(`how unsteady over all: ${total.map((v) => v.toFixed(2)).join(' → ')}`);
for (const e of [...before.errors, ...after.errors]) {
  wrong++;
  console.log('ERROR', e);
}
await chrome.close();
console.log(wrong ? `${wrong} problem(s)` : 'The jet can be seen and is steady');
process.exit(wrong ? 1 : 0);
