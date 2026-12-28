import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import * as THREE from 'three';
import { TOUCH } from './device.js';
import { emit, on } from './events.ts';
import { clamp } from './math.js';
import { camera, renderer, scene } from './stage.js';
import { state } from './state.js';
import { Bloom } from '../effects/bloom.js';
import { MotionBlur } from '../effects/blur.js';
/* The scene is drawn with smooth edges, which takes four samples a pixel and its own depth. Everything after that works on
   finished pixels, so it gets a plain target: the extra samples would cost four times the memory traffic and change nothing. */
class Passes extends EffectComposer {
  constructor() {
    super(
      renderer,
      new THREE.WebGLRenderTarget(4, 4, {
        type: THREE.HalfFloatType,
        samples: 4,
        depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType),
      }),
    );
    this.renderTarget1.dispose();
    this.renderTarget1 = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  }
  render(dt) {
    // Always start with the scene in the smooth one, however many passes ran last time
    this.readBuffer = this.renderTarget2;
    this.writeBuffer = this.renderTarget1;
    super.render(dt);
  }
}
export const composer = new Passes(),
  blur = new MotionBlur();
const bloom = new Bloom(new THREE.Vector2(4, 4), 0.38, 0.55, 1.0);
bloom.needsSwap = false;
composer.addPass(new RenderPass(scene, camera));
composer.addPass(blur);
composer.addPass(bloom);
const lens = new OutputPass();
composer.addPass(lens);
Object.assign(lens.uniforms, { uG: { value: 0 }, uGlow: { value: 1 }, tGlow: { value: bloom.glow } });
{
  const m = lens.material,
    f = m.fragmentShader
      .replace('void main()', 'uniform float uG, uGlow; uniform sampler2D tGlow;\nvoid main()')
      .replace(
        'gl_FragColor = texture2D( tDiffuse, vUv );',
        'gl_FragColor = texture2D( tDiffuse, vUv ); if (uGlow > 0.) { vec4 g = texture2D( tGlow, vUv ); gl_FragColor += g*g.a; }',
      ),
    i = f.lastIndexOf('}');
  // Colour goes first, then the edges close in, then the light
  m.fragmentShader =
    f.slice(0, i) +
    `if (uG > 0.) { vec2 q = (vUv-.5)*2.; float r = length(q)*.7071, l = dot(gl_FragColor.rgb,vec3(.3,.59,.11));
    float edge = mix(1.25,.08,uG); vec3 c = mix(gl_FragColor.rgb, vec3(l)*vec3(.95,.97,1.), smoothstep(.0,.55,uG)*.92);
    c *= (1.-smoothstep(edge-.12,edge+.42,r))*(1.-.82*smoothstep(.62,1.,uG)); gl_FragColor.rgb = c; }\n` +
    f.slice(i);
}
let quality = Math.min(devicePixelRatio || 1, TOUCH ? 1.6 : 1.75);
export function resize() {
  const w = innerWidth,
    h = innerHeight;
  camera.aspect = w / h;
  renderer.setPixelRatio(quality);
  renderer.setSize(w, h, false);
  composer.setPixelRatio(quality);
  composer.setSize(w, h);
  emit('resize', h * quality);
}
addEventListener('resize', resize);
on('cut', () => {
  blur.reset = true;
});
on('shift', (dz) => {
  blur.shift += dz;
});

// If the device can't keep up, trim resolution a little, then drop motion blur, then trim further, then bloom
let acc = 0,
  frames = 0,
  settle = 0,
  drops = 0;
export function keepUp(rt) {
  if (rt < 0.2 && ++settle > 45) {
    acc += rt;
    if (++frames >= 50) {
      const fps = frames / acc;
      acc = frames = 0;
      if (fps < 42 && drops < 7) {
        drops++;
        if (quality > 1.05 || (!(blur.enabled && blur.on) && quality > 0.8)) {
          quality = Math.max(0.75, quality * 0.8);
          resize();
        } else if (blur.enabled && blur.on) blur.enabled = false;
        else {
          bloom.enabled = false;
          lens.uniforms.uGlow.value = 0;
        }
        settle = 20;
      }
    }
  }
}
document.addEventListener('visibilitychange', () => {
  settle = 0;
});
export function draw(rt) {
  blur.dt = rt;
  lens.uniforms.uG.value = state.mode === 'flyby' ? 0 : clamp((state.strain - 0.04) / 0.96, 0, 1);
  composer.render();
}

/** What is being drawn right now, for the performance read-out. */
export function graphics() {
  const { width, height } = renderer.domElement;
  return {
    profile: 'Auto',
    note: drops ? `lowered ${drops} of 7 times` : '',
    scale: quality,
    width,
    height,
    effects: [
      'smooth edges 4×',
      `shadows ${TOUCH ? 1536 : 2048}`,
      bloom.enabled && 'glow',
      blur.enabled && blur.on && 'motion blur',
    ].filter(Boolean),
  };
}
