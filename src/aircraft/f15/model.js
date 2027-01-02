import meshUrl from './strike-eagle.mesh.bin?url';
import * as THREE from 'three';
import { makeCrew } from './crew.js';
import { makeGlass, makeSkin, place } from './surface.js';
import { readBytes } from '../../core/bytes.ts';
import { TOUCH } from '../../core/device.js';
import { renderer, scene } from '../../core/stage.js';
import { glow } from '../../effects/glow.js';
/* ───────────────────────── This aircraft's measurements ─────────────────
   An F-15E Strike Eagle. Metres from its middle: x to port, y up, z forward. Another aircraft would need its own of each of these. */
/** Who made the model, under CC BY 4.0. Its terms are that this is shown with the game, and that it's said to have been changed. */
export const CREDIT =
  'F-15E adapted from <a href="https://sketchfab.com/3d-models/f-15-eagle-no-textures-2ccc179201f844fb97ebeefd15183b64" target="_blank" rel="noopener">RaduCarstean’s model</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>.';
/** Where the engines' nozzles end. */
export const NOZ = [
    [0.73, 0, -8.02],
    [-0.73, 0, -8.02],
  ],
  /** Where vapour comes off the wingtips. */
  TIP = [
    [6.5, 0.2, -4.6],
    [-6.5, 0.2, -4.6],
  ];
/** What the port aileron and tailplane turn about: a point, and how far that line is swept back. Starboard is the mirror image. */
const HINGES = { ail: [4.72, 0.22, -4.5, 0.367], stab: [1.8, -0.11, -7.6, 0] },
  /** Red to port, green to starboard, and a white strobe on the starboard fin, which flashes. */
  LIGHTS = [
    { at: [6.5, 0.22, -3.9], colour: [2.2, 0.12, 0.08] },
    { at: [-6.5, 0.22, -3.9], colour: [0.1, 2, 0.35] },
    { at: [-1.7, 3.4, -8.4], colour: [2.4, 2.2, 2], flashes: true },
  ],
  /** The middle of each helmet: the pilot, then the weapon systems officer. */
  SEATS = [
    [0, 1.24, 5.13],
    [0, 1.26, 3.54],
  ];
/** The disc inside each nozzle, with the engines at full power. */
export const HOT = new THREE.Color(3.4, 1.5, 0.5);

export const jet = new THREE.Group(),
  exterior = new THREE.Group(),
  glassParts = new THREE.Group(),
  interior = new THREE.Group();
jet.add(exterior, glassParts, interior);
scene.add(jet);
export const flames = [],
  nav = [],
  hinge = {};
