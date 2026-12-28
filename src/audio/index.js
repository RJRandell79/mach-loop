import { makeSound } from './engine.js';
import { loadVoices } from './radio.js';
import { radio, sound } from './state.js';
import { emit, on } from '../core/events.ts';
import { state } from '../core/state.js';
import { save } from '../core/storage.ts';
export const AC = window.AudioContext || window.webkitAudioContext;
async function wakeSound() {
  // must be called from a tap or key press
  if (!AC || !sound.on) return;
  try {
    if (!sound.fx) sound.fx = makeSound(new AC({ latencyHint: 'interactive' }));
    if (sound.fx.ctx.state !== 'running') await sound.fx.ctx.resume();
    sound.live = sound.fx.ctx.state === 'running';
    loadVoices(sound.fx);
  } catch (e) {
    sound.live = false;
  }
  emit('sound');
}
export function toggleSound() {
  sound.on = !(sound.on && sound.live);
  save('sound', sound.on ? 'on' : 'off');
  if (sound.on) wakeSound();
  else {
    if (sound.fx) sound.fx.level(0, sound.fx.ctx.currentTime, 0.05);
    emit('sound');
  }
}
for (const e of ['click', 'touchend', 'keydown'])
  addEventListener(
    e,
    (ev) => {
      if (sound.live && sound.fx.ctx.state === 'running') return;
      if ((ev.target.closest && ev.target.closest('#sound')) || ev.key === 'm' || ev.key === 'M') return;
      wakeSound();
    },
    { passive: true },
  );
let retry = 0;
export function stepSound(dt) {
  const f = sound.fx;
  if (!f) return;
  if (f.ctx.state !== 'running') {
    if (sound.on && sound.live && !document.hidden && performance.now() > retry) {
      retry = performance.now() + 1000;
      const p = f.ctx.resume();
      if (p) p.catch(() => {});
    }
    return;
  }
  const t = f.ctx.currentTime;
  f.level(
    sound.on && state.playing ? (state.crashed ? 0.02 : radio.talking ? 0.62 : 1) : 0,
    t,
    state.playing ? 0.18 : 0.07,
  );
  f.scoop(radio.talking, t);
  if (sound.on && state.playing) f.step(t, dt);
}
document.addEventListener('visibilitychange', () => {
  const c = sound.fx && sound.fx.ctx;
  if (c) {
    if (document.hidden) c.suspend();
    else if (sound.on) c.resume().catch(() => {});
  }
});
on('crash', () => {
  if (sound.fx && sound.on && sound.live) sound.fx.impact();
});
