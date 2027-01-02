import * as THREE from 'three';
import { NOZ, TIP } from '../aircraft/f15/model.js';
import { engines } from '../aircraft/f15/power.js';
import { on } from '../core/events.ts';
import { clamp, smoothstep, Vector3 } from '../core/math.js';
import { _a, _b, _s } from '../core/scratch.js';
import { scene } from '../core/stage.js';
import { BASE, pose, state } from '../core/state.js';
import { glowTex } from './glow.js';
import { sheetU } from './spray.js';
/* ───────────────────────── Trails and dust ─────────────────────────── */
const N_P = 360,
  pPos = new Float32Array(N_P * 3),
  pAge = new Float32Array(N_P * 3).fill(9), // how far through its life, how big, and how bright it was made
  pVel = Array.from({ length: N_P }, () => new Vector3());
const puffGeo = new THREE.BufferGeometry();
puffGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
puffGeo.setAttribute('aAge', new THREE.BufferAttribute(pAge, 3));
const puffs = new THREE.Points(
  puffGeo,
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uMap: { value: glowTex }, uH: { value: 800 } },
    vertexShader: `attribute vec3 aAge; varying float vA; varying float vR; uniform float uH; void main(){ vec4 m=modelViewMatrix*vec4(position,1.); float d=-m.z; vA=clamp(aAge.x,0.,1.); vR=smoothstep(9.,28.,d)*step(aAge.x,1.)*aAge.z; gl_Position=vR>0. ? projectionMatrix*m : vec4(2.,2.,2.,1.); gl_PointSize=min(uH*(.6+vA*2.2)*aAge.y/max(d,1.),uH*.09); }`,
    fragmentShader: `uniform sampler2D uMap; varying float vA,vR; void main(){ float a=texture2D(uMap,gl_PointCoord).a*pow(clamp(1.-vA,0.,1.),1.8)*vR; if(a<.004) discard; vec3 c=mix(vec3(1.6,.75,.3),vec3(.32,.22,.42),smoothstep(0.,.45,vA)); gl_FragColor=vec4(c,a*.26); }`,
  }),
);
puffs.frustumCulled = false;
scene.add(puffs);
let pi = 0,
  emitGap = 0;
// Wingtip vapour: a ribbon per wing, visible when pulling hard
const RN = 46,
  vapour = TIP.map((t) => {
    const g = new THREE.BufferGeometry(),
      idx = [];
    for (let i = 0; i < RN - 1; i++) {
      const p = i * 2;
      idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2);
    }
    g.setIndex(idx);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RN * 6), 3));
    g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(RN * 2), 1));
    g.setAttribute(
      'aE',
      new THREE.BufferAttribute(
        Float32Array.from({ length: RN * 2 }, (_, i) => (i % 2 ? -1 : 1)),
        1,
      ),
    );
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uC: { value: new THREE.Color(1, 0.86, 0.74) } },
        vertexShader: `attribute float aA; attribute float aE; varying float vA,vE; varying float vD; void main(){ vA=aA; vE=aE; vec4 m=modelViewMatrix*vec4(position,1.); vD=smoothstep(2.,14.,-m.z); gl_Position=projectionMatrix*m; }`,
        fragmentShader: `uniform vec3 uC; varying float vA,vD,vE; void main(){ float e=clamp(1.-vE*vE,0.,1.); gl_FragColor=vec4(uC,clamp(vA*vD,0.,1.)*e*e); }`,
      }),
    );
    m.frustumCulled = false;
    scene.add(m);
    return {
      tip: new Vector3(...t),
      mesh: m,
      pts: Array.from({ length: RN }, () => ({ p: new Vector3(), r: new Vector3(), a: 0 })),
      seeded: false,
    };
  });

