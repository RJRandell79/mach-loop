/* The same moments of the Mach Loop, from whichever build you point it at, so two versions can be laid side by side.

   node tests/play/places.mjs out-folder                          this version
   DIST=/path/to/other/dist-test node tests/play/places.mjs out   another one, already built with "vite build --mode test"

   SCALE sets the drawing scale (1.28 unless given) and SIZE the screen, in CSS pixels. The jet is on autopilot, the random
   numbers are fixed and nothing but the 3D view is saved. Each place gets a still picture and a moving one, with its
   streaks. Times come from a software renderer: compare them with each other, never with a phone. */
import fs from 'node:fs';
import { PNG } from 'pngjs';
import { browser, buildForTest, open } from './pages.mjs';

const PLACES = [
  ['machynlleth', 'Machynlleth', 3980],
  ['bwlch', 'The Bwlch', 1550],
  ['cad-east', 'Cad East', 2070],
];
const out = process.argv[2] || 'places',
  scale = +(process.env.SCALE || 1.28),
  [width, height] = (process.env.SIZE || '393x739').split('x').map(Number);
fs.mkdirSync(out, { recursive: true });
if (!process.env.DIST) buildForTest();
const chrome = await browser(),
  { page, errors } = await open(chrome, 'new', { width, height, phone: true, run: 'mach-loop' });

function visit([name, metres, scale, width, height]) {
  const G = window.__game,
    dt = 1 / 60;
  let s = 5;
  Math.random = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const gl = G.renderer.getContext(),
    pixel = new Uint8Array(4),
    time = (draw) =>
      Array.from({ length: 9 }, () => {
        const t = performance.now();
        draw();
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        return performance.now() - t;
      }).sort((a, b) => a - b)[4];
  const render = (G.render ??= G.composer.render.bind(G.composer));
  G.composer.render = () => {};
  G.showTitle(false);
  G.setManual(false, true);
  const gate = G.world.gates.find((g) => g.name === name);
  G.S.t = 0;
  G.startLine(gate.s - metres - 1500);
  G.emit('cut');
  G.setCam('chase');
  for (let i = 0; i < 3000; i++) {
    G.tick(dt);
    const [left, next] = G.world.next();
    if (next.name === name && left <= metres) break;
  }
  G.renderer.setPixelRatio(scale);
  G.renderer.setSize(width, height, false);
  G.composer.setPixelRatio(scale);
  G.composer.setSize(width, height);
  G.emit('resize', height * scale);
  G.composer.render = render;
  const { info } = G.renderer;
  info.autoReset = false;
  // One frame at full speed, streaks and all. Drawing it again would find nothing had moved, so the blur is put back first
  G.tick(dt);
  const blur = G.composer.passes[1],
    was = [blur.pv.clone(), blur.pp.clone()];
  G.tick(dt);
  const moving = G.renderer.domElement.toDataURL('image/png'),
    again = () => {
      blur.pv.copy(was[0]);
      blur.pp.copy(was[1]);
      render();
    },
    streaks = time(again);
  G.tick(1e-6); // then a still one, with no blur
  info.reset();
  G.tick(1e-6);
  const { calls, triangles } = info.render,
    picture = G.renderer.domElement.toDataURL('image/png');
  return {
    picture,
    moving,
    at: [G.P.x, G.P.y, G.P.z].map((v) => +v.toFixed(2)),
    above: +G.world.heightNow().toFixed(1),
    left: Math.round(G.world.next()[0]),
    calls,
    triangles,
    software: Math.round(time(render)),
    softwareMoving: Math.round(streaks),
    geometries: info.memory.geometries,
    textures: info.memory.textures,
  };
}
const all = {};
for (const [id, name, metres] of PLACES) {
  const { picture, moving, ...info } = await page.evaluate(visit, [name, metres, scale, width, height]);
  const file = Buffer.from(picture.split(',')[1], 'base64'),
    { width: w, height: h } = PNG.sync.read(file);
  fs.writeFileSync(`${out}/${id}.png`, file);
  fs.writeFileSync(`${out}/${id}-moving.png`, Buffer.from(moving.split(',')[1], 'base64'));
  all[id] = { size: `${w}x${h}`, ...info };
  console.log(id, JSON.stringify(all[id]));
}
fs.writeFileSync(`${out}/places.json`, JSON.stringify(all, null, 1));
errors.forEach((e) => console.log('ERROR', e));
await chrome.close();
process.exit(errors.length ? 1 : 0);
