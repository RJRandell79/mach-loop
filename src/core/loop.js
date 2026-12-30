import { stepGhost } from '../aircraft/f15/ghost.js';
import { stepAircraft, stepBurners } from '../aircraft/f15/index.js';
import { stepCockpit } from '../aircraft/f15/instruments.js';
import { stepSound } from '../audio/index.js';
import { stepRadio } from '../audio/radio.js';
import { stepCamera } from '../cameras/index.js';
import { world } from './mission.ts';
import { camera } from './stage.js';
import { state } from './state.js';
import { draw, keepUp } from './view.js';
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
let last = performance.now(),
  building = 0;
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
  stepBurners();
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
  const rt = Math.min((now - last) / 1000, 0.25);
  last = now;
  if (rt <= 0) return;
  const began = performance.now();
  keepUp(rt);
  openFrame();
  tick(rt);
  closeFrame(rt, performance.now() - began, building);
}
document.addEventListener('visibilitychange', () => {
  last = performance.now();
});
export function startLoop() {
  requestAnimationFrame((t) => {
    last = t;
    frame(t);
  });
}
