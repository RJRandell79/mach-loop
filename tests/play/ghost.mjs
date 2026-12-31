/* Fly a run, then race it: the ghost must follow the first flight exactly. Pass a folder to save pictures of it */
import fs from 'node:fs';
import { browser, buildForTest, open } from './pages.mjs';
import { fly } from './steady.js';

const out = process.argv[2];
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
check(/ghost$/.test(await page.locator('#versus').textContent()), 'score compared with the ghost');
errors.forEach((e) => check(false, e));
await chrome.close();
console.log(wrong ? `${wrong} problem(s)` : 'The ghost flies');
process.exit(wrong ? 1 : 0);
