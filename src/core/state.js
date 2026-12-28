import * as THREE from 'three';
import { Vector3 } from './math.js';
/* The aircraft and the session, as every system sees them. z is metres along the route; speed 1 is 774 km/h. */
export const BASE = 215; // metres per second at 1.0×
export const state = {
  z: 0,
  open: 1,
  g: 1,
  strain: 0,
  out: false,
  held: 0,
  t: 0,
  mode: 'chase',
  playing: true,
  want: 1,
  speed: 1,
  roll: 0,
  pitchRate: 0,
  rollRate: 0,
  shake: 0,
  turn: 0,
  manual: false,
  h: 0,
  gam: 0,
  ix: 0,
  iy: 0,
  off: null,
  offT: 0,
  count: 0,
  flying: false,
  crashed: false,
  warned: false,
  vap: 0,
  spray: 0,
};
export const pose = { pos: new Vector3(), fwd: new Vector3(0, 0, 1), quat: new THREE.Quaternion() };
