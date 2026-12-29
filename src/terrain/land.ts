import * as THREE from 'three';
import { glslVec3 } from '../core/math.js';
import type { Region } from '../geography/region.ts';
import { HAZE } from '../weather/haze.js';
import { DISC, SUN } from '../weather/sun.js';
import { litMaterial } from './material.js';
import { tRock, tSoil, tWave } from './textures.js';

/*
 * Ground for a real place, tens of kilometres across.
 *
 * The land is cut into squares, and each square into four smaller ones, until the ones near the camera are 400 m wide
 * with a point every 12.5 m. Every point also knows where it would be in the next coarser square, and slides towards
 * that as it gets further away, so squares of different sizes always meet and nothing pops.
 */
const ROOT = 12800,
  LEAF = 400,
  N = 32,
  ROW = N + 1,
  REACH = 1.7,
  SKIRT = 4 * N;
const POINTS = ROW * ROW + SKIRT;

const INDEX = (() => {
  const out: number[] = [];
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++) {
      const a = r * ROW + c;
      out.push(a, a + ROW, a + 1, a + 1, a + ROW, a + ROW + 1);
    }
  // a skirt hanging from the edge hides the hairline gaps left by rounding
  const edge = Array.from({ length: SKIRT }, (_, i) => edgePoint(i));
  for (let i = 0; i < SKIRT; i++) {
    const j = (i + 1) % SKIRT,
      a = edge[i],
      b = edge[j],
      c = ROW * ROW + i,
      d = ROW * ROW + j;
    out.push(a, b, c, b, d, c);
  }
  return new THREE.BufferAttribute(new Uint16Array(out), 1);
})();
function edgePoint(i: number): number {
  const side = (i / N) | 0,
    k = i % N;
  return side === 0 ? k : side === 1 ? k * ROW + N : side === 2 ? N * ROW + N - k : (N - k) * ROW;
}

interface Square {
  x: number;
  z: number;
  size: number;
  mesh: THREE.Mesh | null;
  parts: Square[] | null;
  low: number;
  high: number;
  seen: number;
}

export class Land {
  readonly group = new THREE.Group();
  readonly material: THREE.Material;
  private readonly roots: Square[] = [];
  private readonly spare: THREE.BufferGeometry[] = [];
  private wanted: Square[] = [];
  private turn = 0;
  private readonly eye = { value: new THREE.Vector2() };
  private readonly time = { value: 0 };
  private readonly grid = new Float32Array((ROW + 2) * (ROW + 2));

  constructor(private readonly region: Region) {
    const { west, north } = region.info;
    for (let z = north; z < region.south; z += ROOT)
      for (let x = west; x < region.east; x += ROOT) this.roots.push(this.square(x, z, ROOT));
    this.material = landMaterial(region, this.eye, this.time);
  }

  private square(x: number, z: number, size: number): Square {
    return { x, z, size, mesh: null, parts: null, low: 0, high: 900, seen: 0 };
  }

  /** Choose which squares to show, and build up to "budget" missing ones. Returns how many are still to build. */
  update(eye: THREE.Vector3, time: number, budget: number): number {
    this.turn++;
    this.eye.value.set(eye.x, eye.z);
    this.time.value = time;
    this.wanted = [];
    for (const s of this.roots) this.choose(s, eye);
    this.wanted.sort((a, b) => this.far(a, eye) / a.size - this.far(b, eye) / b.size);
    const now = this.wanted.slice(0, budget);
    for (const s of now) this.build(s);
    for (const s of this.roots) this.tidy(s);
    return this.wanted.length - now.length;
  }

  /** Build everything in view at once, for the start of a flight. */
  settle(eye: THREE.Vector3, time: number): void {
    for (let i = 0; i < 12 && this.update(eye, time, 400) + this.wanted.length > 0; i++);
  }

