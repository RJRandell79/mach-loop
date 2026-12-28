import { setCam } from '../cameras/index.js';
import { TOUCH } from '../core/device.js';
import { notify, on } from '../core/events.ts';
import { state } from '../core/state.js';
import { restart, setManual, setSpeed } from './session.js';
/* The demo flies itself and changes camera as it goes, until you pick one */
const demo = { on: false, i: 0, t: 0 },
  SHOTS = [
    ['chase', 19],
    ['flyby', 15],
    ['cockpit', 9],
    ['chase', 12],
    ['flyby', 14],
    ['cockpit', 8],
  ];
export function endDemo() {
  demo.on = false;
}
export function startDemo() {
  restart(() => {
    setSpeed(1);
    if (state.manual) setManual(false, true);
    state.off = null;
    demo.on = true;
    demo.i = 0;
    demo.t = 0;
    setCam('chase', true);
    notify(TOUCH ? 'Tap Fly to take over' : 'Press F to take over', 3400);
  });
}
export function stepDemo(dt) {
  if (!demo.on) return;
  demo.t += dt;
  if (demo.t > SHOTS[demo.i][1]) {
    demo.t = 0;
    demo.i = (demo.i + 1) % SHOTS.length;
    setCam(SHOTS[demo.i][0], true);
  }
}
on('control', (on) => {
  if (on) endDemo();
});
on('restart', endDemo);
on('camera', (m, byDemo) => {
  if (!byDemo) endDemo();
});
