import { lerp, smoothstep, wobble } from '../../core/math.js';
import { camera, scene } from '../../core/stage.js';
import { pose, state } from '../../core/state.js';
import { beaconSprites, train } from './bridges.js';
import { boats, coast, lampBeam } from './coast.js';
import { stepMarks } from './markers.js';
import { waterU } from './river.js';
import { chunks, stepDetail } from './rock.js';
import { CHUNK, LOOP, MOUTH, seaOn, setSea } from './route.js';
import { sea } from './sea.js';
import { skyU } from '../../weather/sky.js';
/* Lay the canyon out around the camera. Ten pieces leapfrog forwards, and the sea is put away once it is behind. */
export function place() {
  const z = camera.position.z;
  if (seaOn && z > 1100 && state.z > 1100) setSea(false);
  const zp = seaOn ? Math.max(z, 850) : z;
  for (const c of chunks) {
    c.position.z = Math.ceil((zp - 1350 - c.userData.mid) / LOOP) * LOOP;
    c.visible = !seaOn || c.position.z + c.userData.mid - CHUNK / 2 < z + 2700;
  }
  sea.visible = coast.visible = seaOn;
  state.open = seaOn ? 1 - smoothstep(z, MOUTH - 420, MOUTH + 90) : 0;
  skyU.uSea.value = seaOn ? 1 - smoothstep(z, MOUTH + 100, 1050) : 0;
  scene.fog.density = seaOn ? lerp(0.00135, 0.0005, 1 - smoothstep(z, MOUTH - 1300, MOUTH + 250)) : 0.00135;
  if (seaOn) {
    sea.position.set(camera.position.x, 0, z);
    lampBeam.rotation.y = state.t * 0.7;
    boats.forEach((b, i) => {
      b.position.y = 0.1 + 0.45 * wobble(state.t * 0.5, i * 3);
      b.rotation.x = 0.05 * wobble(state.t * 0.45, i * 2 + 1);
      b.rotation.z = 0.06 * wobble(state.t * 0.4, i + 5);
    });
  }
  stepDetail(z);
  stepMarks();
}
/* Everything in the canyon that moves by itself */
export function animate() {
  beaconSprites.forEach((s) => (s.material.opacity = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(state.t * 3.2), 3)));
  if (train) {
    const u = train.userData,
      len = u.b - u.a;
    train.position.set(u.a + ((state.t * 13 + len * 0.35) % len), u.y, 0);
  }
  waterU.uTime.value = state.t % 2000;
  waterU.uJet.value.copy(pose.pos);
  waterU.uDir.value.set(pose.fwd.x, pose.fwd.z).normalize();
}
