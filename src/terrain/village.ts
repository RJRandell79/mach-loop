import * as THREE from 'three';
import type { Region } from '../geography/region.ts';
import { type Home, OUTBUILDING, WORKS } from './homes.ts';
import type { Land } from './land.ts';
import { litMaterial } from './material.js';
import { tSoil } from './textures.js';

/*
 * Every house, barn and shed near the route. Where they stand, their size, the way they face and the height of their eaves and ridge all
 * come from the laser survey (tools/prepare_homes.py). What they're made of, and their doors, windows and chimneys, are made up.
 *
 * Two lots are drawn: nearby ones with chimneys and eaves, and plain ones further off. Every house changes from one to the other at the same
 * distance, which the graphics chip checks, so none is ever drawn twice or missed.
 */
const NEAR = 450,
  FAR = 8000,
  STRIDE = 60;

/**
 * One house for every size: a metre each way before it's stretched, with walls down into the ground. "aUp" is how far each corner is up
 * the roof, "aFix" how far it stands out in real metres however big the house is, and "aPart" says wall 0, roof 1, chimney 2 or gable 3.
 */
function shape(detail: boolean): THREE.BufferGeometry {
  const p: number[] = [],
    up: number[] = [],
    fix: number[] = [],
    part: number[] = [],
    corner = (x: number, y: number, z: number, u = 0, f = [0, 0, 0], k = 0) => {
      p.push(x, y, z);
      up.push(u);
      fix.push(...f);
      part.push(k);
    };
  type C = Parameters<typeof corner>;
  const quad = (a: C, b: C, c: C, d: C) => [a, b, c, a, c, d].forEach((v) => corner(...v));
  for (const [ax, az, bx, bz] of [
    [0.5, -0.5, -0.5, -0.5],
    [0.5, 0.5, 0.5, -0.5],
    [-0.5, 0.5, 0.5, 0.5],
    [-0.5, -0.5, -0.5, 0.5],
  ])
    quad([ax, -1, az], [bx, -1, bz], [bx, 1, bz], [ax, 1, az]);
  for (const s of [-0.5, 0.5]) {
    corner(s, 1, s, 0, undefined, 3);
    corner(s, 1, -s, 0, undefined, 3);
    corner(s, 1, 0, 1, undefined, 3);
  }
  // The roof hangs over all round. Its edge drops as it goes out, so the slope stays the same
  const over = detail ? 0.35 : 0;
  for (const s of [-1, 1])
    quad(
      [-0.5 * s, 1, 0.5 * s, 0, [-over * s, 0.06, over * s], 1],
      [0.5 * s, 1, 0.5 * s, 0, [over * s, 0.06, over * s], 1],
      [0.5 * s, 1, 0, 1, [over * s, 0.06, 0], 1],
      [-0.5 * s, 1, 0, 1, [-over * s, 0.06, 0], 1],
    );
  if (detail)
    for (const end of [-1, 1]) {
      // A stack astride each end of the ridge
      const at = (x: number, y: number, z: number): C => [0.5 * end, 1, 0, 1, [-end * 0.55 + x * 0.42, y, z * 0.36], 2],
        ring = [
          [1, 1],
          [1, -1],
          [-1, -1],
          [-1, 1],
        ];
      ring.forEach(([x, z], k) => {
        const [x1, z1] = ring[(k + 1) % 4];
        quad(at(x, -0.5, z), at(x1, -0.5, z1), at(x1, 1.15, z1), at(x, 1.15, z));
      });
      quad(at(1, 1.15, 1), at(1, 1.15, -1), at(-1, 1.15, -1), at(-1, 1.15, 1));
    }
  const g = new THREE.BufferGeometry(),
    set = (name: string, data: number[], size: number) =>
      g.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
  set('position', p, 3);
  set('aUp', up, 1);
  set('aFix', fix, 3);
  set('aPart', part, 1);
  g.computeVertexNormals();
  return g;
}

const ATTRIBUTES = 'attribute float aUp, aPart; attribute vec3 aFix, aHome;',
  // aHome: the rise of the roof in metres, what kind of building it is, and a number of its own
  STAND = `vec3 full = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
    vec3 fix = aFix*(aPart > 1.5 && aPart < 2.5 && aHome.y > .5 ? 0. : 1.);
    fix.y -= aPart > .5 && aPart < 1.5 ? abs(fix.z)*aHome.x/(full.z*.5) : 0.;
    transformed += (vec3(0., aUp*aHome.x, 0.)+fix)/full;`;

