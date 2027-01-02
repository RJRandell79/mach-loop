/* What the engines do. They should be nearly out in cruise, light when the jet works, hold still while paused, and leave nothing glowing
   behind when they're out. Give a folder, and it also saves pictures of both courses with the engines easy, at half and at full power:

   node tests/play/engines.mjs [out-folder]

   To take the same pictures of another version, point DIST at its test build. One from before Sprint 14 has no power to read or set, so
   only the pictures are taken, with its flames as they'd be at the same speeds. DENSITY=2 takes them as sharp as Auto draws on a phone. */
import fs from 'node:fs';
import { browser, buildForTest, open } from './pages.mjs';
import { fly } from './steady.js';

const [out] = process.argv.slice(2);
if (out) fs.mkdirSync(out, { recursive: true });
if (!process.env.NO_BUILD && !process.env.DIST) buildForTest();
const chrome = await browser(),
  size = { width: 390, height: 844, phone: true, density: +(process.env.DENSITY || 1) };
let wrong = 0;
const check = (ok, what) => {
  if (!ok) wrong++;
  console.log(`${ok ? 'ok   ' : 'WRONG'} ${what}`);
};
const two = (v) => v.toFixed(2);

/** Once round on the autopilot. Gives the power at the least, 5%, middle, 95% and most, all the way and while the speed was steady. */
function round(speed) {
  const G = window.__game;
  window.draw ??= G.composer.render;
  G.composer.render = () => {};
  const { place } = G.world;
  G.world.place = () => {};
  G.showTitle(false);
  G.setManual(false, true);
  G.world.reset();
  G.setCam('chase');
  G.setSpeed(speed);
  G.S.speed = speed;
  G.startLine();
  G.emit('cut');
  const lit = [],
    steady = [];
  for (let i = 0, s = 0, last = 0; i < 60 * 420 && s > last - 20000; i++) {
    G.tick(1 / 60);
    last = s;
    s = G.world.route.nearest(G.P.x, G.P.z);
    lit.push(G.engines.lit);
    if (Math.abs(G.S.speed - speed) < 0.01) steady.push(G.engines.lit);
  }
  G.world.place = place;
  return [lit, steady].map((list) => {
    list.sort((a, b) => a - b);
    return [0, 0.05, 0.5, 0.95, 1].map((q) => list[Math.round((list.length - 1) * q)]);
  });
}
/** Stop the clock with the slider moved right up, then jump to a new flight. */
function still() {
  const G = window.__game;
  G.setSpeed(1.6);
  for (let i = 0; i < 30; i++) G.tick(1 / 60);
  const before = G.engines.lit;
  G.setPlay(false);
  G.setSpeed(2);
  for (let i = 0; i < 300; i++) G.tick(1 / 60);
  const paused = G.engines.lit;
  G.setPlay(true);
  for (let i = 0; i < 180; i++) G.tick(1 / 60);
  const hot = G.engines.lit;
  G.setSpeed(1);
  G.S.speed = 1;
  G.startLine();
  G.emit('cut');
  G.tick(1 / 60);
  return { before, paused, hot, cut: G.engines.lit };
}
/** How much of the picture the engines light up beyond the nozzles themselves: draw it with and without them. */
function shine(speed) {
  const G = window.__game,
    { scene } = G.composer.passes[0],
    canvas = G.renderer.domElement,
    fires = new Set();
  scene.traverse((o) => {
    if (o.material?.uniforms?.uP && o.geometry.type === 'CylinderGeometry' && o.parent.children.length === 4)
      fires.add(o.parent);
    if (o.isPoints && o.geometry.attributes.aAge && o.material.uniforms?.uMap) fires.add(o);
  });
  if (fires.size !== 3) throw new Error(`found ${fires.size} things that burn, not 3`);
  G.setCam('chase');
  G.setSpeed(speed);
  G.S.speed = speed;
  G.startLine();
  G.emit('cut');
  for (let i = 0; i < 150; i++) G.tick(1 / 60);
  const c = document.createElement('canvas');
  [c.width, c.height] = [canvas.width, canvas.height];
  const q = c.getContext('2d', { willReadFrequently: true }),
    take = (shown) => {
      for (const f of fires) f.visible = shown;
      G.composer.passes[1].enabled = false;
      window.draw.call(G.composer);
      q.drawImage(canvas, 0, 0);
      return q.getImageData(0, 0, c.width, c.height).data;
    },
    a = take(true),
    b = take(false);
  take(true);
  // Each nozzle is 0.4 m from its middle to its rim
  const camera = scene.children.find((o) => o.isCamera),
    holes = [...fires]
      .filter((f) => !f.isPoints)
      .map((f) => {
        const at = f.getWorldPosition(G.P.clone()),
          away = at.distanceTo(camera.position),
          size = (0.8 / away / Math.tan((camera.fov * Math.PI) / 360)) * (c.height / 2);
        at.project(camera);
        return [((at.x + 1) / 2) * c.width, ((1 - at.y) / 2) * c.height, size];
      });
  let inside = 0,
    beyond = 0;
  for (let y = 0, i = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++, i += 4) {
      if (Math.max(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]) <= 8) continue;
      if (holes.some(([u, v, r]) => Math.hypot(x - u, y - v) < r)) inside++;
      else beyond++;
    }
  return [inside, beyond].map((n) => (n / (c.width * c.height)) * 100);
}
const { page, errors } = await open(chrome, 'new', { ...size, run: 'mach-loop' });
if (await page.evaluate(() => !!window.__game.engines)) {
  const [, calm] = await page.evaluate(round, 1),
    [lap] = await page.evaluate(round, 1.15);
  check(calm[4] < 0.05, `at a steady 1.0× anywhere round the loop: ${two(calm[4])} at most, usually ${two(calm[2])}`);
  check(
    lap[1] > 0.15 && lap[1] < 0.3 && lap[3] > 0.45 && lap[3] < 0.7,
    `a lap on the autopilot at 1.15×: mostly ${two(lap[1])} to ${two(lap[3])}, ${two(lap[0])} at least and ${two(lap[4])} at most`,
  );
  const hard = await page.evaluate(
    ([fly]) => {
      const G = window.__game,
        { tick } = G,
        seen = [],
        // The slider stays where it is, as most players leave it
        { setSpeed } = G;
      G.tick = (dt) => {
        tick(dt);
        seen.push(G.engines.lit);
      };
      G.setSpeed = () => setSpeed(1.15);
      const end = (0, eval)(`(${fly})`)([1.15, 42, 0, 420, {}]);
      Object.assign(G, { tick, setSpeed });
      G.setManual(false, true);
      seen.sort((a, b) => a - b);
      return { end, most: seen.at(-1), middle: seen[seen.length >> 1] };
    },
    [fly.toString()],
  );
  check(
    hard.most > 0.75 && !hard.end.crashed,
    `a pilot flying to the markers at 1.15×: ${two(hard.most)} at most, usually ${two(hard.middle)}`,
  );
  const s = await page.evaluate(still);
  check(s.paused === s.before && s.before > 0.1, `paused, nothing moves: ${two(s.before)} before and after`);
  check(s.hot > 0.95 && s.cut < 0.05, `a new flight starts afresh: ${two(s.hot)}, then ${two(s.cut)}`);
  const [calmIn, calmOut] = await page.evaluate(shine, 1),
    [, fullOut] = await page.evaluate(shine, 2);
  check(
    calmIn > 0.05 && calmOut < 0.01 && fullOut > 2,
    `in cruise the nozzles glow but nothing round or behind them does: ${calmOut.toFixed(3)}% of the picture, and ${fullOut.toFixed(2)}% flat out`,
  );
}
/** A minute of the canyon, where speed never drops and hard turns count instead. */
function canyon(speed) {
  const G = window.__game;
  window.draw ??= G.composer.render;
  G.composer.render = () => {};
  G.showTitle(false);
  G.setManual(false, true);
  G.world.reset();
  G.setSpeed(speed);
  G.S.speed = speed;
  G.startLine();
  G.emit('cut');
  const gentle = [],
    all = [];
  for (let i = 0; i < 60 * 60; i++) {
    G.tick(1 / 60);
    all.push(G.engines.lit);
    // It takes a second or so for them to die down after a hard turn
    gentle.last = G.S.g > 2 ? 0 : (gentle.last ?? 0) + 1;
    if (gentle.last > 90) gentle.push(G.engines.lit);
  }
  return { gentle: Math.max(...gentle), most: Math.max(...all), middle: all.sort((a, b) => a - b)[all.length >> 1] };
}
await page.close();
{
  const { page, errors: more } = await open(chrome, 'new', { ...size, run: 'canyon' });
  if (await page.evaluate(() => !!window.__game.engines)) {
    const c = await page.evaluate(canyon, 1);
    check(
      c.gentle < 0.05 && c.most > 0.35,
      `the canyon at 1.0×: ${two(c.gentle)} at most in gentle bends, ${two(c.most)} in the hardest turn, usually ${two(c.middle)}`,
    );
  }
  errors.push(...more);
  await page.close();
}

