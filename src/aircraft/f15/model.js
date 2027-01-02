import meshUrl from './f15.mesh.bin?url';
import skinUrl from './f15.skin.webp?url';
import * as THREE from 'three';
import { jetLight, reflective } from './paint.js';
import { readBytes } from '../../core/bytes.ts';
import { TOUCH } from '../../core/device.js';
import { TAU } from '../../core/math.js';
import { renderer, scene } from '../../core/stage.js';
import { glow } from '../../effects/glow.js';
import { litMaterial } from '../../terrain/material.js';
export const jet = new THREE.Group(),
  exterior = new THREE.Group(),
  glassParts = new THREE.Group(),
  interior = new THREE.Group();
jet.add(exterior, glassParts, interior);
scene.add(jet);
export const flames = [],
  nav = [],
  hinge = {};
export const NOZ = [
    [0.82, 0.01, -8.2],
    [-0.82, 0.01, -8.2],
  ],
  TIP = [
    [6.5, 0.46, -4.6],
    [-6.5, 0.46, -4.6],
  ];
/** The disc inside each nozzle, with the engines at full power. */
export const HOT = new THREE.Color(3.4, 1.5, 0.5);
const VERTS = 27401,
  PARTS = { body: 104118, lid: 4428, ailP: 459, ailS: 504, stabP: 1569, stabS: 1602 };
