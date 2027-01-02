/* How long two versions take to draw the same moments of the Mach Loop, taking turns, so that whatever else the computer is doing slows both.

   CONTROL=/path/to/other/dist-test node tests/play/time.mjs [out-folder] [metres-along-route ...]

   The other one must already be built with "vite build --mode test". The first place is the comparison view, the river approach to
   Machynlleth, as places.mjs has it. Give a folder to save a picture of each. Times come from a software renderer: compare them with
   each other, never with a phone. TURNS sets how many goes each version has at each place, 9 unless given. SPEED sets the slider, 1
   unless given: the engines burn more the faster it's asked to go. */
import fs from 'node:fs';
import path from 'node:path';
import { browser, buildForTest, open } from './pages.mjs';

const [out, ...rest] = process.argv.slice(2),
  spots = ['view', ...(rest.length ? rest : ['7100', '10000', '11800', '14700', '21300'])],
  turns = +(process.env.TURNS || 9),
  size = { width: 393, height: 739, phone: true, run: 'mach-loop' };
if (!process.env.CONTROL) throw new Error('CONTROL must point at a test build to compare with');
if (out) fs.mkdirSync(out, { recursive: true });
if (!process.env.DIST && !process.env.NO_BUILD) buildForTest();
const chrome = await browser(),
  before = await open(chrome, 'new', { ...size, from: path.resolve(process.env.CONTROL) }),
  after = await open(chrome, 'new', size);

/** Fly on autopilot to a place, and stop there. */
function go([spot, width, height, speed]) {
  const G = window.__game,
    dt = 1 / 60;
  let s = 5;
  Math.random = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const render = (G.render ??= G.composer.render.bind(G.composer));
  G.composer.render = () => {};
  G.composer.passes[1].enabled = true;
  G.showTitle(false);
  G.setManual(false, true);
  const gate = G.world.gates.find((g) => g.name === 'Machynlleth');
  G.S.t = 0;
  G.setSpeed(speed);
  G.S.speed = speed;
  G.startLine(spot === 'view' ? gate.s - 3980 - 1500 : +spot);
  G.emit('cut');
  G.setCam('chase');
  for (let i = 0; i < (spot === 'view' ? 3000 : 70); i++) {
    G.tick(dt);
    const [left, next] = G.world.next();
    if (spot === 'view' && next.name === gate.name && left <= 3980) break;
  }
  G.renderer.setPixelRatio(1.28);
  G.renderer.setSize(width, height, false);
  G.composer.setPixelRatio(1.28);
  G.composer.setSize(width, height);
  G.emit('resize', height * 1.28);
  G.composer.render = render;
  G.tick(1e-6); // still, so there's no blur
  const { info } = G.renderer;
  info.autoReset = false;
  info.reset();
  G.tick(1e-6);
  const { calls, triangles } = info.render;
  return { calls, triangles, picture: G.renderer.domElement.toDataURL('image/png') };
}
function draw() {
  const G = window.__game,
    gl = G.renderer.getContext(),
    pixel = new Uint8Array(4),
    t = performance.now();
  G.render();
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  return performance.now() - t;
}
console.log(
  'place, draw calls, triangles, then milliseconds to draw it, each before and after, and the change in that',
);
for (const spot of spots) {
  const seen = [];
  for (const [name, { page }] of [
    ['before', before],
    ['after', after],
  ]) {
    const { picture, ...info } = await page.evaluate(go, [spot, size.width, size.height, +(process.env.SPEED || 1)]);
    if (out) fs.writeFileSync(`${out}/${spot}-${name}.png`, Buffer.from(picture.split(',')[1], 'base64'));
    seen.push(info);
  }
  const times = [[], []];
  for (let i = 0; i < turns; i++)
    for (const k of i % 2 ? [1, 0] : [0, 1]) times[k].push(await [before, after][k].page.evaluate(draw));
  // Each pair was drawn one straight after the other, so compare those, and take the middle one
  const middle = (list) => [...list].sort((x, y) => x - y)[list.length >> 1],
    [a, b] = times.map(middle),
    change = (middle(times[1].map((t, i) => t / times[0][i])) - 1) * 100;
  console.log(
    `${spot}\t${seen.map((v) => v.calls).join(' ')}\t${seen.map((v) => v.triangles).join(' ')}\t${a.toFixed(0)} ${b.toFixed(0)}\t${change >= 0 ? '+' : ''}${change.toFixed(1)}%`,
  );
}
const errors = [...before.errors, ...after.errors];
errors.forEach((e) => console.log('ERROR', e));
await chrome.close();
process.exit(errors.length ? 1 : 0);
