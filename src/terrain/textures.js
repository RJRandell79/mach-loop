import * as THREE from 'three';
import { TOUCH } from '../core/device.js';
import { renderer } from '../core/stage.js';
import { NOISE } from './material.js';
/* ───────────────────────── Rock and soil textures ──────────────────────
   Drawn once on the graphics chip at load: R = tone, G/B = surface slope, A = crevices. Both tile.     */
const bake = (body, size = TOUCH ? 768 : 1024) => {
  const rt = new THREE.WebGLRenderTarget(size, size, {
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    depthBuffer: false,
    anisotropy: TOUCH ? 4 : 8,
  });
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      depthTest: false,
      vertexShader: `varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader: `varying vec2 vU; ${NOISE}
    vec2 h22(vec2 p){ return vec2(h21(p),h21(p+37.7)); }
    float n2(vec2 p,vec2 q){ vec2 i=floor(p),f=p-i; f=f*f*f*(f*(f*6.-15.)+10.); vec2 a=mod(i,q),b=mod(i+1.,q); return mix(mix(h21(a),h21(vec2(b.x,a.y)),f.x),mix(h21(vec2(a.x,b.y)),h21(b),f.x),f.y); }
    float fb(vec2 u,float s){ float a=.5,r=0.; for(int i=0;i<7;i++){ r+=a*n2(u*s,vec2(s)); s*=2.; a*=.5; } return r; }
    vec3 vor(vec2 p,vec2 q){ vec2 i=floor(p),f=p-i; float a=9.,b=9.,id=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),c=mod(i+g,q),o=g+.12+.76*h22(c)-f; float d=dot(o,o); if(d<a){ b=a; a=d; id=h21(c+9.); } else if(d<b) b=d; } return vec3(sqrt(a),sqrt(b),id); }
    ${body}
    void main(){ float e=1./${size}.; vec2 c=ht(vU); float x=ht(vU+vec2(e,0.)).x-c.x, y=ht(vU+vec2(0.,e)).x-c.x; vec2 n=clamp(-vec2(x,y)*SLOPE,-1.,1.); gl_FragColor=vec4(clamp(c.x,0.,1.),n*.5+.5,c.y); }`,
    }),
  );
  const s = new THREE.Scene();
  s.add(m);
  renderer.setRenderTarget(rt);
  renderer.render(s, new THREE.Camera());
  renderer.setRenderTarget(null);
  m.geometry.dispose();
  m.material.dispose();
  return rt.texture;
};
export const tRock = {
  value: bake(`
  #define SLOPE 20.
  float rd(vec2 u,vec2 q){ return 1.-abs(2.*n2(u*q,q)-1.); }
  vec2 ht(vec2 u){ vec2 w=u+.05*(vec2(fb(u+.3,4.),fb(u+.7,4.))-.5)+.012*(vec2(fb(u+.1,17.),fb(u+.9,17.))-.5); float f=fb(u,4.), g=fb(u+.45,13.);
    float j=pow(rd(w,vec2(11.,2.)),9.)*smoothstep(.42,.62,n2(u*vec2(6.,3.)+.5,vec2(6.,3.)))+.6*pow(rd(w+.37,vec2(27.,6.)),8.)*smoothstep(.4,.65,n2(u*vec2(9.,5.),vec2(9.,5.)));
    float b1=n2(vec2(w.x*2.,w.y*17.),vec2(2.,17.)), b2=n2(vec2(w.x*4.,w.y*53.),vec2(4.,53.)), b3=n2(vec2(w.x*9.,w.y*131.),vec2(9.,131.)); b1=smoothstep(.3,.7,b1); b2=smoothstep(.3,.7,b2);
    float h=f*.46+g*.22+b1*.13+b2*.09+b3*.05-j*.13; return vec2(h+.03,1.-.75*clamp(j,0.,1.)); }`),
};
export const tSoil = {
  value: bake(`
  #define SLOPE 20.
  vec2 ht(vec2 u){ float f=fb(u,5.); vec3 a=vor(u*26.,vec2(26.)), b=vor(u*71.,vec2(71.)); float p=step(.90,a.z)*smoothstep(.40,.20,a.x)*(.4+6.*(a.z-.9)), q=step(.80,b.z)*smoothstep(.42,.15,b.x)*(.3+3.5*(b.z-.8)), gr=fb(u+.8,31.);
    float s=smoothstep(.30,.70,fb(u+.5,11.)); return vec2(f*.60+gr*.22+p*.20+q*.10+.06,s); }`),
};
export const tWave = {
  value: bake(
    `
  #define SLOPE 14.
  vec2 ht(vec2 u){ vec2 w=u+.05*(vec2(fb(u+.2,3.),fb(u+.6,3.))-.5); return vec2(fb(w,5.)*.7+.3*fb(w.yx+.31,9.),1.); }`,
    512,
  ),
};
/* Walled fields, FIELDS of them each way before the pattern repeats: R = distance from the wall, up to a quarter of a field,
   A = a number of its own for each field. The game makes them up; no map shows them. Working this out for every pixel cost
   more than everything else about the ground, and a drawn one also blurs properly in the distance instead of breaking into dashes. */
export const FIELDS = 24;
export const tFields = {
  value: bake(
    `
  #define SLOPE 0.
  vec2 ht(vec2 u){ vec2 p=u*${FIELDS}., i=floor(p), f=p-i; float a=9., b=9., id=0.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y), c=mod(i+g,${FIELDS}.), o=g+.15+.7*vec2(h21(c),h21(c+31.7))-f;
      float d=max(abs(o.x),abs(o.y))*.6+length(o)*.4; if(d<a){ b=a; a=d; id=h21(c+7.3); } else if(d<b) b=d; }
    return vec2((b-a)*4.,id); }`,
    1024,
  ),
};