export async function loadModel() {
  const raw = await new Response(
    new Blob([await readBytes(meshUrl)]).stream().pipeThrough(new DecompressionStream('gzip')),
  ).arrayBuffer();
  const n = VERTS,
    total = Object.values(PARTS).reduce((a, b) => a + b, 0);
  const P = Float32Array.from(new Int16Array(raw, 0, n * 3), (v) => v / 3200),
    U = new Uint16Array(raw, n * 6, n * 2);
  const N = new Int8Array(raw, n * 10 + total * 2, n * 3),
    pos = new THREE.BufferAttribute(P, 3),
    uv = new THREE.BufferAttribute(U, 2, true),
    nor = new THREE.BufferAttribute(
      Float32Array.from(N, (v) => v / 127),
      3,
    );
  const img = new Image();
  img.src = skinUrl;
  await img.decode();
  let src = img;
  if (TOUCH || renderer.capabilities.maxTextureSize < 4096) {
    src = document.createElement('canvas');
    src.width = src.height = 2048;
    const q = src.getContext('2d');
    q.imageSmoothingQuality = 'high';
    q.drawImage(img, 0, 0, 2048, 2048);
  }
  const map = new THREE.Texture(src);
  map.flipY = false;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;

  /* Markings sheet, 2 x 2 cells: port fin, starboard fin, national star, and nose stencils (port above starboard).
     The shader projects these onto the hull by position, so the supplied texture and its panel lines stay intact. */
  const marks = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 2048;
    const q = c.getContext('2d'),
      ink = 'rgba(18,20,24,.92)';
    const text = (x, y, str, px, col = ink, sx = 1) => {
      q.save();
      q.translate(x, y);
      q.scale(sx, 1);
      q.font = `700 ${px}px "Arial Narrow",Arial,Helvetica,sans-serif`;
      q.textAlign = 'center';
      q.textBaseline = 'middle';
      q.fillStyle = col;
      q.fillText(str, 0, 0);
      q.restore();
    };
    for (const port of [true, false]) {
      const X = (z) => (port ? (-5 - z) * 256 : 1024 + (z + 9) * 256),
        Y = (y) => (4.6 - y) * 256,
        band = (y0, y1, col) => {
          q.fillStyle = col;
          q.fillRect(port ? 0 : 1024, Y(y1), 1024, Y(y0) - Y(y1));
        };
      band(2.98, 3.28, 'rgb(20,20,22)');
      band(3.03, 3.23, 'rgb(236,168,28)');
      text(X(-7.22), Y(2.36), 'LN', 185);
      text(X(port ? -6.16 : -7.34), Y(1.62), 'AF', 56);
      text(X(port ? -6.8 : -6.66), Y(1.62), '86 099', 68, ink, 0.94);
    }
    q.save();
    q.translate(512, 1536);
    q.scale(230, 230);
    q.fillStyle = q.strokeStyle = ink;
    q.lineWidth = 0.085; // low-visibility star and bars
    q.strokeRect(-2, -0.27, 1.02, 0.5);
    q.strokeRect(0.98, -0.27, 1.02, 0.5);
    q.fillRect(-2, -0.075, 1.05, 0.11);
    q.fillRect(0.95, -0.075, 1.05, 0.11);
    q.beginPath();
    q.arc(0, 0, 0.98, 0, TAU);
    q.fill();
    q.fillStyle = 'rgb(158,164,170)';
    q.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5,
        k = i % 2 ? 0.38 : 0.98;
      q.lineTo(Math.cos(a) * k, Math.sin(a) * k);
    }
    q.fill();
    q.restore();
    for (const port of [true, false]) {
      const X = (z) => 1024 + (port ? (9 - z) * 128 : (z - 1) * 128),
        Y = (y) => (port ? 1024 : 1536) + (2 - y) * 128;
      text(X(5.0), Y(0.62), 'RESCUE', 15, 'rgb(232,186,54)');
      text(X(6.35), Y(0.42), 'NO STEP', 11);
      q.fillStyle = 'rgb(196,206,146)';
      q.fillRect(Math.min(X(7.0), X(6.4)), Y(-0.02), 0.6 * 128, 10);
    } // formation-light strip
    const t = new THREE.CanvasTexture(c);
    t.flipY = false;
    t.premultiplyAlpha = true;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  })();

  // The model's canopy is painted on, so its white and black areas become tinted, reflective glass here
  const skin = litMaterial(
    reflective(
      new THREE.MeshStandardMaterial({
        map,
        envMapIntensity: 1.15,
        roughness: 0.5,
        metalness: 0.18,
        side: THREE.DoubleSide,
      }),
    ),
    'eagle',
    {
      uniform: jetLight,
      albedo: `
    float lum = dot(diffuseColor.rgb, vec3(.333));
    float glass = step(2.7,vLp.z)*step(vLp.z,6.6)*step(abs(vLp.x),.6)*smoothstep(.86,.93,vLp.y + .10*(vLp.z-5.)*step(vLp.z,5.) - .02);
    float sill = vLp.y + .10*(vLp.z-5.)*step(vLp.z,5.);
    glass *= max(max(smoothstep(.62,.78,lum), (1.-smoothstep(.07,.16,lum))), smoothstep(1.03,1.07,sill)*smoothstep(3.32,3.40,vLp.z)*(1.-smoothstep(5.85,6.05,vLp.z)));
    float bow = (1.-smoothstep(.055,.075,abs(vLp.z-5.12-(vLp.y-.93)*.50))) + (1.-smoothstep(.035,.05,abs(vLp.z-3.42)));
    glass *= 1.-clamp(bow,0.,1.);
    float hot = (1.-smoothstep(-7.15,-6.9,vLp.z))*step(abs(vLp.x),1.36)*(1.-smoothstep(.22,.34,lum));
    // Two-tone grey camouflage; tanks, missiles and hot metal are left plain
    float cam = pn(vec2(vLp.x*.40+vLp.y*.33+23.2, vLp.z*.34+vLp.y*.22+40.), 512.)*.85 + pn(vec2(vLp.x*.85+3.1, vLp.z*.62+vLp.y*.5+80.), 512.)*.15;
    float stores = max(step(2.5,abs(vLp.x))*step(vLp.y,.30), max(step(1.53,abs(vLp.x))*step(vLp.y,-.45), step(abs(vLp.x),.5)*step(vLp.y,-.56)*step(vLp.z,1.2)));
    vec3 scheme = mix(vec3(.66,.67,.655), vec3(.225,.245,.258), smoothstep(.47,.505,cam)*(1.-stores)*(1.-hot));
    if (vLp.z > 7.32) scheme = vec3(.43,.445,.45);                                                          // radome
    diffuseColor.rgb = mix(pow(diffuseColor.rgb, vec3(1.55))*scheme, vec3(.20,.15,.11), glass);
    vec4 mk = vec4(0.); vec3 an = abs(vNr); float port = step(0., vNr.x), ax = abs(vLp.x);
    if (ax>1.4 && ax<2.15 && vLp.y>.75 && vLp.z<-5. && vLp.z>-9. && an.x>.55)                             // fins
      mk = texture2D(uMarks, vec2(mix((vLp.z+9.)/4.+1., (-5.-vLp.z)/4., port), (4.6-vLp.y)/4.)*.5);
    else { vec3 st = vec3(9.);                                                                             // stars: across, up, in radii
      if (vLp.y>.2 && vLp.x>3. && vNr.y>.5) st.xy = vec2(4.6-vLp.x, vLp.z+3.1)/.50;
      else if (vLp.y>.2 && vLp.x<-3. && vNr.y<-.5) st.xy = vec2(vLp.x+4.95, vLp.z+3.4)/.42;
      else if (ax>1.2 && ax<2. && an.x>.6 && vLp.z>2. && vLp.z<4.) st.xy = vec2((3.02-vLp.z)*(port*2.-1.), vLp.y-.16)/.20;
      if (abs(st.x)<2.15 && abs(st.y)<1.1) mk = texture2D(uMarks, vec2(.25,.75)+vec2(st.x,-st.y)*230./2048.);
      else if (an.x>.5 && ax<1.7 && vLp.z>2.2 && vLp.z<8.9 && vLp.y>-.6 && vLp.y<.9)                       // nose stencils
        mk = texture2D(uMarks, vec2(.5+mix(vLp.z-1., 9.-vLp.z, port)/16., mix(.75,.5,port)+(2.-vLp.y)/16.)); }
    diffuseColor.rgb = diffuseColor.rgb*(1.-mk.a) + mk.rgb*clamp(lum/.47,.35,1.15)*.8;
    if (abs(vLp.x) < .6 && sill > .97 && vLp.z > 3.3 && vLp.z < 6.1) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.09,.10,.105), clamp(bow,0.,1.));`,
    },
  );
  {
    const f = skin.onBeforeCompile;
    skin.onBeforeCompile = (s) => {
      f(s);
      s.uniforms.uMarks = { value: marks };
      s.vertexShader = s.vertexShader
        .replace('varying vec3 vLp;', 'varying vec3 vLp, vNr;')
        .replace('vLp = position;', 'vLp = position; vNr = normal;');
      s.fragmentShader = s.fragmentShader
        .replace('varying vec3 vLp;', 'varying vec3 vLp, vNr; uniform sampler2D uMarks;')
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor,.36,hot),.07,glass);',
        )
        .replace(
          '#include <metalnessmap_fragment>',
          '#include <metalnessmap_fragment>\nmetalnessFactor = mix(mix(metalnessFactor,.7,hot),.95,glass);',
        );
    };
  }

  let at = n * 10;
  const part = {};
  for (const [k, c] of Object.entries(PARTS)) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', pos);
    g.setAttribute('normal', nor);
    g.setAttribute('uv', uv);
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(raw, at, c), 1));
    at += c * 2;
    const m = (part[k] = new THREE.Mesh(g, skin));
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
  }
  exterior.add(part.body);
  glassParts.add(part.lid); // the cockpit view lifts the lid out
  for (const s of [1, -1])
    hinge[s] = [
      ['ail', 5.2, 0.45, -4.55, 0.188],
      ['stab', 2, 0, -7.55, 0],
    ].map(([k, x, y, z, a]) => {
      const g = new THREE.Group(),
        h = new THREE.Group(),
        m = part[k + (s > 0 ? 'P' : 'S')];
      g.position.set(s * x, y, z);
      g.rotation.y = s * a;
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
  // Navigation lights: red to port, green to starboard, white strobe on the spine
  for (const [x, y, z, c, k] of [
    [6.5, 0.46, -3.7, new THREE.Color(2.2, 0.12, 0.08), 0],
    [-6.5, 0.46, -3.7, new THREE.Color(0.1, 2, 0.35), 0],
    [-1.75, 3.3, -8.9, new THREE.Color(2.4, 2.2, 2), 1],
  ]) {
    const s = glow(c, 0.8);
    s.position.set(x, y, z);
    exterior.add(s);
    nav.push([s, k]);
  }
}
