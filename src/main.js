import './ui/style.css';
import './ui/index.js';
import './input/keys.js';
import { ghostAt } from './aircraft/f15/ghost.js';
import { stepAircraft } from './aircraft/f15/index.js';
import { loadModel } from './aircraft/f15/model.js';
import { engines } from './aircraft/f15/power.js';
import { AC } from './audio/index.js';
import { radio, sound } from './audio/state.js';
import { setCam } from './cameras/index.js';
import { cam, shot } from './cameras/state.js';
import { trailPts } from './cameras/trail.js';
import { TOUCH } from './core/device.js';
import { byId, fail } from './core/dom.js';
import { emit } from './core/events.ts';
import { startLoop, tick } from './core/loop.js';
import { mission, world } from './core/mission.ts';
import { prepare } from './core/prepare.js';
import { renderer } from './core/stage.js';
import { pose, state } from './core/state.js';
import { composer, resize } from './core/view.js';
import { controls } from './flight/index.js';
import { gate, handPos } from './flight/pilot.js';
import { stepFlight } from './flight/step.js';
import { keyIn } from './input/state.js';
import { chosenRun, openRun } from './missions/index.js';
import { setManual, setPlay, setSpeed } from './missions/session.js';
import { resetRun, run, stepRun } from './scoring/run.js';
import { showTitle } from './ui/title.js';
async function start() {
  const nextFrame = () => new Promise((r) => setTimeout(r, 0));
  const id = chosenRun();
  try {
    await nextFrame();
    await loadModel();
    await openRun(id);
  } catch (e) {
    fail('The game could not be loaded. Check your connection and reload.');
    throw e;
  }
  resize();
  setSpeed(1);
  resetRun();
  run.ready = false; // only the ranked button arms the start line
  if (import.meta.env.MODE === 'test')
    Object.assign(window, {
      __game: {
        S: state,
        J: pose,
        P: handPos,
        keyIn,
        run,
        cam,
        shot,
        gate,
        engines,
        ghost: ghostAt,
        get world() {
          return world;
        },
        get mission() {
          return mission;
        },
        openRun,
        emit,
        controls,
        composer,
        renderer,
        sound,
        radio,
        setManual,
        setCam,
        setSpeed,
        setPlay,
        resetRun,
        tick,
        startLoop,
        showTitle,
        startLine: (s) => {
          controls().startLine(s);
          trailPts.length = 0;
        },
      },
    });
  stepFlight(1 / 60);
  stepAircraft(1 / 60);
  stepRun(1 / 60);
  setCam('chase');
  tick(1 / 60);
  showTitle(true);
  tick(1 / 60);
  prepare();
  byId('cover').classList.add('off');
  if (AC && sound.on && !sound.live) {
    if (!TOUCH) byId('hint').textContent = 'Click anywhere for sound';
    byId('hint').classList.add('on');
    setTimeout(() => byId('hint').classList.remove('on'), 7000);
  }
  if (!window.__game) startLoop();
}
start();
