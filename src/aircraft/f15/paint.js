import * as THREE from 'three';
import { renderer } from '../../core/stage.js';
import { litMaterial } from '../../terrain/material.js';
import { sky } from '../../weather/sky.js';
export const jetLight = { value: new THREE.Vector2(1, 1) };
export const env = (() => {
  const p = new THREE.PMREMGenerator(renderer),
    s = new THREE.Scene(),
    m = sky.clone();
  m.scale.setScalar(0.01);
  s.add(m);
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(40, 24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x3a2018 }),
  );
  ground.position.y = -6;
  s.add(ground);
  const t = p.fromScene(s, 0.02, 0.1, 100).texture;
  p.dispose();
  return t;
})();
export const jetMat = (o, key) =>
  litMaterial(
    new THREE.MeshStandardMaterial({
      envMap: env,
      envMapIntensity: 0.85,
      flatShading: true,
      side: THREE.DoubleSide,
      vertexColors: true,
      ...o,
    }),
    key,
    { uniform: jetLight },
  );
