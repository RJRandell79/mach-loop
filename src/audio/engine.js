import { shot } from '../cameras/state.js';
import { TOUCH } from '../core/device.js';
import { clamp, damp, lerp, rng, smoothstep, wobble } from '../core/math.js';
import { world } from '../core/mission.ts';
import { _a, _b } from '../core/scratch.js';
import { camera } from '../core/stage.js';
import { BASE, pose, state } from '../core/state.js';
/* ───────────────────────── Sound ───────────────────────────────────────
   Everything is synthesised: filtered noise for the engines, wind and water, oscillators for the turbines,
   and a generated echo for the canyon. Browsers only allow sound after a tap or key press.             */
const F0 = (ctx) => {
  const b = ctx.createBiquadFilter();
  b.type = 'peaking';
  b.frequency.value = 1350;
  b.Q.value = 0.55;
  b.gain.value = 0;
  return b;
};
export function makeSound(ctx) {
  const sr = ctx.sampleRate,
    R = rng(1234),
    out = ctx.createGain(),
    comp = ctx.createDynamicsCompressor(),
    G = (v = 0) => {
      const g = ctx.createGain();
      g.gain.value = v;
      return g;
    };
  comp.threshold.value = -16;
  comp.knee.value = 14;
  comp.ratio.value = 5;
  comp.attack.value = 0.004;
  comp.release.value = 0.22;
  const trim = G(0.68),
    bass = TOUCH ? 0.45 : 1,
    floor = ctx.createBiquadFilter();
  floor.type = 'highpass';
  floor.frequency.value = TOUCH ? 70 : 30; // phone speakers cannot play deep bass, so spend the loudness higher up
  out.gain.value = 0;
  const scoop = F0(ctx);
  out.connect(floor).connect(scoop).connect(comp).connect(trim).connect(ctx.destination);
  const F = (type, f, q = 0.7) => {
    const b = ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    return b;
  };
  // Seamless stereo noise loops, normalised to the same loudness
  const loop = (sec, fill) => {
    const n = (sr * sec) | 0,
      x = (sr * 0.4) | 0,
      b = ctx.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) {
      const a = new Float32Array(n + x),
        d = b.getChannelData(c);
      fill(a);
      for (let i = 0; i < n; i++) {
        const k = i < x ? i / x : 1;
        d[i] = a[i] * Math.sqrt(k) + (i < x ? a[n + i] * Math.sqrt(1 - k) : 0);
      }
      let s = 0;
      for (let i = 0; i < n; i++) s += d[i] * d[i];
      s = 0.2 / Math.sqrt(s / n);
      for (let i = 0; i < n; i++) d[i] *= s;
    }
    return b;
  };
  const pink = loop(7, (a) => {
    let p = 0,
      q = 0,
      r = 0;
    for (let i = 0; i < a.length; i++) {
      const w = R() * 2 - 1;
      p = 0.997 * p + w * 0.03;
      q = 0.965 * q + w * 0.09;
      r = 0.75 * r + w * 0.25;
      a[i] = p * 1.6 + q + r * 0.55;
    }
  });
  const brown = loop(9, (a) => {
    let p = 0,
      q = 0;
    for (let i = 0; i < a.length; i++) {
      p = 0.992 * p + (R() * 2 - 1) * 0.05;
      q += (p - q) * 0.12;
      a[i] = q;
    }
  });
  // Afterburner crackle: irregular steep-fronted pulses
  const crack = loop(6, (a) => {
    for (let i = 0; i < a.length;) {
      i += (8 + Math.pow(R(), 2.2) * sr * 0.011) | 0;
      const h = (R() < 0.72 ? 1 : -1) * (0.25 + Math.pow(R(), 3) * 1.9),
        l = sr * (0.0004 + R() * 0.0022);
      for (let k = 0; k < l * 5 && i + k < a.length; k++) a[i + k] += h * Math.exp(-k / l);
    }
  });
  const play = (b, rate = 1, at = 0) => {
    const s = ctx.createBufferSource();
    s.buffer = b;
    s.loop = true;
    s.playbackRate.value = rate;
    s.start(0, at);
    return s;
  };
  // Canyon echo: a few distinct slaps off the walls, then a darkening tail
  const verb = ctx.createConvolver();
  {
    const n = (sr * 2.4) | 0,
      b = ctx.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      let l = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr,
          k = 0.75 * Math.exp(-t * 1.4) + 0.06;
        l += (R() * 2 - 1 - l) * k;
        d[i] = l * Math.exp(-t * 2.6) * (t < 0.012 ? 0 : 1) * 0.8;
      }
      for (const [t, g] of [
        [0.071, 0.9],
        [0.113, 0.7],
        [0.19, 0.6],
        [0.31, 0.42],
        [0.47, 0.28],
      ]) {
        const o = ((t + (c ? 0.009 : 0)) * sr) | 0;
        for (let k = 0; k < sr * 0.012; k++) d[o + k] += (R() * 2 - 1) * g * Math.exp(-k / (sr * 0.004));
      }
    }
    verb.buffer = b;
  }
  const wet = G(0.2);
  verb.connect(wet).connect(out);
  // Engine
  const talk = G(1.1);
  talk.connect(ctx.destination);
  const eng = G(0),
    engLP = F('lowpass', 14000, 0.4),
    pan = ctx.createStereoPanner ? ctx.createStereoPanner() : G(1);
  eng.connect(engLP).connect(pan);
  pan.connect(out);
  pan.connect(verb);
  const chain = (src, filters, g, to) => {
    let n = src;
    for (const f of filters) n = n.connect(f);
    n.connect(g).connect(to);
    return g;
  };
  const rumF = F('lowpass', 130, 0.9),
    rum = chain(play(brown, 1.0), [rumF], G(), eng),
    sub = chain(play(brown, 0.5, 3), [F('lowpass', 62, 1.2)], G(), eng);
  const roarF = F('bandpass', 420, 0.55),
    roar = chain(play(pink, 0.9), [roarF], G(), eng),
    jetF = F('bandpass', 1500, 0.5),
    jetH = chain(play(pink, 1, 3.1), [jetF], G(), eng);
  const crF = F('bandpass', 1100, 0.45),
    cr = chain(play(crack), [F('highpass', 160), crF], G(), eng);
  const osc = (type, f) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.start();
    return o;
  };
  const w1 = osc('triangle', 2900),
    w2 = osc('triangle', 2918),
    w3 = osc('sine', 5800),
    w4 = osc('sawtooth', 1500),
    whine = G(),
    wmix = G(0.5),
    fanF = F('bandpass', 1500, 2.2);
  w1.connect(wmix);
  w2.connect(wmix);
  const to = (n, g) => {
    const a = G(g);
    n.connect(a);
    a.connect(wmix);
  };
  to(w3, 0.3);
  w4.connect(fanF);
  to(fanF, 0.42);
  // The howl: air screaming through the fans, as narrow bands of noise that follow the turbine speed
  const howA = F('bandpass', 1500, 11),
    howB = F('bandpass', 2900, 15),
    howl = G();
  chain(play(pink, 1.1, 0.8), [howA], G(2.6), howl);
  chain(play(pink, 1.13, 4.1), [howB], G(4.2), howl);
  howl.connect(eng);
  let spool = -1;
  wmix.connect(whine).connect(eng);
  {
    const lfo = play(pink, 0.02),
      d = G(160);
    lfo.connect(d);
    d.connect(w1.frequency);
    d.connect(w2.frequency);
    const d4 = G(70);
    lfo.connect(d4);
    d4.connect(w4.frequency);
  } // slight wander so the turbines sound alive
  // Air, water, bridges, cabin
  const air = G(1),
    airLP = F('lowpass', 15000, 0.4);
  air.connect(airLP).connect(out);
  const windF = F('bandpass', 800, 0.6),
    wind = chain(play(pink, 1.05, 1.7), [windF], G(), air),
    buffF = F('lowpass', 170, 1.1),
    buff = chain(play(brown, 1.4, 5), [buffF], G(), air);
  const water = chain(play(pink, 1.2, 4.4), [F('highpass', 2300, 0.6), F('lowpass', 9000)], G(), air);
  const whF = F('bandpass', 800, 0.8),
    wh = chain(play(pink, 0.95, 2.2), [whF], G(), air),
    whLow = chain(play(brown, 1.2, 1), [F('lowpass', 210, 1)], G(), air),
    whS = G(0.5);
  whF.connect(whS);
  const whWet = G(0);
  whS.connect(whWet).connect(verb);
  const cab = chain(play(pink, 0.8, 6), [F('bandpass', 520, 0.7)], G(), out),
    h1 = osc('sine', 399),
    h2 = osc('sine', 118),
    hum = G(0),
    hm = G(0.5);
  h1.connect(G(0.22)).connect(hm);
  h2.connect(hm);
  hm.connect(hum).connect(out);

  const set = (p, v, t, k = 0.06) => p.setTargetAtTime(v, t, k);
  const boom = (t, g = 1) => {
    for (const [o, a] of [
      [0, 1],
      [0.11, 0.8],
    ]) {
      const s = ctx.createBufferSource(),
        f = F('lowpass', 1500, 0.5),
        e = G(0);
      s.buffer = brown;
      s.playbackRate.value = 1.5;
      f.frequency.setValueAtTime(2600, t + o);
      f.frequency.exponentialRampToValueAtTime(90, t + o + 0.5);
      e.gain.setValueAtTime(0, t + o);
      e.gain.linearRampToValueAtTime(3.6 * g * a, t + o + 0.004);
      e.gain.exponentialRampToValueAtTime(0.001, t + o + 1.1);
      s.connect(f).connect(e);
      e.connect(out);
      e.connect(verb);
      s.start(t + o, o * 7 + 1, 1.3);
    }
  };
  const hiss = chain(play(pink, 1.3, 3.7), [F('bandpass', 1900, 0.9)], G(), out);
  let lastKind = '',
    lastD = 0,
    lastN = -1,
    inCone = true,
    dop = 1;
  return {
    ctx,
    out,
    boom,
    radio(t, on) {
      hiss.gain.cancelScheduledValues(t);
      hiss.gain.setValueAtTime(on ? 0.9 : 0.7, t);
      hiss.gain.setTargetAtTime(on ? 0.1 : 0, t + (on ? 0.05 : 0.07), 0.025);
    },
    speak(v, cuts, rate) {
      let t = ctx.currentTime + 0.12;
      const t0 = t,
        on = [];
      for (const [a, d] of cuts) {
        const s = ctx.createBufferSource();
        s.buffer = v.b;
        s.playbackRate.value = rate;
        s.connect(talk);
        s.start(t, v.at + a, d + 0.02);
        on.push(s);
        t += (d + 0.055) / rate;
      }
      return {
        len: t - t0,
        end: t,
        stop() {
          for (const s of on)
            try {
              s.stop();
            } catch (e) {}
        },
      };
    },
    // Hitting the ground: a deep thump, then debris and an echo off the hills
    impact() {
      const t = ctx.currentTime;
      for (const [at, loud, low, long] of [
        [0, 0.9, 420, 1.5],
        [0.42, 0.2, 260, 1.8],
      ]) {
        const s = ctx.createBufferSource(),
          f = ctx.createBiquadFilter(),
          g = ctx.createGain(),
          b = ctx.createBuffer(1, ctx.sampleRate * long, ctx.sampleRate),
          d = b.getChannelData(0),
          r = rng(9 + at * 10);
        for (let i = 0, v = 0; i < d.length; i++) d[i] = v = v * 0.86 + (r() * 2 - 1) * 0.5;
        s.buffer = b;
        f.type = 'lowpass';
        f.frequency.setValueAtTime(low * 5, t + at);
        f.frequency.exponentialRampToValueAtTime(low * 0.3, t + at + long);
        g.gain.setValueAtTime(0, t + at);
        g.gain.linearRampToValueAtTime(loud, t + at + 0.012);
        g.gain.exponentialRampToValueAtTime(0.001, t + at + long);
        s.connect(f).connect(g).connect(talk);
        s.start(t + at);
      }
    },
    level(v, t, k = 0.12) {
      set(out.gain, v, t, k);
    },
    scoop(on, t) {
      set(scoop.gain, on ? -15 : 0, t, 0.09);
    },
    step(t, dt) {
      const v = BASE * state.speed,
        thr = clamp((state.speed - 0.4) / 1.6, 0, 1),
        push = clamp(state.want - state.speed, -0.6, 1),
        ab = smoothstep(state.speed + push * 1.2, 0.92, 1.35),
        M = v / 340,
        fly = state.mode === 'flyby',
        pit = state.mode === 'cockpit',
        still = fly && (shot.kind === 'bank' || shot.kind === 'bridge');
      // Where the listener is, relative to the jet
      _a.copy(pose.pos).sub(camera.position);
      const d = _a.length(),
        side = _a.dot(_b.set(1, 0, 0).applyQuaternion(camera.quaternion)) / Math.max(d, 1),
        along = -_a.dot(pose.fwd),
        behind = clamp(0.5 - (along / Math.max(d, 1)) * 0.5, 0, 1);
      let g = 1e9;
      for (const B of world.gates) {
        const e = world.past(state.z, B);
        if (Math.abs(e) < Math.abs(g)) g = e;
      }
      const w = 24 + 0.07 * v,
        k = Math.exp(-(g * g) / (w * w)),
        hear = still ? (shot.kind === 'bridge' ? 0.5 : 0.0) : 1,
        bridgeK = still ? 0 : k;
      let quiet = 1;
      const cut = lastN !== shot.n || lastKind !== state.mode;
      if (still) {
        const perp = Math.sqrt(Math.max(0, d * d - along * along)),
          cone = M <= 1 || along < -perp * Math.sqrt(M * M - 1);
        if (cut) {
          inCone = cone;
          lastD = d;
        }
        const vr = dt > 0 ? clamp((d - lastD) / dt, -v, v) : 0,
          want = M > 1 && !cone ? 1.6 : clamp(343 / Math.max(150, 343 + vr), 0.45, 2.1);
        dop = cut ? want : damp(dop, want, 14, dt);
        if (M > 1) {
          if (!cone) quiet = 0.0;
          else if (!inCone) boom(t, clamp(60 / d, 0.35, 1));
        }
        inCone = cone;
      } else dop = damp(dop, 1, 8, dt || 0.02);
      lastD = d;
      lastN = shot.n;
      lastKind = state.mode;
      const near = fly ? (quiet / (1 + Math.pow(d / 42, 1.15))) * 1.35 : pit ? 0.5 : 1,
        gust = 1 + 0.16 * wobble(state.t * 1.4, 3),
        pull = Math.abs(state.roll);
      const low = 1 - smoothstep(pose.pos.y, 9, 30),
        wall = clamp(state.shake, 0, 1.3);
      set(eng.gain, near * (1 + push * 0.22) * (1 - 0.62 * bridgeK), t, still ? 0.03 : 0.07);
      const dull = fly ? 1 : 1 - 0.86 * smoothstep(state.strain, 0.35, 1);
      set(engLP.frequency, dull * (pit ? 2300 + 1100 * thr : fly ? 1200 + 13500 * Math.exp(-d / 170) : 12500), t);
      if (pan.pan) set(pan.pan, fly ? clamp(side * 0.85, -0.8, 0.8) : 0, t);
      set(sub.gain, bass * (0.1 + 0.1 * thr + 0.14 * ab), t);
      set(rum.gain, bass * (0.2 + 0.14 * thr + 0.14 * ab), t);
      set(rumF.frequency, (105 + 75 * thr + 35 * ab) * dop, t);
      set(roar.gain, (0.62 + 0.42 * thr + 0.4 * ab) * lerp(0.7, 1.15, behind) * gust, t);
      set(roarF.frequency, (880 + 560 * thr + 160 * ab) * dop, t);
      set(jetH.gain, (0.95 + 0.7 * thr + 0.3 * ab) * lerp(1.15, 0.95, behind) * (pit ? 0.6 : 1), t);
      set(jetF.frequency, clamp((2900 + 1900 * thr) * dop, 200, 11000), t);
      set(cr.gain, ab * (0.55 + 0.45 * thr) * lerp(0.4, 1.1, behind), t);
      set(crF.frequency, 1000 * dop, t);
      // Turbine speed lags the throttle and leans on the engines in a hard turn, so the note climbs and falls as you fly
      const spin = clamp(thr + push * 0.35 + 0.1 * smoothstep(Math.abs(state.roll), 0.5, 1.2), 0, 1.15);
      spool = spool < 0 ? spin : damp(spool, spin, spin > spool ? 1.5 : 1.0, dt || 0.02);
      const wf = (2450 + 1950 * spool) * dop,
        hw = lerp(1.5, 0.95, behind) * (pit ? 1.1 : 1);
      set(w4.frequency, wf * 0.527, t);
      set(fanF.frequency, wf * 0.527, t);
      set(howA.frequency, clamp(wf * 0.527, 80, 12000), t);
      set(howB.frequency, clamp(wf, 80, 14000), t);
      set(howl.gain, (0.55 + 0.45 * spool) * hw, t);
      set(w1.frequency, wf, t);
      set(w2.frequency, wf * 1.007, t);
      set(w3.frequency, wf * 1.98, t);
      set(whine.gain, (0.044 + 0.04 * spool) * (pit ? 0.95 : 1) * lerp(2.0, 1.0, behind), t);
      const airV = Math.pow(state.speed, 1.5);
      set(windF.frequency, (520 + 620 * state.speed) * (1 + 0.12 * wobble(state.t * 2.1, 8)), t);
      set(
        wind.gain,
        still ? 0.05 : (1 - 0.4 * bridgeK) * airV * (pit ? 0.62 : 0.58) * (1 + 0.35 * pull) * (1 + 0.5 * wall) * gust,
        t,
      );
      set(airLP.frequency, dull * (pit ? 2100 : 15000), t);
      set(buff.gain, still ? 0.1 : airV * bass * (0.14 + 0.4 * wall + 0.25 * Math.max(0, pull - 0.35)), t);
      set(water.gain, still ? 0.05 : low * (0.45 + 0.8 * airV) * (pit ? 0.5 : 1), t);
      // Bridges: a rush that builds, drops in pitch as it passes and leaves an echo
      set(whF.frequency, 1350 - 850 * Math.tanh(g / w), t, 0.02);
      set(wh.gain, k * (pit ? 7.5 : 11) * Math.sqrt(airV) * hear, t, 0.025);
      set(whLow.gain, k * 1.6 * hear * Math.sqrt(state.speed), t, 0.025);
      set(whWet.gain, k * 1.5 * hear, t, 0.04);
      set(wet.gain, pit ? 0.05 : (fly ? 0.34 : 0.13 + 0.1 * wall) * (1 - 0.75 * state.open), t, 0.15);
      set(cab.gain, pit ? 0.085 : 0, t, 0.1);
      set(hum.gain, pit ? 0.02 : 0, t, 0.1);
    },
  };
}
