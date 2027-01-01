import * as THREE from 'three';
import { readBytes } from '../core/bytes.ts';
import type { Region } from '../geography/region.ts';
import type { Land } from './land.ts';

/*
 * How the A roads really lie: level, with a bank above and a slope below. The heights for the rest of the land are 50 m apart, which is
 * too coarse to hold a road, so near the jet each one is a strip of ground of its own, with the shape that the laser survey found
 * (tools/prepare_cuttings.py). The land underneath is pulled down out of the way.
 *
 * This is only how it looks. What the jet hits is still Region.groundAt, so the strips stay within a few metres of it.
 */
/** Metres between points in the land's smallest squares, which are the only ones near enough to a strip to matter. */
export const FINE = 12.5;
/** Strips settle back on to the land by this far from the camera, and then go. */
export const GONE = 700;
/** Where the survey was read, in metres across the road. */
const AT = [-15, -11, -8.5, -6.5, -5, 5, 6.5, 8.5, 11, 15],
  /** As surveyed out to here, and back to the land's own shape by EDGE. */
  REAL = 9,
  EDGE = 22,
  /** The points across a strip. The last one each side is tucked under the land. */
  ACROSS = [-30, -EDGE, ...AT, EDGE, 30],
  WIDE = ACROSS.length,
  /** The furthest the middle of a road, and then its banks, can be from what the jet hits. */
  HOLD = 3.5,
  HOLD_BANKS = 4,
  /** The longest side of the land's triangles there, and how far below a strip to keep them. */
  SPAN = FINE * Math.SQRT2,
  DEEP = 1.2,
  /** Beyond this, some of the points across are left out. They'd be closer together than pixels are. */
  FAR = 250,
  PART = 24, // rows in each mesh, 16 m apart. Any closer, and far off there'd be more triangles than pixels
  CELL = 32,
  UNIT = 16;
/** Which of the points across are used near to, and which further off. */
export const ALL = ACROSS.map((_, c) => c),
  FEW = [0, 1, 4, 6, 7, 9, 12, 13];
const ease = (t: number) => t * t * (3 - 2 * t),
  hold = (v: number, most: number) => Math.min(most, Math.max(-most, v));
/** How much of the survey to use this far across. */
const real = (off: number) => ease(Math.min(1, Math.max(0, (EDGE - Math.abs(off)) / (EDGE - REAL))));

/** The triangles of a strip, between the columns given. */
function weave(rows: number, columns: number[]): THREE.BufferAttribute {
  const index = new Uint16Array((rows - 1) * (columns.length - 1) * 6);
  let k = 0;
  for (let r = 1; r < rows; r++)
    for (let c = 1; c < columns.length; c++) {
      const [a, b] = [(r - 1) * WIDE, r * WIDE],
        [p, q] = [columns[c - 1], columns[c]];
      index.set([a + p, a + q, b + p, a + q, b + q, b + p], k);
      k += 6;
    }
  return new THREE.BufferAttribute(index, 1);
}

interface Place {
  /** The nearest row, the next nearest along the same road, and how far on towards it. */
  row: number;
  next: number;
  t: number;
  /** Metres across from the middle of the road. */
  off: number;
}

export class Cuttings {
  readonly group = new THREE.Group();
  triangles = 0;
  readonly rows: number;
  /** The first row of each road, and one past the last. */
  readonly roads: [number, number][] = [];
  /** x and z of the middle of the road at each row, and which way is across it. */
  readonly middle: Float64Array;
  readonly side: Float64Array;
  /** How much of the survey is used in each row. None where there should be a bridge. */
  readonly use: Float32Array;
  /** The height of every point of every strip. */
  readonly heights: Float32Array;
  private readonly found = new Map<number, number[]>();
  private readonly corners = new Map<number, number>();
  private readonly parts: {
    mesh: THREE.Mesh;
    near: THREE.BufferAttribute;
    far: THREE.BufferAttribute;
    at: THREE.Vector3;
    r: number;
  }[] = [];

