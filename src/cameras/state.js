import { Vector3 } from '../core/math.js';
export const cam = {
  pos: new Vector3(),
  look: new Vector3(),
  roll: 0,
  back: 24,
  fov: 65,
  cut: true,
  yaw: 0,
  tilt: 0,
  drag: false,
};
export const shot = { kind: '', t: 0, dur: 4, pos: new Vector3(), side: 1, n: 0, fov: 50, look: new Vector3() };
