/* The graphics settings and the performance read-out, with real taps, and what's left on the graphics chip after moving
   between runs. PICTURES=folder saves what the screens look like. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { browser, buildForTest, open } from './pages.mjs';

if (!process.env.NO_BUILD) buildForTest();
const SAVE = process.env.PICTURES;
if (SAVE) fs.mkdirSync(SAVE, { recursive: true });
const chrome = await browser(),
  step = (name) => console.log('ok   ' + name),
  scores = {
    'mach-loop/mach-loop/board': JSON.stringify([{ c: 'TESTER', s: 12345, t: 200 }]),
    'mach-loop/canyon/board': JSON.stringify([{ c: 'TESTER', s: 23456, t: 130 }]),
    'mach-loop/callsign': 'TESTER',
  },
  { page, errors } = await open(chrome, 'new', {
    width: 390,
    height: 844,
    phone: true,
    density: 3,
    saved: scores,
    run: 'mach-loop',
  });
const pressed = () =>
    page.evaluate(() => document.querySelector('[data-graphics][aria-pressed="true"]').dataset.graphics),
  saved = (name) => page.evaluate((n) => localStorage.getItem('mach-loop/' + n), name),
  size = () => page.evaluate(() => window.__game.renderer.domElement.width),
  run = (seconds) =>
    page.evaluate((s) => {
      const G = window.__game;
      G.render ??= G.composer.render.bind(G.composer);
      G.composer.render = () => {};
      for (let i = 0; i < s * 60; i++) G.tick(1 / 60);
      G.composer.render = G.render;
      G.tick(1e-6);
    }, seconds),
  loaded = () =>
    page.waitForFunction(() => window.__game && document.getElementById('cover').classList.contains('off'), null, {
      timeout: 120000,
    }),
  shot = async (name) => SAVE && page.screenshot({ path: `${SAVE}/${name}.png` });

assert.equal(await pressed(), 'auto');
assert.equal(await page.locator('#stats').isVisible(), false);
step('starts on Auto, with nothing extra on screen');
/** Everything with frosted glass behind it, whether or not it's showing. Safari redoes it on every frame. */
const frosted = () =>
  page.evaluate(() =>
    [...document.querySelectorAll('body *')]
      .filter((e) => getComputedStyle(e).backdropFilter !== 'none')
      .map((e) => e.id || e.dataset.graphics || e.className),
  );
const some = await frosted();
assert.ok(some.includes('demo') && some.includes('card'));
for (const solid of ['ranked', 'takeoff']) assert.ok(!some.includes(solid), `${solid} is solid, so frost does nothing`);
step(`frosted glass behind ${some.length} things, and not the solid buttons`);
const auto = await size();
assert.equal(auto, Math.floor(390 * 1.28));
await page.locator('[data-graphics="performance"]').tap();
assert.equal(await pressed(), 'performance');
assert.equal(await saved('graphics'), 'performance');
assert.ok((await size()) < auto);
assert.equal(await page.evaluate(() => document.body.classList.contains('no-frost')), true);
assert.deepEqual(await frosted(), []);
step(`Performance draws less: ${await size()} px across instead of ${auto}`);
await page.locator('[data-graphics="quality"]').tap();
assert.equal(await size(), 390 * 1.6);
step('Quality draws the most, 1.6 times each way, and Auto on a phone stops at 1.28');
await page.locator('#stats-on').tap();
assert.equal(await saved('stats'), 'on');
await shot('title');
await page.reload();
await loaded();
assert.equal(await pressed(), 'quality');
assert.equal(await page.locator('#stats-on').getAttribute('aria-pressed'), 'true');
step('both are remembered');
for (const run of ['mach-loop', 'canyon']) assert.equal(await saved(run + '/board'), scores[`mach-loop/${run}/board`]);
assert.equal(await saved('callsign'), 'TESTER');
step('scores and callsign untouched');
await page.locator('#stats-on').tap();
await page.locator('[data-graphics="auto"]').tap();

// Back and forth between the runs: the light must follow, and nothing may pile up
const look = () =>
    page.evaluate(() => {
      const { info } = window.__game.renderer,
        scene = window.__game.composer.passes[0].scene;
      let sun;
      const mirrors = new Set();
      scene.traverse((o) => {
        if (o.isDirectionalLight) sun = o;
        if (o.material?.envMap) mirrors.add(o.material.envMap.uuid);
      });
      return {
        ...info.memory,
        programs: info.programs.length,
        sun: sun.color.getHexString(),
        air: scene.fog.isFogExp2 ? 'even' : 'layered',
        mirrors: [...mirrors].join(' and '),
      };
    }),
  go = async (id) => {
    await page.locator(`[data-run="${id}"]`).tap();
    await page.waitForFunction(
      (i) => window.__game.mission.id === i && !document.body.classList.contains('moving'),
      id,
      { timeout: 90000 },
    );
    await run(1);
  };
