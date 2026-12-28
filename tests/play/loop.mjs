/* The Mach Loop run: the autopilot must get round safely, and simulated pilots must be able to finish, score and crash */
import { browser, buildForTest, open } from './pages.mjs';

function auto([speed, seconds]) {
  const G = window.__game,
    { S, P, world } = G,
    dt = 1 / 60;
  G.composer.render = () => {};
  world.place = () => {};
  G.showTitle(false);
  G.setManual(false, true);
  world.reset();
  G.setSpeed(speed);
  G.startLine();
  G.emit('cut');
  let low = 1e9,
    where = null,
    high = 0,
    g = 0,
    off = 0,
    sum = 0;
  const n = seconds * 60,
    p = P.clone();
  let laps = 0,
    last = 0;
  for (let i = 0; i < n; i++) {
    G.tick(dt);
    const c = P.y - world.groundAt(P.x, P.z);
    if (c < low) {
      low = c;
      where = [Math.round(P.x), Math.round(P.z)];
    }
    high = Math.max(high, c);
    g = Math.max(g, S.g);
    sum += S.speed;
    const s = world.route.nearest(P.x, P.z);
    world.route.at(s, p);
    off = Math.max(off, Math.hypot(p.x - P.x, p.z - P.z));
    if (s < last - 20000) laps++;
    last = s;
  }
  return {
    speed,
    laps,
    low: Math.round(low),
    where,
    high: Math.round(high),
    g: +g.toFixed(1),
    off: Math.round(off),
    average: +(sum / n).toFixed(2),
    crashed: S.crashed,
  };
}
function pilot([who, speed, seed]) {
  const G = window.__game,
    { S, P, keyIn, run, world } = G,
    dt = 1 / 60;
  G.composer.render = () => {};
  world.place = () => {};
  let q = seed;
  const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647;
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
  const a = P.clone();
  let s = world.route.start,
    sway = 0,
    next = 0,
    n = 0,
    end = 'time',
    card = null;
  const off = [];
  G.last = null;
  while (n++ < 60 * 500) {
    const v = 215 * S.speed;
    let k = {};
    if (who !== 'none') {
      // Aim down the line through the next square, as you would by eye. Until it's close, follow the valley
      const m = world.next()[1],
        base = world.groundAt(m.x, m.z),
        d = Math.hypot(m.x - P.x, m.z - P.z),
        reach = 240 + v * 1.15,
        wide = { ace: 34, skilled: 34, casual: 95 }[who],
        high = { ace: 42, skilled: 66, casual: 100 }[who];
      s = world.route.nearest(P.x, P.z);
      if ((next -= dt) < 0) {
        sway = (rnd() - 0.5) * 2 * wide;
        next = 2 + rnd() * 3;
      }
      if (d < reach * 1.7)
        a.set(m.x - Math.sin(m.h) * Math.max(-300, d - reach), 0, m.z - Math.cos(m.h) * Math.max(-300, d - reach));
      else world.route.at(s + reach, a);
      a.x += Math.cos(m.h) * sway;
      a.z -= Math.sin(m.h) * sway;
      const h = Math.atan2(a.x - P.x, a.z - P.z) - S.h,
        e = Math.atan2(Math.sin(h), Math.cos(h)),
        far = Math.max(200, Math.hypot(a.x - P.x, a.z - P.z));
      let climb = d < v * 5 ? (base + high - P.y) / Math.max(150, d) : -0.2;
      for (const t of [0.3, 0.7, 1.2, 1.9, 2.8])
        climb = Math.max(
          climb,
          (world.groundAt(P.x + Math.sin(S.h) * v * t, P.z + Math.cos(S.h) * v * t) + (who === 'ace' ? 24 : 42) - P.y) /
            (v * t),
        );
      const ease = S.strain > 0.55 ? 0.55 : 1,
        roll = (-Math.atan((2 * Math.sin(e) * 1000) / far) / 1.2) * ease,
        pull = Math.atan(climb * 1.25) / 0.7,
        push = (t) => Math.sign(t) * Math.pow(Math.min(1, Math.abs(t)), 1);
      if (who !== 'casual') G.setSpeed(S.strain > 0.4 ? Math.max(0.8, speed - 0.6) : speed);
      k = {
        l: Math.max(0, -push(roll)),
        r: Math.max(0, push(roll)),
        d: Math.max(0, push(pull)),
        u: Math.max(0, -push(pull)),
      };
    }
    Object.assign(keyIn, { l: 0, r: 0, u: 0, d: 0 }, k);
    const was = run.on;
    G.tick(dt);
    if (S.crashed) {
      end = 'crashed';
      break;
    }
    if (was && !run.on) {
      end = 'finished';
      break;
    }
  }
  Object.assign(keyIn, { l: 0, r: 0, u: 0, d: 0 });
  const out = {
    who,
    speed,
    end,
    score: Math.round(run.score),
    time: +run.t.toFixed(1),
    markers: run.under,
    outs: run.outs,
    sweeps: run.sweeps,
    cat: Object.fromEntries(Object.entries(run.cat).map(([a, b]) => [a, Math.round(b)])),
    at: Math.round(world.route.nearest(P.x, P.z) / 100) / 10,
  };
  S.crashed = false;
  return out;
}
if (!process.env.NO_BUILD) buildForTest();
const chrome = await browser(),
  { page, errors } = await open(chrome, 'new', { run: 'mach-loop' });
let wrong = 0;
const check = (ok, what) => {
  if (!ok) {
    wrong++;
    console.log('  WRONG: ' + what);
  }
};
for (const [v, t] of [
  [0.4, 700],
  [1, 520],
  [1.5, 380],
  [2, 300],
]) {
  const r = await page.evaluate(auto, [v, t]);
  console.log(JSON.stringify(r));
  check(r.low > 18 && !r.crashed && r.laps >= 1 && r.off < 900, `autopilot at ${v}x`);
}
for (const p of [
  ['none', 1, 3],
  ...[1, 1.5, 2].flatMap((v) =>
    [3, 4, 5].flatMap((s) => [
      ['casual', v, s],
      ['skilled', v, s],
      ['ace', v, s],
    ]),
  ),
]) {
  const r = await page.evaluate(pilot, p);
  console.log(JSON.stringify(r));
  if (p[0] === 'skilled')
    check(r.end === 'finished' && r.markers >= 20, 'a careful pilot should manage nearly every square');
  if (p[0] === 'none') check(r.end === 'crashed', 'letting go should not get you round');
}
errors.forEach((e) => {
  wrong++;
  console.log('ERROR', e);
});
await chrome.close();
console.log(wrong ? `${wrong} problem(s)` : 'The loop flies');
process.exit(wrong ? 1 : 0);
