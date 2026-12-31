/* The Mach Loop's results card, after real flights: against a run saved by an older version, a new best, a missed marker, a crash,
   no callsign, and a best score that was never recorded. Pass a folder to save pictures */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { browser, buildForTest, open } from './pages.mjs';
import { fly } from './steady.js';

const out = process.argv[2];
if (out) fs.mkdirSync(out, { recursive: true });
if (!process.env.NO_BUILD && !process.env.DIST) buildForTest();
const chrome = await browser(),
  older = JSON.stringify(
    JSON.parse(fs.readFileSync(new URL('../unit/runs/run-a.json', import.meta.url), 'utf8')).run, // 15,845 points
  ),
  GHOST = 'mach-loop/mach-loop/ghost/HAVOC',
  me = { 'mach-loop/callsign': 'HAVOC' };
const step = (name) => console.log('ok   ' + name);
const start = (saved) => open(chrome, 'new', { run: 'mach-loop', width: 393, height: 739, phone: true, saved });
/** Carry on until the card is up, then draw one picture behind it. */
async function card(page) {
  await page.waitForFunction(() => {
    for (let i = 0; i < 120 && !document.querySelector('#card.on'); i++) window.__game.tick(1 / 60);
    return document.querySelector('#card.on');
  });
  await page.waitForTimeout(450);
}
const picture = async (page, name) => {
  if (!out) return;
  await page.evaluate(() => {
    const G = window.__game,
      skip = G.composer.render;
    G.composer.render = window.draw;
    G.tick(1 / 60);
    G.composer.render = skip;
  });
  await page.screenshot({ path: `${out}/${name}.png` });
};
/** What the card says: the score, the sentence, every line, and whether it all fits. */
const read = (page) =>
  page.evaluate(() => {
    const e = (id) => document.getElementById(id),
      seen = (id) => e(id).getClientRects().length > 0,
      lines = (id) => [...e(id).children].map((d) => [...d.children].map((s) => s.textContent)),
      number = (t) => +t.replace('−', '-').replace(/[+,]/g, ''),
      box = e('card').getBoundingClientRect(),
      buttons = [...e('card').querySelectorAll('button')].filter((b) => b.getClientRects().length),
      sizes = buttons.map((b) => b.getBoundingClientRect());
    return {
      total: number(e('total').textContent),
      views: seen('views'),
      where: seen('where'),
      rows: seen('rows'),
      first: seen('first') && e('first').textContent,
      lead: e('lead').textContent.replaceAll('\u00a0', ' '),
      title: e('against').textContent,
      bars: e('bars').querySelectorAll('i').length,
      stretches: lines('stretches'),
      sums: lines('sums'),
      sum: lines('sums').reduce((n, l) => n + number(l[1]), 0),
      fits:
        e('card').scrollHeight <= e('card').clientHeight &&
        box.top >= 0 &&
        box.bottom <= innerHeight &&
        sizes.every((r) => r.bottom <= box.bottom && r.top >= box.top),
      least: Math.min(...sizes.map((r) => r.height)),
    };
  });
async function bothWays(page, name) {
  for (const [width, height] of [
    [740, 360],
    [393, 739],
  ]) {
    await page.setViewportSize({ width, height });
    for (const view of (await read(page)).views ? ['what', 'where'] : ['what']) {
      if ((await read(page)).views) await page.locator(`[data-view=${view}]`).tap();
      const r = await read(page);
      assert.ok(r.fits && r.least >= 44, `${name}, ${view}, ${width} × ${height}: ${JSON.stringify(r)}`);
      await picture(page, `${name}-${view}-${width}`);
    }
  }
}
const all = [];

