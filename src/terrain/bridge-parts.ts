import * as THREE from 'three';
import type { Land } from './land.ts';
import { litMaterial } from './material.js';
import { tSoil } from './textures.js';

/* What bridges are put together from: faces of concrete, steel and stone, lines to build them along, and how they're drawn. */
export type Heights = [along: number, height: number][];
export type V = [number, number, number];

/** What a face is made of. The shader at the end of this file has a pattern for each. */
export const CONCRETE = 0,
  STEEL = 1,
  STONE = 2,
  TARMAC = 3,
  PATH = 4,
  RING = 5,
  LANE = 6,
  COPING = 7;

/** Gathers four-cornered faces into one mesh. */
export class Faces {
  private readonly p: number[] = [];
  private readonly n: number[] = [];
  private readonly a: number[] = [];
  private readonly shade: number[] = [];
  private readonly sun: number[] = [];
  private readonly index: number[] = [];

  /** Corners go clockwise as you look at the face. "at" is where each is on the surface, in metres, for the pattern on it. */
  quad(
    stuff: number,
    corners: V[],
    at: [number, number][],
    shade: number | number[] = 0.92,
    normals?: V[],
    sun = 1,
  ): void {
    const [a, b, c, d] = corners,
      first = this.p.length / 3;
    // Across the diagonals, which still works where two corners meet
    const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
      v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]],
      n = [u[2] * v[1] - u[1] * v[2], u[0] * v[2] - u[2] * v[0], u[1] * v[0] - u[0] * v[1]],
      long = Math.hypot(...n) || 1;
    corners.forEach((corner, i) => {
      this.p.push(...corner);
      this.n.push(...(normals?.[i] ?? n.map((k) => k / long)));
      this.a.push(...at[i], stuff);
      this.shade.push(typeof shade === 'number' ? shade : shade[i]);
      this.sun.push(sun);
    });
    this.index.push(first, first + 2, first + 1, first, first + 3, first + 2);
  }

  geometry(land: Land): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(),
      light: number[] = [];
    for (let i = 0; i < this.shade.length; i++)
      light.push(this.sun[i] && land.sunlit(this.p[i * 3], this.p[i * 3 + 1] + 2, this.p[i * 3 + 2]), this.shade[i]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('aAt', new THREE.Float32BufferAttribute(this.a, 3));
    g.setAttribute('aLight', new THREE.Float32BufferAttribute(light, 2));
    g.setIndex(this.index);
    return g;
  }
}

/** Gathers rows of points into a surface to be drawn with the ground's material. */
export class Sheet {
  private readonly p: number[] = [];
  private readonly light: number[] = [];
  private readonly coarse: number[] = [];
  private readonly index: number[] = [];

  /** Points go from left to right as you look along the rows, with how sunny each one is. "joined" fills in from the row before. */
  row(points: V[], sun: number[], joined: boolean): void {
    const at = this.p.length / 3,
      wide = points.length;
    points.forEach((p, i) => {
      this.p.push(...p);
      this.light.push(sun[i], 0.92);
      this.coarse.push(p[1], 1e9); // it has only the one level of detail
      const a = at + i;
      if (joined && i) this.index.push(a - wide - 1, a - wide, a, a - wide - 1, a, a - 1);
    });
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('aLight', new THREE.Float32BufferAttribute(this.light, 2));
    g.setAttribute('aCoarse', new THREE.Float32BufferAttribute(this.coarse, 2));
    g.setIndex(this.index);
    g.computeVertexNormals();
    return g;
  }
}

/** Height at a distance, along straight slopes. */
function slope(heights: Heights, t: number): number {
  const next = heights.findIndex(([at]) => at >= t),
    k = next < 0 ? heights.length - 1 : Math.max(1, next),
    [a, ya] = heights[k - 1],
    [b, yb] = heights[k];
  return ya + ((yb - ya) * (t - a)) / (b - a);
}
/** The same, eased over "ease" metres each side of every corner. */
export function level(heights: Heights, t: number, ease: number): number {
  let sum = 0;
  for (let i = -4; i <= 4; i++) sum += slope(heights, t + (i / 4) * ease) * (Math.abs(i) === 4 ? 0.5 : 1);
  return sum / 8;
}

/** A line you can walk along, with corners rounded off. It runs straight on past its ends. */
export class Path {
  private readonly along: number[] = [];
  constructor(
    private readonly points: [number, number][],
    /** The distance at the first point. */
    from = 0,
    private readonly round = 9,
  ) {
    let t = from;
    points.forEach(([x, z], i) => {
      if (i) t += Math.hypot(x - points[i - 1][0], z - points[i - 1][1]);
      this.along.push(t);
    });
  }
  get end(): number {
    return this.along[this.along.length - 1];
  }
  private sharp(t: number): [number, number] {
    const { along, points } = this;
    let i = along.findIndex((v) => v > t);
    i = i < 0 ? along.length - 1 : Math.max(1, i);
    const k = (t - along[i - 1]) / (along[i] - along[i - 1]),
      [a, b] = [points[i - 1], points[i]];
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  }
  /** The point "u" metres to the right of the line, and which way right is. */
  at(t: number): { x: number; z: number; rx: number; rz: number } {
    let [x, z, bx, bz, cx, cz] = [0, 0, 0, 0, 0, 0];
    for (let i = -3; i <= 3; i++) {
      const p = this.sharp(t + (i / 3) * this.round);
      x += p[0] / 7;
      z += p[1] / 7;
      if (i < 0) [bx, bz] = [bx + p[0], bz + p[1]];
      if (i > 0) [cx, cz] = [cx + p[0], cz + p[1]];
    }
    const [dx, dz] = [cx - bx, cz - bz],
      l = Math.hypot(dx, dz);
    // The way right is the way ahead turned clockwise, seen from above with north (-z) up
    return { x, z, rx: -dz / l, rz: dx / l };
  }
}

