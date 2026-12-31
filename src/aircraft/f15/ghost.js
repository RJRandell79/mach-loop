import * as THREE from 'three';
import { exterior, hinge } from './model.js';
import { on } from '../../core/events.ts';
import { smoothstep } from '../../core/math.js';
import { _a, _m, _q, _s, _u, UP, Zax } from '../../core/scratch.js';
import { camera, scene } from '../../core/stage.js';
import { pose, state } from '../../core/state.js';
import { moving } from '../../effects/blur.js';
import { glow } from '../../effects/glow.js';
import { raceBest, whereWas } from '../../scoring/replay.ts';
import { run } from '../../scoring/run.js';
/* Your best run, flying alongside: the same jet, pale and see-through. It fades as you get close, so it never blocks
   the way, and carries a light so that you can still pick it out when it's a long way ahead. */
const ghost = new THREE.Group(),
  light = glow(new THREE.Color(0.35, 0.85, 1.25), 1),
  at = { x: 0, y: 0, z: 0, h: 0, climb: 0, roll: 0 },
  skin = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: { uA: { value: 0 } },
    vertexShader: `varying vec3 vN,vV; void main(){ vec4 p = modelViewMatrix*vec4(position,1.); vN = normalMatrix*normal; vV = -p.xyz; gl_Position = projectionMatrix*p; }`,
    fragmentShader: `varying vec3 vN,vV; uniform float uA; void main(){ float rim = pow(1.-abs(dot(normalize(vN),normalize(vV))),2.); gl_FragColor = vec4(mix(vec3(.20,.42,.55),vec3(.75,1.25,1.5),rim),uA*(.34+.5*rim));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
// The light hides what's behind its middle, so that the motion blur can tell it from the ground and leave it sharp
light.material.depthWrite = true;
light.material.alphaTest = 0.12;
ghost.visible = light.visible = false;
ghost.renderOrder = 3;
scene.add(ghost, light);
let made = false;
function make() {
  if (made) return;
  made = true;
  // with the tail and ailerons straight
  const hinged = [1, -1].flatMap((side) => hinge[side]),
    was = hinged.map((h) => h.quaternion.clone());
  for (const h of hinged) h.quaternion.identity();
  exterior.updateMatrixWorld(true);
  const home = new THREE.Matrix4().copy(exterior.matrixWorld).invert();
  exterior.traverse((m) => {
    // the airframe only: no flames, discs, lights or shadows
    if (!m.isMesh || !m.castShadow) return;
    const copy = new THREE.Mesh(m.geometry, skin);
    copy.matrixAutoUpdate = false;
    copy.matrix.multiplyMatrices(home, m.matrixWorld);
    copy.renderOrder = 3;
    ghost.add(copy);
  });
  hinged.forEach((h, i) => h.quaternion.copy(was[i]));
  exterior.updateMatrixWorld(true);
}
on('prepare', make);
export const ghostAt = () => ({ on: light.visible, close: !ghost.visible, at: ghost.position.toArray() });
export function stepGhost() {
  const racing = raceBest && run.on && state.flying && !state.crashed && whereWas(run.t, at);
  ghost.visible = light.visible = racing;
  moving.w = 0;
  if (!racing) return;
  make();
  ghost.position.set(at.x, at.y, at.z);
  _a.set(Math.sin(at.h) * Math.cos(at.climb), Math.sin(at.climb), Math.cos(at.h) * Math.cos(at.climb));
  _s.crossVectors(UP, _a).normalize();
  _u.crossVectors(_a, _s);
  ghost.quaternion
    .setFromRotationMatrix(_m.makeBasis(_s, _u, _a))
    .multiply(_q.setFromAxisAngle(Zax, at.roll))
    .multiply(_q.setFromAxisAngle(_s.set(1, 0, 0), -0.035));
  const apart = ghost.position.distanceTo(pose.pos),
    seen = ghost.position.distanceTo(camera.position),
    clear = smoothstep(apart, 16, 60) * smoothstep(seen, 20, 70);
  skin.uniforms.uA.value = 0.2 + 0.8 * clear;
  if (apart < 12 || seen < 12) ghost.visible = false;
  light.position.copy(ghost.position).addScaledVector(_a, -9);
  light.scale.setScalar(Math.min(30, 2.5 + seen * 0.011));
  light.material.opacity = 0.9 * smoothstep(seen, 60, 260);
  moving.set(...ghost.position, seen < 12 ? 0 : 11 + light.scale.x / 2);
}