  constructor(
    private readonly region: Region,
    bytes: Uint8Array,
  ) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
      count = view.getUint32(0, true);
    let n = 0;
    for (let i = 0; i < count; i++) this.roads.push([n, (n += view.getUint32(4 + i * 4, true))]);
    this.rows = n;
    const starts = 4 + count * 4,
      steps = starts + count * 8,
      levels = steps + n * 4,
      sides = levels + n * 2,
      uses = sides + n * AT.length;
    this.middle = new Float64Array(n * 2);
    this.side = new Float64Array(n * 2);
    this.use = new Float32Array(n);
    this.heights = new Float32Array(n * WIDE);
    this.roads.forEach(([from, to], i) => {
      let x = view.getInt32(starts + i * 4, true),
        z = view.getInt32(starts + (count + i) * 4, true);
      for (let r = from; r < to; r++) {
        x += view.getInt16(steps + r * 2, true);
        z += view.getInt16(steps + (n + r) * 2, true);
        this.middle.set([x / UNIT, z / UNIT], r * 2);
        this.use[r] = view.getUint8(uses + r) / 255;
        const key = this.key(x / UNIT, z / UNIT),
          list = this.found.get(key);
        if (list) list.push(r);
        else this.found.set(key, [r]);
      }
      for (let r = from; r < to; r++) {
        const a = Math.max(from, r - 1) * 2,
          b = Math.min(to - 1, r + 1) * 2,
          dx = this.middle[b] - this.middle[a],
          dz = this.middle[b + 1] - this.middle[a + 1],
          l = Math.hypot(dx, dz) || 1;
        this.side.set([-dz / l, dx / l], r * 2);
      }
      const drop = this.tooFar(from, to, (r) => view.getUint16(levels + r * 2, true) / 100);
      for (let r = from; r < to; r++) {
        const level = view.getUint16(levels + r * 2, true) / 100 - drop[r - from];
        for (let c = 0; c < WIDE; c++) {
          const off = ACROSS[c],
            [px, pz] = this.point(r, off),
            land = this.land(px, pz),
            k = Math.min(AT.length - 1, Math.max(0, c - 2)),
            y = level + view.getInt8(sides + k * n + r) / UNIT,
            on = Math.abs(off) <= AT[5];
          this.heights[r * WIDE + c] =
            land + (on ? y - land : hold(y - land, HOLD_BANKS)) * (c < 2 || c > WIDE - 3 ? 0 : real(off)) * this.use[r];
        }
      }
    });
    this.meet();
  }

  static async load(region: Region, url: string): Promise<Cuttings> {
    const file = new Blob([await readBytes(url)]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Cuttings(region, new Uint8Array(await new Response(file).arrayBuffer()));
  }

  private key(x: number, z: number): number {
    return Math.floor(x / CELL) * 8192 + Math.floor(z / CELL);
  }

  /** Where a row's point is, this far across. */
  point(row: number, off: number): [number, number] {
    const i = row * 2;
    return [this.middle[i] + this.side[i] * off, this.middle[i + 1] + this.side[i + 1] * off];
  }

  /** In a few places the real road and the land the jet hits are further apart than they should look. How far to lower each row. */
  private tooFar(from: number, to: number, level: (row: number) => number): number[] {
    const above = Array.from(
      { length: to - from },
      (_, i) => level(from + i) - this.region.groundAt(this.middle[(from + i) * 2], this.middle[(from + i) * 2 + 1]),
    );
    // The least that will do, evened out along the road by a little at a time without ever letting it get too far away
    let drop = above.map(() => 0);
    for (let n = 0; n < 10; n++)
      drop = drop.map((v, i) => {
        const even = (drop[Math.max(0, i - 1)] + v * 2 + drop[Math.min(drop.length - 1, i + 1)]) / 4;
        return Math.min(above[i] + HOLD, Math.max(above[i] - HOLD, even));
      });
    return drop;
  }

  /** Where two strips meet, both take the shape of whichever road is nearer. */
  private meet(): void {
    const own = this.heights.slice();
    for (let r = 0; r < this.rows; r++)
      for (let c = 0; c < WIDE; c++) {
        const [x, z] = this.point(r, ACROSS[c]),
          near = this.nearest(x, z);
        if (near && Math.abs(near.row - r) > 1 && Math.abs(near.off) < Math.abs(ACROSS[c]) - 0.5)
          this.heights[r * WIDE + c] = this.read(own, near);
      }
  }

  /** The nearest A road within about 30 m. */
  private nearest(x: number, z: number): Place | null {
    let row = -1,
      best = CELL * CELL;
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        const list = this.found.get(this.key(x + a * CELL, z + b * CELL));
        if (!list) continue;
        for (const r of list) {
          const d = (this.middle[r * 2] - x) ** 2 + (this.middle[r * 2 + 1] - z) ** 2;
          if (d < best) [best, row] = [d, r];
        }
      }
    if (row < 0) return null;
    const across = (r: number) =>
        (x - this.middle[r * 2]) * this.side[r * 2] + (z - this.middle[r * 2 + 1]) * this.side[r * 2 + 1],
      on = (x - this.middle[row * 2]) * this.side[row * 2 + 1] - (z - this.middle[row * 2 + 1]) * this.side[row * 2],
      [from, to] = this.road(row),
      next = on > 0 ? row + 1 : row - 1;
    // A little past the end of a road is where it runs into another, and the end's own shape will do
    if (next < from || next >= to) return Math.abs(on) < 8 ? { row, next: row, t: 0, off: across(row) } : null;
    const long = Math.hypot(
        this.middle[next * 2] - this.middle[row * 2],
        this.middle[next * 2 + 1] - this.middle[row * 2 + 1],
      ),
      t = Math.min(1, Math.abs(on) / (long || 1));
    return { row, next, t, off: across(row) * (1 - t) + across(next) * t };
  }

  /** A strip's height at a place on it, on the same triangles as it's drawn with. */
  private read(heights: Float32Array, { row, next, t, off }: Place): number {
    const o = hold(off, EDGE);
    let c = 2;
    while (c < WIDE - 2 && ACROSS[c] < o) c++;
    const f = (o - ACROSS[c - 1]) / (ACROSS[c] - ACROSS[c - 1]),
      // rows in order, and how far on from the first
      u = next < row ? 1 - t : t,
      a = Math.min(row, next) * WIDE + c,
      b = Math.max(row, next) * WIDE + c,
      [p, q] = [heights[a], heights[b - 1]]; // the two corners that both triangles share
    return f + u <= 1
      ? heights[a - 1] + (p - heights[a - 1]) * f + (q - heights[a - 1]) * u
      : heights[b] + (q - heights[b]) * (1 - f) + (p - heights[b]) * (1 - u);
  }

  /** The height of the ground as it's drawn, on a strip or just beside one, or null if there isn't one here. */
  heightAt(x: number, z: number): number | null {
    const near = this.nearest(x, z);
    if (!near || !(this.use[near.row] + this.use[near.next])) return null;
    return Math.abs(near.off) < EDGE ? this.read(this.heights, near) : this.land(x, z, true);
  }

  /**
   * How low a corner of the land has to go to be out of the way, or null if it can stay as it is. Its triangles reach up to SPAN across,
   * so it can't be much higher, for the slope of the hill, than any part of the strip that they pass under. The further off that part is,
   * the less this corner counts there.
   */
  dig(x: number, z: number): number | null {
    const near = this.nearest(x, z);
    if (!near || Math.abs(near.off) >= 25) return null;
    const use = this.use[near.row] * (1 - near.t) + this.use[near.next] * near.t;
    if (use <= 0) return null;
    const strip = (off: number) => this.read(this.heights, { ...near, off }),
      slope = (strip(EDGE) - strip(-EDGE)) / (2 * EDGE);
    let y = Math.min(strip(near.off), this.region.groundAt(x, z));
    for (const off of ACROSS) {
      const d = near.off - off,
        far = Math.abs(d);
      if (far < SPAN && Math.abs(off) <= EDGE) y = Math.min(y, strip(off) + slope * d + (DEEP * far) / (SPAN - far));
    }
    return y - DEEP * Math.min(1, use * 3) * Math.min(1, Math.max(0.2, (24 - Math.abs(near.off)) / 10));
  }

  /** The land near the camera as it's drawn, in triangles, before any of it is dug out, or after. */
  land(x: number, z: number, dug = false): number {
    const { west, north } = this.region.info,
      u = (x - west) / FINE,
      v = (z - north) / FINE,
      c = Math.floor(u),
      r = Math.floor(v),
      [fu, fv] = [u - c, v - r],
      at = (i: number, j: number) => {
        const key = (i * 16384 + j) * 2 + +dug;
        let y = this.corners.get(key);
        if (y === undefined) {
          const [px, pz] = [west + i * FINE, north + j * FINE];
          this.corners.set(key, (y = (dug ? this.dig(px, pz) : null) ?? this.region.groundAt(px, pz)));
        }
        return y;
      },
      [b, d] = [at(c + 1, r), at(c, r + 1)]; // the two corners that both triangles share
    if (fu + fv <= 1) {
      const a = at(c, r);
      return a + (b - a) * fu + (d - a) * fv;
    }
    const e = at(c + 1, r + 1);
    return e + (d - e) * (1 - fu) + (b - e) * (1 - fv);
  }

  /** A strip carries on for one row past the last that uses the survey, where it lies on the land, and then goes under it. */
  private on(row: number): boolean {
    const [from, to] = this.road(row);
    return this.use[row] > 0 || (row > from && this.use[row - 1] > 0) || (row < to - 1 && this.use[row + 1] > 0);
  }

  private road(row: number): [number, number] {
    return this.roads.find(([from, to]) => row >= from && row < to)!;
  }

  /** The height to draw one point of a strip at. Its rim is under the land, and everything else is just clear of it. */
  drawn(row: number, c: number): number {
    if (c > 0 && c < WIDE - 1 && this.on(row)) return this.heights[row * WIDE + c] + 0.12;
    const [from, to] = this.road(row),
      [x, z] = this.point(row, ACROSS[c]);
    // below the land half way to the next row as well
    return (
      [row - 1, row, row + 1].reduce((low, r) => {
        const [px, pz] = this.point(Math.min(to - 1, Math.max(from, r)), ACROSS[c]);
        return Math.min(low, this.land((x + px) / 2, (z + pz) / 2, true));
      }, 1e9) - 0.5
    );
  }

  /** The first and last rows in each mesh, leaving out any that have nothing to show. */
  pieces(): [number, number][] {
    const out: [number, number][] = [];
    for (const [from, to] of this.roads)
      for (let a = from; a < to - 1; a++) {
        if (!this.on(a) && !this.on(a + 1)) continue;
        let b = a + 1;
        while (b < to - 1 && b - a < PART && (this.on(b) || this.on(b + 1))) b++;
        out.push([a, b]);
        a = b - 1;
      }
    return out;
  }

  build(land: Land): void {
    const { region } = this;
    for (const [from, to] of this.pieces()) {
      const rows = to - from + 1,
        count = rows * WIDE,
        pos = new Float32Array(count * 3),
        nor = new Int8Array(count * 4),
        coarse = new Float32Array(count * 2),
        light = new Uint8Array(count * 4),
        [ox, oz] = [this.middle[from * 2], this.middle[from * 2 + 1]],
        road = this.road(from),
        spot = (r: number, c: number) => {
          const [x, z] = this.point(r, ACROSS[c]);
          return new THREE.Vector3(x, this.drawn(r, c), z);
        };
      let low = 1e9,
        high = -1e9,
        k = 0;
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < WIDE; c++) {
          const i = r * WIDE + c,
            row = from + r,
            { x, y, z } = spot(row, c),
            rim = c === 0 || c === WIDE - 1 || !this.on(row);
          low = Math.min(low, y);
          high = Math.max(high, y);
          pos.set([x - ox, y, z - oz], i * 3);
          coarse.set([region.groundAt(x, z) + (rim ? -0.5 : 0.3), GONE], i * 2);
          // Which way the land faces here. The strip turns to match it as it settles, and its edges match it always
          const under = new THREE.Vector3(
              region.groundAt(x - FINE, z) - region.groundAt(x + FINE, z),
              2 * FINE,
              region.groundAt(x, z - FINE) - region.groundAt(x, z + FINE),
            ).normalize(),
            n = under.clone();
          if (c > 1 && c < WIDE - 2 && this.on(row)) {
            const along = spot(Math.min(road[1] - 1, row + 1), c).sub(spot(Math.max(road[0], row - 1), c));
            n.crossVectors(spot(row, c + 1).sub(spot(row, c - 1)), along).normalize();
            if (n.y < 0) n.negate();
          }
          nor.set([n.x * 127, n.y * 127, n.z * 127], i * 4);
          light.set(
            [
              land.sunlit(x, y + 2, z) * 255,
              land.open(x, y, z) * 255,
              (under.x - n.x) * 127 + 128,
              (under.z - n.z) * 127 + 128,
            ].map((v) => hold(Math.round(v), 255)),
            i * 4,
          );
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
      g.setAttribute('aCoarse', new THREE.BufferAttribute(coarse, 2));
      g.setAttribute('aLight', new THREE.BufferAttribute(light, 4, true));
      const near = weave(rows, ALL),
        far = weave(rows, FEW);
      g.setIndex(near);
      g.computeBoundingSphere();
      const ball = g.boundingSphere!;
      ball.radius += HOLD_BANKS; // it moves as it settles
      const mesh = new THREE.Mesh(g, land.material);
      mesh.position.set(ox, 0, oz);
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      mesh.renderOrder = -1; // before the land, so that what's hidden under it costs nothing
      mesh.visible = false;
      this.triangles += near.count / 3;
      this.parts.push({ mesh, near, far, at: ball.center.clone().add(mesh.position), r: ball.radius });
      this.group.add(mesh);
    }
  }

  update(eye: THREE.Vector3): void {
    for (const { mesh, near, far, at, r } of this.parts) {
      const d = Math.hypot(at.x - eye.x, at.z - eye.z) - r,
        weave = d < FAR ? near : far;
      mesh.visible = d < GONE * 0.98;
      if (mesh.geometry.index !== weave) mesh.geometry.setIndex(weave);
    }
  }
}
