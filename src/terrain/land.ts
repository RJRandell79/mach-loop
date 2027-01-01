import * as THREE from 'three';
import { glslVec3 } from '../core/math.js';
import type { Region } from '../geography/region.ts';
import { VALLEY_HAZE } from '../weather/haze.js';
import { cloudShade } from '../weather/shade.ts';
import { DISC, SUN } from '../weather/sun.js';
import { ACROSS, along, LARCH, TREES_TO } from './canopy.ts';
import { type Cuttings, FINE, GONE } from './cuttings.ts';
import { FIELDS, MOST, TURN } from './fields.ts';
import { litMaterial } from './material.js';
import type { Photos } from './photos.ts';
import type { Roads } from './roads.ts';
import { FIELD, type Survey, WILD } from './survey.ts';
import { tFields, tRock, tSoil, tWave } from './textures.js';

/*
 * Ground for a real place, tens of kilometres across.
 *
 * The land is cut into squares, and each square into four smaller ones, until the ones near the camera are 400 m wide
 * with a point every 12.5 m. Every point also knows where it would be in the next coarser square, and slides towards
 * that as it gets further away, so squares of different sizes always meet and nothing pops.
 */
const ROOT = 12800,
  N = 32,
  LEAF = N * FINE, // 400 m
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

  constructor(
    private readonly region: Region,
    survey: Survey,
    photos: Photos,
    roads: Roads,
    private readonly cuttings: Cuttings,
  ) {
    const { west, north } = region.info;
    for (let z = north; z < region.south; z += ROOT)
      for (let x = west; x < region.east; x += ROOT) this.roots.push(this.square(x, z, ROOT));
    this.material = landMaterial(region, survey, photos, roads, this.eye, this.time);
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
    const { region, grid, cuttings } = this,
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
        // Out of the way of a road with a shape of its own. Nothing larger than this is ever near enough to matter
        const dug = s.size === LEAF ? cuttings.dig(x, z) : null;
        if (dug !== null) {
          pos[i * 3 + 1] = dug;
          coarse[i * 2 + 1] = GONE;
        }
        let nx = grid[k - 1] - grid[k + 1],
          nz = grid[k - W] - grid[k + W],
          ny = 2 * step;
        const l = 127 / Math.hypot(nx, ny, nz);
        nor[i * 4] = nx * l;
        nor[i * 4 + 1] = ny * l;
        nor[i * 4 + 2] = nz * l;
        light[i * 4] = this.sunlit(x, y + 2, z) * 255;
        light[i * 4 + 1] = this.open(x, y, z) * 255;
        light[i * 4 + 2] = light[i * 4 + 3] = 128;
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

  /** The ground as it's drawn near the jet. What the jet hits is region.groundAt, which differs beside the A roads. */
  drawnAt(x: number, z: number): number {
    return this.cuttings.heightAt(x, z) ?? this.region.groundAt(x, z);
  }

  /** How much of the sky a place can see: less in a dip, and more on a ridge. */
  open(x: number, y: number, z: number): number {
    const { region } = this,
      around =
        (region.rough(x - 130, z) + region.rough(x + 130, z) + region.rough(x, z - 130) + region.rough(x, z + 130)) / 4;
    return Math.min(1, Math.max(0.5, 0.92 - (around - y) / 260));
  }

  /** 0 where a hill stands in front of the sun, 1 in the open, and between the two in the shadow of a cloud. */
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
    return s * s * (3 - 2 * s) * cloudShade(x, z);
  }
}