  private far(s: Square, eye: THREE.Vector3): number {
    const dx = Math.max(s.x - eye.x, 0, eye.x - s.x - s.size),
      dz = Math.max(s.z - eye.z, 0, eye.z - s.z - s.size);
    return Math.hypot(dx, dz);
  }

  private choose(s: Square, eye: THREE.Vector3): void {
    s.seen = this.turn;
    if (!s.mesh) this.wanted.push(s);
    if (s.size > LEAF && this.far(s, eye) < s.size * REACH) {
      const h = s.size / 2;
      s.parts ??= [
        this.square(s.x, s.z, h),
        this.square(s.x + h, s.z, h),
        this.square(s.x, s.z + h, h),
        this.square(s.x + h, s.z + h, h),
      ];
      const ready = s.parts.every((p) => p.mesh);
      if (ready || !s.mesh) {
        if (s.mesh) s.mesh.visible = false;
        for (const p of s.parts) this.choose(p, eye);
        return;
      }
      // keep showing the larger square until all four smaller ones are built
      for (const p of s.parts) {
        p.seen = this.turn;
        if (!p.mesh) this.wanted.push(p);
      }
    }
    if (s.mesh) s.mesh.visible = true;
    if (s.parts) for (const p of s.parts) this.hide(p);
  }

  private hide(s: Square): void {
    if (s.mesh) s.mesh.visible = false;
    if (s.parts) for (const p of s.parts) this.hide(p);
  }

  /** Let go of squares that haven't been wanted for a while. */
  private tidy(s: Square): void {
    if (!s.parts) return;
    for (const p of s.parts) this.tidy(p);
    if (s.parts.every((p) => this.turn - p.seen > 90 && !p.parts)) {
      for (const p of s.parts)
        if (p.mesh) {
          this.group.remove(p.mesh);
          this.spare.push(p.mesh.geometry);
        }
      s.parts = null;
    }
  }

