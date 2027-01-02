import { stepGhost } from '../aircraft/f15/ghost.js';
import { stepAircraft, stepBurners } from '../aircraft/f15/index.js';
import { stepCockpit } from '../aircraft/f15/instruments.js';
import { stepSound } from '../audio/index.js';
import { stepRadio } from '../audio/radio.js';
import { stepCamera } from '../cameras/index.js';
import { cam } from '../cameras/state.js';
import { on } from './events.ts';
import { world } from './mission.ts';
import { Pace } from './pace.ts';
import { camera } from './stage.js';
import { state } from './state.js';
import { draw, keepUp, rested } from './view.js';
import { stepDust } from '../effects/dust.js';
import { stepEffects } from '../effects/index.js';
import { stepFlight } from '../flight/step.js';
import { stepDemo } from '../missions/demo.js';
import { record } from '../scoring/replay.ts';
import { stepRun } from '../scoring/run.js';
import { placePops, readouts } from '../ui/hud.js';
import { closeFrame, openFrame } from '../ui/stats.js';
import { sky } from '../weather/sky.js';
import { followSun } from '../weather/sun.js';
/* ───────────────────────── Main loop ───────────────────────────────── */
const pace = new Pace(performance.now());
let building = 0;
export function tick(rt) {
  const dt = state.playing ? Math.min(rt, 0.05) : 0;
  if (dt) {
    stepFlight(dt);
    stepAircraft(dt);
    stepRun(dt);
    record();
  }
  stepDemo(dt);
  stepRadio(dt);
  stepBurners(dt);
  world.animate();
  stepEffects(dt);
  stepCamera(dt, rt);
  stepSound(dt);
  const began = performance.now();
  world.place(camera);
  building = performance.now() - began;
  sky.position.copy(camera.position);
  stepGhost();
  followSun();
  stepDust();
  readouts(rt);
  placePops(rt);
  if (state.mode === 'cockpit') stepCockpit(rt);
  draw(rt);
}
function frame(now) {
  requestAnimationFrame(frame);
  const rt = pace.step(now, !state.playing, cam.drag);
  if (!rt) return;
  const began = performance.now();
  // Frames either side of a rest say nothing about how fast the phone can draw
  if (pace.even) keepUp(rt);
  else rested();
  openFrame();
  tick(rt);
  closeFrame(pace.took, performance.now() - began, building, pace.even);
}
// While paused, anything that could change the picture has it drawn at the full rate for a moment
const wake = () => pace.wake(performance.now());
for (const e of ['resize', 'camera', 'cut', 'playing']) on(e, wake);
for (const e of ['pointerdown', 'keydown', 'input']) addEventListener(e, wake, true);
document.addEventListener('visibilitychange', () => {
  pace.skip(performance.now());
  wake();
});
export function startLoop() {
  requestAnimationFrame((t) => {
    pace.skip(t);
    frame(t);
  });
}
