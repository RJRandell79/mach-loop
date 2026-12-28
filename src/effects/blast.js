import * as THREE from 'three';
import { on } from '../core/events.ts';
import { Vector3 } from '../core/math.js';
import { scene } from '../core/stage.js';
import { pose } from '../core/state.js';
import { glowTex } from './glow.js';
/* Hitting the ground: a flash, a ball of fire and smoke that hangs in the valley */
const N = 26,
  parts = Array.from({ length: N }, (_, i) => {
    const smoke = i >= 10,
      m = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          transparent: true,
          depthWrite: false,
          fog: false,
          depthTest: false,
          blending: smoke ? THREE.NormalBlending : THREE.AdditiveBlending,
        }),
      );
    m.visible = false;
    m.renderOrder = smoke ? 5 : 6;
    scene.add(m);
    return { m, smoke, v: new Vector3(), life: 1 };
  });
let age = 99;
on('crash', () => {
  age = 0;
  parts.forEach((p, i) => {
    const a = i * 2.4,
      r = 0.3 + ((i * 0.37) % 1);
    p.m.position.copy(pose.pos);
    p.v
      .set(Math.cos(a) * 16 * r, p.smoke ? 9 + 16 * r : 5 + 14 * r, Math.sin(a) * 16 * r)
      .addScaledVector(pose.fwd, p.smoke ? 16 : 30 * r);
    p.life = p.smoke ? 3.4 + r * 2 : 0.7 + r * 0.9;
  });
});
on('restarted', () => {
  age = 99;
  for (const p of parts) p.m.visible = false;
});
export function stepBlast(dt) {
  if (age > 6) return;
  age += dt;
  for (const p of parts) {
    const u = age / p.life;
    p.m.visible = u < 1;
    if (u >= 1) continue;
    p.v.multiplyScalar(Math.exp(-1.7 * dt));
    p.m.position.addScaledVector(p.v, dt);
    if (p.smoke) {
      p.m.scale.setScalar(12 + 34 * Math.sqrt(u));
      p.m.material.color.setRGB(0.05, 0.042, 0.042);
      p.m.material.opacity = 0.95 * Math.min(1, u * 9) * (1 - u) ** 1.2;
    } else {
      p.m.scale.setScalar(9 + 17 * Math.sqrt(u));
      p.m.material.color.setRGB(1.1 - 0.6 * u, 0.46 - 0.4 * u, 0.1 * (1 - u)); // bright enough to glow, never enough to flash the screen white
      p.m.material.opacity = (1 - u) ** 1.5;
    }
  }
}
