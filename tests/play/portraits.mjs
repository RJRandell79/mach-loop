/* Pictures of the jet, on both courses, upright and sideways: the title, chase, a hard bank, a fly-by, and close up from the front and behind.
   Each is the same moment, camera and light every time, so two versions can be laid side by side.

   node tests/play/portraits.mjs out-folder                          this version
   DIST=/path/to/other/dist-test node tests/play/portraits.mjs out   another one, already built with "vite build --mode test"

   DENSITY sets how sharp they are, 2 unless given. */
import fs from 'node:fs';
import { browser, buildForTest, open } from './pages.mjs';

const out = process.argv[2] || 'portraits',
  density = +(process.env.DENSITY || 2);
fs.mkdirSync(out, { recursive: true });
if (!process.env.DIST && !process.env.NO_BUILD) buildForTest();

/** Where the close cameras are, and what they look at, in metres from the middle of the jet: to port, up, forward. */
const CLOSE = {
  front: [
    [7.5, 3.2, 11],
    [0.3, 0.4, 2.6],
  ],
  behind: [
    [8, 4.2, -14],
    [0.4, 0.5, -2.4],
  ],
};
function pose([view, place, close]) {
  const G = window.__game,
    { S, keyIn, composer } = G,
    { camera } = composer.passes[0],
    dt = 1 / 60;
  let s = 5;
  Math.random = () => (s = (s * 48271) % 2147483647) / 2147483647;
  window.draw ??= composer.render;
  composer.render = () => {};
  G.showTitle(false);
  G.setManual(false, true);
  G.world.reset?.();
  G.setSpeed(1);
  S.speed = 1;
  S.t = 20;
  if (G.mission.id === 'canyon') {
    G.startLine();
    S.z = place;
  } else G.startLine(place);
  G.setCam('chase');
  G.emit('cut');
  G.shot.n = 0;
  G.setCam(view === 'flyby' ? 'flyby' : 'chase');
  G.tick(dt); // the jet is only put where it was told to be when time next passes
  if (view === 'bank') G.setManual(true);
  composer.passes[1].enabled = false;
  for (let i = 0; i < 70; i++) {
    keyIn.r = +(view === 'bank' && i > 30);
    if (i === 69) composer.render = window.draw;
    G.tick(dt);
  }
  keyIn.r = 0;
  if (!close) return;
  const [at, look] = close.map((v) =>
    G.P.clone()
      .set(...v)
      .applyQuaternion(G.J.quat)
      .add(G.J.pos),
  );
  camera.position.copy(at);
  camera.up.set(0, 1, 0).applyQuaternion(G.J.quat);
  camera.lookAt(look);
  camera.fov = camera.aspect < 1 ? 62 : 40;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  window.draw.call(composer);
  camera.up.set(0, 1, 0);
}
const chrome = await browser();
let wrong = 0;
for (const [run, place] of [
  ['mach-loop', 42200],
  ['canyon', 1700],
])
  for (const [shape, width, height] of [
    ['upright', 390, 844],
    ['sideways', 844, 390],
  ]) {
    const { page, errors } = await open(chrome, 'new', { width, height, phone: true, density, run });
    await page.evaluate((density) => {
      const G = window.__game;
      G.renderer.setPixelRatio(density);
      G.composer.setPixelRatio(density);
    }, density);
    await page.addStyleTag({ content: '*{transition:none!important;animation:none!important}' });
    await page.evaluate(() => {
      for (let i = 0; i < 3; i++) window.__game.tick(1 / 60);
    });
    await page.screenshot({ path: `${out}/${run}-${shape}-title.png` });
    await page.addStyleTag({
      content: '* { visibility: hidden !important } canvas#view { visibility: visible !important }',
    });
    for (const view of ['chase', 'bank', 'flyby', 'front', 'behind']) {
      await page.evaluate(pose, [view, place, CLOSE[view]]);
      await page.screenshot({ path: `${out}/${run}-${shape}-${view}.png` });
    }
    errors.forEach((e) => {
      wrong++;
      console.log('ERROR', e);
    });
    await page.close();
  }
await chrome.close();
console.log(wrong ? `${wrong} problem(s)` : `24 pictures in ${out}`);
process.exit(wrong ? 1 : 0);
