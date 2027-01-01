import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import * as THREE from 'three';
import { TOUCH } from './device.js';
import { emit, on } from './events.ts';
import { clamp } from './math.js';
import { asProfile, Governor, levelsFor } from './quality.ts';
import { camera, renderer, scene } from './stage.js';
import { state } from './state.js';
import { load, save } from './storage.ts';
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
/* The most this screen is ever given. Beyond this, extra pixels cost far more than they show. */
const top = Math.min(devicePixelRatio || 1, TOUCH ? 1.6 : 1.75),
  /* The most Auto asks for. At 1.6 an iPhone needs 13 to 15 ms of the 16.7 it has for a frame, so it kept having to step
     down on the harder stretches. It holds 1.28 with every effect on. See docs/sprint-3.md. */
  steady = TOUCH ? 1.28 : top;
const fresh = () => {
  const g = new Governor(levelsFor(profile, top, steady));
  g.aside('title');
  return g;
};
let profile = asProfile(load('graphics')),
  // The title is what's up first
  governor = fresh(),
  scale = governor.level.scale;
export function resize() {
  const w = innerWidth,
    h = innerHeight;
  camera.aspect = w / h;
  renderer.setPixelRatio(scale);
  renderer.setSize(w, h, false);
  composer.setPixelRatio(scale);
  composer.setSize(w, h);
  emit('resize', h * scale);
}
addEventListener('resize', resize);
on('cut', () => {
  blur.reset = true;
});
on('shift', (dz) => {
  blur.shift += dz;
});

function apply() {
  const { level } = governor;
  if (level.blur && !blur.enabled) blur.reset = true;
  blur.enabled = level.blur;
  bloom.enabled = level.glow;
  lens.uniforms.uGlow.value = +level.glow;
  document.body.classList.toggle('no-frost', !level.frost);
  if (level.scale === scale) return;
  scale = level.scale;
  resize();
}
apply();
export const currentProfile = () => profile;
export function setProfile(name) {
  profile = asProfile(name);
  save('graphics', profile);
  governor = fresh();
  apply();
}
/** Called once a frame with the time since the last one. */
export function keepUp(rt) {
  if (rt < 0.2) {
    if (governor.frame(rt)) apply();
  } else governor.settle();
}
/** Called instead when frames haven't been coming at the full rate, because the game is paused. */
export const rested = () => governor.settle();
document.addEventListener('visibilitychange', () => governor.settle());
on('cut', () => governor.settle());
on('covered', (where) => governor.aside(where));
const uncover = () => governor.back() && apply();
on('uncovered', uncover);
on('restarted', () => {
  uncover();
  governor.fresh();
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
    profile: { auto: 'Auto', performance: 'Performance', quality: 'Quality' }[profile],
    note: governor.note,
    before: governor.before,
    scale,
    look: scale.toFixed(2) + '×' + (governor.level.glow ? (governor.level.blur ? '' : ' no blur') : ' plain'),
    width,
    height,
    effects: [
      `smooth edges ${composer.renderTarget2.samples}×`,
      `shadows ${TOUCH ? 1536 : 2048}`,
      bloom.enabled && 'glow',
      blur.enabled && blur.on && 'motion blur',
    ].filter(Boolean),
  };
}
