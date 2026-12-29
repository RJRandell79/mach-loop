import * as THREE from 'three';
import { glslVec3 } from '../core/math.js';
import { DISC } from './sun.js';
export const HAZE = `
vec3 hazeCol(vec3 d){
  float s = dot(normalize(d), ${glslVec3(DISC)});
  vec3 c = mix(vec3(.29,.21,.31), vec3(.86,.40,.20), pow(clamp(s*.5+.5,0.,1.), 2.2));
  return c + vec3(1.,.55,.22)*pow(max(s,0.), 14.)*.55;
}`;
/* The evening over open country (see valley.ts). valleyHaze is the colour of the air low down, and valleySky the whole
   sky without its clouds, which the water reflects too. */
export const VALLEY_HAZE = `
vec3 valleyHaze(vec3 d){
  float s = dot(normalize(d), ${glslVec3(DISC)}), t = pow(clamp(s*.5+.5,0.,1.), 2.2);
  return mix(vec3(.36,.24,.30), vec3(1.80,.59,.25), t) + vec3(.2,.36,.13)*pow(max(s,0.), 10.);
}
// What lies between you and the ground. Towards the sun it's much dimmer than the sky, or dark hillsides wash out just where the
// markers are hardest to see
vec3 valleyAir(vec3 d){ float s = max(dot(normalize(d), ${glslVec3(DISC)}),0.); return valleyHaze(d)*(1.-.68*s*s); }
vec3 valleySky(vec3 d){
  float s = dot(d, ${glslVec3(DISC)}), h = max(d.y,0.), warm = .72+.55*(s*.5+.5);
  vec3 c = mix(valleyHaze(d), vec3(.47,.255,.345)*warm, smoothstep(.03,.24,h));
  c = mix(c, vec3(.192,.145,.268)*warm, smoothstep(.16,.46,h));
  return mix(c, vec3(.060,.080,.205), smoothstep(.40,.95,h));
}`;
// Fog keeps FogExp2 falloff but takes its colour from the sky in that direction.
export const SC = THREE.ShaderChunk;
SC.fog_pars_vertex = `#ifdef USE_FOG\nvarying vec3 vFogDir;\n#endif`;
SC.fog_vertex = `#ifdef USE_FOG\nvFogDir = mvPosition.xyz * mat3(viewMatrix);\n#endif`;
SC.fog_pars_fragment = `#ifdef USE_FOG\nuniform vec3 fogColor; varying vec3 vFogDir;
#ifdef FOG_EXP2
uniform float fogDensity;
${HAZE}
#else
uniform float fogNear, fogFar;
${VALLEY_HAZE}
#endif
#endif`;
// A world with plain Fog gets air in layers instead: "near" is how fast it thickens with distance, and "far" is mist that
// thins out with height, added up all along the line of sight.
SC.fog_fragment = `#ifdef USE_FOG
#ifdef FOG_EXP2
  float fogD = length(vFogDir)*fogDensity;
  gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeCol(vFogDir)*fogColor, 1.-exp(-fogD*fogD));
#else
  float fogL = length(vFogDir), fogD = fogL*fogNear, fogRise = vFogDir.y/260.;
  float mist = fogFar*exp(-max(cameraPosition.y,0.)/260.)*fogL*(abs(fogRise) < .01 ? 1. : (1.-exp(-fogRise))/fogRise);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, valleyAir(vFogDir)*fogColor, 1.-exp(-fogD*fogD-mist));
#endif
#endif`;