function landMaterial(
  region: Region,
  survey: Survey,
  photos: Photos,
  roads: Roads,
  eye: { value: THREE.Vector2 },
  time: { value: number },
): THREE.Material {
  const { cover } = region.info,
    { west, north, tile } = survey.info,
    { width: wide, height: high } = survey.layers.image as { width: number; height: number },
    span = cover.size * cover.texel;
  const uniforms = {
    tRock,
    tSoil,
    tWave,
    tFields,
    tCover: { value: region.cover },
    tReal: { value: survey.fields },
    tWild: { value: survey.wild },
    tLayers: { value: survey.layers },
    tGrass: { value: photos.grass },
    tBracken: { value: photos.bracken },
    tCrag: { value: photos.crag },
    tRoadGrid: { value: roads.grid },
    tRoads: { value: roads.pieces },
    uEye: eye,
    uTime: time,
  };
  const material = litMaterial(new THREE.MeshLambertMaterial(), 'land', {
    uniforms,
    vpars: 'attribute vec2 aCoarse; uniform vec2 uEye; varying vec3 vW,vNw;',
    vert: `vW = (modelMatrix*vec4(position,1.)).xyz; float settled = smoothstep(aCoarse.y*.72, aCoarse.y*.98, distance(vW.xz,uEye));
      transformed.y = vW.y = mix(vW.y, aCoarse.x, settled); vNw = normal;
      // and turns to face the way the land does. Only a road's strip has any turning to do (see cuttings.ts)
      vNw.xz += (aLight.zw*255.-128.)/127.*settled;`,
    pars: `uniform sampler2D tRock,tSoil,tWave,tCover,tFields,tLayers,tGrass,tBracken,tCrag; uniform highp sampler2DArray tReal,tWild;
      #define TILE ${tile.toFixed(1)}
      #define ORIGIN vec2(${(west + survey.first[0] * tile).toFixed(1)},${(north + survey.first[1] * tile).toFixed(1)})
      uniform float uTime; uniform vec2 uEye; varying vec3 vW,vNw; vec3 gWN; float gWet,gDeep;
      #define DASH_BLUR 3.
      #define GRIT (vec3(.250,.240,.212)*(.30+1.05*tuft.r+.5*(tone-.48)))
      ${roads.glsl}
      // Metres inside the water, along a smooth curve through the map's points (Mitchell and Netravali's) instead of straight
      // lines between them. It takes the corners off the banks and leaves the river where it is: 99% of the bank moves by less than 1.4 m
      vec4 curve(float t){ float u=1.-t; return vec4((7.*u-6.)*u*u, (21.*t-36.)*t*t+16., (21.*u-36.)*u*u+16., (7.*t-6.)*t*t)/18.; }
      float bank(vec2 uv){ vec2 p=uv*${cover.size}.-.5, i=floor(p), f=p-i; ivec2 c=ivec2(i); vec4 x=curve(f.x), y=curve(f.y); float d=0.;
        for(int r=0;r<4;r++) d+=y[r]*dot(x,vec4(texelFetch(tCover,c+ivec2(-1,r-1),0).g,texelFetch(tCover,c+ivec2(0,r-1),0).g,texelFetch(tCover,c+ivec2(1,r-1),0).g,texelFetch(tCover,c+ivec2(2,r-1),0).g));
        return (d*255.-128.)*.5; }`,
    normal: 'normal = normalize((viewMatrix*vec4(gWN,0.)).xyz);',
    // Each part is skipped where none of it would show, and
    // the whole land is skipped under water. Texture reads inside a branch have to be told how far apart the pixels are.
    albedo: `
{
  vec3 P = vW, N0 = normalize(vNw); float far = length(P.xz-uEye), near = max(0.,exp(-far*.0016)*1.1-.1), close = exp(-far*.006);
  vec3 Px = dFdx(P), Py = dFdy(P);
  vec2 cuv = (P.xz-vec2(${cover.west.toFixed(1)},${cover.north.toFixed(1)}))/${span.toFixed(1)};
  vec4 cov = texture2D(tCover, cuv); float known = step(0.,min(cuv.x,cuv.y))*step(max(cuv.x,cuv.y),1.);
  vec4 s1 = vec4(.48,.5,.5,.5), s2 = texture2D(tSoil, P.xz*.0043+.4), s3 = texture2D(tSoil, P.zx*.00063+.17);
  if (near > 0.) s1 = texture2DGradEXT(tSoil, P.xz*.041, Px.xz*.041, Py.xz*.041);
  // Edges are drawn at least as soft as a pixel is wide, or they turn into steps in the distance
  float soft = far*.0022, inside = (cov.g*255.-128.)*.5, sharp = 1.-smoothstep(1200.,1700.,far);
  if (abs(inside) < 16. && sharp > 0. && known > 0.) inside = mix(inside, bank(cuv), sharp);
  // The map says where the water is. Only beyond the mapped area does ground at sea level count, and there its slope says how
  // many metres away the edge is
  float level = clamp((.24-P.y)*N0.y/max(length(N0.xz),.012), -64., 64.);
  if (known == 0.) inside = level;
  inside += (s1.r-.48)*7.*near+(s2.r-.48)*6.; // no bank is a perfect curve
  float wet = smoothstep(.9-soft,2.1+soft,inside);
  // Roads are looked for only where the map's rough picture of them says there's one about. Further off that picture will do
  vec4 road = vec4(0.); float away = cov.b*known;
  if (away > 0.) {
    float rough = smoothstep(1500.,2600.,far);
    if (rough < 1.) { road = roadAt(P.xz,Px.xz,Py.xz); road.xyz *= 1.-rough; }
    road.x += rough*smoothstep(.1,.7,away)*.36;
    // They go over water, for want of a bridge. The two at Machynlleth are real ones (see bridges.ts)
    wet *= 1.-road.x;
  }
  // Beside an A road the ground is cut and banked (see cuttings.ts). "rise" is how steeply it climbs away from the road, or falls if negative
  float beside = gAway < 15. ? 1.-smoothstep(430.,640.,far) : 0., face = 0., toe = 0., rise = 0.;
  if (beside > 0.) {
    float ragged = gAway+(s1.r-.48)*1.6; rise = -dot(N0.xz,gOut)/max(N0.y,.2);
    face = beside*smoothstep(.26,.48,abs(rise))*smoothstep(4.6,5.8,ragged)*(1.-smoothstep(12.,15.,gAway));
    toe = beside*smoothstep(.10,.30,rise)*smoothstep(3.9,4.9,ragged)*(1.-smoothstep(5.4,6.9,ragged));
  }
  gWet = wet; gDeep = smoothstep(0.,6.,inside); gWN = vec3(0.,1.,0.); diffuseColor.rgb = vec3(.010,.014,.013);
  if (wet < 1.) {
    float wobble = (s1.r-.5)*8.*near;
    float wood = smoothstep(-3.-soft,3.+soft,(cov.r*255.-128.)*.5+wobble)*known;
    // One patch of soil, repeated, gives itself away as rows of dots. So the small one is used only near to, and a patch ten
    // times larger, which has just as much detail at that distance, takes over
    float tone = mix(.48+(s2.r-.48)*1.7, s1.r, near), low = exp(-far*.0065);
    vec3 tuft = vec3(.48,.5,.5);
    if (low > .04) { mat2 turn = mat2(.106,.075,-.075,.106); tuft = mix(tuft, texture2DGradEXT(tSoil, turn*P.xz, turn*Px.xz, turn*Py.xz).rgb, min(1.,low*1.6)); }
    tone += (tuft.r-.48)*.9;
    float steep = 1.-N0.y, crag = smoothstep(.13,.30,steep+(s1.r-.5)*.10*near+(s3.g-.5)*.10);
    // Where the map has a wood and the survey found no trees. Nothing says what grows there now, so this is an interpretation
    float felled = (1.-cov.a)*(1.-wood)*known;
    float paved = step(.999,road.x); // nothing else shows there
    crag *= (1.-felled)*(1.-wood)*(1.-face)*(1.-paved); // none of these shows any rock, so don't work it out
    float high = smoothstep(110.,330.,P.y+(s2.r-.5)*150.+(s3.r-.5)*170.), lowland = (1.-high)*(1.-smoothstep(.03,.12,steep));

    // Grazed valley floors in walled fields, bracken on the slopes, pale moor grass and heather on the tops
    vec3 bracken = mix(vec3(.138,.098,.050), vec3(.112,.118,.050), smoothstep(.35,.65,s2.a*.5+s3.r*.5))*(.55+.85*tone);
    vec3 moor = mix(vec3(.215,.178,.088), vec3(.105,.074,.058), smoothstep(.44,.60,s3.r*.55+s2.r*.45))*(.60+.76*tone);
    vec3 col = mix(bracken, moor, smoothstep(260.,520.,P.y+(s2.r-.5)*200.));
    if (felled > 0.) {
      // Grey-brown brash, pale dead grass and rusty bracken, with the cut tops of stumps
      vec4 litter = vec4(.48,.5,.5,.5); if (far < 2600.) litter = mix(texture2DGradEXT(tSoil, P.zx*.023, Px.zx*.023, Py.zx*.023), litter, smoothstep(1500.,2600.,far));
      vec3 brash = mix(vec3(.118,.098,.068), vec3(.190,.168,.072), smoothstep(.42,.60,s2.a*.45+tuft.r*.55));
      brash = mix(brash, vec3(.128,.086,.040), smoothstep(.50,.68,s2.g*.5+s3.r*.5)*.65);
      brash = mix(brash, vec3(.092,.112,.036), smoothstep(.42,.58,s2.b*.6+s3.g*.4)*.7)*(.34+1.28*litter.r)*(.7+.6*tone);
// Machines leave the brash in rows
      float row = .5+.5*sin(P.x*.31+P.z*.40+(s2.r-.5)*26.);
      brash *= 1.+((row-.5)*.5+(tuft.r-.48)*1.4)*max(0.,exp(-far*.0022)*1.1-.1);
      col = mix(col, brash+vec3(.20,.16,.10)*smoothstep(.61,.72,litter.r)*near, felled);
    }

    // Surveyed country, with its real fields. Close to, photographs give the grass, bracken and rock their detail. They fade
    // out before the edge of it
    vec2 grid = (P.xz-ORIGIN)/TILE; ivec2 at = ivec2(floor(grid)); vec4 real = vec4(1.,.5,0.,0.); float rim = 0.;
    float layer = at.x>=0 && at.y>=0 && at.x<${wide} && at.y<${high} ? floor(texelFetch(tLayers,at,0).r*255.+.5) : 0.;
    if (layer > 0. && wood+felled < 1.) { // none of this shows in a wood or a clearing
      vec2 in1 = grid-vec2(at);
      real.ra = textureGrad(tReal, vec3((in1*250.+3.+(s2.gb-.5)*.5)/${FIELD}., layer-1.), Px.xz*${(250 / FIELD).toFixed(6)}/TILE, Py.xz*${(250 / FIELD).toFixed(6)}/TILE).rg;
      vec2 ground = textureGrad(tWild, vec3((in1*${WILD - 4}.+2.)/${WILD}., layer-1.), Px.xz*${((WILD - 4) / WILD).toFixed(6)}/TILE, Py.xz*${((WILD - 4) / WILD).toFixed(6)}/TILE).rg;
      real.g = ground.x; rim = ground.y*255.;
    }
    float photo = smoothstep(0.,250.,rim)*(1.-smoothstep(500.,1500.,far)), fine = photo*(1.-smoothstep(220.,450.,far));
    float shaded = smoothstep(.60,.95,real.g), tame = 1.-smoothstep(.06,.34,real.g);
    // smooth, enclosed ground is pasture even where it's a little steep
    lowland = max(lowland, tame*(1.-smoothstep(.10,.20,steep))*(1.-high*.5))*(1.-felled);
    photo *= 1.-felled;
    if (photo > 0. && lowland < .97 && paved < 1.) {
      vec3 frond = texture2DGradEXT(tBracken, P.xz*.013, Px.xz*.013, Py.xz*.013).rgb*2.;
      col *= mix(vec3(1.), frond, photo*.75);
    }
    if (lowland > 0. && wood < 1. && crag < 1. && paved < 1.) {
      vec4 field = real; if (rim <= 0.) field = texture2D(tFields, (P.xz*${TURN}+(s2.gb-.5)*.012)/${FIELDS}.);
      float line = 1.-smoothstep(.0,mix(.088,.062,smoothstep(0.,60.,rim))+mix(.00024,.00015,smoothstep(0.,60.,rim))*far,field.r); // about 3.7 m each side, and 2.6 m for a real one
      // Each field's own shade, from lush through grazed to freshly cut. The shades are real, and the colours are made up
      float pale = min(1.,field.a*${(1 / MOST).toFixed(4)}), cut = pale+(s2.r-.48)*.30;
      vec3 grass = mix(mix(vec3(.074,.128,.027), vec3(.130,.172,.038), clamp(cut*2.2,0.,1.)), vec3(.242,.226,.077), smoothstep(.38,1.,cut)*(.45+.55*smoothstep(.38,.60,tuft.r)))*(.62+.72*tone);
      grass = mix(grass, vec3(.300,.275,.110), smoothstep(.56,.78,tuft.r)*(.18+.2*pale)); // dry tips catch the light
      if (photo > 0.) {
        // twice over, for the clumps it grows in and, close to, for the blades
        #define GRASS(m) (texture2DGradEXT(tGrass, m*P.xz, m*Px.xz, m*Py.xz).rgb*2.)
        const mat2 FINE = mat2(.052,.021,-.021,.052), WIDE = mat2(-.0034,.0082,-.0082,-.0034);
        grass *= mix(vec3(1.), GRASS(WIDE), photo);
        if (fine > 0.) grass *= mix(vec3(1.), GRASS(FINE), fine);
      }
      grass *= 1.-.66*line*.85*(1.-smoothstep(1500.,9000.,far));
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
      if (fine > 0.) {
        vec3 stone = texture2DGradEXT(tCrag, P.xz*.033, Px.xz*.033, Py.xz*.033).rgb*2.; // from above, as few slopes here pass 45 degrees
        rock *= mix(vec3(1.), stone, fine*.8);
      }
      col = mix(col, rock, crag);
      vec3 g = vec3((a2.g*2.-1.)*(1.-wx), mix(a2.b,a1.b,wx)*2.-1., (a1.g*2.-1.)*wx), gm = vec3((b2.g*2.-1.)*(1.-wx), mix(b2.b,b1.b,wx)*2.-1., (b1.g*2.-1.)*wx);
      bump = crag*(g*.9*near+gm*.75);
    }

    col = mix(col, vec3(.070,.066,.028)*(.45+1.1*tone), shaded*.75); // leaf litter under trees that the map leaves out

    // Trees only cast real shadows near the jet. Further off, look a little way towards the sun: with trees there and none here, this is
    // in their shade, and the other way round it's the bright side of a wood
    float past = smoothstep(150.,210.,far), sunward = cov.r > .5 ? 64. : -64.;
    past *= 1.-smoothstep(4500.,6500.,far);
    if (past > 0. && abs(cov.r-.5) < .2) sunward = (texture2D(tCover, cuv+${along(SUN)}*${(20 / span).toFixed(7)}).r*255.-128.)*.5;
    col *= 1.-.5*past*smoothstep(-9.-soft,9.+soft,sunward)*(1.-wood);

    // Woods: needles under conifers, fallen leaves under the rest
    if (wood > 0.) {
      float crown = smoothstep(${(TREES_TO * 0.62).toFixed(1)},${(TREES_TO * 0.97).toFixed(1)},far); vec3 trees = vec3(0.);
      if (crown < 1.) {
        vec4 litter = texture2DGradEXT(tSoil, P.xz*.019, Px.xz*.019, Py.xz*.019);
        trees = mix(vec3(.030,.040,.021), vec3(.060,.060,.030), cov.a)*(.45+1.1*litter.r)*(1.-.35*past);
        bump += wood*vec3(litter.g*2.-1.,0.,litter.b*2.-1.)*1.5*near;
      }
      // and where the trees themselves stop being drawn, their crowns
      if (crown > 0.) {
        // softer than it need be, so that crowns a pixel or two wide don't sparkle
        vec2 lit = vec2(.5,.54); if (far < 5000.) lit = mix(texture2DGradEXT(tFields, P.xz/${ACROSS.toFixed(1)}, Px.xz*1.7/${ACROSS.toFixed(1)}, Py.xz*1.7/${ACROSS.toFixed(1)}).gb, lit, smoothstep(3200.,5000.,far)); // by then it's all one tone
        float gold = smoothstep(.70,.86,${LARCH}+(lit.y-.55)*.55+(s2.g-.5)*.4)*.8, patchy = (s2.r-.48)*1.6+(s3.r-.5)*.5;
        vec3 leaf = mix(mix(vec3(.030,.056,.021), vec3(.172,.122,.030), gold), vec3(.056,.061,.021)*(1.+patchy*vec3(1.1,.4,.0)), cov.a);
        // From the sunny side you see the lit half of every tree, and from the other side the dark half
        float with = .5+.5*dot(normalize(P.xz-cameraPosition.xz),${along(SUN)}), rimlit = smoothstep(9.+soft,-9.-soft,sunward);
        leaf *= (.35+1.3*lit.y)*mix(.45+1.1*lit.x, .55+.5*lit.x, with)*(1.+patchy*.5)*(1.+.5*rimlit);
        trees = mix(trees, leaf, crown);
        bump += wood*crown*vec3(0.,.7,0.); // trees stand upright on any slope, so even one that faces away catches some light
      }
      col = mix(col, trees, wood);
    }
    // Bars of bare gravel, where the satellite saw them. Their edges are ragged because the map of them is coarse
    float stones = 0.;
    if (real.a > .88) { stones = smoothstep(.905,.965,real.a+(s1.r-.48)*.05)*(1.-wood); col = mix(col, GRIT, stones); }
    // Banks. Where there's no survey, some have shingle
    float shore = smoothstep(-7.-soft,-1.,inside);
    if (shore > 0.) {
      // but not along ditches, which are too narrow to show any water
      if (known > 0.) shore *= smoothstep(-20.,-9.,(textureLod(tCover,cuv,2.).g*255.-128.)*.5);
      if (rim < 60.) col = mix(col, GRIT, shore*smoothstep(.44,.58,s2.g*.6+s2.r*.4)*.9*(1.-rim/60.));
      // On the Dyfi the land stops about a metre above the water. That's too little to build, so it's drawn: rough grass along the top, then a
      // step, which is bare earth wherever it has broken away, then stones. It's lit by which way it faces: is there more water towards the sun?
      float ledge = shore*(1.-stones)*known*(1.-smoothstep(350.,800.,far));
      if (ledge > 0.) {
        float lip = ledge*smoothstep(-1.7-soft,-.9,inside)*(1.-smoothstep(.5,1.+soft,inside)), broken = smoothstep(.38,.66,s2.a*.55+s1.a*.45+(tuft.r-.48)*.6),
          facing = clamp((textureLod(tCover,cuv+${along(SUN)}*${(14 / span).toFixed(7)},0.).g-cov.g)*${(255 / 2 / 14).toFixed(3)}, -1., 1.);
        col = mix(col, mix(vec3(.088,.112,.032), vec3(.225,.200,.088), smoothstep(.44,.66,tuft.r))*(.55+.8*tone), ledge*.75*smoothstep(-6.5,-2.,inside+(s1.g-.5)*5.));
        col = mix(col, mix(col*.8, vec3(.118,.096,.070)*(.15+1.75*tuft.r), broken), lip);
        col = mix(col, vec3(.235,.228,.205)*(.2+1.2*tuft.r), ledge*smoothstep(-1.5,.4,inside)*smoothstep(.57,.66,s1.r)*.85);
        bump += lip*facing*.8*vec3(${along(SUN)}, 0.).xzy;
      }
      // and everywhere, a dark wet line where the land stops
      col *= 1.-.6*smoothstep(mix(-1.8,.4,ledge)-soft,mix(0.,1.4,ledge),inside)*(1.-smoothstep(300.,1500.,far));
    }

    if (away > 0.) {
      // Mown grass beside the bigger roads, then worn tarmac, paler on the lanes, then paint
      if (face > 0.) {
        // Where the hill was cut away it's broken earth and slate, with grass getting a hold. The slope below a road is rank grass
        vec3 earth = mix(vec3(.112,.082,.052), vec3(.096,.093,.092), smoothstep(.42,.60,s2.a*.5+s1.a*.5))*(.18+1.50*tuft.r),
          rank = mix(vec3(.082,.108,.030), vec3(.215,.190,.082), smoothstep(.42,.64,tuft.r))*(.55+.8*tone);
        col = mix(col, mix(rank, earth, step(0.,rise)*.9*smoothstep(.40,.62,s1.a*.5+s2.a*.5+(tuft.r-.48)*.5)), face*.92);
      }
      col = mix(col, mix(vec3(.105,.135,.036), vec3(.20,.19,.075), s2.r)*(.55+.85*tone), road.y*(1.-road.x)*.75);
      vec3 tar = mix(vec3(.118,.112,.104), vec3(.082,.082,.086), smoothstep(.5,2.5,road.w))*(.74+.52*s1.r)*(.85+.3*s2.a);
      float worn = .85;
      if (beside > 0.) {
        // A bank shades the ditch at its foot. The edge of the road is gritty, its surface has been patched, and the paint comes and goes
        float edge = gAway+(s1.r-.48)*1.3+(tuft.r-.48)*.9;
        col = mix(col, vec3(.205,.190,.160)*(.35+1.2*tuft.r), beside*.8*smoothstep(3.1,3.5,edge)*(1.-smoothstep(3.9,4.4,edge)));
        col *= 1.-.45*toe;
        tar = mix(tar, mix(vec3(.098,.092,.083), vec3(.066,.063,.060), smoothstep(.47,.53,s2.a))*(.62+.72*s1.r)*(.88+.12*smoothstep(.2,.45,abs(abs(gAway-1.75)-.85))), beside);
        worn = mix(worn, .35+.5*smoothstep(.40,.52,s1.r), beside);
      }
      col = mix(col, tar, min(1.,road.x)); col = mix(col, vec3(.52,.51,.48), min(1.,road.z)*worn);
      bump *= 1.-road.x;
    }

    gWN = mix(normalize(N0 + bump + (1.-crag)*(vec3(s1.g*2.-1.,0.,s1.b*2.-1.)*.30*close+vec3(tuft.g*2.-1.,0.,tuft.b*2.-1.)*.55)), gWN, wet);
    diffuseColor.rgb = mix(col, diffuseColor.rgb, wet);
  }
}`,
  }) as THREE.Material;
  // Water reflects the sky, the sun and, roughly, the hills on the far shore
  const compile = material.onBeforeCompile.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('attribute vec2 aLight', 'attribute vec4 aLight')
      .replace('vLit = aLight;', 'vLit = aLight.xy;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${VALLEY_HAZE.replaceAll('valley', 'over')}\nvoid main() {`)
      .replace(
        'outgoingLight = min(outgoingLight, vec3(40.));',
        `if (gWet > .001) {
          vec3 V = normalize(vW-cameraPosition); float d = length(vW-cameraPosition), calm = exp(-d*.0009), close = exp(-d*.0042);
          vec3 a = texture2D(tWave,vW.xz*.021+uTime*vec2(.011,.017)).rgb, b = texture2D(tWave,vW.zx*.0067-uTime*vec2(.006,.004)).rgb, c = texture2D(tWave,mat2(.150,.105,-.034,.048)*vW.xz+uTime*vec2(.055,.018)).rgb;
          vec2 w = (a.gb+b.gb-1.)*(.10+.22*calm)+(c.gb-.5)*.30*close;
          vec3 n = normalize(vec3(w.x,1.,w.y)), r = reflect(V,n);
          // Far off, the ripples are too small to see but still tip the reflection up towards the darker sky
          r.y = abs(r.y)+.02+.16*(1.-calm); r = normalize(r);
          float fres = .025+.975*pow(1.-max(dot(-V,n),0.),5.), s = max(dot(r,${glslVec3(DISC)}),0.);
          vec3 sky = overSky(r);
          vec3 bed = mix(vec3(.024,.030,.024), vec3(.007,.015,.024), gDeep);
          // Ripples catch the sky along their crests, and those towards the sun spark
          float crest = smoothstep(.50,.80,c.r)*close, facing = max(dot(normalize(V.xz),normalize(vec2(${DISC.x.toFixed(4)},${DISC.z.toFixed(4)}))),0.);
          float glint = smoothstep(.60,.90,c.r+(a.r-.5)*.8)*facing*facing*(.12+.88*close);
          vec3 water = mix(bed, sky, clamp(fres,0.,1.)) + (vec3(9.,5.2,2.3)*pow(s,520.) + vec3(1.,.55,.24)*pow(s,40.)*.22 + vec3(1.00,.60,.36)*glint)*vLit.x + vec3(.022,.031,.056)*crest;
          outgoingLight = mix(outgoingLight, water, gWet);
        }
        outgoingLight = min(outgoingLight, vec3(40.));`,
      );
  };
  return material;
}
