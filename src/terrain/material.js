import { SC } from '../weather/haze.js';
export const NOISE = `
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float pn(vec2 p,float per){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); float a=mod(i.y,per),b=mod(i.y+1.,per);
  return mix(mix(h21(vec2(i.x,a)),h21(vec2(i.x+1.,a)),f.x),mix(h21(vec2(i.x,b)),h21(vec2(i.x+1.,b)),f.x),f.y); }`;
// Adds baked cliff shadow + ambient occlusion (aLight.xy) to any lit material.
export function litMaterial(
  mat,
  key,
  { uniform = null, albedo = '', uniforms = {}, pars = '', vpars = '', vert = '', normal = '' } = {},
) {
  mat.onBeforeCompile = (s) => {
    if (uniform) s.uniforms.uLight = uniform;
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\n${uniform ? 'uniform' : 'attribute'} vec2 ${uniform ? 'uLight' : 'aLight'}; varying vec2 vLit; varying vec3 vLp; ${vpars}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvLit = ${uniform ? 'uLight' : 'aLight'}; vLp = position; ${vert}`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vLit; varying vec3 vLp;\n${NOISE}\n${pars}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${albedo}`)
      .replace(
        '#include <lights_fragment_begin>',
        SC.lights_fragment_begin.replace(
          'getDirectionalLightInfo( directionalLight, directLight );',
          'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= vLit.x;',
        ),
      )
      .replace(
        '#include <opaque_fragment>',
        'outgoingLight = min(outgoingLight, vec3(40.));\n#include <opaque_fragment>',
      )
      .replace(
        '#include <lights_fragment_end>',
        '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= vLit.y;',
      );
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}