  private geometry(): THREE.BufferGeometry {
    const old = this.spare.pop();
    if (old) return old;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(POINTS * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(POINTS * 4), 4, true));
    g.setAttribute('aCoarse', new THREE.BufferAttribute(new Float32Array(POINTS * 2), 2)); // height on the coarser grid, and the distance to be there by
    g.setAttribute('aLight', new THREE.BufferAttribute(new Uint8Array(POINTS * 4), 4, true));
    g.setIndex(INDEX);
    g.boundingSphere = new THREE.Sphere();
    g.boundingBox = new THREE.Box3();
    return g;
  }

  private build(s: Square): void {
    const { region, grid } = this,
      step = s.size / N,
      W = ROW + 2,
      g = this.geometry(),
      pos = g.attributes.position.array as Float32Array,
      nor = g.attributes.normal.array as Int8Array,
      coarse = g.attributes.aCoarse.array as Float32Array,
      light = g.attributes.aLight.array as Uint8Array;
    for (let r = 0; r < W; r++)
      for (let c = 0; c < W; c++) grid[r * W + c] = region.groundAt(s.x + (c - 1) * step, s.z + (r - 1) * step);
    const end = s.size === ROOT ? 1e9 : s.size * 2 * REACH;
    let low = 1e9,
      high = -1e9;
    for (let r = 0; r < ROW; r++)
      for (let c = 0; c < ROW; c++) {
        const i = r * ROW + c,
          k = (r + 1) * W + c + 1,
          y = grid[k],
          x = s.x + c * step,
          z = s.z + r * step;
        low = Math.min(low, y);
        high = Math.max(high, y);
        pos[i * 3] = c * step;
        pos[i * 3 + 1] = y;
        pos[i * 3 + 2] = r * step;
        // where this point sits on the coarser grid's triangles, which are cut the same way as these
        const oddC = c & 1,
          oddR = r & 1;
        coarse[i * 2 + 1] = end;
        coarse[i * 2] =
          oddC && oddR
            ? (grid[k - W + 1] + grid[k + W - 1]) / 2
            : oddC
              ? (grid[k - 1] + grid[k + 1]) / 2
              : oddR
                ? (grid[k - W] + grid[k + W]) / 2
                : y;
        let nx = grid[k - 1] - grid[k + 1],
          nz = grid[k - W] - grid[k + W],
          ny = 2 * step;
        const l = 127 / Math.hypot(nx, ny, nz);
        nor[i * 4] = nx * l;
        nor[i * 4 + 1] = ny * l;
        nor[i * 4 + 2] = nz * l;
        light[i * 4] = this.sunlit(x, y + 2, z) * 255;
        const around =
          (region.rough(x - 130, z) + region.rough(x + 130, z) + region.rough(x, z - 130) + region.rough(x, z + 130)) /
          4;
        light[i * 4 + 1] = Math.min(1, Math.max(0.5, 0.92 - (around - y) / 260)) * 255;
      }
    for (let i = 0; i < SKIRT; i++) {
      const a = edgePoint(i),
        b = ROW * ROW + i;
      pos[b * 3] = pos[a * 3];
      pos[b * 3 + 1] = pos[a * 3 + 1] - s.size * 0.02;
      pos[b * 3 + 2] = pos[a * 3 + 2];
      coarse[b * 2] = coarse[a * 2] - s.size * 0.02;
      coarse[b * 2 + 1] = end;
      for (let k = 0; k < 4; k++) {
        nor[b * 4 + k] = nor[a * 4 + k];
        light[b * 4 + k] = light[a * 4 + k];
      }
    }
    for (const name in g.attributes) g.attributes[name].needsUpdate = true;
    const half = s.size / 2;
    g.boundingBox!.min.set(0, low - s.size * 0.02, 0);
    g.boundingBox!.max.set(s.size, high, s.size);
    g.boundingSphere!.center.set(half, (low + high) / 2, half);
    g.boundingSphere!.radius = Math.hypot(half, half, (high - low) / 2 + s.size * 0.02);
    const mesh = new THREE.Mesh(g, this.material);
    mesh.position.set(s.x, 0, s.z);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    s.mesh = mesh;
    s.low = low;
    s.high = high;
    mesh.visible = false;
    this.group.add(mesh);
  }

  /** 0 where a hill stands in front of the sun, 1 in the open. */
  sunlit(x: number, y: number, z: number): number {
    let clear = 1;
    for (let t = 30; t < 2600; t *= 1.42) {
      const h = y + SUN.y * t;
      if (h > 910) break;
      const g = (h - this.region.rough(x + SUN.x * t, z + SUN.z * t)) / (t * 0.045 + 4);
      if (g < clear) {
        clear = g;
        if (clear < -1) return 0;
      }
    }
    const s = Math.min(1, Math.max(0, (clear + 1) / 2));
    return s * s * (3 - 2 * s);
  }
}

