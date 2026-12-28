/* Fly a run, then race it: the ghost must follow the first flight exactly. Pass a folder to save pictures of it */
import fs from 'node:fs';
import { browser, buildForTest, open } from './pages.mjs';

const out = process.argv[2];
/* A steady hand on the Mach Loop: down the line through the next marker, or down the valley until it's close */
function fly([speed, high, side, seconds, note]) {
  const G = window.__game,
    { S, P, keyIn, run, world } = G,
    dt = 1 / 60;
  window.draw ??= G.composer.render;
  G.composer.render = () => {};
  if (!note.again) {
    G.showTitle(false);
    G.setManual(false, true);
    world.reset();
    G.resetRun();
    run.ready = true;
    G.setSpeed(speed);
    G.startLine();
    G.emit('cut');
    G.tick(dt);
    G.setManual(true);
    window.a = P.clone();
    window.flown = [];
  }
  const a = window.a;
  let began = run.on;
  for (let n = 0; n < seconds * 60 && !S.crashed; n++) {
    const v = 215 * S.speed,
      m = world.next()[1],
      d = Math.hypot(m.x - P.x, m.z - P.z),
      reach = 240 + v * 1.15;
    if (d < reach * 1.7)
      a.set(m.x - Math.sin(m.h) * Math.max(-300, d - reach), 0, m.z - Math.cos(m.h) * Math.max(-300, d - reach));
    else world.route.at(world.route.nearest(P.x, P.z) + reach, a);
    a.x += Math.cos(m.h) * side;
    a.z -= Math.sin(m.h) * side;
    const h = Math.atan2(a.x - P.x, a.z - P.z) - S.h,
      e = Math.atan2(Math.sin(h), Math.cos(h)),
      far = Math.max(200, Math.hypot(a.x - P.x, a.z - P.z));
    let climb = d < v * 5 ? (world.groundAt(m.x, m.z) + high - P.y) / Math.max(150, d) : -0.2;
    for (const t of [0.3, 0.7, 1.2, 1.9, 2.8])
      climb = Math.max(
        climb,
        (world.groundAt(P.x + Math.sin(S.h) * v * t, P.z + Math.cos(S.h) * v * t) + 42 - P.y) / (v * t),
      );
    const roll = (-Math.atan((2 * Math.sin(e) * 1000) / far) / 1.2) * (S.strain > 0.55 ? 0.55 : 1),
      pull = Math.atan(climb * 1.25) / 0.7;
    G.setSpeed(S.strain > 0.4 ? Math.max(0.8, speed - 0.6) : speed);
    Object.assign(keyIn, {
      l: Math.max(0, -roll),
      r: Math.max(0, roll),
      d: Math.max(0, pull),
      u: Math.max(0, -pull),
    });
    G.tick(dt);
    if (run.on) {
      began = true;
      window.flown.push([run.t, P.x, P.y, P.z]);
    } else if (began) break;
  }
  Object.assign(keyIn, { l: 0, r: 0, u: 0, d: 0 });
  return { t: run.t, on: run.on, crashed: S.crashed, markers: run.under, score: Math.round(run.score) };
}
if (!process.env.NO_BUILD) buildForTest();
const chrome = await browser(),
  { page, errors } = await open(chrome, 'new', {
    run: 'mach-loop',
    width: 390,
    height: 844,
    phone: true,
    saved: { 'mach-loop/callsign': 'HAVOC' },
  });
let wrong = 0;
const check = (ok, what) => {
  console.log((ok ? 'ok   ' : 'WRONG ') + what);
  if (!ok) wrong++;
};
const ghost = () => page.evaluate(() => window.__game.ghost());
const first = await page.evaluate(fly, [1.3, 60, 0, 500, {}]);
check(!first.on && !first.crashed && first.markers > 18, `first run finished, ${JSON.stringify(first)}`);
const kept = await page.evaluate(() => localStorage.getItem('mach-loop/mach-loop/ghost/HAVOC')?.length);
check(kept > 4000 && kept < 25000, `saved in ${(kept / 1024).toFixed(1)} KB`);
const line = await page.evaluate(() => window.flown);
await page.evaluate(() => {
  for (let i = 0; i < 1500; i++) window.__game.tick(1 / 60);
});
await page.locator('#onward').tap();

let worst = 0,
  seen = 0,
  n = 0;
for (let i = 0; i < 45; i++) {
  const now = await page.evaluate(fly, [1.28, 70, 18, i ? 4 : 21, { again: !!i }]);
  if (!now.on && i) break;
  const g = await ghost(),
    was = line.reduce((a, b) => (Math.abs(b[0] - now.t) < Math.abs(a[0] - now.t) ? b : a));
  if (g.on) {
    seen++;
    worst = Math.max(worst, Math.hypot(g.at[0] - was[1], g.at[1] - was[2], g.at[2] - was[3]));
  }
  if (out && [0, 1, 2, 3, 5, 9, 22, 30].includes(i)) {
    fs.mkdirSync(out, { recursive: true });
    await page.evaluate(() => {
      const G = window.__game;
      G.composer.render = window.draw;
      for (let k = 0; k < 3; k++) G.tick(1 / 60);
      G.composer.render = () => {};
    });
    await page.screenshot({ path: `${out}/ghost-${String(i).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 80 });
    console.log(i, JSON.stringify(g), await page.locator('#versus').textContent());
  }
  n++;
}
check(
  seen > 20 && worst < 6,
  `ghost seen at ${seen} of ${n} looks, never more than ${worst.toFixed(1)} m off the first flight`,
);
check(/best$/.test(await page.locator('#versus').textContent()), 'score compared with the best run');
errors.forEach((e) => check(false, e));
await chrome.close();
console.log(wrong ? `${wrong} problem(s)` : 'The ghost flies');
process.exit(wrong ? 1 : 0);
