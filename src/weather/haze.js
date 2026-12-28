import * as THREE from 'three';
import { glslVec3 } from '../core/math.js';
import { DISC } from './sun.js';
export const HAZE = `
vec3 hazeCol(vec3 d){
  float s = dot(normalize(d), ${glslVec3(DISC)});
  vec3 c = mix(vec3(.29,.21,.31), vec3(.86,.40,.20), pow(clamp(s*.5+.5,0.,1.), 2.2));
  return c + vec3(1.,.55,.22)*pow(max(s,0.), 14.)*.55;
}`;
// Fog keeps FogExp2 falloff but takes its colour from the sky in that direction.
export const SC = THREE.ShaderChunk;
SC.fog_pars_vertex = `#ifdef USE_FOG\nvarying vec3 vFogDir;\n#endif`;
SC.fog_vertex = `#ifdef USE_FOG\nvFogDir = mvPosition.xyz * mat3(viewMatrix);\n#endif`;
SC.fog_pars_fragment = `#ifdef USE_FOG\nuniform vec3 fogColor; uniform float fogDensity; varying vec3 vFogDir;\n${HAZE}\n#endif`;
SC.fog_fragment = `#ifdef USE_FOG
  float fogD = length(vFogDir)*fogDensity;
  gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeCol(vFogDir)*fogColor, 1.-exp(-fogD*fogD));
#endif`;
