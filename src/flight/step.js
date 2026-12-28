import { emit } from '../core/events.ts';
import { clamp, damp, wobble } from '../core/math.js';
import { mission, world } from '../core/mission.ts';
import { _f, _m, _q, _s, _u, UP, Zax } from '../core/scratch.js';
import { pose, state } from '../core/state.js';
import { controls } from './index.js';
import { stepLoad } from './load.js';
/* One step of flight, however the run is flown */
export function stepFlight(dt) {
  state.t += dt;
  if (state.crashed) return;
  if (mission.flight === 'guided') state.speed = damp(state.speed, state.want, 1.6, dt);
  const { prev, climb } = controls().step(dt);
  state.rollRate = damp(state.rollRate, dt > 0 ? (state.roll - prev) / dt : 0, 8, dt);
  state.pitchRate = damp(state.pitchRate, climb * 60, 6, dt);
  stepLoad(dt);
  emit('track', pose.pos);
  pose.pos.y += wobble(state.t, 1) * 0.25;
  pose.pos.x += wobble(state.t * 0.8, 4) * 0.3;
  _s.crossVectors(UP, pose.fwd).normalize();
  _u.crossVectors(pose.fwd, _s);
  pose.quat
    .setFromRotationMatrix(_m.makeBasis(_s, _u, pose.fwd))
    .multiply(_q.setFromAxisAngle(Zax, state.roll + wobble(state.t * 1.3, 2) * 0.025));
  _q.setFromAxisAngle(_s.set(1, 0, 0), -0.035 - state.pitchRate * 0.12);
  pose.quat.multiply(_q); // slight nose-up attitude

  // Proximity: rock beside and below, and gates overhead
  const { groundAt } = world;
  let near = pose.pos.y - Math.max(0, groundAt(pose.pos.x, pose.pos.z));
  controls().facing(_f);
  for (const o of [-24, -15, 15, 24])
    near = Math.min(near, pose.pos.y - groundAt(pose.pos.x + _f.z * o, pose.pos.z - _f.x * o) + Math.abs(o) * 0.4);
  let pulse = 0;
  for (const B of world.gates) {
    const g = world.past(state.z, B);
    pulse = Math.max(pulse, Math.exp((-g * g) / 900));
  }
  const target = 0.1 * state.speed + 0.55 * clamp(1 - near / 24, 0, 1) + 0.75 * pulse;
  state.shake = damp(state.shake, target * Math.min(1.3, 0.5 + state.speed * 0.5), target > state.shake ? 14 : 4, dt);
}
