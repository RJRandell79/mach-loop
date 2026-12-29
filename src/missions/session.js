import { setCam } from '../cameras/index.js';
import { cam } from '../cameras/state.js';
import { emit, notify, on } from '../core/events.ts';
import { clamp } from '../core/math.js';
import { setMission, world } from '../core/mission.ts';
import { state } from '../core/state.js';
import { controls } from '../flight/index.js';
import { openBoard } from '../scoring/leaderboard.js';
import { dropRun, resetRun, run } from '../scoring/run.js';
import { setLight } from '../weather/sun.js';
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
    controls().takeStick();
    cam.yaw = cam.tilt = 0;
    if (!state.playing) setPlay(true);
    emit('control:taken', quiet);
  } else {
    if (run.on) {
      dropRun('Run ended. Only your own flying scores');
      quiet = true;
    }
    controls().letGo();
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
    controls().startLine();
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

// After a crash: hold on the wreck for a moment, then put the jet back in the air a little way before it
let scored = false;
on('run:crash', () => {
  scored = true;
});
on('crash', () => {
  const ranked = scored;
  scored = false;
  if (!ranked) notify('Crashed', 2200);
  clearTimeout(fade);
  fade = setTimeout(() => {
    emit('restart');
    fade = setTimeout(() => {
      fade = 0;
      controls().recover();
      emit('cut');
      if (ranked) {
        setManual(false, true);
        if (state.mode !== 'flyby') setCam('flyby');
      } else if (state.manual) controls().takeStick();
      emit('restarted');
      if (ranked) emit('run:debrief', '');
    }, 420);
  }, 2300);
});

// Move to another run. Each place stays in memory once visited, so coming back is instant
export function changeRun(next) {
  dropRun();
  if (world) world.show(false);
  setMission(next);
  setLight(next.world.light);
  openBoard();
  world.show(true);
  world.reset();
  controls().startLine();
  emit('mission');
  emit('cut');
  resetRun();
  run.ready = false;
}
