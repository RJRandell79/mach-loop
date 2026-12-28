import { radio, sound } from './state.js';
import { call, onAir, spoken } from '../career/callsign.js';
import { readBytes } from '../core/bytes.ts';
import { emit, on } from '../core/events.ts';
import { clamp } from '../core/math.js';
import { mission } from '../core/mission.ts';
import { state } from '../core/state.js';
import { best } from '../scoring/leaderboard.js';
import { rankName } from '../scoring/ranks.js';
import { run } from '../scoring/run.js';
function beginRadio() {
  stopRadio();
  if (!call) return;
  const lines = mission.radio,
    me = onAir(call),
    pool = best.score ? [...lines.replies, lines.dare] : lines.replies;
  let i;
  do i = (Math.random() * pool.length) | 0;
  while (i === radio.last);
  radio.last = i;
  if (!radio.said) i = 0;
  radio.queue = [
    [0, radio.said ? lines.again : lines.first],
    [1, pool[i]],
    [0, lines.signoff[radio.said % lines.signoff.length]],
  ].map(([who, [text, bits]]) => [who, text(me), bits.flatMap((b) => (b === 0 ? me.split(' ') : [b]))]);
  radio.said++;
  radio.gap = 0.9;
}
// The welcome home: clear of the route first, then the rank, spoken as the results card comes up
function callHome(rank, record, outs, reveal) {
  stopRadio();
  if (!call) {
    reveal('');
    return;
  }
  const lines = mission.radio,
    me = onAir(call),
    bits = [`Your rank is ${rankName(rank)}. ${lines.homing[rank]}`];
  if (record) bits.unshift('New best score.');
  if (outs) bits.push('And try to stay awake next time.');
  radio.home = true;
  radio.queue = [
    [1, lines.clear[0](me), lines.clear[1].flatMap((b) => (b === 0 ? me.split(' ') : [b]))],
    [1, bits.join(' '), bits, reveal],
  ];
  radio.gap = 0.25;
}
function stopRadio() {
  radio.home = false;
  radio.queue.length = 0;
  endLine();
}
function hush() {
  if (radio.clip) {
    radio.clip.stop();
    radio.clip = null;
  }
  radio.talking = false;
}
function endLine() {
  hush();
  if (radio.line) {
    emit('radio:end');
    squelch(false);
  }
  radio.line = null;
}
function squelch(on) {
  const f = sound.fx;
  if (f && sound.on && sound.live) f.radio(f.ctx.currentTime, on);
}
// The clip opens with a short bleep: finding it cancels out the few milliseconds each browser adds when it unpacks an MP3
export function loadVoices(f) {
  if (f.voice !== undefined) return;
  f.voice = null;
  readBytes(mission.radio.url)
    .then((raw) =>
      f.ctx.decodeAudioData(
        raw.buffer,
        (b) => {
          const d = b.getChannelData(0);
          let i = 0;
          while (i < b.sampleRate && Math.abs(d[i]) < 0.5) i++;
          if (i < b.sampleRate) f.voice = { b, at: i / b.sampleRate };
        },
        () => {},
      ),
    )
    .catch(() => {});
}
function say(who, bits) {
  // returns the length of the line in seconds, or 0 if it can't be heard
  const f = sound.fx;
  if (!f || !f.voice || !spoken || !sound.on || !sound.live || f.ctx.state !== 'running') return 0;
  radio.clip = f.speak(
    f.voice,
    bits.map((b) => mission.radio.pieces[who][b]).filter(Boolean),
    1 + 0.07 * clamp(state.speed - 1, 0, 1),
  );
  radio.talking = true;
  return radio.clip.len;
}
export function stepRadio(dt) {
  if (!radio.line && !radio.queue.length) return;
  if ((!state.manual && !radio.home) || !state.flying) {
    stopRadio();
    return;
  }
  if (!state.playing) {
    if (radio.talking) {
      hush();
      radio.t = Math.max(radio.t, radio.line.len - 0.6);
    }
    return;
  }
  if (radio.talking && !(sound.on && sound.live)) hush();
  if (radio.line) {
    radio.t += dt;
    const c = radio.clip;
    if (c && sound.fx.ctx.currentTime > c.end) radio.talking = false;
    if (
      c
        ? (!radio.talking && sound.fx.ctx.currentTime > c.end + 0.3) || radio.t > radio.line.len + 1.5
        : radio.t > radio.line.len
    ) {
      endLine();
      radio.gap = 0.35;
    }
    return;
  }
  if (run.on) {
    radio.queue.length = 0;
    return;
  } // in the canyon now: no more chatter
  if ((radio.gap -= dt) > 0) return;
  const [who, text, bits, reveal] = radio.queue.shift();
  radio.line = { who, text, len: 0.7 + (text.split(' ').length * 0.31) / (1 + 0.14 * Math.max(0, state.speed - 1)) };
  radio.t = 0;
  if (reveal) reveal(text);
  else emit('radio', who ? 'Control' : call, text, who === 1);
  squelch(true);
  const heard = say(who, bits);
  if (heard) radio.line.len = heard + 0.3;
}
on('restart', stopRadio);
on('run:inbound', beginRadio);
on('run:finish', (f) => callHome(f.rank, f.record && f.old > 0, f.outs, (said) => emit('run:debrief', said)));
on('callsign', (changed) => {
  if (changed) radio.said = 0;
});
on('voices', () => {
  if (!spoken) hush();
});
// Each run has its own recordings
on('mission', () => {
  stopRadio();
  radio.said = 0;
  if (sound.fx) {
    sound.fx.voice = undefined;
    loadVoices(sound.fx);
  }
});
