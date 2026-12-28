import * as THREE from 'three';
import { byId, fail } from './dom.js';
/* ───────────────────────── Renderer & scene ────────────────────────── */
export let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: byId('view'), antialias: false, powerPreference: 'high-performance' });
} catch (e) {
  fail('This animation needs WebGL, which is not available in this browser.');
  throw e;
}
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
export const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xffffff, 0.00135);
export const camera = new THREE.PerspectiveCamera(65, 1, 1, 5200);
scene.add(camera);
