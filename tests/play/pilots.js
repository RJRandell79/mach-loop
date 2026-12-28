/* Simulated pilots. This function runs inside the page, against either version of the game. */
export function fly([who, seed, speed, laps]) {
  const G = window.__game,
    { S, P, keyIn, run, world } = G,
    dt = 1 / 60;
  let s = 11;
  Math.random = () => (s = (s * 48271) % 2147483647) / 2147483647;
  let q = seed;
  const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647;
  G.composer.render = () => {};
  G.showTitle(false);
  G.setManual(false, true);
  world.reset?.();
  G.startLine();
  G.resetRun();
  run.ready = true;
  G.setSpeed(speed);
  S.speed = speed;
  S.t = 0;
  S.want = speed;
  G.setCam('chase');
  G.tick(dt);
  G.setManual(true);
  let side = 1,
    next = 0,
    n = 0;
  const track = [];
  while (n++ < 60 * 400) {
    const X = world.guide.across(P);
    let k = {};
    if (who === 'dive') k = { u: 1 };
    else if (who === 'weave') k = { u: 1, [((n / 60) | 0) % 2 ? 'l' : 'r']: 1 };
    else if (who !== 'none') {
      const good = who === 'skilled',
        B = world.gates.reduce((a, b) => (world.gap(a) < world.gap(b) ? a : b)),
        r = B.room;
      if ((next -= dt) < 0) {
        side = -side;
        next = good ? 2.2 + rnd() * 1.6 : 4 + rnd() * 4;
      }
      let x = side * (good ? 60 : 27),
        y = good ? 9 : 16 + 10 * Math.sin((n / 60) * 0.5);
      if (world.gap(B) < 215 * S.speed * 1.5) {
        x = good ? (r.lo + r.hi) / 2 + side * (r.hi - r.lo) * 0.2 : 0;
        y = good ? r.top(0) - 9 : Math.min(y + 6, r.top(0) - 12);
      }
      if (S.z < -500 && !run.lap) {
        x = side * 40;
        y = good ? 9 : 18;
      }
      k = { l: +(x - X > 6), r: +(x - X < -6), u: +(P.y > y + 2), d: +(P.y < y - 2) };
      if (good && S.strain > 0.55) k.l = k.r = 0;
      if (good) G.setSpeed(S.strain > 0.45 ? Math.max(0.8, speed - 0.5) : speed);
    }
    Object.assign(keyIn, { l: 0, r: 0, u: 0, d: 0 }, k);
    const was = run.on;
    G.tick(dt);
    if (n % 120 === 0)
      track.push([P.x, P.y, P.z, G.cam.pos.x, G.cam.pos.y, G.cam.pos.z, S.g, S.shake].map((v) => +v.toFixed(6)));
    if ((was && !run.on) || run.lap >= laps) break;
  }
  Object.assign(keyIn, { l: 0, r: 0, u: 0, d: 0 });
  return {
    score: run.score,
    time: run.t,
    under: run.under,
    outs: run.outs,
    sweeps: run.sweeps,
    cat: { ...run.cat },
    verdict: document.getElementById('verdict').textContent,
    rows: document.getElementById('rows').textContent,
    track,
  };
}
