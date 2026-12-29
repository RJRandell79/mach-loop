import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import * as THREE from 'three';
import { jet } from '../aircraft/f15/model.js';
import { CALM, TOUCH } from '../core/device.js';
import { clamp } from '../core/math.js';
import { screenBox } from '../core/frame-box.ts';
import { camera } from '../core/stage.js';
import { state } from '../core/state.js';
/* ───────────────────────── Post-processing & sizing ────────────────── */
/* Motion blur. Each pixel is traced back to where it was a moment ago using its depth, and smeared along that
   path. The jet and cockpit are picked out by position and left sharp, and never bleed into the streaks. So is one
   other moving thing, inside the ball given by `moving`: its centre in the world, and its radius or 0 for none.

   Asking whether a sample belongs to one of them is the costly part. So the patch of screen each can cover is worked out
   first, and a streak that stays clear of both patches doesn't ask. */
export const moving = new THREE.Vector4();
const JET_LOW = [-7.1, -1.9, -10.2],
  JET_HIGH = [7.1, 3.9, 10.4],
  vec3 = (v) => `vec3(${v.map((n) => n.toFixed(1))})`,
  toClip = new THREE.Matrix4();
export class MotionBlur extends Pass {
  constructor() {
    super();
    this.reset = true;
    this.on = !CALM;
    this.pv = new THREE.Matrix4();
    this.pp = new THREE.Matrix4();
    this.t = new THREE.Matrix4();
    this.shift = 0;
    this.u = {
      tDiffuse: { value: null },
      tDepth: { value: null },
      uInv: { value: new THREE.Matrix4() },
      uCam: { value: new THREE.Matrix4() },
      uLoc: { value: new THREE.Matrix4() },
      uK: { value: 0 },
      uAsp: { value: 1 },
      uIn: { value: 0 },
      uBall: { value: new THREE.Vector4() },
      uNearJet: { value: new THREE.Vector4() },
      uNearBall: { value: new THREE.Vector4() },
    };
    this.q = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: this.u,
        depthTest: false,
        depthWrite: false,
        vertexShader: `varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }`,
        fragmentShader: `uniform sampler2D tDiffuse,tDepth; uniform mat4 uInv,uCam,uLoc; uniform float uK,uAsp,uIn; uniform vec4 uBall,uNearJet,uNearBall; varying vec2 vU;
      vec4 view(vec2 u,float z){ vec4 p=uInv*vec4(u*2.-1.,z*2.-1.,1.); return vec4(p.xyz/p.w,1.); }
      float own(vec4 p){ vec3 q=(uLoc*p).xyz; vec3 a=step(${vec3(JET_LOW)},q)*step(q,${vec3(JET_HIGH)}); vec3 b=p.xyz-uBall.xyz; return max(max(a.x*a.y*a.z, uIn*step(-2.4,p.z)), step(dot(b,b),uBall.w)); }
      bool meets(vec4 b,vec2 r){ return all(greaterThanEqual(vU+r,b.xy))&&all(lessThanEqual(vU-r,b.zw)); }
      void main(){ vec4 c0=texture2D(tDiffuse,vU); float z=texture2D(tDepth,vU).x; if(z<=0.){ gl_FragColor=c0; return; }
        vec4 p=view(vU,z); if((meets(uNearJet,vec2(0.))||meets(uNearBall,vec2(0.)))&&own(p)>.5){ gl_FragColor=c0; return; } vec4 h=uCam*p; if(h.w<=.01){ gl_FragColor=c0; return; } vec2 d=(vU-(h.xy/h.w*.5+.5))*uK;
        vec2 m=vec2(d.x*uAsp,d.y); float l=length(m); if(l<.0009){ gl_FragColor=c0; return; } d*=min(1.,${TOUCH ? '.074' : '.085'}/l);
        float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5; vec4 s=c0; float w=1.;
        vec2 r=abs(d)*.8; if(!meets(uNearJet,r)&&!meets(uNearBall,r)){
          for(int i=0;i<${TOUCH ? 10 : 16};i++){ float t=(float(i)+.5+j)/${TOUCH ? 10 : 16}.-.5; s+=texture2D(tDiffuse,clamp(vU-d*t*1.6,vec2(.001),vec2(.999))); }
          gl_FragColor=s/${TOUCH ? 11 : 17}.; return; }
        for(int i=0;i<${TOUCH ? 10 : 16};i++){ float t=(float(i)+.5+j)/${TOUCH ? 10 : 16}.-.5; vec2 u=clamp(vU-d*t*1.6,vec2(.001),vec2(.999)); float o=own(view(u,texture2D(tDepth,u).x)), k=1.-o; s+=texture2D(tDiffuse,u)*k; w+=k; }
        gl_FragColor=s/w; }`,
      }),
    );
  }
  setSize() {
    this.reset = true;
  }
  render(r, write, read) {
    const cw = camera.matrixWorld,
      u = this.u,
      k = this.on && !this.reset ? clamp(0.0175 / Math.max(this.dt, 0.004), 0, 1.9) : 0;
    if (this.shift) {
      this.pv.elements[14] += this.shift;
      this.shift = 0;
    } // the world stepped back one lap
    if (this.reset) {
      this.pv.copy(cw);
      this.pp.copy(camera.projectionMatrix);
    }
    const back = this.t.copy(this.pv).invert().premultiply(this.pp);
    u.uCam.value.copy(back).multiply(cw);
    u.uLoc.value.copy(jet.matrixWorld).invert().multiply(cw);
    u.uInv.value.copy(camera.projectionMatrixInverse);
    u.uK.value = k;
    u.uAsp.value = camera.aspect;
    u.uIn.value = state.mode === 'cockpit' ? 1 : 0;
    u.uBall.value.set(moving.x, moving.y, moving.z, 1).applyMatrix4(camera.matrixWorldInverse);
    u.uBall.value.w = moving.w ? moving.w * moving.w : -1;
    // From inside the cockpit, anything close by counts as the jet, so everywhere has to be asked
    if (u.uIn.value) u.uNearJet.value.set(-1, -1, 2, 2);
    else
      screenBox(
        JET_LOW,
        JET_HIGH,
        toClip.copy(u.uLoc.value).invert().premultiply(camera.projectionMatrix),
        u.uNearJet.value,
      );
    if (moving.w) {
      const { x, y, z } = u.uBall.value,
        w = moving.w;
      screenBox([x - w, y - w, z - w], [x + w, y + w, z + w], camera.projectionMatrix, u.uNearBall.value);
    } else u.uNearBall.value.set(2, 2, -1, -1);
    u.tDiffuse.value = read.texture;
    u.tDepth.value = read.depthTexture;
    r.setRenderTarget(this.renderToScreen ? null : write);
    this.q.render(r);
    this.pv.copy(cw);
    this.pp.copy(camera.projectionMatrix);
    this.reset = false;
  }
}
