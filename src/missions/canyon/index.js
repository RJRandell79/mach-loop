import * as THREE from 'three';
import { camera } from '../../core/stage.js';
import { pose, state } from '../../core/state.js';
import { glow } from '../../effects/glow.js';
import { beacons, beaconSprites, buildBridge } from './bridges.js';
import { buildCoast } from './coast.js';
import { edges, OUT, roomTo } from './corridor.js';
import { groundAt, sunlit } from './geology.js';
import { drawMap } from './map.js';
import { dirAt, pathAt } from './path.js';
import { animate, place } from './place.js';
import { script } from './radio.js';
import { buildWater } from './river.js';
import { buildTerrain, chunks } from './rock.js';
import {
  across,
  bridgeGap,
  BRIDGES,
  canyonRoot,
  centreAt,
  CHUNK,
  CHUNKS,
  COAST,
  LOOP,
  MOUTH,
  overSea,
  past,
  SEA_START,
  seaOn,
  setSea,
  slopeAt,
} from './route.js';
import { PAY, RANKS, RULES, WORDS } from './rules.js';
import { buildScatter } from './scatter.js';
import { run } from '../../scoring/run.js';
import { skyU } from '../../weather/sky.js';
/* Canyon Run: in from the sea, then five laps of the canyon and 27 bridges, flown guided */
const nextBridge = () =>
  overSea() ? [MOUTH - state.z, COAST] : BRIDGES.map((B) => [bridgeGap(B), B]).sort((a, b) => a[0] - b[0])[0];
function target(short) {
  if (overSea())
    return { distance: MOUTH - state.z, text: run.ready && state.manual ? 'to start line' : 'to canyon mouth' };
  const [gap, B] = nextBridge();
  return {
    distance: gap,
    text: run.on && RULES.isFinish(B, run.lap) ? 'to finish' : `to ${short ? B.name.toLowerCase() : B.label}`,
  };
}
async function build(progress) {
  await progress();
  for (let i = 0; i < CHUNKS; i++) {
    buildTerrain(i);
    buildWater(i);
    buildScatter(i);
    await progress();
  }
  for (const b of BRIDGES) {
    buildBridge(b);
    await progress();
  }
  for (const [B, , y, , x, z] of beacons) {
    const s = glow(new THREE.Color(2.4, 0.2, 0.1), 5);
    s.position.set(x, y, z);
    chunks[Math.floor(B.z / CHUNK)].add(s);
    beaconSprites.push(s);
  }
  setSea(true);
  await buildCoast(progress);
}
/* Everything in the canyon hangs from one group, so it can be put away while you fly somewhere else */
function show(on) {
  canyonRoot.visible = on;
  if (!on) return;
  camera.far = 5200;
  skyU.uHills.value = 1;
}
const canyonWorld = {
  name: 'Canyon',
  gates: BRIDGES,
  build,
  reset: () => setSea(true),
  groundAt,
  isWater: (x, z) => groundAt(x, z) < 0.1,
  shadeLevel: () => 40,
  show,
  surface: () => (overSea() ? 'sea' : 'river'),
  heightNow: () => pose.pos.y,
  sunlit,
  past,
  gap: bridgeGap,
  overSea,
  next: nextBridge,
  target,
  animate,
  place,
  drawMap,
  mapSpan: '1.5 KM',
  gatePoint: (gap, out) => pathAt(state.z + gap, out),
  canRestart: () => state.z > MOUTH + 150 || !seaOn,
  guide: {
    at: centreAt,
    slope: slopeAt,
    path: pathAt,
    dir: dirAt,
    across,
    room: roomTo,
    edges,
    reach: OUT,
    start: SEA_START,
    loop: LOOP,
  },
};
export const canyon = {
  id: 'canyon',
  name: 'Canyon Run',
  flight: 'guided',
  world: canyonWorld,
  rules: RULES,
  pay: PAY,
  ranks: RANKS,
  words: WORDS,
  radio: script,
};
