import * as THREE from 'three';
import { HELMET, MASK, SUIT, VISOR } from './surface.js';
/* The pilot, and the weapon systems officer behind. They're made of simple shapes, and go into the canopy's mesh, so they cost nothing extra
   to draw and darken with the rest of the jet. Pale helmets, because that's what you notice. */
const shapes = () => {
  const list = [],
    add = (kind, geometry, [x, y, z], [rx, ry, rz] = [0, 0, 0]) => {
      geometry.applyMatrix4(
        new THREE.Matrix4().compose(
          new THREE.Vector3(x, y, z),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
          new THREE.Vector3(1, 1, 1),
        ),
      );
      list.push([kind, geometry]);
    };
  add(HELMET, new THREE.SphereGeometry(0.14, 12, 8).scale(0.94, 1, 1.08), [0, 0, 0]);
  add(
    VISOR,
    new THREE.SphereGeometry(0.147, 10, 4, 0.25, Math.PI - 0.5, 1.02, 0.72).scale(0.94, 1, 1.08),
    [0, 0, 0.006],
  );
  add(MASK, new THREE.CylinderGeometry(0.042, 0.07, 0.12, 7), [0, -0.085, 0.12], [1.15, 0, 0]);
  add(MASK, new THREE.CylinderGeometry(0.02, 0.02, 0.2, 5, 1, true), [0.03, -0.2, 0.15], [0.2, 0, 0.3]);
  add(SUIT, new THREE.CylinderGeometry(0.07, 0.1, 0.13, 7, 1, true), [0, -0.155, -0.02]);
  // Shoulders, chest, and the harness and life jacket over it
  add(SUIT, new THREE.CapsuleGeometry(0.082, 0.24, 2, 8), [0, -0.265, -0.03], [0, 0, Math.PI / 2]);
  add(SUIT, new THREE.CylinderGeometry(0.15, 0.13, 0.42, 9, 1, true).scale(1.25, 1, 0.8), [0, -0.46, -0.03]);
  add(
    MASK,
    new THREE.CylinderGeometry(0.162, 0.142, 0.27, 8, 1, true, -1.25, 2.5).scale(1.25, 1, 0.86),
    [0, -0.37, -0.022],
  );
  for (const s of [1, -1]) {
    add(SUIT, new THREE.CapsuleGeometry(0.06, 0.2, 2, 6), [s * 0.235, -0.38, -0.01], [-0.22, 0, s * 0.18]); // upper arm
    add(SUIT, new THREE.CapsuleGeometry(0.048, 0.22, 2, 6), [s * 0.225, -0.53, 0.14], [-1.25, 0, -s * 0.3]); // forearm
  }
  return list;
};
/** Both of them, as lists to add to a mesh: where each corner is, which way it faces, what it's made of, and the triangles. */
export function makeCrew(seats) {
  const at = [],
    way = [],
    kind = [],
    index = [];
  for (const [x, y, z] of seats)
    for (const [k, g] of shapes()) {
      const first = kind.length,
        p = g.attributes.position,
        n = g.attributes.normal;
      for (let i = 0; i < p.count; i++) {
        at.push(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z);
        way.push(n.getX(i), n.getY(i), n.getZ(i));
        kind.push(k);
      }
      for (const i of g.index.array) index.push(first + i);
      g.dispose();
    }
  return { at, way, kind, index };
}