/* Pictures. Each holds the jet at one speed, with the slider where it has to be for the power wanted */
function pose([view, place, speed, roll]) {
  const G = window.__game,
    { S, keyIn } = G,
    dt = 1 / 60;
  let s = 5;
  Math.random = () => (s = (s * 48271) % 2147483647) / 2147483647;
  window.draw ??= G.composer.render;
  G.composer.render = () => {};
  G.showTitle(false);
  G.setManual(false, true);
  G.world.reset?.();
  G.setSpeed(speed);
  S.speed = speed;
  S.t = 20;
  if (G.mission.id === 'canyon') {
    G.startLine();
    S.z = place;
  } else G.startLine(place);
  G.setCam('chase');
  G.emit('cut');
  G.shot.n = 0;
  G.setCam(view);
  G.tick(dt); // the jet is only put where it was told to be when time next passes
  if (roll) G.setManual(true);
  for (let i = 0; i < 70; i++) {
    keyIn.r = roll && i > 30 ? 1 : 0;
    if (i === 69) {
      G.composer.passes[1].enabled = false;
      G.composer.render = window.draw;
    }
    G.tick(dt);
  }
  keyIn.r = 0;
  return G.engines?.lit;
}
if (out)
  for (const [run, place] of [
    ['mach-loop', 42200],
    ['canyon', 1700],
  ]) {
    const { page, errors: more } = await open(chrome, 'new', { ...size, run });
    errors.push(...more);
    await page.addStyleTag({
      content: '* { visibility: hidden !important } canvas#view { visibility: visible !important }',
    });
    for (const [name, view, roll] of [
      ['chase', 'chase'],
      ['bank', 'chase', true],
      ['cockpit', 'cockpit'],
      ['flyby', 'flyby'],
    ])
      for (const [power, speed] of [
        ['easy', 1],
        ['half', 1.275],
        ['full', 1.65],
      ]) {
        const lit = await page.evaluate(pose, [view, place, speed, roll]);
        await page.screenshot({ path: `${out}/${run}-${name}-${power}.png` });
        console.log(`     ${run} ${name} ${power}${lit === undefined ? '' : ': ' + two(lit)}`);
      }
    await page.close();
  }
errors.forEach((e) => {
  wrong++;
  console.log('ERROR', e);
});
await chrome.close();
console.log(wrong ? `${wrong} problem(s)` : 'The engines follow power');
process.exit(wrong ? 1 : 0);
