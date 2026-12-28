import * as THREE from 'three';
import { TOUCH } from '../core/device.js';
import { Vector3 } from '../core/math.js';
import { world } from '../core/mission.ts';
import { _a, _f, _s, _u, UP } from '../core/scratch.js';
import { camera, scene } from '../core/stage.js';
import { pose, state } from '../core/state.js';
const SUN_AZ = 0.56,
  SUN_EL = 0.4;
export const SUN = new Vector3(
  Math.sin(SUN_AZ) * Math.cos(SUN_EL),
  Math.sin(SUN_EL),
  Math.cos(SUN_AZ) * Math.cos(SUN_EL),
);
const DISC_EL = 0.235; // the visible sun sits a little lower than the light
export const DISC = new Vector3(
  Math.sin(SUN_AZ) * Math.cos(DISC_EL),
  Math.sin(DISC_EL),
  Math.cos(SUN_AZ) * Math.cos(DISC_EL),
);
const hemi = new THREE.HemisphereLight(0xa3aedb, 0x9c6a4a, 2.15); // cool sky bounce, warm ground bounce
const sun = new THREE.DirectionalLight(0xffae66, 5.4);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(TOUCH ? 1536 : 2048);
Object.assign(sun.shadow.camera, { left: -190, right: 190, top: 190, bottom: -190, near: 10, far: 900 });
sun.shadow.bias = -0.0016;
scene.add(hemi, sun, sun.target);

// The shadow box follows the action, snapped to texels so edges stay still
export function followSun() {
  const c = _a.copy(state.mode === 'flyby' ? pose.pos : camera.position);
  camera.getWorldDirection(_f);
  c.addScaledVector(_f, state.mode === 'flyby' ? 20 : 135);
  c.y = world.shadeLevel(c.x, c.z);
  const r = _s.crossVectors(UP, SUN).normalize(),
    u = _u.crossVectors(SUN, r),
    px = 380 / sun.shadow.mapSize.x;
  c.addScaledVector(r, Math.round(c.dot(r) / px) * px - c.dot(r)).addScaledVector(
    u,
    Math.round(c.dot(u) / px) * px - c.dot(u),
  );
  sun.target.position.copy(c);
  sun.position.copy(c).addScaledVector(SUN, 450);
  sun.target.updateMatrixWorld();
}
