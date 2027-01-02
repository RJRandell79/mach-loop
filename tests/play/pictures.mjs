/* The new build must look like the original: the same moments, compared pixel by pixel, with the same drawing work.
   All but the jet seen from outside, that is. Since Sprint 15 it's a different aircraft, so both pictures leave out the whole airframe,
   its canopy, its engines' fire and the puffs behind them, and the vapour off its wingtips, which aren't in quite the same place.
   The cockpit, the scenery and everything on the screen are all still compared. */
import fs from 'node:fs';
import { PNG } from 'pngjs';
import { browser, buildForTest, open } from './pages.mjs';

const VIEWS = ['chase', 'cockpit', 'flyby'],
  PLACES = [-3300, -900, 350, 1900, 3400],
  SIZES = [
    [390, 844],
    [844, 390],
  ];
const SAVE = process.env.PICTURES;
if (SAVE) fs.mkdirSync(SAVE, { recursive: true });
function pose([view, z]) {
  const G = window.__game,
    { S, J, P, keyIn, world, cam, shot } = G,
    dt = 1 / 60;
  let s = 5;
  Math.random = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const render = (G.render ??= G.composer.render.bind(G.composer));
  G.composer.render = () => {};
  G.showTitle(false);
  G.setManual(false, true);
  world.reset?.();
  G.startLine();
  if (z > 1000) S.z = 1200;
  if (z > 1000) {
    G.setCam('chase');
    for (let i = 0; i < 5; i++) G.tick(dt);
  }
  S.z = z - 160;
  S.t = 20 + z / 1000;
  S.speed = S.want = 1;
  S.roll = 0;
  shot.n = 0;
  G.setCam(view);
  G.tick(dt);
  if (view !== 'flyby') G.setManual(true);
  for (let i = 0; i < 44; i++) {
    keyIn.r = view === 'flyby' ? 0 : +(i > 20);
    if (i > 41) G.composer.render = render;
    G.tick(dt);
  }
  keyIn.r = 0;
  for (const id of ['toast', 'hint']) document.getElementById(id).style.display = 'none';
  const { calls, triangles } = G.renderer.info.render;
  return { calls, triangles, z: S.z };
}
if (!process.env.NO_BUILD) buildForTest();
const chrome = await browser();
let wrong = 0;
for (const [width, height] of SIZES) {
  const both = [
    await open(chrome, 'prototype', { width, height, phone: true }),
    await open(chrome, 'new', { width, height, phone: true }),
  ];
  for (const { page } of both)
    await page.evaluate(() => {
      const G = window.__game,
        i = G.renderer.info;
      i.autoReset = false;
      const r = G.composer.render.bind(G.composer),
        { scene } = G.composer.passes[0],
        engines = new Set(),
        puffs = new Set(),
        ribbons = new Set();
      scene.traverse((o) => {
        // An engine is four things on one parent, two of them cones with a power. The vapour has a power too, but it's on the jet itself
        if (o.material?.uniforms?.uP && o.geometry.type === 'CylinderGeometry' && o.parent.children.length === 4)
          engines.add(o.parent);
        if (o.isPoints && o.geometry.attributes.aAge && o.material.uniforms?.uMap) puffs.add(o);
        if (o.isMesh && o.geometry.attributes.aA && o.geometry.attributes.aE) ribbons.add(o); // the wingtip vapour
      });
      if (engines.size !== 2 || puffs.size !== 1)
        throw new Error(`found ${engines.size} engines and ${puffs.size} lots of puffs to leave out, not 2 and 1`);
      if (ribbons.size !== 2) throw new Error(`found ${ribbons.size} vapour trails to leave out, not 2`);
      // The engines are fixed to the airframe. Beside it on the jet are the canopy, left out too, and the cockpit, which stays
      const body = [...engines][0].parent,
        parts = body.parent.children;
      if (parts.length !== 3 || parts[0] !== body) throw new Error('the jet is not put together as expected');
      const airframe = parts.slice(0, 2);
      G.render = () => {
        for (const o of [...airframe, ...puffs, ...ribbons]) o.visible = false;
        i.reset();
        r();
      };
    });
  for (const view of VIEWS)
    for (const z of PLACES) {
      const info = [],
        shots = [];
      for (const { page } of both) {
        info.push(await page.evaluate(pose, [view, z]));
        await page.addStyleTag({ content: '*{transition:none!important;animation:none!important}' });
        shots.push(PNG.sync.read(await page.screenshot()));
      }
      let off = 0,
        worst = 0;
      const [a, b] = shots;
      for (let i = 0; i < a.data.length; i += 4) {
        const d = Math.max(
          Math.abs(a.data[i] - b.data[i]),
          Math.abs(a.data[i + 1] - b.data[i + 1]),
          Math.abs(a.data[i + 2] - b.data[i + 2]),
        );
        if (d > 8) off++;
        if (d > worst) worst = d;
      }
      const share = (off / (width * height)) * 100,
        same = share < 0.05 && info[0].calls >= info[1].calls && info[0].triangles >= info[1].triangles;
      if (!same) wrong++;
      console.log(
        `${same ? 'same ' : 'DIFFERS'} ${width}x${height} ${view} at ${z}: ${share.toFixed(3)}% of pixels, worst ${worst}; draw calls ${info[0].calls}/${info[1].calls}, triangles ${info[0].triangles}/${info[1].triangles}`,
      );
      if (SAVE)
        shots.forEach((p, i) =>
          fs.writeFileSync(`${SAVE}/${width}-${view}-${z}-${i ? 'new' : 'old'}.png`, PNG.sync.write(p)),
        );
    }
  for (const { page, errors } of both) {
    errors.forEach((e) => {
      wrong++;
      console.log('ERROR', e);
    });
    await page.close();
  }
}
await chrome.close();
console.log(wrong ? `${wrong} problem(s)` : 'All pictures match');
process.exit(wrong ? 1 : 0);
