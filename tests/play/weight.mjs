/* How much there is to draw round Machynlleth: along the route, and at 80 places anywhere in the surveyed square, low down and
   looking every way. Point DIST at another test build to compare, and set ALL
   for the whole loop. node tests/play/weight.mjs */
import { browser, buildForTest, open } from './pages.mjs';

if (!process.env.DIST && !process.env.NO_BUILD) buildForTest();
const chrome = await browser(),
  { page, errors } = await open(chrome, 'new', { width: 393, height: 739, phone: true, run: 'mach-loop' });
const seen = await page.evaluate((all) => {
  const G = window.__game,
    { renderer } = G,
    { info } = renderer,
    render = G.composer.render.bind(G.composer),
    { camera } = G.composer.passes[0],
    inside = (x, z) => x > -5500 && x < -500 && z > 5500 && z < 10500,
    out = { route: [], anywhere: [] },
    p = G.P.clone();
  renderer.setPixelRatio(0.3);
  G.composer.setPixelRatio(0.3);
  G.composer.render = () => {};
  G.showTitle(false);
  G.setManual(false, true);
  info.autoReset = false;
  const measure = () => {
    info.reset();
    render();
    return { calls: info.render.calls, triangles: info.render.triangles };
  };
  for (let s = 0; s < G.world.route.length; s += 150) {
    G.world.route.at(s, p);
    if (!all && !inside(p.x, p.z)) continue;
    G.startLine(s);
    G.emit('cut');
    G.setCam('chase');
    G.tick(1 / 60);
    G.tick(1e-6);
    out.route.push({ s, at: [G.P.x, G.P.z].map(Math.round), ...measure() });
  }
  let q = 11;
  const r = () => (q = (q * 48271) % 2147483647) / 2147483647,
    was = { p: camera.position.clone(), q: camera.quaternion.clone() };
  for (let i = 0; i < 80; i++) {
    const x = -5500 + r() * 5000,
      z = 5500 + r() * 5000,
      turn = r() * 6.283;
    camera.position.set(x, G.world.groundAt(x, z) + 50 + r() * 90, z);
    camera.lookAt(x + Math.sin(turn) * 500, camera.position.y - 40, z + Math.cos(turn) * 500);
    camera.updateMatrixWorld();
    G.emit('cut');
    G.world.place(camera);
    out.anywhere.push({ at: [Math.round(x), Math.round(z)], ...measure() });
  }
  camera.position.copy(was.p);
  camera.quaternion.copy(was.q);
  return out;
}, !!process.env.ALL);
for (const [name, list] of Object.entries(seen)) {
  const middle = (k) => list.map((l) => l[k]).sort((a, b) => a - b)[list.length >> 1],
    most = (k) => list.reduce((a, b) => (b[k] > a[k] ? b : a));
  console.log(name, list.length, 'places. Typical', middle('triangles'), 'triangles,', middle('calls'), 'calls');
  console.log('  most triangles', JSON.stringify(most('triangles')), 'most calls', JSON.stringify(most('calls')));
}
errors.forEach((e) => console.log('ERROR', e));
await chrome.close();
process.exit(errors.length ? 1 : 0);
