/* The points message once a run is over, when the buttons are back: it mustn't run into them, or into the radio, whichever way
   the phone is held. PICTURES=folder saves what the screens look like. node tests/play/messages.mjs */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { browser, buildForTest, open } from './pages.mjs';

if (!process.env.NO_BUILD && !process.env.DIST) buildForTest();
const SAVE = process.env.PICTURES;
if (SAVE) fs.mkdirSync(SAVE, { recursive: true });
const chrome = await browser(),
  bad = [];
for (const [name, width, height] of [
  ['portrait', 393, 739],
  ['small', 375, 600],
  ['landscape', 852, 393],
]) {
  const { page, errors } = await open(chrome, 'new', { width, height, phone: true, run: 'mach-loop' });
  for (const said of [
    '',
    'Viper one, clear.',
    'Alpha Lima Mike, you are clear of Route Mike. Good flying, and come back soon.',
  ]) {
    const boxes = await page.evaluate((said) => {
      const G = window.__game,
        $ = (id) => document.getElementById(id);
      G.showTitle(false);
      G.setManual(true, true);
      for (let i = 0; i < 20; i++) G.tick(1 / 60);
      $('said').textContent = said;
      $('who').textContent = 'Control';
      $('radio').classList.toggle('on', !!said);
      $('toast').classList.toggle('on', !said);
      $('p-bridge').textContent = 'Pantperthog +215';
      $('p-bridge').classList.add('on');
      for (const id of ['start', 'sea']) $(id).classList.add('on');
      const box = (id) => {
        const { left, right, top, bottom } = $(id).getBoundingClientRect();
        return { id, left, right, top, bottom };
      };
      document.getAnimations().forEach((a) => a.finish());
      const words = document.createRange();
      words.selectNodeContents($('p-bridge'));
      const { left, right, top, bottom } = words.getBoundingClientRect();
      return {
        racing: document.body.classList.contains('racing'),
        text: { left, right, top, bottom },
        others: ['start', 'sea', 'menu', 'gee', said ? 'radio' : 'toast'].map(box),
      };
    }, said);
    assert.equal(boxes.racing, false);
    assert.ok(boxes.text.right > boxes.text.left + 50, 'the message shows');
    for (const o of boxes.others)
      if (
        o.left < boxes.text.right &&
        o.right > boxes.text.left &&
        o.top < boxes.text.bottom &&
        o.bottom > boxes.text.top
      )
        bad.push(`${name}, radio "${said}": the message runs into #${o.id}`);
    if (SAVE) await page.screenshot({ path: `${SAVE}/${name}-${said.length}.png` });
  }
  assert.deepEqual(errors, []);
  await page.context().close();
}
await chrome.close();
bad.forEach((b) => console.log('BAD ', b));
console.log(bad.length ? `${bad.length} overlaps` : 'The message keeps clear of the buttons and the radio');
process.exit(bad.length ? 1 : 0);
