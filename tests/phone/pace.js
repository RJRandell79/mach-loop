/* Finds what makes frames late on this device. Put into the test build by build.mjs, and never part of the game.
   It flies the same stretch at normal speed, over and over, with one thing changed each time, and counts the frames that
   never came. build.mjs makes three pages of it: one by the river, about the phone, one through the forest at
   Esgairgeiliog, the heaviest part of the loop, about the trees, and one that draws both that forest and the viaduct at
   Machynlleth sharper and sharper until the phone can't keep up. The game never asks for more than 60 frames a second, so
   without that there's no telling how much a phone has to spare. The cost test draws flat out, which keeps the chip at full speed; in the game it can slow down between frames. */
(() => {
  const FOREST = window.PACE === 'forest',
    SPARE = window.PACE === 'spare',
    PLACE = FOREST ? 'Esgairgeiliog' : 'Machynlleth',
    BEFORE = FOREST || SPARE ? 1500 : 5600,
    SPEED = FOREST || SPARE ? 1.4 : 1,
    SCALE = FOREST || SPARE ? 1.28 : 1.6,
    TITLE = SPARE ? 'Mach Loop spare test' : FOREST ? 'Mach Loop forest test' : 'Mach Loop pace test',
    quick = new URLSearchParams(location.search).has('quick'),
    SETTLE = quick ? 0.2 : 1.5,
    SECONDS = quick ? 5 : SPARE ? 6 : 8,
    ROUNDS = quick ? 1 : 3,
    /** The spare test lets the phone cool between goes, or the sharp ones would slow down whatever comes after them. */
    REST = quick ? 0.2 : 10,
    GOES = quick ? 1 : 2,
    /** The same targets as a whole run. */
    keepsUp = (goes) => goes.some((v) => v.fps >= 57 && v.slow <= 23);
  const box = document.createElement('div');
  box.innerHTML = `<pre></pre><button type="button">Start</button>`;
  box.style.cssText =
    'position:fixed;inset:0;z-index:99;padding:calc(env(safe-area-inset-top) + 16px) 16px 16px;background:#17121a;color:#fff3e2;overflow:auto';
  const text = box.querySelector('pre'),
    button = box.querySelector('button');
  text.style.cssText = 'margin:0 0 16px;font:500 12px/1.5 ui-monospace,Menlo,monospace;white-space:pre-wrap';
  button.style.cssText =
    'padding:14px 22px;border:0;border-radius:12px;background:#ffb469;color:#2a1a26;font:600 16px system-ui';
  document.body.append(box);
  text.textContent = 'Loading…';
  button.hidden = true;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)),
    middle = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];

  async function ready() {
    while (!window.__game || !document.getElementById('cover').classList.contains('off')) await wait(200);
    if (window.__game.mission.id !== 'mach-loop') await window.__game.openRun('mach-loop');
    text.textContent =
      TITLE +
      `\n\nTakes ${SPARE ? 'up to seven' : 'about four'} minutes and flies by itself. Let the phone cool for 15 minutes first. Turn off Low Power Mode, unplug the phone, then leave it alone until the table appears.`;
    button.hidden = false;
  }

  async function measure() {
    const G = window.__game,
      { composer, renderer } = G,
      [, blur, bloom] = composer.passes,
      gl = renderer.getContext(),
      pixel = new Uint8Array(4),
      render = composer.render.bind(composer),
      none = () => {},
      hud = [...document.body.children].filter(
        (e) => e !== box && !e.contains(renderer.domElement) && e.tagName !== 'SCRIPT',
      );
    const size = (s) => {
      renderer.setPixelRatio(s);
      renderer.setSize(innerWidth, innerHeight, false);
      composer.setPixelRatio(s);
      composer.setSize(innerWidth, innerHeight);
      G.emit('resize', innerHeight * s);
    };
    const chip = [],
      timed = () => {
        const t = performance.now();
        render();
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        chip.push(performance.now() - t);
      };
    let still = false;
    // Each has a way to set it up and a way to put it back
    const smooth = (n) => {
        composer.renderTarget2.samples = n;
        composer.renderTarget2.dispose();
      },
      show = (keys, on) =>
        composer.passes[0].scene.traverse((o) => {
          const m = o.material;
          if (m?.customProgramCacheKey && keys.some((k) => m.customProgramCacheKey().startsWith(k))) m.visible = on;
        }),
      without = (...keys) => [() => show(keys, false), () => show(keys, true)];
    const river = {
      '1.60×': [none, none],
      '1.28×': [() => size(1.28), () => size(1.6)],
      '1.02×': [() => size(1.024), () => size(1.6)],
      'Clear panels': [() => document.body.classList.add('no-frost'), () => document.body.classList.remove('no-frost')],
      'No panels': [
        () => hud.forEach((e) => (e.style.visibility = 'hidden')),
        () => hud.forEach((e) => (e.style.visibility = '')),
      ],
      'No blur or glow': [() => (blur.enabled = bloom.enabled = false), () => (blur.enabled = bloom.enabled = true)],
      'One frozen moment': [() => (still = true), () => (still = false)],
      'Nothing drawn': [() => (composer.render = none), () => (composer.render = render)],
      'Waiting, 1.60×': [() => (composer.render = timed), () => (composer.render = render)],
      'Waiting, 1.28×': [() => (size(1.28), (composer.render = timed)), () => (size(1.6), (composer.render = render))],
    };
    const forest = {
      'As played, 1.28×': [none, none],
      '1.02×': [() => size(1.024), () => size(SCALE)],
      'No leafy trees': without('leaf-far'),
      'No trees, hedges': without('leaf-far', 'leaf-hedge', 'cone'),
      'No shadows': [() => (renderer.shadowMap.autoUpdate = false), () => (renderer.shadowMap.autoUpdate = true)],
      'No smooth edges': [() => smooth(0), () => smooth(4)],
      'No blur': [() => (blur.enabled = false), () => (blur.enabled = true)],
      'No glow': [() => (bloom.enabled = false), () => (bloom.enabled = true)],
      'Waiting, 1.28×': [() => (composer.render = timed), () => (composer.render = render)],
    };
    // The same few seconds in two places, first timing the chip at the size the game uses, then sharper and sharper
    const SIZES = [1.28, 1.6, 1.9, 2.2, 2.6].filter((s) => s <= devicePixelRatio),
      spare = Object.fromEntries(
        [
          ['Viaduct', 'Machynlleth'],
          ['Forest', 'Esgairgeiliog'],
        ].flatMap(([name, place]) => [
          [`Waiting, ${name}`, [() => (composer.render = timed), () => (composer.render = render), place]],
          ...SIZES.map((s) => [`${name} ${s.toFixed(2)}×`, [() => size(s), () => size(SCALE), place]]),
        ]),
      );
    const parts = SPARE ? spare : FOREST ? forest : river;
    const begin = (place = PLACE) => {
      G.showTitle(false);
      G.setManual(false, true);
      G.setSpeed(SPEED);
      G.startLine(G.world.gates.find((g) => g.name === place).s - BEFORE);
      G.emit('cut');
      G.setCam('chase');
      G.tick(1 / 60);
    };
    /** Fly for a while and return the milliseconds between frames. */
    const fly = (name) =>
      new Promise((done, fail) => {
        const gaps = [],
          hold = performance.now() + SETTLE * 1000;
        let last = 0;
        const frame = (now) => {
          try {
            const gap = last ? now - last : 16.7;
            last = now;
            if (now > hold + SECONDS * 1000) return done(gaps);
            if (now > hold) gaps.push(gap);
            else chip.length = 0;
            if (still && now > hold - SETTLE * 500) composer.render();
            else G.tick(Math.min(gap / 1000, 0.25));
            requestAnimationFrame(frame);
          } catch (e) {
            fail(e);
          }
        };
        note.textContent = name;
        requestAnimationFrame(frame);
      });
    // The game has to be on show, or the panels and the page around it would cost nothing
    box.style.display = 'none';
    const note = document.createElement('div');
    note.style.cssText =
      'position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom) + 6px);transform:translateX(-50%);z-index:99;font:600 12px system-ui;color:#fff;background:#17121a;padding:4px 10px;border-radius:8px;white-space:nowrap';
    document.body.append(note);
    const names = Object.keys(parts),
      out = Object.fromEntries(names.map((n) => [n, []]));
    const go = async (name, label) => {
      parts[name][0]();
      begin(parts[name][2]);
      const gaps = await fly(`${label}: ${name}`);
      parts[name][1]();
      const total = gaps.reduce((a, b) => a + b, 0),
        sorted = [...gaps].sort((a, b) => a - b);
      out[name].push({
        fps: (gaps.length / total) * 1000,
        slow: sorted[Math.floor(gaps.length * 0.95)],
        long: gaps.filter((g) => g > 25).length / gaps.length,
        chip: chip.length ? middle(chip) : 0,
      });
      chip.length = 0;
    };
    size(SCALE);
    try {
      let beaten = '';
      for (const name of SPARE ? names : []) {
        const place = parts[name][2];
        if (beaten === place) continue;
        for (let n = 0; n < GOES; n++) {
          note.textContent = 'Resting';
          await wait(REST * 1000);
          await go(name, 'Go ' + (n + 1));
        }
        // Once it falls behind there's nothing to learn from anything sharper
        if (!name.startsWith('Waiting') && !keepsUp(out[name])) beaten = place;
      }
      for (let round = 0; !SPARE && round < ROUNDS; round++)
        for (let i = 0; i < names.length; i++) {
          // A different order each round, so that nothing always follows the same thing. 7 goes round 9 or 10 names without repeating
          const name = names[(i * 7 + round * 4) % names.length];
          await go(name, `${round * names.length + i + 1} of ${ROUNDS * names.length}`);
        }
    } finally {
      note.remove();
      box.style.display = '';
    }
    return out;
  }

  button.onclick = async () => {
    button.hidden = true;
    try {
      const out = await measure(),
        all = Object.entries(out).filter(([, r]) => r.length),
        lines = [
          `${TITLE}, ${innerWidth} × ${innerHeight}`,
          `${SECONDS} seconds each, ${SPARE ? GOES + ' times. The slower go' : ROUNDS + ' times. Middle result'}.`,
          '',
          ' '.repeat(18) + '   fps  slow5%  >25ms',
        ];
      for (const [name, r] of all) {
        if (name.startsWith('Waiting')) continue;
        const values = (k) => r.map((v) => v[k]),
          mid = (k) => (!SPARE ? middle(values(k)) : k === 'fps' ? Math.min(...values(k)) : Math.max(...values(k)));
        lines.push(
          name.padEnd(18) +
            mid('fps').toFixed(1).padStart(6) +
            mid('slow').toFixed(1).padStart(8) +
            `${(mid('long') * 100).toFixed(1)}%`.padStart(7),
        );
      }
      if (SPARE) {
        lines.push('', 'Sharpest that keeps up (the game uses 1.28×):');
        for (const place of ['Viaduct', 'Forest']) {
          let best = 0;
          for (const [name, r] of all) {
            if (name.startsWith(place) && keepsUp(r)) best = parseFloat(name.slice(place.length));
          }
          lines.push(
            place.padEnd(18) +
              (best
                ? `${best.toFixed(2)}×, ${((best / SCALE) ** 2).toFixed(1)} times the pixels`
                : 'not even 1.28×. Is it still warm?'),
          );
        }
      }
      lines.push('', `fps in each ${SPARE ? 'go' : 'round'}, to show heat:`);
      for (const [name, r] of all) lines.push(name.padEnd(18) + r.map((v) => v.fps.toFixed(1).padStart(6)).join(''));
      lines.push('', `Milliseconds to finish drawing, in each ${SPARE ? 'go' : 'round'},`, 'at the pace of the game:');
      for (const [name, r] of all)
        if (name.startsWith('Waiting'))
          lines.push(name.slice(9).padEnd(18) + r.map((v) => v.chip.toFixed(1).padStart(6)).join(''));
      text.textContent = lines.join('\n');
      window.__pace = out;
    } catch (e) {
      text.textContent = 'The test stopped: ' + e.message;
    }
  };
  ready();
})();
