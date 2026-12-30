import * as THREE from 'three';
import { exterior } from '../aircraft/f15/model.js';
import { jetLight } from '../aircraft/f15/paint.js';
import { TOUCH } from '../core/device.js';
import { on } from '../core/events.ts';
import { clamp, damp, lerp, rightOf, rng, smoothstep, TAU, Vector3, wobble } from '../core/math.js';
import { world } from '../core/mission.ts';
import { scene } from '../core/stage.js';
import { BASE, pose, state } from '../core/state.js';
import { NOISE } from '../terrain/material.js';
/* ───────────────────────── Spray and vapour ────────────────────────────
   One pool of soft, sunlit puffs does three jobs: river spray and dust when the jet is low, and the cloud
   that tears off the wings in hard turns.                                                             */
// Two looks side by side: smooth cloud for vapour and dust, and a grainy burst of droplets for water
const mistTex = (() => {
  const n = 256,
    c = document.createElement('canvas');
  c.width = n * 2;
  c.height = n;
  const q = c.getContext('2d'),
    r = rng(31),
    dot = (x, y, R, a) => {
      const g = q.createRadialGradient(x, y, 0, x, y, R);
      g.addColorStop(0, `rgba(255,255,255,${a})`);
      g.addColorStop(0.5, `rgba(255,255,255,${a * 0.55})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      q.fillStyle = g;
      q.fillRect(x - R, y - R, R * 2, R * 2);
    };
  for (let i = 0; i < 90; i++) {
    const a = r() * TAU,
      d = Math.pow(r(), 0.7) * 66;
    dot(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 18 + r() * 36, 0.15);
  }
  // Ragged clumps of water at random, with no centre or spokes, so a single puff still looks like spray when nothing is blurred
  const gs = () => (r() + r() + r() - 1.5) * 0.9;
  for (let k = 0; k < 17; k++) {
    const a = r() * TAU,
      d = Math.sqrt(r()) * 62,
      X = 384 + Math.cos(a) * d,
      Y = 128 + Math.sin(a) * d,
      R = 14 + r() * 24,
      th = r() * TAU,
      e = 0.35 + r() * 0.4,
      put = (f, sz, al) => {
        const u = gs() * R * f,
          w = gs() * R * f * e,
          x = X + u * Math.cos(th) - w * Math.sin(th),
          y = Y + u * Math.sin(th) + w * Math.cos(th),
          q = Math.hypot(x - 384, y - 128) / 118;
        if (q < 1) dot(x, y, sz, al * (1 - q * q));
      };
    for (let i = 0; i < 16; i++) put(1.3, 9 + r() * 17, 0.085);
    for (let i = 0; i < 34; i++) put(1.8, 2 + r() * 4.5, 0.16);
    for (let i = 0; i < 34; i++) put(2.7, 0.8 + r() * 1.5, 0.5);
  }
  const t = new THREE.CanvasTexture(c);
  t.generateMipmaps = true;
  return t;
})();
const N_M = TOUCH ? 520 : 900,
  mP = new Float32Array(N_M * 3),
  mA = new Float32Array(N_M * 4),
  mC = new Float32Array(N_M * 4),
  mist = Array.from({ length: N_M }, () => ({ v: new Vector3(), age: 9, life: 1, s0: 1, s1: 2, a: 0, g: 0, drag: 1 }));
const mistGeo = new THREE.BufferGeometry();
mistGeo.setAttribute('position', new THREE.BufferAttribute(mP, 3));
mistGeo.setAttribute('aM', new THREE.BufferAttribute(mA, 4));
mistGeo.setAttribute('color', new THREE.BufferAttribute(mC, 4));
const mistMesh = new THREE.Points(
  mistGeo,
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uMap: { value: mistTex }, uH: { value: 800 } },
    vertexShader: `attribute vec4 aM; attribute vec4 color; varying vec4 vC; varying vec2 vR; varying float vA; uniform float uH; void main(){ vec4 m=modelViewMatrix*vec4(position,1.); float d=-m.z; vC=color; vA=aM.y*smoothstep(1.2,7.,d); vR=vec2(cos(aM.z),sin(aM.z)); gl_Position=projectionMatrix*m; if(aM.y<=0.) gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=min(uH*aM.x*projectionMatrix[1][1]*.5/max(d,.5),uH*.42); }`,
    fragmentShader: `uniform sampler2D uMap; varying vec4 vC; varying vec2 vR; varying float vA; void main(){ vec2 p=gl_PointCoord-.5; if(dot(p,p)>.25) discard; p=vec2(p.x*vR.x-p.y*vR.y,p.x*vR.y+p.y*vR.x)+.5; float a=min(1.,texture2D(uMap,vec2(p.x*.5+vC.a*.5,p.y)).a*vA); if(a<.004) discard; gl_FragColor=vec4(vC.rgb,a); }`,
  }),
);
mistMesh.frustumCulled = false;
mistMesh.renderOrder = 4;
scene.add(mistMesh);
let mi = 0,
  sprayGap = 0,
  vapGap = 0;
function puff(x, y, z, o) {
  const i = (mi = (mi + 1) % N_M),
    m = mist[i];
  mP[i * 3] = x;
  mP[i * 3 + 1] = y;
  mP[i * 3 + 2] = z;
  Object.assign(m, o, { age: o.age || 0 });
  m.v.set(o.vx, o.vy, o.vz);
  mA[i * 4 + 2] = Math.random() * TAU;
  mC[i * 4] = o.c[0];
  mC[i * 4 + 1] = o.c[1];
  mC[i * 4 + 2] = o.c[2];
  mC[i * 4 + 3] = o.w ? 1 : 0;
}
// Vapour sheets that cling to the top of each wing
export const sheetU = { uT: { value: 0 }, uP: { value: 0 }, uC: { value: new THREE.Color() } },
  sheetMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: sheetU,
    vertexShader: `varying vec2 vU; varying float vL; attribute float aL; void main(){ vU=uv; vL=aL; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform float uT,uP; uniform vec3 uC; varying vec2 vU; varying float vL; ${NOISE} void main(){ vec2 p=vec2(vU.x*7.+vL*3.7,vU.y*3.2-uT*7.5+vL*5.); float n=pn(p,4096.)*.55+pn(p*vec2(2.3,2.1)+7.,4096.)*.3+pn(p*vec2(5.1,4.3)+3.,4096.)*.15;
    float edge=smoothstep(0.,.10,vU.y)*(1.-smoothstep(.42,1.,vU.y))*smoothstep(0.,.14,vU.x)*(1.-smoothstep(.82,1.,vU.x)), a=edge*smoothstep(.66-uP*.42,.86-uP*.18,n+.10*(1.-vU.y))*uP; if(a<.005) discard; gl_FragColor=vec4(uC*(.86+.3*n),a*(.62-.14*vL)); }`,
  });
for (const s of [1, -1])
  for (let l = 0; l < 3; l++) {
    const g = new THREE.PlaneGeometry(1, 1, 10, 12),
      p = g.attributes.position,
      u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const a = u.getX(i),
        t = u.getY(i),
        x = lerp(2.0, 6.35, a),
        le = 0.25 - (x - 1.9) * 1.0,
        te = -6.6 - l * 0.5;
      p.setXYZ(
        i,
        s * x,
        0.6 - 0.02 * (x - 2) + (0.1 + l * 0.2) * Math.sin(Math.pow(t, 0.6) * Math.PI) * (1 - 0.35 * a) + t * 0.12 * l,
        lerp(le, te, t),
      );
    }
    g.setAttribute('aL', new THREE.Float32BufferAttribute(new Float32Array(p.count).fill(l), 1));
    const m = new THREE.Mesh(g, sheetMat);
    m.renderOrder = 4;
    m.frustumCulled = false;
    exterior.add(m);
  }
const _p = new Vector3(),
  _r = new Vector3(),
  sunTint = [1, 1, 1],
  shadeTint = (sh, k = 1) => {
    sunTint[0] = lerp(0.5, 1.35, sh) * k;
    sunTint[1] = lerp(0.455, 1.03, sh) * k;
    sunTint[2] = lerp(0.47, 0.82, sh) * k;
    return sunTint;
  };
export function stepMist(dt) {
  const v = BASE * state.speed,
    rnd = Math.random,
    sh = clamp((jetLight.value.x - 0.36) / 0.64, 0, 1);
  for (let i = 0; i < N_M; i++) {
    const m = mist[i],
      k = i * 3;
    if (m.age >= 1) {
      mA[i * 4 + 1] = 0;
      continue;
    }
    m.age += dt / m.life;
    const f = Math.exp(-m.drag * dt);
    m.v.x *= f;
    m.v.z *= f;
    m.v.y = m.v.y * f - m.g * dt;
    mP[k] += m.v.x * dt;
    mP[k + 1] += m.v.y * dt;
    mP[k + 2] += m.v.z * dt;
    const a = Math.min(m.age, 1);
    mA[i * 4] = lerp(m.s0, m.s1, Math.sqrt(a));
    mA[i * 4 + 1] = m.a * Math.min(1, a * 9) * Math.pow(1 - a, 1.4);
  }
  // Low over the river the wash lifts two plumes of spray; over sand it lifts dust
  rightOf(Math.atan2(pose.fwd.x, pose.fwd.z), _r);
  const gy = world.groundAt(pose.pos.x - pose.fwd.x * 7, pose.pos.z - pose.fwd.z * 7),
    wet = world.isWater(pose.pos.x - pose.fwd.x * 7, pose.pos.z - pose.fwd.z * 7),
    clr = pose.pos.y - Math.max(0, gy),
    force = (1 - smoothstep(clr, wet ? 6 : 5, wet ? 23 : 15)) * Math.min(1.25, 0.45 + state.speed * 0.55);
  state.spray = force;
  if (force > 0.02) {
    sprayGap += v * dt;
    const step = ((TOUCH ? 1.25 : 0.62) * Math.max(1, state.speed)) / (0.35 + 0.65 * force);
    while (sprayGap > step) {
      sprayGap -= step;
      for (const s of [-1, 1]) {
        const along = rnd() * 24,
          back = along - 15 + sprayGap,
          off = s * (2.2 + along * 0.34 + rnd() * (2 + along * 0.12)),
          x = pose.pos.x - pose.fwd.x * back + _r.x * off,
          z = pose.pos.z - pose.fwd.z * back + _r.z * off,
          g = world.groundAt(x, z),
          w = world.isWater(x, z),
          y = Math.max(0, g) + 0.3 + rnd() * (1.2 + along * 0.22) * force,
          fine = w && rnd() < 0.42,
          out = s * (5 + rnd() * 10) * force,
          up = (w ? (fine ? 16 : 10) + rnd() * (fine ? 16 : 13) : 3 + rnd() * 6) * force;
        if (
          w &&
          world.groundAt(x + (pose.fwd.x * v * 0.6 + _r.x * out) * 0.5, z + (pose.fwd.z * v * 0.6 + _r.z * out) * 0.5) >
            (g > 0.1 ? g : 0) + 0.5
        )
          continue; // river spray stays over the river
        puff(x, y, z, {
          vx: pose.fwd.x * v * 0.6 + _r.x * out,
          vy: up,
          vz: pose.fwd.z * v * 0.6 + _r.z * out,
          life: (fine ? 0.55 : w ? 0.95 : 1.5) + rnd() * 0.6,
          w,
          s0: fine ? 0.9 : 2.4,
          s1: fine ? 3.0 : (w ? 7 : 9) * (0.7 + rnd() * 0.6),
          a: (fine ? 1.25 : w ? 0.95 : 0.34) * Math.min(1, force + 0.15),
          g: fine ? 22 : w ? 11 : 1.5,
          drag: fine ? 0.8 : 1.2,
          c: w ? shadeTint(sh, 0.92) : [lerp(0.17, 0.62, sh), lerp(0.115, 0.38, sh), lerp(0.09, 0.22, sh)],
        });
      }
    }
  }
  // Wing vapour builds with g and with speed, and flickers as the air tumbles
  const load = Math.max(
      Math.abs(Math.tan(clamp(state.roll, -1.28, 1.28))) - 0.85,
      Math.abs(state.pitchRate) * 0.9 - 0.5,
    ),
    want =
      clamp(load * 0.75, 0, 1) * clamp(0.35 + state.speed * 0.65, 0.5, 1.2) * (1 + 0.25 * wobble(state.t * 3.1, 6));
  state.vap = damp(state.vap || 0, clamp(want, 0, 1), want > (state.vap || 0) ? 7 : 4, dt);
  sheetU.uT.value = state.t % 500;
  sheetU.uP.value = state.vap;
  const c = shadeTint(sh);
  sheetU.uC.value.setRGB(c[0], c[1], c[2]);
  if (state.vap > 0.22) {
    vapGap += dt * (TOUCH ? 150 : 280);
    while (vapGap > 1) {
      vapGap--;
      const s = rnd() < 0.5 ? -1 : 1,
        x = 2 + Math.pow(rnd(), 0.8) * 4.2,
        z = 0.1 - (x - 1.9) - rnd() * 2.6;
      _p.set(s * x, 0.72 + rnd() * 0.35, z - 1.2)
        .applyQuaternion(pose.quat)
        .add(pose.pos)
        .addScaledVector(pose.fwd, -rnd() * v * dt);
      puff(_p.x, _p.y, _p.z, {
        vx: pose.fwd.x * v * 0.8,
        vy: pose.fwd.y * v * 0.8 + 1,
        vz: pose.fwd.z * v * 0.8,
        life: 0.13 + rnd() * 0.15,
        s0: 1.3,
        s1: 3.0 + rnd() * 1.6,
        a: 0.34 * smoothstep(state.vap, 0.2, 0.8),
        g: 0,
        drag: 1.6,
        c,
      });
    }
  }
  mistGeo.attributes.position.needsUpdate =
    mistGeo.attributes.aM.needsUpdate =
    mistGeo.attributes.color.needsUpdate =
      true;
}

on('cut', () => {
  for (const m of mist) m.age = 1;
});
on('shift', (dz) => {
  for (let i = 0; i < N_M; i++) mP[i * 3 + 2] += dz;
});
on('resize', (h) => {
  mistMesh.material.uniforms.uH.value = h;
});
