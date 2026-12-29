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
/** Low and orange, over red rock. Any world that doesn't bring a light of its own gets this one. */
const EVENING = {
  sun: 0xffae66,
  sunPower: 5.4,
  sky: 0xa3aedb, // cool bounce from above
  ground: 0x9c6a4a, // warm bounce from below
  skyPower: 2.15,
};
const hemi = new THREE.HemisphereLight(),
  sun = new THREE.DirectionalLight();
export function setLight(light = EVENING) {
  sun.color.set(light.sun);
  sun.intensity = light.sunPower;
  hemi.color.set(light.sky);
  hemi.groundColor.set(light.ground);
  hemi.intensity = light.skyPower;
}
setLight();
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
