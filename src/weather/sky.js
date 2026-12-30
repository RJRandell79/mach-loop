import * as THREE from 'three';
import { glslVec3 } from '../core/math.js';
import { scene } from '../core/stage.js';
import { NOISE } from '../terrain/material.js';
import { HAZE } from './haze.js';
import { DISC } from './sun.js';
/* Sky dome: gradient, sun, cirrus and hazy ridgelines */
export const skyU = { uSea: { value: 0 }, uHills: { value: 1 } };
export const sky = new THREE.Mesh(
  new THREE.SphereGeometry(4600, 48, 32),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyU,
    vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = (projectionMatrix*modelViewMatrix*vec4(position,1.)).xyww; }`,
    fragmentShader: `varying vec3 vD; uniform float uSea,uHills; ${HAZE} ${NOISE}
  float fb(vec2 p){ return pn(p,4096.)*.5+pn(p*2.1,4096.)*.27+pn(p*4.3,4096.)*.15+pn(p*8.9,4096.)*.08; }
  void main(){
    vec3 d = normalize(vD); float s = max(dot(d, ${glslVec3(DISC)}), 0.), h = max(d.y, 0.);
    vec3 hz = hazeCol(d);
    vec3 col = mix(hz, vec3(.50,.27,.33) + vec3(.35,.14,0.)*s*s, smoothstep(0., .26, h));
    col = mix(col, vec3(.075,.12,.31), smoothstep(.10, .78, h));
    vec2 p = d.xz/(d.y+.16);
    float c = 0.;
    if (d.y > .03) c = fb(vec2(p.x*.9+p.y*.5, p.y*2.6-p.x*1.2)+40.);
    c = smoothstep(.47, .78, c)*smoothstep(.03, .2, d.y);
    col = mix(col, vec3(.55,.30,.34) + vec3(1.1,.52,.2)*pow(s, 3.), c*.62);
    col += vec3(1.,.5,.2)*pow(s, 60.)*.7 + vec3(1.,.62,.3)*pow(s, 700.)*2.;
    col = mix(col, vec3(9.,5.4,2.4), smoothstep(.99945, .9997, s));
    vec2 q = normalize(d.xz);
    float r1 = -.01, r2 = -.01;
    if (uHills > 0. && d.y < .14) {
      float land = mix(1., smoothstep(-.05,.45,q.y), uSea)*uHills;
      r1 = (.035 + .10*fb(q*5.+20.))*land-(1.-land)*.01; r2 = (.012 + .085*fb(q*9.+60.))*land-(1.-land)*.01;
    }
    col = mix(col, mix(hz, vec3(.34,.20,.17), .16), (1.-smoothstep(-.0016,.0016,d.y-r1)));
    col = mix(col, mix(hz, vec3(.30,.17,.14), .24), (1.-smoothstep(-.0016,.0016,d.y-r2)));
    col = mix(col, hz, (1.-smoothstep(-.02,.03,d.y)));
    gl_FragColor = vec4(col, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`,
  }),
);
sky.renderOrder = 10; // after everything solid, at the very back, so it's only worked out where it shows
sky.frustumCulled = false;
scene.add(sky);
