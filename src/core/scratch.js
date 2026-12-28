import * as THREE from 'three';
import { Vector3 } from './math.js';
export const _a = new Vector3(),
  _b = new Vector3();
/* ───────────────────────── Simulation ──────────────────────────────── */
export const _f = new Vector3(),
  _g = new Vector3(),
  _u = new Vector3(),
  _s = new Vector3(),
  _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  Zax = new Vector3(0, 0, 1),
  UP = new Vector3(0, 1, 0);
