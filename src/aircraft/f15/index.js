import { flames, glassParts, hinge, HOT, interior, jet, nav } from './model.js';
import { jetLight } from './paint.js';
import { engines, setPower, stepPower } from './power.js';
import { on } from '../../core/events.ts';
import { clamp, damp, lerp, smoothstep } from '../../core/math.js';
import { mission, world } from '../../core/mission.ts';
import { pose, state } from '../../core/state.js';
/* What the F-15 does as it flies: position, moving tail and ailerons, burners and lights */
export function stepAircraft(dt) {
  jet.visible = !state.crashed;
  jet.position.copy(pose.pos);
  jet.quaternion.copy(pose.quat);
  jet.updateMatrixWorld();
  for (const s of [-1, 1]) {
    hinge[s][0].rotation.x = clamp(s * state.rollRate * 0.22 - state.pitchRate * 0.2, -0.4, 0.4);
    hinge[s][1].rotation.x = clamp(-state.pitchRate * 0.5 + s * state.rollRate * 0.08, -0.35, 0.35);
  }
  const sh = world.sunlit(pose.pos.x, pose.pos.y, pose.pos.z);
  jetLight.value.x = damp(jetLight.value.x, 0.36 + 0.64 * sh, 12, dt || 1);
}
/* The flames, the disc and the halo all follow the engines' power. Easy, there's only a dull glow inside the nozzles */
export function stepBurners(dt) {
  stepPower(dt, state, mission.flight === 'guided');
  const { lit } = engines,
    burning = lit > 0.02,
    strength = 1.15 * smoothstep(lit, 0, 0.35) * (0.7 + 0.3 * lit),
    n = 1 + 0.07 * Math.sin(state.t * 61) + 0.05 * Math.sin(state.t * 37 + 1);
  for (const f of flames) {
    f.outer.scale.z = lerp(1.2, 6.5, lit) * n;
    f.inner.scale.z = lerp(0.8, 4.5, lit) * n;
    for (const m of [f.outer, f.inner]) {
      m.visible = burning;
      m.material.uniforms.uT.value = state.t;
      m.material.uniforms.uP.value = strength;
    }
    f.halo.scale.setScalar(lerp(1.3, 2.8, lit) * n);
    f.halo.material.opacity = lerp(0.05, 0.45, lit);
    f.disc.material.color.copy(HOT).multiplyScalar(lerp(0.12, 1, lit));
  }
  nav.forEach(([s, k]) => (s.visible = k ? state.t % 1.1 < 0.07 : true));
}
// A flight mustn't start with the last one's engines dying down
on('cut', () => setPower(state, mission.flight === 'guided'));
on('camera', (m) => {
  interior.visible = m === 'cockpit';
  glassParts.visible = m !== 'cockpit';
});