const material = (uEye: { value: THREE.Vector2 }, detail: boolean) =>
  litMaterial(new THREE.MeshLambertMaterial({ flatShading: true }), detail ? 'home' : 'home-far', {
    uniforms: { tSoil, uEye },
    vpars: `${ATTRIBUTES} uniform vec2 uEye; varying vec3 vAt, vHome; varying float vPart, vWall;`,
    // vAt: metres along the wall or roof from its middle, up from the ground or the eaves, and half its length
    vert: `${STAND}
      vPart = aPart; vHome = aHome;
      bool end = abs(normal.x) > .7;
      vAt = vec3((end ? transformed.z*full.z : transformed.x*full.x), transformed.y*full.y, (end ? full.z : full.x)*.5);
      vWall = full.y;
      if (distance((modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xz, uEye) ${detail ? '>=' : '<'} ${NEAR.toFixed(1)}) transformed = vec3(0.);`,
    pars: 'uniform sampler2D tSoil; varying vec3 vAt, vHome; varying float vPart, vWall;',
    albedo: `{
      float grain = texture2D(tSoil, vAt.xy*.13+vHome.z).r, blur = fwidth(vAt.x)+fwidth(vAt.y);
      if (vPart > .5 && vPart < 1.5) {
        // Slate, a course every 30 cm, and tin on the sheds
        float line = vHome.y > .5 && vHome.y < 1.5 ? sin(vAt.x*5.) : sin((vAt.y-vWall)*16.);
        vec3 slate = mix(vec3(.066,.068,.082), vec3(.10,.094,.10), vHome.z);
        if (vHome.y > .5 && vHome.y < 1.5) slate = vHome.z < .5 ? vec3(.15,.155,.16) : vec3(.075,.10,.085);
        else if (vHome.y > 1.5 && vHome.z < .6) slate = mix(vec3(.13,.135,.13), vec3(.27,.27,.25), fract(vHome.z*7.));
        diffuseColor.rgb = slate*(.62+.95*grain)*(1.+.16*line*(1.-smoothstep(.1,.5,blur)));
      } else if (vPart > 1.5 && vPart < 2.5) {
        diffuseColor.rgb = mix(vec3(.17,.12,.10), diffuseColor.rgb, .4)*(.6+.8*grain);
      } else {
        float foot = (1.-smoothstep(0.,1.4,vAt.y));
        diffuseColor.rgb *= (.74+.55*grain)*(1.-.35*foot);
        if (vHome.y < .5) {
          // Windows about 3 m apart along the wall and one to a floor, none within half a metre of a corner
          float n = max(1., floor(vAt.z*2./3.1)), u = (vAt.x/(vAt.z*2.)+.5)*n, own = fract(sin(floor(u)*7.3+vHome.z*91.)*43.7),
            storey = vAt.y/2.6, floors = max(1., floor(vWall/2.35));
          bool door = floor(storey) < 1. && own > .72;
          vec2 p = vec2((fract(u)-.5)*vAt.z*2./n, (fract(storey)-(door ? .4 : .56))*2.6), half_ = door ? vec2(.46,1.02) : vec2(.52,.62);
          vec2 d = abs(p)-half_;
          float gap = max(d.x, d.y), soft = max(.03, blur*.5), glass = (1.-smoothstep(-soft,soft,gap+.09)), frame = (1.-smoothstep(-soft,soft,gap));
          float there = step(storey, floors)*step(0., storey)*step(vPart, .5);
          vec3 pane = door ? mix(vec3(.05,.09,.07), vec3(.16,.05,.04), step(.86,own)) : vec3(.035,.045,.062);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62,.60,.56), frame*there*.8);
          diffuseColor.rgb = mix(diffuseColor.rgb, pane, glass*there);
        } else if (vHome.y < 1.5) diffuseColor.rgb *= 1.+.14*sin(vAt.x*6.)*(1.-smoothstep(.1,.5,blur));
      }
    }`,
  });

/** For every building: where it stands, its colour, its light, and what the shader needs to know about it. */
const PARTS = [
  ['instanceMatrix', 16],
  ['instanceColor', 3],
  ['aLight', 2],
  ['aHome', 3],
] as const;
type Part = (typeof PARTS)[number][0];

export class Village {
  readonly group = new THREE.Group();
  private readonly eye = { value: new THREE.Vector2(Infinity, Infinity) };
  private readonly all: Record<Part, Float32Array>;
  private readonly lots: { mesh: THREE.InstancedMesh; reach: number; stride: number; at: THREE.Vector2 }[];