const seen = { canyon: [], 'mach-loop': [] };
for (let i = 0; i < 4; i++)
  for (const id of ['canyon', 'mach-loop']) {
    await go(id);
    seen[id].push(await look());
  }
for (const id in seen) {
  assert.equal(new Set(seen[id].map((l) => l.sun)).size, 1);
  const [, first] = seen[id],
    last = seen[id].at(-1);
  console.log(
    `     ${id}: sun #${last.sun}, ${first.geometries} then ${last.geometries} shapes, ${first.textures} then ${last.textures} textures`,
  );
  assert.equal(last.textures, first.textures);
  assert.equal(last.programs, first.programs);
  assert.ok(last.geometries <= first.geometries * 1.05);
}
for (const l of seen.canyon) assert.equal(l.air, 'even');
for (const l of seen['mach-loop']) assert.equal(l.air, 'layered');
assert.equal(seen.canyon[0].sun, 'ffae66');
assert.notEqual(seen['mach-loop'][0].sun, 'ffae66');
for (const id in seen) assert.equal(new Set(seen[id].map((l) => l.mirrors)).size, 1);
assert.ok(!(seen.canyon[0].mirrors + seen['mach-loop'][0].mirrors).includes(' and '));
assert.notEqual(seen.canyon[0].mirrors, seen['mach-loop'][0].mirrors);
step('each run keeps its own light, air and reflections, and four round trips leave nothing behind');
// Everything must be ready before the flight. A phone stops for a moment to prepare a shader the first time it's needed
const prepared = await page.evaluate(() => {
  const G = window.__game,
    { renderer } = G,
    before = renderer.info.programs.length,
    late = [];
  G.showTitle(false);
  G.setManual(false, true);
  for (let s = G.world.route.start; s < G.world.route.length - 200; s += 500) {
    const n = renderer.info.programs.length;
    G.startLine(s);
    G.emit('cut');
    G.tick(1 / 60);
    if (renderer.info.programs.length > n) late.push(s);
  }
  return { before, late };
});
assert.deepEqual(prepared.late, []);
step(`all ${prepared.before} shaders are ready before the flight, right round the Mach Loop`);
assert.deepEqual(errors, []);
await chrome.close();
// And everything that only shows itself once you're flying: the marker squares, a ghost to race, the cockpit and a crash. First with
// each course chosen by the address, then on moving to the other one
const ghost = JSON.stringify(
  JSON.parse(fs.readFileSync(new URL('../unit/runs/run-a.json', import.meta.url), 'utf8')).run,
);
/** The jet by itself, at the start of the course and lit as it is there: the average colour of each part of the picture. */
function jetAlone() {
  const G = window.__game,
    { scene, camera } = G.composer.passes[0],
    draw = G.composer.render;
  G.composer.render = () => {};
  G.setCam('chase');
  G.startLine();
  G.S.t = 0; // the lights and the engines flicker by this
  G.emit('cut');
  for (let i = 0; i < 90; i++) G.tick(1 / 60);
  G.composer.render = draw;
  let body;
  scene.traverse((o) => (body ??= o.castShadow && o.material?.envMap ? o : null));
  let jet = body;
  while (jet.parent !== scene) jet = jet.parent;
  const was = scene.children.map((o) => o.visible),
    placed = [jet.position, jet.quaternion, camera.position, camera.quaternion],
    before = placed.map((v) => v.clone());
  for (const o of scene.children) o.visible = Boolean(o === jet || o.isCamera || o.isLight);
  jet.position.set(0, 0, 0);
  jet.quaternion.identity();
  camera.position.set(9, 7, -20);
  camera.lookAt(0, 0, 0);
  G.composer.passes[1].enabled = false;
  G.composer.render();
  const c = document.createElement('canvas'),
    q = c.getContext('2d');
  [c.width, c.height] = [16, 28];
  q.drawImage(G.renderer.domElement, 0, 0, 16, 28);
  G.composer.passes[1].enabled = true;
  scene.children.forEach((o, i) => (o.visible = was[i]));
  placed.forEach((v, i) => v.copy(before[i]));
  G.setCam('flyby');
  return [...q.getImageData(0, 0, 16, 28).data];
}
const jets = { canyon: [], 'mach-loop': [] };
for (const [first, second] of [
  ['mach-loop', 'canyon'],
  ['canyon', 'mach-loop'],
]) {
  const own = await browser(), // the last one still has a queue of frames to draw
    { page, errors: wrong } = await open(own, 'new', {
      run: first,
      width: 160,
      height: 280,
      phone: true,
      saved: {
        'mach-loop/callsign': 'HAVOC',
        'mach-loop/mach-loop/ghost/HAVOC': ghost,
        'mach-loop/canyon/ghost/HAVOC': ghost,
      },
    });
  for (const id of [first, second]) {
    if (id === second) {
      await page.evaluate((i) => document.querySelector(`[data-run="${i}"]`).click(), id);
      await page.waitForFunction(
        (i) => window.__game.mission.id === i && !document.body.classList.contains('moving'),
        id,
        { timeout: 90000 },
      );
      await page.evaluate(() => window.__game.tick(1 / 60));
    }
    jets[id].push(await page.evaluate(jetAlone));
    const late = await page.evaluate((last) => {
      const G = window.__game,
        { S, run } = G,
        { programs } = G.renderer.info,
        real = G.composer.render.bind(G.composer),
        known = new Set(programs),
        late = [],
        fly = (n) => {
          G.composer.render = () => {};
          for (let i = 1; i < n; i++) G.tick(1 / 60);
          G.composer.render = real;
          G.tick(1 / 60);
        },
        look = (what) => {
          // The canyon's scenery has shadow shaders that come after the start. Preparing them early changes its first few
          // pictures very slightly, so they're left as they've always been
          const later = (p) => G.mission.id === 'canyon' && p.cacheKey.startsWith('depth,'),
            n = programs.filter((p) => !known.has(p) && !later(p)).length;
          if (n) late.push(`${n} for ${what}`);
          programs.forEach((p) => known.add(p));
        };
      G.showTitle(false);
      G.setManual(false, true);
      G.world.reset();
      G.resetRun();
      run.ready = true;
      G.setSpeed(1);
      G.startLine();
      G.emit('cut');
      G.tick(1 / 60);
      G.setCam('chase');
      G.setManual(true);
      fly(2);
      look('taking the stick');
      for (let i = 0; i < 40 && !run.on; i++) fly(60);
      if (!run.on) late.push('the run never started');
      for (let i = 0; i < 4; i++) fly(20);
      if (!G.ghost().on) late.push('no ghost');
      look('the ghost');
      G.setCam('cockpit');
      fly(2);
      S.shake = 0.9;
      fly(2);
      look('the cockpit');
      G.setCam('chase');
      // You can't crash in the canyon, and picking the jet up again takes a while, so this comes last
      if (last && G.mission.id === 'mach-loop') {
        G.emit('crash');
        fly(4);
        fly(60);
        look('a crash');
        return late;
      }
      G.showTitle(true);
      fly(2);
      return late;
    }, id === second);
    assert.deepEqual(late, [], `${id}, ${id === first ? 'opened first' : `after ${first}`}`);
  }
  assert.deepEqual(wrong, []);
  await own.close();
}
for (const id in jets) {
  const [a, b] = jets[id],
    apart = a.reduce((most, v, i) => Math.max(most, Math.abs(v - b[i])), 0);
  // One shade is rounding
  assert.ok(apart <= 1, `the jet in the ${id} looks ${apart} shades different, depending on which course came first`);
}
step('and so are the ones for the marker squares, the ghost, the cockpit and a crash, on both courses');
// The summary of a run says how the title before it went, on average. This needs the game's own loop, so drawing is swapped for a wait:
// long on the title, as if its frosted glass were slow, and short in flight
{
  const own = await browser(),
    { page, errors: wrong } = await open(own, 'new', {
      run: 'mach-loop',
      width: 390,
      height: 844,
      phone: true,
      density: 3,
      saved: { 'mach-loop/stats': 'on' },
    }),
    take = (ms) =>
      page.evaluate((t) => {
        window.__game.composer.render = () => {
          const from = performance.now();
          while (performance.now() - from < t);
        };
      }, ms),
    frost = () =>
      page.evaluate(
        () =>
          [...document.querySelectorAll('body *')].filter((e) => getComputedStyle(e).backdropFilter !== 'none').length,
      ),
    summary = async (seconds) => {
      await page.waitForTimeout(seconds * 1000);
      await page.locator('#play').tap();
      await page.waitForTimeout(700);
      const all = await page.locator('#stats').textContent();
      await page.locator('#play').tap();
      return all;
    },
    title = /^On the title for (\d+:\d\d): ([\d.]+) fps, slowest 5% ([\d.]+) ms$/m;
  await take(50);
  await page.evaluate(() => window.__game.startLoop());
  assert.ok((await frost()) > 5);
  await page.waitForTimeout(5000);
  assert.equal(await frost(), 0);
  step('a slow title loses all its frosted glass');
  await take(1);
  await page.locator('#demo').tap();
  const first = await summary(3);
  assert.ok((await frost()) > 5, 'the flight has its glass back');
  assert.match(first, title);
  const [line, time, fps, slow] = first.match(title);
  assert.ok(+time.split(':')[1] >= 4 && +fps > 10 && +fps < 21 && +slow >= 50, line);
  assert.match(first, /^Auto eased off on the title, at 1\d fps: 1\.28× > /m);
  assert.ok(+first.match(/^This flight .* ([\d.]+) fps$/m)[1] > +fps * 1.3, 'the title is kept out of the flight');
  assert.ok((await summary(3)).includes(line), 'and the flight out of the title');
  assert.deepEqual(wrong, []);
  await own.close();
  step(`the run summary says how the title went: "${line}"`);
}
console.log('Graphics settings work');
