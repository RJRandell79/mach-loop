import { flames, glassParts, hinge, interior, jet, nav } from './model.js';
import { jetLight } from './paint.js';
import { on } from '../../core/events.ts';
import { clamp, damp } from '../../core/math.js';
import { world } from '../../core/mission.ts';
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
export function stepBurners() {
  const pow = clamp(0.55 + state.speed * 0.4 + (state.want - state.speed) * 1.2, 0.3, 1.7);
  for (const f of flames) {
    const n = 1 + 0.07 * Math.sin(state.t * 61) + 0.05 * Math.sin(state.t * 37 + 1);
    f.outer.scale.set(1, 1, 4.6 * pow * n);
    f.inner.scale.set(1, 1, 3.1 * pow * n);
    for (const m of [f.outer, f.inner]) {
      m.material.uniforms.uT.value = state.t;
      m.material.uniforms.uP.value = 0.65 + 0.4 * pow;
    }
    f.halo.scale.setScalar((2.7 + 1.3 * pow) * n);
    f.halo.material.opacity = 0.5 * pow;
  }
  nav.forEach(([s, k]) => (s.visible = k ? state.t % 1.1 < 0.07 : true));
}
on('camera', (m) => {
  interior.visible = m === 'cockpit';
  glassParts.visible = m !== 'cockpit';
});
