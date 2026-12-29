/* What each part of the picture costs on this device. Put into the test build by build.mjs, and never part of the game.
   It draws the same moment again and again, with one part changed each time, and waits for the graphics chip to finish.
   Parts are measured in turn, several rounds over, so that a phone warming up doesn't count against any one of them. */
(() => {
  const PLACES = [
      ['Machynlleth', 3980],
      ['The Bwlch', 1550],
      ['Cad East', 2070],
    ],
    SCALE = 1.28,
    fast = new URLSearchParams(location.search).has('quick'),
    DRAWS = fast ? 1 : 10,
    ROUNDS = fast ? 1 : 5;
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
      'Mach Loop cost test\n\nTakes about a minute. Turn off Low Power Mode, keep this page open and leave the phone alone until it finishes.';
    button.hidden = false;
  }

  async function measure() {
    const G = window.__game,
      { composer, renderer } = G,
      [scenePass, blur, bloom] = composer.passes,
      { scene } = scenePass,
      gl = renderer.getContext(),
      pixel = new Uint8Array(4),
      render = composer.render.bind(composer),
      dt = 1 / 60,
      w = innerWidth,
      h = innerHeight;
    const size = (s) => {
      renderer.setPixelRatio(s);
      renderer.setSize(w, h, false);
      composer.setPixelRatio(s);
      composer.setSize(w, h);
      G.emit('resize', h * s);
    };
    const smooth = (n) => {
      composer.renderTarget2.samples = n;
      composer.renderTarget2.dispose();
    };
    const results = {};
    let step = 0;
    for (const [name, metres] of PLACES) {
      composer.render = () => {};
      G.showTitle(false);
      G.setManual(false, true);
      G.startLine(G.world.gates.find((g) => g.name === name).s - metres - 1500);
      G.emit('cut');
      G.setCam('chase');
      for (let i = 0; i < 3000; i++) {
        G.tick(dt);
        const [left, next] = G.world.next();
        if (next.name === name && left <= metres) break;
      }
      composer.render = render;
      size(SCALE);
      G.tick(dt);
      const was = [blur.pv.clone(), blur.pp.clone()];
      G.tick(dt);

      const kind = { land: [], trees: [], rest: [] };
      scene.traverseVisible((o) => {
        if (!o.isMesh && !o.isPoints && !o.isSprite && !o.isLine) return;
        const key = String(o.material.customProgramCacheKey?.() ?? '').slice(0, 9);
        if (o.material.fragmentShader?.includes('uHills')) return;
        (/^land/.test(key) ? kind.land : /^(cone|leaf|bark)/.test(key) ? kind.trees : kind.rest).push(o);
      });
      const hide = (list) => [
          () => list.forEach((o) => (o.visible = false)),
          () => list.forEach((o) => (o.visible = true)),
        ],
        land = kind.land[0].material;
      const flat = Object.assign(land.clone(), {
        map: null,
        onBeforeCompile() {},
        customProgramCacheKey: () => 'flat land',
      });
      const parts = {
        Everything: [() => {}, () => {}],
        'Land detail': [
          () => kind.land.forEach((o) => (o.material = flat)),
          () => kind.land.forEach((o) => (o.material = land)),
        ],
        'All land': hide(kind.land),
        Trees: hide(kind.trees),
        'Jet and the rest': hide(kind.rest),
        Shadows: [() => (renderer.shadowMap.autoUpdate = false), () => (renderer.shadowMap.autoUpdate = true)],
        'Smooth edges': [() => smooth(0), () => smooth(4)],
        'Motion blur': [() => (blur.enabled = false), () => (blur.enabled = true)],
        Glow: [() => (bloom.enabled = false), () => (bloom.enabled = true)],
        '1.60× instead': [() => size(1.6), () => size(SCALE)],
        '1.02× instead': [() => size(1.024), () => size(SCALE)],
      };
      // The blur as it was before it learnt to skip places away from the jet
      if (blur.u.uNearJet) {
        const look = blur.render;
        parts['Blur, old way'] = [
          () => {
            blur.render = function (r, write, read) {
              const draw = this.q.render;
              this.q.render = (x) => {
                this.u.uNearJet.value.set(-1, -1, 2, 2);
                draw.call(this.q, x);
              };
              look.call(this, r, write, read);
              this.q.render = draw;
            };
          },
          () => delete blur.render,
        ];
      }
      const draw = (n) => {
        const t = performance.now();
        for (let i = 0; i < n; i++) {
          blur.pv.copy(was[0]);
          blur.pp.copy(was[1]);
          blur.reset = false;
          render();
        }
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        return (performance.now() - t) / n;
      };
      const times = Object.fromEntries(Object.keys(parts).map((k) => [k, []]));
      for (let round = 0; round < ROUNDS; round++)
        for (const k in parts) {
          parts[k][0]();
          draw(2); // new sizes and shaders settle first
          times[k].push(draw(DRAWS));
          parts[k][1]();
          draw(1);
          step++;
          text.textContent = `Measuring ${name}… ${Math.round((step / (PLACES.length * ROUNDS * Object.keys(parts).length)) * 100)}%`;
          await wait(30);
        }
      results[name] = Object.fromEntries(Object.entries(times).map(([k, v]) => [k, middle(v)]));
      results[name].spread = Math.max(...times.Everything) - Math.min(...times.Everything);
    }
    return results;
  }

  button.onclick = async () => {
    button.hidden = true;
    try {
      const r = await measure(),
        names = Object.keys(r),
        row = (label, f) => label.padEnd(17) + names.map((n) => f(r[n]).padStart(8)).join(''),
        lines = [
          `Mach Loop cost test, ${innerWidth} × ${innerHeight}, ${SCALE}×`,
          'Milliseconds a frame. 16.7 is 60 fps.',
          '',
          ' '.repeat(17) + ['Machyn.', 'Bwlch', 'Cad E.'].map((n) => n.padStart(8)).join(''),
          row('Everything', (p) => p.Everything.toFixed(1)),
          row('  varied by', (p) => p.spread.toFixed(1)),
          '',
          'Saved by leaving out:',
        ];
      for (const k in r[names[0]])
        if (!['Everything', 'spread'].includes(k) && !/instead|old way/.test(k))
          lines.push(row(k, (p) => (p.Everything - p[k]).toFixed(1)));
      lines.push('', 'Extra cost of:');
      for (const k in r[names[0]])
        if (/instead|old way/.test(k)) lines.push(row(k, (p) => (p[k] - p.Everything).toFixed(1)));
      text.textContent = lines.join('\n');
      window.__cost = r;
    } catch (e) {
      text.textContent = 'The test stopped: ' + e.message;
    }
  };
  ready();
})();
