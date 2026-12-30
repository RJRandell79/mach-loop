import * as THREE from 'three';
import { glslVec3, Vector3 } from '../../core/math.js';
import { groundAt, sunlit } from './geology.js';
import { chunks, tStrata } from './rock.js';
import { centreAt, CHUNKS, DZ, ROWS, slopeAt } from './route.js';
import { NOISE } from '../../terrain/material.js';
import { tRock, tWave } from '../../terrain/textures.js';
import { DISC, SUN } from '../../weather/sun.js';
/* River: flowing ripples that mirror the sky and the layered walls */
export const waterU = {
  uTime: { value: 0 },
  uJet: { value: new Vector3() },
  uDir: { value: new THREE.Vector2(0, 1) },
  tRock,
  tStrata,
  tWave,
  ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
};
export const waterMat = new THREE.ShaderMaterial({
  fog: true,
  uniforms: waterU,
  vertexShader: `attribute vec4 aW; varying vec4 vW; varying vec3 vLp, vWp;
    #include <fog_pars_vertex>
    void main(){ vW=aW; vLp=position; vWp=(modelMatrix*vec4(position,1.)).xyz; vec4 mvPosition=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
    }`,
  fragmentShader: `uniform float uTime; uniform vec3 uJet; uniform vec2 uDir; uniform sampler2D tRock,tStrata,tWave; varying vec4 vW; varying vec3 vLp, vWp;
    #include <fog_pars_fragment>
    ${NOISE}
    void main(){
      vec2 tan2 = normalize(vec2(vW.x,1.)), fl = tan2*uTime; vec3 V = cameraPosition-vWp; float dist = length(V); V /= dist;
      vec2 p = vLp.xz; float fd = exp(-dist*.0045), mid = smoothstep(2.,6.,vW.y);
      vec2 q1 = texture2D(tWave,(p-fl*5.).yx*vec2(.012,.030)).gb-.5, q2 = texture2D(tWave,(p-fl*3.4).yx*vec2(.044,.071)+.4).gb-.5, q3 = texture2D(tWave,(p-fl*7.).yx*vec2(.13,.17)+.7).gb-.5;
      vec2 sl = (q1.yx*.16+q2.yx*.20*(.35+.65*fd)+q3.yx*.20*fd)*(.55+.75*mid);
      vec2 jw = vWp.xz-uJet.xz, jd = vec2(jw.x*uDir.y-jw.y*uDir.x, dot(jw,uDir)); float low = (1.-smoothstep(8.,26.,uJet.y)), aft = max(-jd.y,0.), arm = abs(jd.x)-(1.6+aft*.12), wake = low*(exp(-arm*arm*.35)+.55*exp(-jd.x*jd.x*.06))*(1.-smoothstep(-8.,2.,jd.y))*exp(-aft*.013);
      sl += wake*vec2(sin(jd.x*2.+uTime*30.), cos(jd.y*1.6))*.18;
      vec3 N = normalize(vec3(sl.x,1.,sl.y)), Rf = reflect(-V,N); Rf.y = abs(Rf.y)+.015; Rf = normalize(Rf);
      // Where does the reflected ray meet the canyon wall, and which layer is there?
      float ac = Rf.x*tan2.y-Rf.z*tan2.x, t = (66.-sign(ac)*vW.w)/max(abs(ac),.03), S = Rf.y*t/150.; vec2 hit = p+Rf.xz*t;
      float tone = texture2D(tRock, vec2(hit.y*.012, S*1.8)).r, faces = smoothstep(-.35,.55,-sign(ac)*(${SUN.x.toFixed(3)}*tan2.y-${SUN.z.toFixed(3)}*tan2.x));
      vec3 wall = texture2D(tStrata, vec2(clamp(S,0.,.96),.5)).rgb*(.4+1.1*tone)*mix(vec3(.30,.27,.33), vec3(1.15,.80,.60), faces*smoothstep(.12,.75,S));
      vec3 skyc = mix(hazeCol(Rf), vec3(.30,.24,.36), smoothstep(.05,.7,Rf.y)), refl = mix(wall, skyc, smoothstep(.92,1.10,S+(tone-.5)*.1));
      refl = mix(refl, hazeCol(Rf), 1.-exp(-min(t,1500.)*.0009));
      float F = .045+.955*pow(clamp(1.-dot(N,V),0.,1.),4.2);
      vec3 body = mix(vec3(.020,.042,.034), vec3(.135,.108,.060), (1.-smoothstep(.4,5.2,vW.y)))*(.40+.95*vW.z);
      vec3 col = mix(body, refl, clamp(F,0.,.95));
      float gl = pow(max(dot(Rf, ${glslVec3(DISC)}),0.), 420.); col += vec3(1.,.60,.28)*gl*8.*vW.z;
      float edge = (1.-smoothstep(.05,.85,vW.y+(q2.x*2.+q1.y)*1.1)), ch = texture2D(tWave,(p-fl*4.).yx*vec2(.05,.12)).r;
      float foam = edge*smoothstep(.42,.70,ch)*.65 + wake*smoothstep(.45,.75,ch+wake*.35)*1.2;
      col = mix(col, vec3(.60,.52,.45)*(.30+.80*vW.z), clamp(foam,0.,1.)*(.25+.7*fd));
      gl_FragColor = vec4(col,1.);
      #include <fog_fragment>
    }`,
});
export function buildWater(ci) {
  const n = ROWS / CHUNKS / 2,
    w = 13,
    pos = [],
    att = [],
    idx = [];
  for (let r = 0; r <= n; r++) {
    const z = (ci * n + r) * DZ * 2,
      s = slopeAt(z),
      inv = Math.sqrt(1 + s * s);
    for (let i = 0; i < w; i++) {
      const d = ((i / (w - 1)) * 2 - 1) * 42,
        x = centreAt(z) + d * inv;
      pos.push(x, 0, z);
      att.push(s, -groundAt(x, z), sunlit(x, 1, z), d);
      if (r < n && i < w - 1) {
        const p = r * w + i;
        idx.push(p, p + w, p + 1, p + 1, p + w, p + w + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aW', new THREE.Float32BufferAttribute(att, 4));
  g.setIndex(idx);
  g.computeBoundingSphere();
  chunks[ci].add(new THREE.Mesh(g, waterMat));
}
