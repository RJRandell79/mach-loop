import * as THREE from 'three';
import type { RegionInfo } from '../geography/region.ts';

/*
 * Roads, as lines and not as a picture. The land is cut into squares, each with a list of the pieces of road in or near it, and every
 * bit of ground that has a road close by works out how far it is from the nearest one. So the edges are sharp from any height, and it
 * costs nothing where there's no road. The lines are from the map (tools/prepare_roads.py) and the widths are what the laser survey
 * shows for each kind of road here.
 */
export const LANE = 0,
  STREET = 1,
  B_ROAD = 2,
  A_ROAD = 3;
/** Metres from the middle of the road to its edge. */
export const HALF = [1.75, 2.4, 2.75, 3.5];
const SQUARE = 64,
  /** How far outside a square a road can be and still be on its list. */
  NEAR = 16,
  UNIT = 16,
  ACROSS = 512; // pieces in each row of the texture

export interface Line {
  kind: number;
  /** Up on a bridge (see bridges.ts), so it isn't painted on the ground. */
  raised: boolean;
  /** x and z of each point in turn. */
  points: Float64Array;
}
/** Unpack roads.bin. tools/prepare_roads.py says what's in it. */
export function readLines(bytes: Uint8Array): Line[] {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
    out: Line[] = [];
  for (let at = 0; at < bytes.length;) {
    const n = v.getUint16(at + 2, true),
      points = new Float64Array(n * 2);
    let x = v.getInt32(at + 4, true),
      z = v.getInt32(at + 8, true);
    points.set([x / UNIT, z / UNIT]);
    for (let i = 1; i < n; i++) {
      x += v.getInt16(at + 8 + i * 4, true);
      z += v.getInt16(at + 10 + i * 4, true);
      points.set([x / UNIT, z / UNIT], i * 2);
    }
    out.push({ kind: v.getUint8(at), raised: v.getUint8(at + 1) > 0, points });
    at += 12 + (n - 1) * 4;
  }
  return out;
}

export class Roads {
  /** For each square: where its list starts, times 256, plus how long it is. */
  readonly grid: THREE.DataTexture;
  /** For each piece on a list: both ends from the middle of the square, in sixteenths of a metre. The kind of road is in with the first. */
  readonly pieces: THREE.DataTexture;
  readonly size: number;
  private readonly west: number;
  private readonly north: number;
  private readonly lists: Uint32Array<ArrayBuffer>;
  private readonly data: Int16Array<ArrayBuffer>;
  /** The stretches on bridges, each with the area it's in. */
  private readonly raised: (Line & { box: number[] })[];

  constructor(
    { west, north, size, texel }: RegionInfo['cover'],
    readonly lines: Line[],
  ) {
    this.west = west;
    this.north = north;
    const n = (this.size = Math.ceil((size * texel) / SQUARE)),
      found = new Map<number, number[]>();
    this.raised = lines
      .filter((l) => l.raised)
      .map((l) => {
        const side = (k: number) => l.points.filter((_, i) => i % 2 === k),
          [xs, zs] = [side(0), side(1)];
        return {
          ...l,
          box: [Math.min(...xs) - NEAR, Math.min(...zs) - NEAR, Math.max(...xs) + NEAR, Math.max(...zs) + NEAR],
        };
      });
    let total = 0;
    for (const { kind, raised, points: p } of lines)
      for (let i = 0; !raised && i + 3 < p.length; i += 2) {
        const [ax, az, bx, bz] = [p[i] - west, p[i + 1] - north, p[i + 2] - west, p[i + 3] - north],
          long = Math.hypot(bx - ax, bz - az) || 1,
          c0 = Math.max(0, Math.floor((Math.min(ax, bx) - NEAR) / SQUARE)),
          c1 = Math.min(n - 1, Math.floor((Math.max(ax, bx) + NEAR) / SQUARE)),
          r0 = Math.max(0, Math.floor((Math.min(az, bz) - NEAR) / SQUARE)),
          r1 = Math.min(n - 1, Math.floor((Math.max(az, bz) + NEAR) / SQUARE));
        for (let r = r0; r <= r1; r++)
          for (let c = c0; c <= c1; c++) {
            const x = (c + 0.5) * SQUARE,
              z = (r + 0.5) * SQUARE;
            // Leave out a square that the piece's line passes well clear of
            const off = Math.abs((x - ax) * (bz - az) - (z - az) * (bx - ax)) / long,
              reach = ((Math.abs(bx - ax) + Math.abs(bz - az)) / long) * (SQUARE / 2) + NEAR;
            if (off > reach) continue;
            const k = r * n + c;
            let list = found.get(k);
            if (!list) found.set(k, (list = []));
            list.push(
              Math.round((ax - x) * UNIT) * 4 + kind,
              Math.round((az - z) * UNIT),
              Math.round((bx - x) * UNIT),
              Math.round((bz - z) * UNIT),
            );
            total++;
          }
      }
    this.lists = new Uint32Array(n * n);
    this.data = new Int16Array(Math.ceil(total / ACROSS) * ACROSS * 4);
    let at = 0;
    for (const [k, list] of found) {
      this.lists[k] = at * 256 + list.length / 4;
      this.data.set(list, at * 4);
      at += list.length / 4;
    }
    this.grid = new THREE.DataTexture(this.lists, n, n, THREE.RedIntegerFormat, THREE.UnsignedIntType);
    this.grid.internalFormat = 'R32UI';
    this.pieces = new THREE.DataTexture(
      this.data,
      ACROSS,
      this.data.length / 4 / ACROSS,
      THREE.RGBAIntegerFormat,
      THREE.ShortType,
    );
    this.pieces.internalFormat = 'RGBA16I';
    this.grid.needsUpdate = this.pieces.needsUpdate = true;
  }