export const structure = () =>
  litMaterial(new THREE.MeshLambertMaterial(), 'bridge', {
    uniforms: { tSoil },
    vpars: 'attribute vec3 aAt; varying vec3 vAt, vB;',
    vert: 'vAt = aAt; vB = position;',
    pars: `uniform sampler2D tSoil; varying vec3 vAt, vB;
      float band(float d, float w, float f){ return max(0., min(d+f*.5,w)-max(d-f*.5,-w))/f; }`,
    albedo: `{
      vec2 A = vAt.xy, f = max(vec2(.02), fwidth(A)); float stuff = floor(vAt.z+.5), fine = 1.-smoothstep(.15,.6,max(f.x,f.y));
      vec3 far = texture2D(tSoil, vB.xz*.0043+.4).rgb; float grain = texture2D(tSoil, A*.11+vB.y*.013).r, streak = texture2D(tSoil, vec2(A.x*.21,A.y*.02)).r;
      vec3 c;
      if (stuff < .5 || stuff > 6.5) {
        c = vec3(.40,.385,.355)*(.80+.40*grain)*(.86+.28*streak);
        // The edge beams are so thin that far off they'd break up into bright dots, so they fade into the road and girders
        if (stuff > 6.5) c = mix(c, vec3(.11,.105,.10), .8*smoothstep(.2,1.,f.y));
      }
      else if (stuff < 1.5) c = mix(vec3(.098,.050,.034), vec3(.140,.076,.050), streak)*(.75+.5*grain);
      else if (stuff < 2.5 || (stuff > 4.5 && stuff < 5.5)) {
        // Rubble in rough courses, and dressed stone round the arches
        bool ring = stuff > 4.5; vec2 size = ring ? vec2(.34,.9) : vec2(.62,.27), g = A/size; g.x += ring ? 0. : h21(vec2(floor(g.y),3.))*7.;
        vec2 e = abs(fract(g)-.5); float own = h21(floor(g)), joint = max(band(.5-e.x,.03,f.x/size.x), ring ? 0. : band(.5-e.y,.06,f.y/size.y));
        c = mix(vec3(.170,.160,.150), vec3(.265,.245,.215), mix(.5,own,fine)*.6+grain*.4)*(.72+.56*grain);
        if (ring) c *= 1.22; c *= 1.-.45*joint*fine;
      } else {
        float t1 = texture2D(tSoil, vB.xz*.041).r, tar = (.74+.52*t1)*(.85+.3*texture2D(tSoil, vB.xz*.0043+.4).a);
        c = (stuff < 3.5 ? vec3(.070,.070,.075) : stuff > 5.5 ? vec3(.118,.112,.104) : vec3(.150,.146,.140))*tar;
        if (stuff < 3.5) {
          // The same dashes and side lines as the road at each end (see roads.ts)
          float dash = abs(fract(A.x/9.+.5)-.5)*9., fl = max(f.x,3.), side = abs(A.y);
          float paint = band(side,.1,f.y)*mix(band(dash,1.5,fl), .333, smoothstep(5.,9.,fl));
          paint += band(side-SIDE,.08,f.y); c = mix(c, vec3(.52,.51,.48), min(1.,paint)*.85);
        }
      }
      diffuseColor.rgb = c;
    }`.replace('SIDE', '3.55'),
  }) as THREE.Material;

/** Galvanised posts and rails with mesh between. How much of each pixel they cover is worked out exactly, so they thin out and never flicker. */
export const railing = () =>
  litMaterial(
    new THREE.MeshLambertMaterial({ color: 0x8d9294, transparent: true, side: THREE.DoubleSide, depthWrite: false }),
    'railing',
    {
      vpars: 'attribute vec3 aAt; varying vec3 vAt;',
      vert: 'vAt = aAt;',
      pars: `varying vec3 vAt;
        // The share of a stretch f long that's covered by bars w wide, one every "gap", with one at 0
        float upTo(float x, float w){ return floor(x)*w+min(fract(x),w); }
        float bars(float x, float gap, float w, float f){ x = x/gap+w/gap*.5; f = max(f/gap,.001); return (upTo(x+f*.5,w/gap)-upTo(x-f*.5,w/gap))/f; }`,
      albedo: `{
        vec2 f = max(vec2(.01), fwidth(vAt.xy)); float open = 1.-bars(vAt.x,2.,.10,f.x);
        open *= 1.-bars(vAt.y-.03,.44,.06,f.y); open *= 1.-bars(vAt.x,.1,.012,f.x);
        diffuseColor.a = (1.-open)*(1.-smoothstep(.35,1.1,f.y)); // gone by the time it's a pixel high, or it would flicker
      }`,
    },
  ) as THREE.Material;
