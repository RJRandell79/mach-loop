import * as THREE from 'three';
import { on } from '../../core/events.ts';
import { world } from '../../core/mission.ts';
import { renderer } from '../../core/stage.js';
import { litMaterial } from '../../terrain/material.js';
import { sky } from '../../weather/sky.js';
export const jetLight = { value: new THREE.Vector2(1, 1) };
/* What the jet's surface reflects: the sky that's up, over ground of one colour. Each course has its own, made once, when it's first
   shown. The canyon's is the one it has always had, and any course that doesn't say what's beneath it gets that too. */
function mirror(beneath) {
  const p = new THREE.PMREMGenerator(renderer),
    s = new THREE.Scene(),
    m = sky.clone();
  m.position.set(0, 0, 0); // it follows the camera, which may have been flying somewhere else
  m.scale.setScalar(0.01);
  s.add(m);
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(40, 24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: beneath }),
  );
  ground.position.y = -6;
  s.add(ground);
  const t = p.fromScene(s, 0.02, 0.1, 100).texture;
  p.dispose();
  ground.geometry.dispose();
  ground.material.dispose();
  return t;
}
const canyons = mirror(0x3a2018),
  mirrors = new Map(),
  shiny = [];
let shown = canyons;
/** Have this material reflect whichever course is being flown. */
export function reflective(material) {
  material.envMap = shown;
  shiny.push(material);
  return material;
}
on('mission', () => {
  const beneath = world.light?.beneath;
  if (beneath !== undefined && !mirrors.has(world)) mirrors.set(world, mirror(beneath));
  shown = mirrors.get(world) ?? canyons;
  for (const m of shiny) m.envMap = shown;
});
export const jetMat = (o, key) =>
  litMaterial(
    reflective(
      new THREE.MeshStandardMaterial({
        envMapIntensity: 0.85,
        flatShading: true,
        side: THREE.DoubleSide,
        vertexColors: true,
        ...o,
      }),
    ),
    key,
    { uniform: jetLight },
  );
