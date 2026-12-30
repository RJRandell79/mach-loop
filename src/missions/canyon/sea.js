import * as THREE from 'three';
import { waterU } from './river.js';
import { canyonRoot, MOUTH } from './route.js';
import { GX, GZ, MX0 } from './shore.js';
import { tWave } from '../../terrain/textures.js';
import { DISC } from '../../weather/sun.js';
/* Open water: long swells, wind ripple, whitecaps, a path of sunlight and surf along the shore */
export const seaU = {
  uTime: waterU.uTime,
  uJet: waterU.uJet,
  uDir: waterU.uDir,
  tWave,
  tShore: { value: null },
  ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
};
const seaMat = new THREE.ShaderMaterial({
  fog: true,
  uniforms: seaU,
  vertexShader: `varying vec3 vWp;
    #include <fog_pars_vertex>
    void main(){ vec3 w=(modelMatrix*vec4(position,1.)).xyz; w.z=min(w.z,${MOUTH.toFixed(1)}); vWp=w; vec4 mvPosition=viewMatrix*vec4(w,1.); gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
    }`,
  fragmentShader: `uniform float uTime; uniform vec3 uJet; uniform vec2 uDir; uniform sampler2D tWave,tShore; varying vec3 vWp;
    #include <fog_pars_fragment>
    vec2 swell(vec2 p,vec2 d,float k,float w,float a){ float f=dot(p,d)*k-uTime*w; return d*a*(cos(f)+.35*cos(2.*f+.6)); }
    void main(){
      vec3 V=cameraPosition-vWp; float dist=length(V); V/=dist; vec2 p=vWp.xz; float nr=exp(-dist*.0040), mid=exp(-dist*.0011), T=uTime;
      vec2 warp=(texture2D(tWave,p*.0011+T*.0008).gb-.5)*90.;
      vec2 sl=(swell(p+warp,vec2(-.26,.966),.082,.90,.075)+swell(p+warp*1.3,vec2(.42,.907),.137,1.16,.055)+swell(p-warp,vec2(-.75,.66),.23,1.5,.035))*(.25+.75*mid);
      vec2 q1=texture2D(tWave,p*vec2(.016,.011)+vec2(.010,-.018)*T).gb-.5, q2=texture2D(tWave,p*vec2(.047,.038)+vec2(-.022,-.040)*T+.3).gb-.5, q3=texture2D(tWave,p*vec2(.16,.13)+vec2(.05,-.09)*T+.7).gb-.5;
      sl+=q1*.42*(.3+.7*mid)+q2*.46*(.25+.75*nr)+q3*.40*nr;
      vec2 jw=p-uJet.xz, jd=vec2(jw.x*uDir.y-jw.y*uDir.x,dot(jw,uDir)); float low=(1.-smoothstep(8.,26.,uJet.y)), aft=max(-jd.y,0.), arm=abs(jd.x)-(1.6+aft*.12), wake=low*(exp(-arm*arm*.35)+.55*exp(-jd.x*jd.x*.06))*(1.-smoothstep(-8.,2.,jd.y))*exp(-aft*.013);
      sl+=wake*vec2(sin(jd.x*2.+T*30.),cos(jd.y*1.6))*.18;
      vec3 N=normalize(vec3(-sl.x,1.,-sl.y)), Rf=reflect(-V,N); float far=1.-mid; Rf.y=abs(Rf.y)+.03+.17*far; Rf=normalize(Rf);
      vec3 skyc=mix(hazeCol(Rf),vec3(.22,.20,.36),smoothstep(.03,.55,Rf.y));
      // Cliffs mirrored in the water near the shore, with the light of the canyon mouth between them
      float tz=(${(MOUTH - 150).toFixed(1)}-p.y)/max(Rf.z,.02), S=Rf.y*tz/165., gap=smoothstep(45.,110.,abs(p.x+Rf.x*tz-(${MX0.toFixed(1)}))); skyc=mix(skyc,vec3(.17,.095,.085),step(0.,tz)*step(.02,Rf.z)*(1.-smoothstep(.75,1.05,S))*gap*exp(-max(tz,0.)*.0016)*.8);
      float F=.02+.80*pow(clamp(1.-dot(N,V),0.,1.),4.6);
      float crest=clamp(.5+sl.y*2.2,0.,1.); vec3 body=mix(vec3(.010,.036,.050),vec3(.030,.098,.096),crest*crest*(.35+.65*mid));
      vec3 col=mix(body,skyc,F);
      vec2 az=normalize(${`vec2(${DISC.x.toFixed(4)},${DISC.z.toFixed(4)})`}); float a=max(dot(normalize(Rf.xz),az),0.), lane=pow(max(dot(normalize(-V.xz),az),0.),mix(26.,90.,far)), sp=texture2D(tWave,p*vec2(.11,.075)+vec2(.03,-.07)*T).r, sp2=texture2D(tWave,p*vec2(.021,.013)+vec2(-.012,.02)*T).r;
      col+=vec3(1.,.58,.27)*(pow(a,140.)*(1.-smoothstep(.02,.45,abs(Rf.y-${DISC.y.toFixed(3)})))*(1.1+1.5*nr)*smoothstep(.45,.78,sp*.62+sp2*.5)+lane*(.09+.80*far*smoothstep(.36,.66,sp2)))*1.15;
      float ch=texture2D(tWave,p*vec2(.05,.034)+vec2(.006,-.012)*T).r, big=texture2D(tWave,p*.0062+vec2(.002,-.004)*T).r;
      float fine=texture2D(tWave,p*vec2(.17,.10)+vec2(.02,-.05)*T).r, caps=smoothstep(.66,.84,ch*.55+big*.42+sl.y*.55)*smoothstep(.34,.66,fine)*.60*(.2+.8*mid);
      vec2 sv=vec2((p.x-(${(MX0 - GX).toFixed(1)}))/${(GX * 2).toFixed(1)},(p.y-(${(MOUTH - GZ).toFixed(1)}))/${GZ.toFixed(1)}); float inside=step(0.,sv.x)*step(sv.x,1.)*step(0.,sv.y), dep=mix(8.,8.-texture2D(tShore,sv).r*12.,inside);
      float surf=(1.-smoothstep(2.,7.4,dep+(ch-.5)*4.))*smoothstep(.25,.75,ch*.7+.5*sin(dep*1.5+T*1.1)*.5+.2)+(1.-smoothstep(.3,2.4,dep+(ch-.5)*2.));
      col=mix(col,vec3(.05,.12,.11),(1.-smoothstep(1.5,7.5,dep))*.4);
      float foam=clamp(caps+surf*.85+wake*smoothstep(.45,.75,ch+wake*.35)*1.2,0.,1.); col=mix(col,vec3(.66,.55,.50)*(.55+.6*lane),foam*(.35+.6*mid));
      gl_FragColor=vec4(col,1.);
      #include <fog_fragment>
    }`,
});
export const sea = new THREE.Mesh(new THREE.CircleGeometry(4950, 48).rotateX(-Math.PI / 2), seaMat);
sea.frustumCulled = false;
sea.visible = false;
canyonRoot.add(sea);
