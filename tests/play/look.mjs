/* Pictures of the Mach Loop, to look at. node tests/play/look.mjs out-folder view:metres-along-route[:height] ...
   PLAIN=1 leaves out the screens and the motion blur. To lay two versions side by side, point DIST at the other one and set NO_BUILD=1. */
import fs from 'node:fs';
import { browser, buildForTest, open } from './pages.mjs';

const [out, ...shots] = process.argv.slice(2),
  [width, height] = (process.env.SIZE || '390x844').split('x').map(Number);
fs.mkdirSync(out, { recursive: true });
if (!process.env.NO_BUILD) buildForTest();
const chrome = await browser(),
  t0 = Date.now(),
  { page, errors } = await open(chrome, 'new', { width, height, phone: true, run: 'mach-loop' });
console.log('loaded in', Date.now() - t0, 'ms', errors);
if (process.env.PLAIN)
  await page.addStyleTag({ content: '* { visibility: hidden !important } canvas { visibility: visible !important }' });
for (const shot of shots) {
  const [view, s, up] = shot.split(':'),
    info = await page.evaluate(
      ([view, s, up, plain]) => {
        const G = window.__game,
          dt = 1 / 60,
          r = (G.render ??= G.composer.render.bind(G.composer));
        G.composer.render = () => {};
        G.showTitle(false);
        G.setManual(false, true);
        G.startLine(+s);
        G.emit('cut');
        if (up) {
          G.P.y = G.world.groundAt(G.P.x, G.P.z) + +up;
          G.J.pos.y = G.P.y;
        }
        G.setCam(view);
        const t = performance.now();
        G.tick(dt);
        const first = performance.now() - t;
        let worst = 0;
        for (let i = 0; i < 70; i++) {
          if (i > 67) {
            G.renderer.info.autoReset = false;
            G.renderer.info.reset();
            G.composer.render = r;
          }
          const a = performance.now();
          if (plain) G.composer.passes[1].enabled = false;
          G.tick(dt);
          if (i < 67) worst = Math.max(worst, performance.now() - a);
        }
        const { calls, triangles } = G.renderer.info.render;
        return {
          calls,
          triangles,
          first: Math.round(first),
          worst: Math.round(worst),
          at: [G.P.x, G.P.y, G.P.z].map(Math.round),
          clear: Math.round(G.P.y - G.world.groundAt(G.P.x, G.P.z)),
        };
      },
      [view, s, up, !!process.env.PLAIN],
    );
  for (const id of ['toast', 'hint']) await page.evaluate((i) => (document.getElementById(i).style.opacity = 0), id);
  await page.screenshot({ path: `${out}/${view}-${s}.png` });
  console.log(shot, JSON.stringify(info));
}
console.log('errors', errors);
await chrome.close();
