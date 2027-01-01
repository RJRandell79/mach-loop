/* How much the distance flickers as you fly: the hills at each place are drawn 24 times, a sixtieth of a second apart, and compared pixel by
   pixel. Anything that only slides past or changes steadily counts for nothing. Point DIST at another test build to compare.
   This can't say whether a player would notice. LOW=1 looks at the ground below and beside the jet instead, which moves a lot, so only
   compare that with the same place in another build. node tests/play/shimmer.mjs [metres-along-route ...] */
import { browser, buildForTest, open } from './pages.mjs';

if (!process.env.DIST && !process.env.NO_BUILD) buildForTest();
const places = process.argv.slice(2).map(Number),
  chrome = await browser(),
  { page, errors } = await open(chrome, 'new', { width: 393, height: 739, phone: true, run: 'mach-loop' });
for (const s of places.length ? places : [20000, 30200, 41500, 46800, 49000, 52300]) {
  const seen = await page.evaluate(
    ([s, low]) => {
      const G = window.__game,
        dt = 1 / 60,
        render = (G.render ??= G.composer.render.bind(G.composer)),
        gl = G.renderer.getContext();
      let q = 5;
      Math.random = () => (q = (q * 48271) % 2147483647) / 2147483647;
      G.composer.render = () => {};
      G.showTitle(false);
      G.setManual(false, true);
      G.startLine(s);
      G.emit('cut');
      G.setCam('chase');
      G.renderer.setPixelRatio(1.28);
      G.composer.setPixelRatio(1.28);
      G.composer.setSize(393, 739);
      for (let i = 0; i < 60; i++) G.tick(dt);
      G.composer.passes[1].enabled = false;
      G.composer.render = render;
      const w = G.renderer.domElement.width,
        h = G.renderer.domElement.height,
        // The band of hills just below the sky, either side of the jet. Rows are counted from the bottom
        from = Math.round(h * (low ? 0.05 : 0.53)),
        rows = Math.round(h * (low ? 0.4 : 0.13)),
        frames = [];
      for (let i = 0; i < 24; i++) {
        G.tick(dt);
        const p = new Uint8Array(w * rows * 4);
        gl.readPixels(0, from, w, rows, gl.RGBA, gl.UNSIGNED_BYTE, p);
        frames.push(p);
      }
      const jumps = [];
      for (let k = 0; k < w * rows; k++) {
        const x = (k % w) / w;
        if (x > 0.3 && x < 0.7) continue;
        let sum = 0;
        for (let i = 1; i < 23; i++)
          sum += Math.abs(frames[i - 1][k * 4 + 1] + frames[i + 1][k * 4 + 1] - 2 * frames[i][k * 4 + 1]);
        jumps.push(sum / 22);
      }
      jumps.sort((a, b) => a - b);
      return { typical: jumps.reduce((a, b) => a + b) / jumps.length, worst: jumps[Math.floor(jumps.length * 0.99)] };
    },
    [s, !!process.env.LOW],
  );
  console.log(s, 'levels of 255: average', seen.typical.toFixed(2), 'worst 1%', seen.worst.toFixed(1));
}
errors.forEach((e) => console.log('ERROR', e));
await chrome.close();
process.exit(errors.length ? 1 : 0);
