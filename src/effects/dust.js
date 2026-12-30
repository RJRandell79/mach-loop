import * as THREE from 'three';
import { shot } from '../cameras/state.js';
import { TOUCH } from '../core/device.js';
import { rng, Vector3 } from '../core/math.js';
import { camera, scene } from '../core/stage.js';
import { pose, state } from '../core/state.js';
// Dust streaks that stretch with speed
const ND = TOUCH ? 90 : 150,
  dGeo = new THREE.BufferGeometry();
{
  const p = [],
    e = [],
    r = rng(5);
  for (let i = 0; i < ND; i++) {
    const q = [r(), r(), r()];
    p.push(...q, ...q);
    e.push(0, 1);
  }
  dGeo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  dGeo.setAttribute('aE', new THREE.Float32BufferAttribute(e, 1));
}
const dustU = { uC: { value: new Vector3() }, uV: { value: new Vector3() }, uO: { value: 0.3 } };
const dust = new THREE.LineSegments(
  dGeo,
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: dustU,
    vertexShader: `attribute float aE; uniform vec3 uC,uV; varying float vA; const vec3 B=vec3(80.,46.,150.); void main(){ vec3 p=mod(position*B-uC,B)-B*.5; float d=length(p); vA=(1.-aE)*(1.-smoothstep(30.,75.,d))*smoothstep(7.,18.,d); p+=uC-uV*aE; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `uniform float uO; varying float vA; void main(){ gl_FragColor=vec4(vec3(1.,.78,.55),clamp(vA,0.,1.)*uO); }`,
  }),
);
dust.frustumCulled = false;
scene.add(dust);

export function stepDust() {
  dustU.uC.value.copy(camera.position);
  dustU.uV.value.copy(pose.fwd).multiplyScalar(-(1 + 7 * state.speed));
  dustU.uO.value = state.playing ? 0.07 + 0.13 * state.speed : 0;
  dust.visible = !state.crashed && (state.mode !== 'flyby' || shot.kind === 'wing' || shot.kind === 'nose');
}