{
  // A run saved by the version before this one, with no note of which markers it missed
  const { page, errors } = await start({
    ...me,
    [GHOST]: older,
    'mach-loop/mach-loop/bests': '{"HAVOC":15845}',
    'mach-loop/ghost': 'off',
  });
  const best = await page.evaluate(fly, [1.3, 52, 0, 500, {}]);
  await card(page);
  let r = await read(page);
  assert.equal(r.total, best.score);
  assert.ok(r.where && !r.rows && r.bars === 22);
  assert.equal(r.sum, best.score - 15845);
  assert.equal(r.title, `${(best.score - 15845).toLocaleString('en-GB')} ahead of your best run`);
  assert.deepEqual(r.sums.at(-1), ['Finish bonuses', '+5,820']);
  assert.equal(r.sums.length, 2);
  step(`new best of ${best.score} compared with an older save, ghost off: ${r.lead}`);
  await bothWays(page, 'best');
  step('fits both ways up, in both views');
  assert.deepEqual(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).missed, GHOST), []);

  await page.locator('[data-view=where]').focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  r = await read(page);
  assert.ok(r.rows && !r.where);
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  assert.ok((await read(page)).where);
  step('switches with the keyboard');

  // The same again, but wide of one marker part-way round
  await page.locator('#onward').tap();
  await page.evaluate(fly, [1.3, 52, 0, 74, {}]);
  const missing = await page.evaluate(() => window.__game.world.next()[1].label),
    under = await page.evaluate(() => window.__game.run.under);
  for (let i = 0; i < 40; i++) {
    await page.evaluate(fly, [1.3, 80, 260, 0.5, { again: true }]);
    if ((await page.evaluate(() => window.__game.world.next()[1].label)) !== missing) break;
  }
  assert.equal(await page.evaluate(() => window.__game.run.under), under);
  const wide = await page.evaluate(fly, [1.3, 52, 0, 500, { again: true }]);
  assert.equal(wide.markers, 21);
  await card(page);
  r = await read(page);
  assert.deepEqual(r.sums[1], [`No points at ${missing}, so no full loop`, '−3,000']);
  assert.equal(r.sum, wide.score - best.score);
  assert.ok(r.stretches[0][0].includes(missing) && r.lead.endsWith(' and the full loop.'), JSON.stringify(r));
  step(`a missed marker is named: ${r.sums[1][0]}. ${r.lead}`);
  await bothWays(page, 'missed');

  // And into the ground, part-way round
  const crash = () =>
    page.evaluate(() => {
      const G = window.__game;
      G.keyIn.u = 1;
      for (let i = 0; i < 1200 && !G.S.crashed; i++) G.tick(1 / 60);
      G.keyIn.u = 0;
      return G.run.t;
    });
  await page.locator('#onward').tap();
  await page.evaluate(fly, [1.2, 60, 0, 70, {}]);
  await crash();
  await page.waitForTimeout(3200);
  await card(page);
  r = await read(page);
  assert.ok(r.where && r.bars > 3 && r.bars < 22);
  assert.match(r.title, / (ahead of|behind) your best run at [A-Z]/);
  assert.equal(r.sums.length, 1);
  step(`a crash is compared up to the last marker, ${r.bars} stretches: ${r.title}`);
  await bothWays(page, 'crash');

  // Over the start line, but down before the first marker. There's a best run, just no stretch to compare with it
  await page.locator('#onward').tap();
  await page.evaluate(fly, [1.0, 60, 0, 5, {}]);
  for (let i = 0; i < 100 && !(await page.evaluate(() => window.__game.run.on)); i++)
    await page.evaluate(fly, [1.0, 60, 0, 0.5, { again: true }]);
  assert.ok((await crash()) > 0);
  await page.waitForTimeout(3200);
  await card(page);
  r = await read(page);
  assert.ok(!r.views && !r.where && r.rows);
  assert.equal(r.first, 'You didn’t reach the first marker, so there’s no stretch to compare with your best run.');
  step(`a crash before the first marker: ${r.first}`);
  await bothWays(page, 'early');
  all.push(...errors);
  await page.close();
}
{
  // The best score is from before runs were recorded
  const { page, errors } = await start({ ...me, 'mach-loop/mach-loop/bests': '{"HAVOC":30000}' });
  await page.evaluate(fly, [1.0, 62, 0, 500, {}]);
  await card(page);
  let r = await read(page);
  assert.ok(!r.views && !r.where && r.rows);
  assert.equal(r.first, 'Your best score wasn’t recorded. Later runs will be compared with this one.');
  step('a best score that was never recorded is explained');
  await bothWays(page, 'first');
  await page.locator('#onward').tap();
  await page.evaluate(fly, [1.1, 62, 0, 500, {}]);
  await card(page);
  r = await read(page);
  assert.match(r.title, /your best recorded run, 15,8\d\d$/);
  step(`says when the best run isn’t the best score: ${r.title}`);
  all.push(...errors);
  await page.close();
}
{
  const { page, errors } = await start({});
  await page.evaluate(fly, [1.3, 60, 0, 500, {}]);
  await card(page);
  const r = await read(page);
  assert.ok(!r.views && !r.where && !r.first && r.rows);
  step('without a callsign, only the list');
  all.push(...errors);
  await page.close();
}
assert.deepEqual(all, []);
await chrome.close();
console.log('The results add up');