  constructor(
    region: Region,
    land: Land,
    private readonly homes: Home[],
  ) {
    this.all = Object.fromEntries(PARTS.map(([name, n]) => [name, new Float32Array(homes.length * n)])) as Record<
      Part,
      Float32Array
    >;
    const m = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      at = new THREE.Vector3(),
      size = new THREE.Vector3(),
      c = new THREE.Color(),
      { all } = this;
    homes.forEach((h, i) => {
      const y = region.groundAt(h.x, h.z),
        own = ((h.id * 7919) % 997) / 997;
      m.compose(
        at.set(h.x, y, h.z),
        q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, h.turn),
        size.set(h.long, h.eaves, h.wide),
      ).toArray(all.instanceMatrix, i * 16);
      paint(c, h, own).toArray(all.instanceColor, i * 3);
      all.aLight.set([land.sunlit(h.x, y + 5, h.z), 0.9], i * 2);
      all.aHome.set([h.rise, h.kind, own], i * 3);
    });
    const shade = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    shade.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\n${ATTRIBUTES}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${STAND}`);
    };
    shade.customProgramCacheKey = () => 'home-shade';
    this.lots = [
      { mesh: this.mesh(true), reach: NEAR + STRIDE, stride: STRIDE, at: new THREE.Vector2(Infinity) },
      { mesh: this.mesh(false), reach: FAR, stride: FAR / 8, at: new THREE.Vector2(Infinity) },
    ];
    const [{ mesh }] = this.lots;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.customDepthMaterial = shade;
  }

  private mesh(detail: boolean): THREE.InstancedMesh {
    const g = shape(detail),
      count = this.homes.length,
      mesh = new THREE.InstancedMesh(g, material(this.eye, detail), count);
    g.setAttribute('aLight', new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2));
    g.setAttribute('aHome', new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3));
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    // They're all round the camera, so there's nothing to gain by checking whether they can be seen
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.count = 0;
    this.group.add(mesh);
    return mesh;
  }

  /** Collect the buildings within reach, for whichever lot has been left behind. Mostly there's nothing to do. */
  update(eye: THREE.Vector3): void {
    this.eye.value.set(eye.x, eye.z);
    for (const { mesh, reach, stride, at } of this.lots) {
      if (Math.hypot(at.x - eye.x, at.y - eye.z) < stride) continue;
      at.set(eye.x, eye.z);
      const { instanceMatrix, instanceColor } = mesh,
        { aLight, aHome } = mesh.geometry.attributes as Record<string, THREE.InstancedBufferAttribute>,
        to = { instanceMatrix, instanceColor: instanceColor!, aLight, aHome };
      let n = 0;
      this.homes.forEach((h, i) => {
        if (Math.hypot(h.x - eye.x, h.z - eye.z) > reach) return;
        for (const [name, k] of PARTS) to[name].array.set(this.all[name].subarray(i * k, i * k + k), n * k);
        n++;
      });
      mesh.count = n;
      mesh.visible = n > 0;
      for (const [name, k] of PARTS) {
        to[name].clearUpdateRanges();
        to[name].addUpdateRange(0, n * k);
        to[name].needsUpdate = true;
      }
    }
  }
}

/** Stone, whitewash and render, each more common in some streets than others. Sheds are tin or block. */
function paint(c: THREE.Color, h: Home, own: number): THREE.Color {
  const street = Math.sin(h.x * 0.013 + 2) * Math.sin(h.z * 0.011 + 1) * 0.25,
    pick = own * 0.8 + 0.1 + street,
    v = (own * 31) % 1;
  if (h.kind === WORKS)
    return v < 0.5 ? c.setRGB(0.21, 0.225, 0.22) : v < 0.8 ? c.setRGB(0.1, 0.15, 0.12) : c.setRGB(0.33, 0.31, 0.27);
  if (h.kind === OUTBUILDING) return c.setRGB(0.17 + v * 0.1, 0.16 + v * 0.09, 0.145 + v * 0.08);
  if (pick < 0.5) return c.setRGB(0.18 + v * 0.09, 0.17 + v * 0.085, 0.16 + v * 0.075);
  if (pick < 0.86) return c.setRGB(0.6 + v * 0.1, 0.57 + v * 0.1, 0.51 + v * 0.09);
  return c.setRGB(0.5, 0.41 + v * 0.05, 0.3 + v * 0.1);
}