const PARTS = ['body', 'lid', 'glass', 'ailP', 'ailS', 'stabP', 'stabS'];
/** The mesh, as tools/prepare_strike_eagle.py packs it, with the crew added to the lid. */
async function readMesh() {
  const raw = await new Response(
      new Blob([await readBytes(meshUrl)]).stream().pipeThrough(new DecompressionStream('gzip')),
    ).arrayBuffer(),
    [n, ...sizes] = new Uint32Array(raw, 0, PARTS.length + 1),
    crew = makeCrew(SEATS),
    all = n + crew.kind.length,
    at = new Float32Array(all * 3),
    way = new Float32Array(all * 3),
    kind = new Float32Array(all),
    spot = new Float32Array(all * 2);
  let next = (PARTS.length + 1) * 4;
  const take = (Type, count) => {
      const part = new Type(raw, next, count);
      next += part.byteLength;
      return part;
    },
    corners = take(Int16Array, n * 3),
    parts = Object.fromEntries(PARTS.map((name, i) => [name, take(Uint16Array, sizes[i])])),
    facing = take(Int8Array, n * 3),
    made = take(Uint8Array, n),
    view = take(Uint8Array, n);
  for (let i = 0; i < n * 3; i++) {
    at[i] = corners[i] / 3200;
    way[i] = facing[i] / 127;
  }
  for (let i = 0; i < n; i++) place(view[i], at[i * 3], at[i * 3 + 1], at[i * 3 + 2], spot, i * 2);
  kind.set(made);
  at.set(crew.at, n * 3);
  way.set(crew.way, n * 3);
  kind.set(crew.kind, n);
  parts.lid = Uint16Array.from([...parts.lid, ...crew.index.map((i) => i + n)]);
  return { at, way, kind, spot, parts };
}
export async function loadModel() {
  const mesh = await readMesh(),
    shared = {
      position: new THREE.BufferAttribute(mesh.at, 3),
      normal: new THREE.BufferAttribute(mesh.way, 3),
      aKind: new THREE.BufferAttribute(mesh.kind, 1),
      aAt: new THREE.BufferAttribute(mesh.spot, 2),
    },
    skin = makeSkin(TOUCH || renderer.capabilities.maxTextureSize < 4096 ? 2048 : 4096),
    glass = makeGlass(),
    part = {};
  for (const [name, index] of Object.entries(mesh.parts)) {
    const g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(shared)) g.setAttribute(k, a);
    g.setIndex(new THREE.BufferAttribute(index, 1));
    const m = (part[name] = new THREE.Mesh(g, name === 'glass' ? glass : skin));
    // It casts a shadow but takes none. On a phone each spot of shadow is 25 cm across, and its own looked like blocks on the tail.
    // It still goes dark behind a mountain, which is jetLight
    // The canopy's shadow would fall inside the rest, and cost a draw call
    m.castShadow = name !== 'glass' && name !== 'lid';
    m.frustumCulled = false;
  }
  exterior.add(part.body);
  glassParts.add(part.lid, part.glass); // the cockpit view lifts these out
  for (const s of [1, -1])
    hinge[s] = Object.entries(HINGES).map(([name, [x, y, z, swept]]) => {
      const g = new THREE.Group(),
        h = new THREE.Group(),
        m = part[name + (s > 0 ? 'P' : 'S')];
      g.position.set(s * x, y, z);
      g.rotation.y = s * swept;
      g.updateMatrix();
      m.matrixAutoUpdate = false;
      m.matrix.copy(g.matrix).invert();
      h.add(m);
      g.add(h);
      exterior.add(g);
      return h;
    });

  // Afterburners: inner and outer flame, hot disc and halo
  const flameMat = (inner) =>
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 }, uP: { value: 1 } },
      vertexShader: `varying float vT; varying vec3 vN,vV; uniform float uT; void main(){ vT=uv.y; vec3 p=position; p.xy*=1.+.06*sin(uT*70.+p.z*9.)*vT; vec4 m=modelViewMatrix*vec4(p,1.); vN=normalMatrix*normal; vV=-m.xyz; gl_Position=projectionMatrix*m; }`,
      fragmentShader: `varying float vT; varying vec3 vN,vV; uniform float uT,uP; void main(){ float f=abs(dot(normalize(vN),normalize(vV)));
      float dia=.62+.5*cos(vT*${inner ? '34.' : '17.'}); float fl=.9+.1*sin(uT*93.)+.06*sin(uT*57.+vT*20.);
      vec3 c=${inner ? 'mix(vec3(2.6,2.2,2.),vec3(1.9,.75,.24),smoothstep(0.,.75,vT))*dia' : 'mix(vec3(1.5,.55,.16),vec3(.32,.16,.62),smoothstep(.1,.95,vT))*(.7+.3*dia)'};
      gl_FragColor=vec4(c*fl*uP, pow(clamp(1.-vT,0.,1.),${inner ? '1.1' : '1.6'})*smoothstep(0.,.55,f)*${inner ? '.95' : '.6'}); }`,
    });
  for (const [x, y, z] of NOZ) {
    const g = new THREE.Group();
    g.position.set(x, y, z + 0.35);
    const cone = (r, inner) => {
      const c = new THREE.CylinderGeometry(r * 0.12, r, 1, 16, 10, true);
      c.translate(0, 0.5, 0);
      c.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(c, flameMat(inner));
      m.renderOrder = 5;
      g.add(m);
      return m;
    };
    const outer = cone(0.39, false),
      inner = cone(0.25, true);
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(0.36, 24).rotateY(Math.PI),
      new THREE.MeshBasicMaterial({ color: HOT, fog: false, side: THREE.DoubleSide }),
    );
    disc.position.z = 0.45;
    g.add(disc);
    const halo = glow(new THREE.Color(1.5, 0.55, 0.18), 4);
    halo.position.z = -0.5;
    g.add(halo);
    exterior.add(g);
    flames.push({ outer, inner, halo, disc });
  }
  for (const { at, colour, flashes } of LIGHTS) {
    const s = glow(new THREE.Color(...colour), 0.8);
    s.position.set(...at);
    exterior.add(s);
    nav.push([s, +!!flashes]);
  }
}
