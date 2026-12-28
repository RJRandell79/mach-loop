import * as THREE from 'three';
import { Build } from '../../core/build.js';
import { smoothstep } from '../../core/math.js';
import { state } from '../../core/state.js';
import type { Region } from '../../geography/region.ts';
import { markers, next } from './course.ts';

/** Amber corners standing across the valley at each marker. Only the next two show, and only while you're flying. */
export function buildBrackets(region: Region): { group: THREE.Group; step(eye: THREE.Vector3): void } {
  const group = new THREE.Group(),
    white = new THREE.Color(1, 1, 1),
    amber = new THREE.Color(1.9, 1.05, 0.36),
    green = new THREE.Color(0.55, 1.7, 1.0);
  const all = markers.map((m) => {
    const b = new Build(),
      base = region.groundAt(m.x, m.z);
    // bring the brackets in from ground so steep that there'd be no room between them
    const ground = (o: number) =>
      Math.max(
        region.groundAt(m.x + Math.cos(m.h) * o, m.z - Math.sin(m.h) * o),
        region.groundAt(m.x - Math.cos(m.h) * o, m.z + Math.sin(m.h) * o),
      );
    while (m.half > 130 && ground(m.half) > base + 62) m.half -= 10;
    for (const s of [-1, 1]) {
      const x = m.x + Math.cos(m.h) * s * m.half,
        z = m.z - Math.sin(m.h) * s * m.half,
        foot = Math.max(region.groundAt(x, z), base) - base;
      for (const [y, d] of [
        [foot + 6, 1],
        [m.top, -1],
      ]) {
        b.box(46, 3.2, 3.2, s * (m.half - 23), y, 0, white);
        b.box(3.2, 46, 3.2, s * m.half, y + d * 23, 0, white);
      }
    }
    const mesh = new THREE.Mesh(
      b.geometry(),
      new THREE.MeshBasicMaterial({
        color: m.place === markers.length - 1 || m.place === 0 ? green : amber,
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    mesh.position.set(m.x, base, m.z);
    mesh.rotation.y = m.h;
    mesh.visible = false;
    group.add(mesh);
    return mesh;
  });
  return {
    group,
    step(eye) {
      all.forEach((mesh, i) => {
        const soon = i - next,
          d = Math.hypot(mesh.position.x - eye.x, mesh.position.z - eye.z);
        mesh.visible = state.manual && !state.crashed && state.mode !== 'flyby' && soon >= 0 && soon < 2 && d < 9000;
        if (mesh.visible)
          (mesh.material as THREE.MeshBasicMaterial).opacity =
            (soon ? 0.35 : 1) * (1 - smoothstep(d, 6000, 9000)) * smoothstep(d, 30, 260) * 0.85;
      });
    },
  };
}