  /** The most pieces on any one list. */
  get longest(): number {
    return this.lists.reduce((most, v) => Math.max(most, v & 255), 0);
  }

  /** Metres from the edge of the nearest road, negative on it. Only looks about 16 m around, and says 99 if there's none. */
  clear(x: number, z: number, least = LANE): number {
    const c = Math.floor((x - this.west) / SQUARE),
      r = Math.floor((z - this.north) / SQUARE);
    if (c < 0 || r < 0 || c >= this.size || r >= this.size) return 99;
    const v = this.lists[r * this.size + c],
      px = x - this.west - (c + 0.5) * SQUARE,
      pz = z - this.north - (r + 0.5) * SQUARE,
      { data } = this;
    let best = 99;
    for (let i = (v >>> 8) * 4, n = v & 255; n > 0; n--, i += 4) {
      const kind = data[i] & 3;
      if (kind < least) continue;
      const ax = (data[i] >> 2) / UNIT,
        az = data[i + 1] / UNIT,
        dx = data[i + 2] / UNIT - ax,
        dz = data[i + 3] / UNIT - az,
        t = Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
      best = Math.min(best, Math.hypot(px - ax - dx * t, pz - az - dz * t) - HALF[kind]);
    }
    for (const { kind, points: p, box } of this.raised) {
      if (kind < least || x < box[0] || z < box[1] || x > box[2] || z > box[3]) continue;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const dx = p[i + 2] - p[i],
          dz = p[i + 3] - p[i + 1],
          t = Math.min(1, Math.max(0, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / (dx * dx + dz * dz || 1))),
          d = Math.hypot(x - p[i] - dx * t, z - p[i + 1] - dz * t) - HALF[kind];
        if (d < NEAR) best = Math.min(best, d);
      }
    }
    return best;
  }

  /**
   * For the ground's shader. roadAt gives how much of a pixel is road, verge and white paint, and what kind of road it is. If it's an A road,
   * gAway is how far the middle of it is, and gOut is the way straight out from there.
   */
  get glsl(): string {
    return `uniform highp usampler2D tRoadGrid; uniform highp isampler2D tRoads;
      // How much of a stretch f wide, d from the middle of a band, that band covers. It's exact, so thin lines fade and don't flicker
      float band(float d, float w, float f){ return max(0., min(d+f*.5,w)-max(d-f*.5,-w))/f; }
      vec2 gOut = vec2(0.); float gAway = 1e3;
      vec4 roadAt(vec2 P, vec2 Px, vec2 Py){
        vec2 g = (P-vec2(${this.west.toFixed(1)},${this.north.toFixed(1)}))/${SQUARE.toFixed(1)}; ivec2 sq = ivec2(floor(g));
        if (sq.x < 0 || sq.y < 0 || sq.x >= ${this.size} || sq.y >= ${this.size}) return vec4(0.);
        uint list = texelFetch(tRoadGrid,sq,0).r; int n = int(list&255u), at = int(list>>8u); if (n == 0) return vec4(0.);
        vec2 p = (g-floor(g)-.5)*${SQUARE.toFixed(1)}, dir = vec2(1.,0.); float first = 1e9, d = 0., along = 0., kind = 0.;
        const vec4 HALF = vec4(${HALF.map((h) => h.toFixed(2)).join(',')});
        for (int i=0;i<n;i++) {
          ivec4 s = texelFetch(tRoads,ivec2((at+i)&${ACROSS - 1},(at+i)>>${Math.log2(ACROSS)}),0); int k = s.x&3;
          vec2 a = vec2(s.x>>2,s.y)*${1 / UNIT}, b = vec2(s.zw)*${1 / UNIT}-a, q = p-a; float t = clamp(dot(q,b)/dot(b,b),0.,1.), e = length(q-b*t), over = e-HALF[k];
          if (over < 0.) over -= float(k)*100.; // where two meet, the bigger one is on top
          if (over < first) { first = over; d = e; gOut = q-b*t; dir = b; kind = float(k); along = t*length(b); }
        }
        if (first > 15.) return vec4(0.);
        if (kind > 2.5) { gAway = d; gOut /= max(d,.01); }
        dir = normalize(dir); vec2 side = vec2(-dir.y,dir.x);
        float w = HALF[int(kind)], f = max(.04,abs(dot(side,Px))+abs(dot(side,Py))), fl = max(.04,abs(dot(dir,Px))+abs(dot(dir,Py)));
        float paint = 0.;
        if (kind > 1.5) {
          // Dashes 3 m long and 6 m apart, and on A roads a line down each side
          float dash = abs(fract(along/${(9).toFixed(1)}+.5)-.5)*9.;
          paint = band(d,.1,f)*mix(band(dash,1.5,max(fl,DASH_BLUR)), .333, smoothstep(5.,9.,max(fl,DASH_BLUR)));
          if (kind > 2.5) paint += band(d-w+.35,.08,f);
        }
        return vec4(band(d,w,f), (1.-smoothstep(w+1.,w+3.2,d))*step(1.5,kind), paint, kind);
      }`;
  }
}