function landMaterial(region: Region, eye: { value: THREE.Vector2 }, time: { value: number }): THREE.Material {
  const { cover } = region.info,
    span = cover.size * cover.texel;
  const uniforms = {
    tRock,
    tSoil,
    tWave,
    tCover: { value: region.cover },
    uEye: eye,
    uTime: time,
  };
  const material = litMaterial(new THREE.MeshLambertMaterial(), 'land', {
    uniforms,
    vpars: 'attribute vec2 aCoarse; uniform vec2 uEye; varying vec3 vW,vNw;',
    vert: `vW = (modelMatrix*vec4(position,1.)).xyz; vNw = normal;
      transformed.y = vW.y = mix(vW.y, aCoarse.x, smoothstep(aCoarse.y*.72, aCoarse.y*.98, distance(vW.xz,uEye)));`,
    pars: `uniform sampler2D tRock,tSoil,tWave,tCover; uniform float uTime; uniform vec2 uEye; varying vec3 vW,vNw; vec3 gWN; float gWet;
      vec2 cell(vec2 p){ vec2 i=floor(p),f=p-i; float a=9.,b=9.,id=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),o=g+.15+.7*vec2(h21(i+g),h21(i+g+31.7))-f; float d=max(abs(o.x),abs(o.y))*.6+length(o)*.4; if(d<a){ b=a; a=d; id=h21(i+g+7.3); } else if(d<b) b=d; } return vec2(b-a,id); }`,
    normal: 'normal = normalize((viewMatrix*vec4(gWN,0.)).xyz);',
    // Reading the rock and working out the fields are the expensive parts. Each is skipped where none of it would show, and
    // the whole land is skipped under water. Texture reads inside a branch have to be told how far apart the pixels are.
    albedo: `
{
  vec3 P = vW, N0 = normalize(vNw); float far = length(P.xz-uEye), near = exp(-far*.0016), close = exp(-far*.006);
  vec3 Px = dFdx(P), Py = dFdy(P);
  vec2 cuv = (P.xz-vec2(${cover.west.toFixed(1)},${cover.north.toFixed(1)}))/${span.toFixed(1)};
  vec4 cov = texture2D(tCover, cuv); float known = step(0.,min(cuv.x,cuv.y))*step(max(cuv.x,cuv.y),1.);
  vec4 s1 = texture2D(tSoil, P.xz*.041), s2 = texture2D(tSoil, P.xz*.0043+.4), s3 = texture2D(tSoil, P.zx*.00063+.17), r2 = texture2D(tRock, P.xz*.0021+.3);
  float wet = max(smoothstep(0.,3.,(cov.g*255.-128.)*.5)*known, 1.-smoothstep(.12,.35,P.y));
  gWet = wet; gWN = vec3(0.,1.,0.); diffuseColor.rgb = vec3(.010,.014,.013);
  if (wet < 1.) {
    float wobble = (s1.r-.5)*8.*near;
    float wood = smoothstep(-3.,3.,(cov.r*255.-128.)*.5+wobble)*known, road = cov.b*known*(1.-wet);
    float steep = 1.-N0.y, crag = smoothstep(.13,.30,steep+(s1.r-.5)*.10*near+(r2.r-.5)*.10);
    float high = smoothstep(110.,330.,P.y+(s2.r-.5)*150.+(s3.r-.5)*170.), lowland = (1.-high)*(1.-smoothstep(.03,.12,steep));

    // Grazed valley floors in walled fields, bracken on the slopes, pale moor grass and heather on the tops
    vec3 bracken = mix(vec3(.138,.098,.050), vec3(.112,.118,.050), smoothstep(.35,.65,s2.a*.5+r2.r*.5))*(.55+.85*s1.r);
    vec3 moor = mix(vec3(.215,.178,.088), vec3(.105,.074,.058), smoothstep(.44,.60,s3.r*.55+s2.r*.45))*(.60+.76*s1.r);
    vec3 col = mix(bracken, moor, smoothstep(260.,520.,P.y+(s2.r-.5)*200.));
    if (lowland > 0. && wood < 1. && crag < 1.) {
      vec2 f = cell(P.xz*mat2(.0056,.0021,-.0021,.0056)+(s2.gb-.5)*.10); float line = 1.-smoothstep(.0,.022+.00006*far,f.x);
      vec3 grass = mix(vec3(.115,.155,.035), vec3(.215,.205,.060), f.y*.75+s2.r*.25)*(.62+.72*s1.r);
      grass = mix(grass, grass*mix(.34,1.,smoothstep(1500.,9000.,far)), line*.85*(1.-smoothstep(3000.,9000.,far)));
      col = mix(col, grass, lowland);
    }

    // Slate and scree where it's steep
    vec3 bump = vec3(0.);
    if (crag > 0.) {
      #define ROCK(uv,s,o) texture2DGradEXT(tRock, P.uv*s+o, Px.uv*s, Py.uv*s)
      vec4 a1 = ROCK(zy,.031,0.), a2 = ROCK(xy,.031,.37), b1 = ROCK(zy,.0072,.21), b2 = ROCK(xy,.0072,.63);
      float wx = abs(N0.x)/(abs(N0.x)+abs(N0.z)+1e-4); vec4 A = mix(a2,a1,wx), B = mix(b2,b1,wx);
      vec3 rock = mix(vec3(.150,.140,.145), vec3(.235,.205,.180), B.r)*(.45+1.05*A.r)*mix(.6,1.,A.a)*mix(.7,1.,B.a);
      rock = mix(rock, moor*.9, smoothstep(.45,.70,s2.r)*.55*(1.-smoothstep(.34,.55,steep)));
      col = mix(col, rock, crag);
      vec3 g = vec3((a2.g*2.-1.)*(1.-wx), mix(a2.b,a1.b,wx)*2.-1., (a1.g*2.-1.)*wx), gm = vec3((b2.g*2.-1.)*(1.-wx), mix(b2.b,b1.b,wx)*2.-1., (b1.g*2.-1.)*wx);
      bump = crag*(g*.9*near+gm*.75);
    }

    // Woods: dark conifers with larch turning gold, broadleaves lower down
    if (wood > 0.) {
      vec4 litter = texture2DGradEXT(tSoil, P.xz*.019, Px.xz*.019, Py.xz*.019);
      vec3 trees = mix(vec3(.030,.044,.022), vec3(.120,.082,.026), smoothstep(.62,.74,s2.r*.6+s3.r*.4)); trees = mix(trees, vec3(.088,.076,.028), (1.-smoothstep(60.,170.,P.y))*.6)*(.45+1.1*litter.r);
      col = mix(col, trees, wood);
      bump += wood*vec3(litter.g*2.-1.,0.,litter.b*2.-1.)*1.5*near;
    }
    col = mix(col, vec3(.170,.160,.150)*(.8+.4*s1.r), smoothstep(.25,.62,road)*(1.-wood*.4));

    gWN = mix(normalize(N0 + bump + (1.-crag)*vec3(s1.g*2.-1.,0.,s1.b*2.-1.)*.30*close), gWN, wet);
    diffuseColor.rgb = mix(col, diffuseColor.rgb, wet);
  }
}`,
  }) as THREE.Material;
  // Water reflects the sky, the sun and, roughly, the hills on the far shore
  const compile = material.onBeforeCompile.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${HAZE.replace('hazeCol', 'skyLow')}\nvoid main() {`)
      .replace(
        'outgoingLight = min(outgoingLight, vec3(40.));',
        `if (gWet > .001) {
          vec3 V = normalize(vW-cameraPosition); float d = length(vW-cameraPosition), calm = exp(-d*.0009);
          vec2 w = (texture2D(tWave,vW.xz*.021+uTime*vec2(.011,.017)).gb+texture2D(tWave,vW.zx*.0067-uTime*vec2(.006,.004)).gb-1.)*(.10+.22*calm);
          vec3 n = normalize(vec3(w.x,1.,w.y)), r = reflect(V,n); r.y = abs(r.y)+.02; r = normalize(r);
          float fres = .025+.975*pow(1.-max(dot(-V,n),0.),5.), s = max(dot(r,${glslVec3(DISC)}),0.);
          vec3 sky = mix(skyLow(r), vec3(.16,.17,.30), smoothstep(.05,.62,r.y));
          vec3 water = mix(vec3(.018,.026,.024), sky, clamp(fres,0.,1.)) + vec3(9.,5.2,2.3)*pow(s,520.)*vLit.x + vec3(1.,.55,.24)*pow(s,40.)*.22*vLit.x;
          outgoingLight = mix(outgoingLight, water, gWet);
        }
        outgoingLight = min(outgoingLight, vec3(40.));`,
      );
  };
  return material;
}
