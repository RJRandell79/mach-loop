import * as THREE from 'three';
import { readBytes } from '../core/bytes.ts';
import { fieldAt } from './fields.ts';

/*
 * Real hedges, trees and field shapes for one square of country, found in the Welsh Government's laser survey by
 * tools/prepare_survey.py. Outside the square, and in the invented fields that reach across its edge, nothing here applies.
 * Keeping those fields whole means that the real country begins at a field edge, where nobody would look for a join.
 */
export interface SurveyInfo {
  west: number;
  north: number;
  size: number;
}
/** A piece of hedge, from one end to the other, in game metres. */
export interface Hedge {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  tall: number;
}
export interface Tree {
  x: number;
  z: number;
  tall: number;
  /** From the trunk to the edge of its leaves. */
  wide: number;
  /** How built up with trees the 25 m around it is, from 0 to 1. */
  full: number;
}
interface Plot {
  hedges: Hedge[];
  trees: Tree[];
}
const EMPTY: Plot = { hedges: [], trees: [] };

export class Survey {
  /** For the ground shader. R: distance from the field edge, G: how wild the ground is, A: a number for each field. */
  map!: THREE.Texture;
  private readonly kept = new Set<number>();
  private readonly plots = new Map<string, Plot>();

  constructor(
    readonly info: SurveyInfo,
    bytes: Uint8Array,
    /** The side of the squares that everything is planted in. */
    readonly plot: number,
  ) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
      [cells, rows, steps, trees] = [0, 4, 8, 12].map((i) => view.getUint32(i, true)),
      { west, north } = info;
    let at = 16;
    const read = (count: number, size: number, get: (i: number) => number) => {
      const start = at;
      at += count * size;
      return (i: number) => get(start + i * size);
    };
    const short = (i: number) => view.getInt16(i, true),
      long = (i: number) => view.getUint16(i, true),
      cell = read(cells * 2, 2, short),
      row = read(rows * 3, 2, long),
      tree = read(trees * 2, 2, long),
      step = read(steps * 2, 1, (i) => view.getInt8(i)),
      height = read(steps, 1, (i) => view.getUint8(i)),
      shape = read(trees * 3, 1, (i) => view.getUint8(i));
    for (let i = 0; i < cells; i++) this.kept.add(fieldAt.number(cell(i), cell(i + cells)));
    // Each row of hedge is a start, in tenths of a metre, and a run of short steps
    for (let i = 0, k = 0; i < rows; i++) {
      let x = row(i),
        z = row(i + rows);
      for (let n = row(i + rows * 2); n > 0; n--, k++) {
        const x0 = west + x / 10,
          z0 = north + z / 10,
          x1 = west + (x += step(k)) / 10,
          z1 = north + (z += step(k + steps)) / 10;
        this.near((x0 + x1) / 2, (z0 + z1) / 2).hedges.push({ x0, z0, x1, z1, tall: height(k) / 20 });
      }
    }
    for (let i = 0; i < trees; i++) {
      const x = west + tree(i) / 10,
        z = north + tree(i + trees) / 10;
      this.near(x, z).trees.push({
        x,
        z,
        tall: shape(i) / 5,
        wide: shape(i + trees) / 20,
        full: shape(i + trees * 2) / 255,
      });
    }
  }

  static async load(info: SurveyInfo, plot: number, plantsUrl: string, fieldsUrl: string, ownersUrl: string) {
    const packed = new Response(
        new Blob([await readBytes(plantsUrl)]).stream().pipeThrough(new DecompressionStream('gzip')),
      ),
      survey = new Survey(info, new Uint8Array(await packed.arrayBuffer()), plot),
      [fields, owners] = await Promise.all([grey(fieldsUrl), grey(ownersUrl)]),
      n = owners.width,
      half = n / 2,
      data = new Uint8Array(n * n * 4);
    // Wildness is half the size, below the distances. Each value covers two by two
    for (let y = 0, i = 0; y < n; y++)
      for (let x = 0; x < n; x++, i++) {
        data[i * 4] = fields.data[i * 4];
        data[i * 4 + 1] = fields.data[((n + (y >> 1)) * n + Math.min(half - 1, x >> 1)) * 4];
        data[i * 4 + 3] = owners.data[i * 4];
      }
    const map = new THREE.DataTexture(data, n, n);
    map.magFilter = THREE.LinearFilter;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.anisotropy = 4;
    map.needsUpdate = true;
    survey.map = map;
    return survey;
  }

  /** Whether a place is real, not in the invented fields. */
  real(x: number, z: number): boolean {
    const { west, north, size } = this.info;
    return x > west && z > north && x < west + size && z < north + size && !this.kept.has(fieldAt(x, z));
  }
  /** Whether any of a plot is inside the square. */
  touches(x: number, z: number): boolean {
    const { west, north, size } = this.info;
    return x + this.plot > west && z + this.plot > north && x < west + size && z < north + size;
  }
  /** What stands in the plot with its corner here. */
  standing(x: number, z: number): Plot {
    return this.plots.get(this.key(x + 1, z + 1)) || EMPTY;
  }

  private key(x: number, z: number): string {
    return `${Math.floor(x / this.plot)},${Math.floor(z / this.plot)}`;
  }
  private near(x: number, z: number): Plot {
    const key = this.key(x, z);
    let plot = this.plots.get(key);
    if (!plot) this.plots.set(key, (plot = { hedges: [], trees: [] }));
    return plot;
  }
}

async function grey(url: string): Promise<ImageData> {
  const image = new Image(),
    canvas = document.createElement('canvas');
  image.src = url;
  await image.decode();
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(image, 0, 0);
  const data = context.getImageData(0, 0, image.width, image.height);
  canvas.width = canvas.height = 1;
  return data;
}
