import { setCam } from '../cameras/index.js';
import { cam } from '../cameras/state.js';
import { emit, notify, on } from '../core/events.ts';
import { clamp } from '../core/math.js';
import { world } from '../core/mission.ts';
import { state } from '../core/state.js';
import { letGo, startLine, takeStick } from '../flight/guided.js';
import { dropRun, resetRun, run } from '../scoring/run.js';
/* Starting, stopping and handing over: who is flying, how fast, and where the run begins */
let fade = 0;
export function setPlay(p) {
  state.playing = p;
  emit('playing', p);
}
export function setSpeed(v) {
  state.want = clamp(v, 0.4, 2);
  emit('speed', state.want);
}

export function setManual(on, quiet) {
  if (on === state.manual) return;
  state.manual = on;
  emit('control', on);
  if (on) {
    if (state.mode === 'flyby') setCam('chase');
    takeStick();
    cam.yaw = cam.tilt = 0;
    if (!state.playing) setPlay(true);
    emit('control:taken', quiet);
  } else {
    if (run.on) {
      dropRun('Run ended. Only your own flying scores');
      quiet = true;
    }
    letGo();
    if (!quiet) notify('Autopilot on');
  }
}
on('camera', (m) => {
  if (m === 'flyby' && state.manual) setManual(false);
});
on('run:finish', () => setManual(false, true));

// Back to the start of the line, behind a short fade. "then" runs once the jet is there
export function restart(then) {
  if (fade) return;
  dropRun();
  emit('restart');
  fade = setTimeout(() => {
    fade = 0;
    world.reset();
    startLine();
    emit('cut');
    if (!state.playing) setPlay(true);
    emit('restarted');
    resetRun();
    run.ready = false;
    if (then) then();
  }, 420);
}
export function startRun() {
  emit('run:prepare');
  restart(() => {
    run.ready = true;
    if (state.mode === 'flyby') setCam('chase');
    if (state.manual) setManual(false, true);
    state.off = null;
    setManual(true);
    emit('run:inbound');
  });
}
