/* Play through the screens with real taps and keys: title, callsign, radio, pause, results, leaderboard, old scores */
import assert from 'node:assert/strict';
import { browser, buildForTest, open } from './pages.mjs';
import { fly } from './steady.js';

if (!process.env.NO_BUILD) buildForTest();
const chrome = await browser();
const run = (page, seconds) =>
  page.evaluate((s) => {
    const G = window.__game;
    G.composer.render = () => {};
    for (let i = 0; i < s * 60; i++) G.tick(1 / 60);
  }, seconds);
const text = (page, id) => page.locator('#' + id).textContent();
const shown = (page, id) =>
  page.evaluate((i) => {
    const e = document.getElementById(i),
      s = getComputedStyle(e);
    return (
      s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0.05 && e.getBoundingClientRect().width > 0
    );
  }, id);
const step = (name) => console.log('ok   ' + name);

// Scores and callsign saved by the single-file version
const old = {
  'canyon-board': JSON.stringify([{ c: 'HAVOC', s: 21571, t: 134 }]),
  'canyon-bests': JSON.stringify({ HAVOC: 21571 }),
  'canyon-callsign': 'HAVOC',
  'canyon-voices': 'off',
};
const { page, errors } = await open(chrome, 'new', { width: 390, height: 844, phone: true, saved: old });
await run(page, 1);
assert.match(await text(page, 'best'), /21,571, HAVOC/);
step('old score carried over to the title');
// The model's licence depends on this being shown
const JET_CREDIT = /F-15E adapted from RaduCarstean’s model, CC BY 4\.0/;
assert.match(await text(page, 'credit'), JET_CREDIT);
assert.equal(await shown(page, 'credit'), true);
step("the aircraft is credited on the canyon's title");
await page.locator('#scores').tap();
assert.match(await text(page, 'runs'), /1HAVOCPilot21,571/);
step('old score on the leaderboard as Pilot');
await page.locator('#done2').tap();
await page.locator('#ranked').tap();
assert.equal(await page.locator('#callsign').inputValue(), 'HAVOC');
assert.equal(await text(page, 'phonetic'), 'Hotel Alpha Victor');
step('old callsign remembered');
assert.equal(await page.locator('#voices').getAttribute('aria-checked'), 'false');
step('old voice setting remembered');
assert.equal(await shown(page, 'race'), false);
step('no ghost to race before a run has been recorded');
await page.locator('#callsign').fill('rob7!x');
assert.equal(await page.locator('#callsign').inputValue(), 'ROBX');
assert.equal(await text(page, 'phonetic'), 'Romeo Oscar Bravo');
step('callsign tidied as you type');
await page.locator('#takeoff').tap();
await page.waitForTimeout(700);
await run(page, 1.5);
assert.match(await text(page, 'said'), /Mission Control, this is Romeo Oscar Bravo, entering Route Alpha/);
step('radio opens with the callsign');
assert.equal(await page.evaluate(() => window.__game.S.manual && window.__game.run.ready), true);
assert.equal(await text(page, 'bname'), 'to start line');
step('ranked run armed over the sea');
assert.equal(await shown(page, 'fly'), false);
await page.locator('#play').tap();
await run(page, 0.2);
assert.equal(await shown(page, 'fly'), true);
assert.equal(await shown(page, 'menu'), true);
assert.equal(await shown(page, 'start'), true);
step('pausing brings the controls back');
await page.locator('#play').tap();
await run(page, 0.2);
assert.equal(await shown(page, 'fly'), false);
step('resuming hides them');
await run(page, 16);
assert.equal(await page.evaluate(() => window.__game.run.on), true);
assert.match(await text(page, 'nb'), /of 27/);
step('clock starts at the canyon mouth');
await run(page, 150);
assert.equal(await page.locator('#card.on').count(), 1);
assert.equal(await text(page, 'done'), 'ROBX, run complete');
assert.match(await text(page, 'call'), /Your rank is Cadet/);
step('results card and debrief');
assert.equal(await page.evaluate(() => window.__game.S.manual), false);
step('autopilot takes over at the finish');
await page.locator('#onward').tap();
await run(page, 0.3);
// Score something, so it goes on the board
await page.locator('#start').tap();
await page.waitForTimeout(700);
await page.evaluate(() => (window.__game.keyIn.u = 1));
await run(page, 170);
await page.evaluate(() => (window.__game.keyIn.u = 0));
const total = await text(page, 'total');
assert.ok(+total.replace(',', '') > 15000, total);
assert.match(await text(page, 'place'), /2nd on the leaderboard/);
step(`second run scored ${total}, 2nd place`);
await page.reload();
await page.waitForFunction(() => window.__game && document.getElementById('cover').classList.contains('off'));
await run(page, 0.5);
await page.locator('#scores').tap();
assert.match(await text(page, 'runs'), new RegExp(`1HAVOCPilot21,5712ROBXCadet${total}`));
step('both scores kept after reloading');
await page.locator('#done2').tap();
await page.locator('#ranked').tap();
assert.equal(await shown(page, 'race'), true);
await page.locator('#callsign').fill('HAVOC');
assert.equal(await shown(page, 'race'), false);
await page.locator('#callsign').fill('ROBX');
await page.locator('#race').tap();
assert.equal(await page.locator('#race').getAttribute('aria-checked'), 'false');
if (process.env.PICTURE) await page.screenshot({ path: process.env.PICTURE });
await page.locator('#race').tap();
await page.locator('#back').tap();
await page.locator('#scores').tap();
step('the best run can be raced, or turned off, by the callsign that flew it');
await page.locator('#wipe').tap();
assert.equal(await text(page, 'wipe'), 'Clear all scores?');
await page.locator('#wipe').tap();
assert.equal(await shown(page, 'none'), true);
assert.equal(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('ghost/')).length), 0);
step('clearing scores asks first, and clears the ghost too');
await page.reload();
await page.waitForFunction(() => window.__game && document.getElementById('cover').classList.contains('off'));
assert.equal(await page.locator('#best').isVisible(), false);
step('cleared scores stay cleared, old copy included');
await page.locator('#demo').tap();
await page.waitForTimeout(700);
await run(page, 25);
assert.equal(await page.evaluate(() => window.__game.S.mode), 'flyby');
step('demo flies and changes camera');
await page.keyboard.press('f');
assert.equal(await page.evaluate(() => window.__game.S.manual && window.__game.S.mode === 'chase'), true);
step('F takes the stick');
await run(page, 20);
assert.ok(+(await text(page, 'count')) >= 0);
await page.keyboard.press('Escape');
assert.equal(await page.evaluate(() => document.body.classList.contains('titled')), true);
step('Esc returns to the title');
const sound = await page.evaluate(async () => {
  const { sound } = window.__game;
  for (let i = 0; i < 40 && !(sound.fx && sound.fx.voice); i++) await new Promise((r) => setTimeout(r, 100));
  return {
    live: sound.live,
    voice: !!(sound.fx && sound.fx.voice),
    at: sound.fx?.voice?.at,
    length: sound.fx?.voice?.b.duration,
  };
});
assert.ok(sound.live && sound.voice && sound.at < 0.3 && sound.length > 40, JSON.stringify(sound));
step(`sound running, ${sound.length.toFixed(0)}s of radio recordings unpacked`);
// The other run
await page.keyboard.press('Escape');
await page.locator('[data-run="mach-loop"]').tap();
await page.waitForFunction(
  () => window.__game.mission.id === 'mach-loop' && !document.body.classList.contains('moving'),
  null,
  { timeout: 60000 },
);
await run(page, 1);
assert.equal(await text(page, 'run-name'), 'Mach Loop');
assert.match(await text(page, 'credit'), /Contains OS data © Crown copyright/);
assert.match(await text(page, 'credit'), JET_CREDIT);
step("switches to the Mach Loop, with its map credit and the aircraft's");
await page.locator('#ranked').tap();
await page.locator('#takeoff').tap();
await page.waitForTimeout(700);
await run(page, 1.5);
assert.match(await text(page, 'said'), /entering Route Mike/);
assert.equal(await text(page, 'bname'), 'to start line');
assert.equal(await shown(page, 'way'), true);
step('radio, start line and direction arrow');
const crashed = await page.evaluate(() => {
  const G = window.__game;
  G.keyIn.u = 1;
  for (let i = 0; i < 720 && !G.S.crashed; i++) G.tick(1 / 60);
  G.keyIn.u = 0;
  return G.S.crashed;
});
assert.equal(crashed, true);
await page.waitForTimeout(3200);
await run(page, 0.5);
assert.equal(await page.evaluate(() => window.__game.S.crashed), false);
step('flying into the ground ends the run, and the jet comes back');
// Two runs round the loop: nothing to compare the first with, then where the second was won and lost
const land = async (how) => {
  const { score } = await page.evaluate(fly, how);
  await run(page, 25);
  assert.equal(await page.locator('#card.on').count(), 1);
  assert.equal(await text(page, 'total'), score.toLocaleString('en-GB'));
  return score;
};
const slow = await land([1.0, 62, 0, 500, {}]);
assert.equal(await shown(page, 'views'), false);
assert.equal(await shown(page, 'rows'), true);
assert.match(await text(page, 'first'), /Nothing to compare with yet. This run is now the one to beat/);
step('the first Mach Loop run has nothing to compare with');
await page.locator('#onward').tap();
const quick = await land([1.3, 52, 0, 500, {}]);
assert.equal(await shown(page, 'where'), true);
assert.equal(await shown(page, 'rows'), false);
assert.match(await text(page, 'lead'), /^Most to win back: .+ to .+, /);
assert.equal(await text(page, 'against'), `${(quick - slow).toLocaleString('en-GB')} ahead of your best run`);
assert.equal(await page.locator('#bars i').count(), 22);
step('the second shows where it was won and lost');
await page.locator('[data-view=what]').tap();
assert.equal(await shown(page, 'where'), false);
assert.match(await text(page, 'rows'), /Markers, 22 of 22/);
await page.locator('[data-view=where]').tap();
assert.equal(await shown(page, 'where'), true);
step('and what for, at a tap');
await page.locator('#onward').tap();
await run(page, 0.3);
await page.keyboard.press('Escape');
await page.locator('[data-run="canyon"]').tap();
await page.waitForFunction(() => window.__game.mission.id === 'canyon' && !document.body.classList.contains('moving'));
await run(page, 2);
assert.equal(await text(page, 'run-name'), 'Canyon Run');
assert.match(await text(page, 'bname'), /canyon mouth|bridge/);
step('and back to the canyon');
await page.reload();
await page.waitForFunction(() => window.__game && document.getElementById('cover').classList.contains('off'));
assert.deepEqual(errors, []);
await chrome.close();
console.log('All screens work');