export function stepTrails(dt) {
  const v = BASE * state.speed;
  // Exhaust puffs, spaced evenly along the path whatever the frame rate
  for (let i = 0; i < N_P; i++) {
    if (pAge[i * 3] > 1) continue;
    pAge[i * 3] += dt / (0.36 + 0.12 / state.speed);
    pPos[i * 3] += pVel[i].x * dt;
    pPos[i * 3 + 1] += pVel[i].y * dt;
    pPos[i * 3 + 2] += pVel[i].z * dt;
  }
  emitGap += v * dt;
  // None while the engines are easy. Each keeps the brightness it was made with, so a burst stays where it happened
  const gap = 1.3 * Math.max(1, state.speed),
    bright = smoothstep(engines.lit, 0.05, 1);
  while (emitGap > gap) {
    emitGap -= gap;
    for (const n of NOZ) {
      _a.set(...n);
      _a.z -= 1.5;
      _a.applyQuaternion(pose.quat).add(pose.pos).addScaledVector(pose.fwd, -emitGap);
      const i = (pi = (pi + 1) % N_P);
      pPos[i * 3] = _a.x;
      pPos[i * 3 + 1] = _a.y;
      pPos[i * 3 + 2] = _a.z;
      pAge[i * 3] = (emitGap / v) * 2;
      pAge[i * 3 + 1] = 0.8 + Math.random() * 0.5;
      pAge[i * 3 + 2] = bright;
      pVel[i]
        .copy(pose.fwd)
        .multiplyScalar(v * 0.12)
        .add(_b.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(5));
    }
  }
  puffGeo.attributes.position.needsUpdate = puffGeo.attributes.aAge.needsUpdate = true;
  // Vapour ribbons
  const pull =
    clamp(
      (Math.abs(state.roll) - 0.42) * 1.5 + Math.abs(state.rollRate) * 0.25 + Math.max(0, state.pitchRate) * 0.6,
      0,
      1,
    ) * 0.62;
  _s.set(1, 0, 0).applyQuaternion(pose.quat);
  for (const w of vapour) {
    _a.copy(w.tip).applyQuaternion(pose.quat).add(pose.pos);
    if (!w.seeded) {
      w.pts.forEach((q) => {
        q.p.copy(_a);
        q.r.copy(_s);
      });
      w.seeded = true;
    }
    if (_a.distanceTo(w.pts[1].p) > 3.2) {
      const last = w.pts.pop();
      last.p.copy(_a);
      last.r.copy(_s);
      last.a = pull;
      w.pts.unshift(last);
    }
    w.mesh.material.uniforms.uC.value.copy(sheetU.uC.value);
    w.pts[0].p.copy(_a);
    w.pts[0].r.copy(_s);
    w.pts[0].a = pull;
    const P = w.mesh.geometry.attributes.position,
      A = w.mesh.geometry.attributes.aA;
    w.pts.forEach((q, i) => {
      const h = 0.1 + 0.95 * Math.pow(i / RN, 0.8),
        f = q.a * Math.pow(1 - i / (RN - 1), 1.3);
      P.setXYZ(i * 2, q.p.x + q.r.x * h, q.p.y + q.r.y * h, q.p.z + q.r.z * h);
      P.setXYZ(i * 2 + 1, q.p.x - q.r.x * h, q.p.y - q.r.y * h, q.p.z - q.r.z * h);
      A.setX(i * 2, f);
      A.setX(i * 2 + 1, f);
    });
    P.needsUpdate = A.needsUpdate = true;
  }
}

for (const e of ['cut', 'crash'])
  on(e, () => {
    for (let i = 0; i < N_P; i++) pAge[i * 3] = 2;
    puffGeo.attributes.aAge.needsUpdate = true;
    for (const w of vapour) {
      w.seeded = false;
      w.mesh.geometry.attributes.aA.array.fill(0);
      w.mesh.geometry.attributes.aA.needsUpdate = true;
    }
  });
on('shift', (dz) => {
  for (let i = 0; i < N_P; i++) pPos[i * 3 + 2] += dz;
  for (const w of vapour) for (const q of w.pts) q.p.z += dz;
});
on('resize', (h) => {
  puffs.material.uniforms.uH.value = h;
});
