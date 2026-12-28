import * as THREE from 'three';
import { Build } from '../../core/build.js';
import { colour, smoothstep } from '../../core/math.js';
import { scene } from '../../core/stage.js';
import { state } from '../../core/state.js';
import { chunks } from './rock.js';
import { bridgeGap, BRIDGES, centreAt, CHUNK, MOUTH, seaOn, slopeAt } from './route.js';
import { RULES } from './rules.js';
import { run } from '../../scoring/run.js';
// Amber corners mark the way under each bridge while you have control
const marks3D = BRIDGES.map((B) => {
  const r = B.room,
    b = new Build(),
    c = (r.lo + r.hi) / 2,
    w = Math.min(24, (r.hi - r.lo) / 2 + 4),
    y1 = r.top(w * 0.8) + 3,
    y0 = 11,
    col = colour('#ffffff');
  for (const s of [-1, 1])
    for (const [y, d] of [
      [y0, 1],
      [y1, -1],
    ]) {
      b.box(6, 0.42, 0.42, c + s * (w - 3), y, 0, col);
      b.box(0.42, 6, 0.42, c + s * w, y + d * 3, 0, col);
    }
  const m = new THREE.Mesh(
      b.geometry(),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(1.9, 1.05, 0.36),
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
      }),
    ),
    th = Math.atan2(slopeAt(B.z), 1);
  m.rotation.y = th;
  m.position.set(centreAt(B.z) - Math.sin(th) * 9, 0, B.z - Math.cos(th) * 9);
  m.visible = false;
  chunks[Math.floor(B.z / CHUNK)].add(m);
  return m;
});
const lineMark = (() => {
  const b = new Build(),
    w = colour('#ffffff');
  for (const s of [-1, 1]) {
    b.box(1, 44, 1, s * 30, 29, 0, w);
    b.box(9, 1, 1, s * 26, 51, 0, w);
    b.box(9, 1, 1, s * 26, 7, 0, w);
  }
  const m = new THREE.Mesh(
    b.geometry(),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.55, 1.7, 1.0),
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  m.position.set(centreAt(MOUTH), 0, MOUTH);
  m.rotation.y = Math.atan2(slopeAt(MOUTH), 1);
  m.visible = false;
  scene.add(m);
  return m;
})();
const AMBER = new THREE.Color(1.9, 1.05, 0.36),
  GREEN = new THREE.Color(0.55, 1.7, 1.0);
export function stepMarks() {
  lineMark.visible = seaOn && state.manual && run.ready && state.mode !== 'flyby';
  marks3D[1].material.color.copy(run.on && run.lap >= RULES.laps ? GREEN : AMBER);
  BRIDGES.forEach((B, i) => {
    const g = bridgeGap(B),
      m = marks3D[i];
    m.visible = state.manual && g < 900 && state.mode !== 'flyby';
    if (m.visible) m.material.opacity = (1 - smoothstep(g, 420, 900)) * smoothstep(g, 8, 70) * 0.85;
  });
}
