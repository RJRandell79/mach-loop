import * as THREE from 'three';
import { glslVec3 } from '../core/math.js';
import { scene } from '../core/stage.js';
import { bake } from '../terrain/textures.js';
import { VALLEY_HAZE } from './haze.js';
import { sky } from './sky.js';
import { DISC } from './sun.js';

/*
 * Evening over open country: violet overhead, gold towards the sun, broken cloud lit from one side, and air that thickens
 * with distance and low in the valleys. The canyon keeps the sky and haze it has always had.
 */

/** Cloud, drawn once at load, and it tiles. R: how thick. G and B: which way it faces. */
const tCloud = {
  value: bake(
    `
  #define SLOPE 16.
  vec2 ht(vec2 u){ vec2 w=u+.035*(vec2(fb(u+.2,5.),fb(u+.6,5.))-.5);
    vec3 a=vor(w*9.,vec2(9.)), b=vor(w*21.+.5,vec2(21.));
    float puff=1.-min(1.,a.x*1.25), small=1.-min(1.,b.x*1.3); vec3 c=vor(w*47.+.2,vec2(47.));
    return vec2(fb(w,5.)*.52+puff*.17+small*.15+(1.-min(1.,c.x*1.3))*.08+fb(w+.4,23.)*.20, 1.); }`,
  ),
};
const evening = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
  uniforms: { tCloud },
  vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = (projectionMatrix*modelViewMatrix*vec4(position,1.)).xyww; }`,
  fragmentShader: `varying vec3 vD; uniform sampler2D tCloud; ${VALLEY_HAZE}
  void main(){
    vec3 d = normalize(vD); float s = dot(d, ${glslVec3(DISC)}), near = max(s,0.), h = max(d.y,0.);
    vec3 col = valleySky(d);
    // A flat sheet of cloud overhead: broad and separate up high, thin streaks towards the horizon
    if (d.y > .015) {
      vec2 p = d.xz/(d.y+.16);
      vec4 a = texture2D(tCloud, p*.4+vec2(.20,.30)), b = texture2D(tCloud, p.yx*.083+.4);
      float thick = a.r+b.r-.62, body = smoothstep(.68,.76,thick), wisp = smoothstep(.57,.72,thick);
      vec2 way = normalize(vec2(${(DISC.x / (DISC.y + 0.16)).toFixed(4)},${(DISC.z / (DISC.y + 0.16)).toFixed(4)})-p);
      float lit = clamp(.60+dot(a.gb*2.-1.,way)*1.3-smoothstep(.74,.90,thick)*.35,0.,1.);
      vec3 shade = mix(vec3(.235,.150,.255), vec3(.58,.27,.24), near), gold = mix(vec3(1.25,.50,.33), vec3(2.2,1.05,.46), near*near);
      col = mix(col, mix(shade,gold,lit), max(body*.85,wisp*.36)*smoothstep(.015,.13,d.y));
    }
    col += vec3(1.,.5,.2)*pow(near,60.)*.7 + vec3(1.,.62,.3)*pow(near,700.)*2.;
    col = mix(col, vec3(9.,5.4,2.4), smoothstep(.99945,.9997,s));
    col *= 1.+(fract(52.983*fract(dot(gl_FragCoord.xy, vec2(.06711,.00584))))-.5)*.014; // a trace of grain, or the smooth parts show in bands
    gl_FragColor = vec4(col, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`,
});

/**
 * The air is a little darker than the sky behind, so that far hills keep their outline. The numbers aren't a real "near" and
 * "far": they're how fast it thickens with distance, and how much mist lies at sea level. See haze.js.
 */
const air = new THREE.Fog(new THREE.Color(0.74, 0.76, 0.86), 0.00007, 0.000026);
const before = { sky: sky.material, air: scene.fog };

/** Put this evening up, or put back what was there. */
export function showEvening(on: boolean): void {
  sky.material = on ? evening : before.sky;
  scene.fog = on ? air : before.air;
}
