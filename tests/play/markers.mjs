/* How clearly each marker stands out from what's behind it, from 1300 m before it. 1 would be invisible. Point DIST at another test build
   to compare. A marker whose square is out of sight from there shows 0. node tests/play/markers.mjs */
import { browser, buildForTest, open } from './pages.mjs';

if (!process.env.DIST && !process.env.NO_BUILD) buildForTest();
const chrome = await browser(),
  { page, errors } = await open(chrome, 'new', { width: 393, height: 739, phone: true, run: 'mach-loop' });
const out = await page.evaluate(() => {
  const G = window.__game,
    r = G.composer.render.bind(G.composer),
    gl = G.renderer.getContext(),
    res = [];
  G.renderer.setPixelRatio(1);
  G.composer.setPixelRatio(1);
  G.composer.passes[1].enabled = false;
  G.showTitle(false);
  G.setManual(false, true);
  const w = gl.drawingBufferWidth,
    h = gl.drawingBufferHeight,
    grab = () => {
      r();
      const p = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, p);
      return p;
    };
  const brackets = [];
  G.composer.passes[0].scene.traverse((o) => {
    if (
      o.isMesh &&
      o.material.blending === 2 &&
      o.material.transparent &&
      !o.material.fog &&
      o.geometry.attributes.color &&
      !o.material.map &&
      o.material.isMeshBasicMaterial &&
      o.parent.children.length === 23
    )
      brackets.push(o);
  });
  for (const [i, g] of G.world.gates.entries()) {
    G.composer.render = () => {};
    G.startLine(Math.max(100, g.s - 1300));
    G.emit('cut');
    G.setCam('chase');
    for (let k = 0; k < 40; k++) G.tick(1 / 60);
    brackets.forEach((b, j) => {
      b.visible = j === i;
      b.material.opacity = 0.85;
    });
    const on = grab();
    brackets[i].visible = false;
    const off = grab();
    let n = 0,
      sum = 0,
      col = 0;
    const lum = (p, k) => {
      const f = (v) => {
        v /= 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * f(p[k]) + 0.7152 * f(p[k + 1]) + 0.0722 * f(p[k + 2]);
    };
    for (let k = 0; k < on.length; k += 4) {
      const d = Math.abs(on[k] - off[k]) + Math.abs(on[k + 1] - off[k + 1]) + Math.abs(on[k + 2] - off[k + 2]);
      if (d < 40) continue;
      n++;
      const a = lum(on, k),
        b = lum(off, k);
      sum += (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      col += d;
    }
    res.push([g.name, n, n ? +(sum / n).toFixed(2) : 0, n ? Math.round(col / n) : 0]);
  }
  return { count: brackets.length, res };
});
console.log('marker, pixels, contrast, change in colour');
for (const r of out.res) console.log(r.join('\t'));
errors.forEach((e) => console.log('ERROR', e));
await chrome.close();
