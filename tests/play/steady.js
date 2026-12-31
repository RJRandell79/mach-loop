/* A steady hand on the Mach Loop: down the line through the next marker, or down the valley until it's close */
export function fly([speed, high, side, seconds, note]) {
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
