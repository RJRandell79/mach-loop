import * as THREE from 'three';
import { readBytes } from '../core/bytes.ts';
import { fieldAt } from './fields.ts';

/*
 * Real hedges, trees and field shapes along the valleys, found in the Welsh Government's laser survey by tools/prepare_survey.py.
 * They come in 1 km tiles. Outside those, and in the invented fields that reach across their edge, nothing here applies. Keeping
 * those fields whole means that the real country begins at a field edge, where nobody would look for a join.
 */
export interface SurveyInfo {
  /** The top left corner of tile 0, 0. Tiles can come before it. */
  west: number;
  north: number;
  tile: number;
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
  /** Brambles, rushes and young willow on the river banks, from 0.5 to 1.3 m tall. */
  low: Omit<Tree, 'full'>[];
}
const EMPTY: Plot = { hedges: [], trees: [], low: [] };

/** Texels across a tile of the field map, with 3 on each side that belong to its neighbours, and the same for wildness, with 2. */
export const FIELD = 256,
  WILD = 68;
const ACROSS = 16, // tiles in each row of the pictures
  RIM = 255; // metres from the edge of the surveyed country, beyond which it doesn't matter

export class Survey {
  /**
   * For the ground shader, one layer for each tile. R: distance from the field edge. G: how pale each field is, up to 225, or 255 for bare
   * gravel. See tools/prepare_fields.py.
   */
  fields!: THREE.DataArrayTexture;
  /** The same way. R: how wild the ground is. G: metres to the edge of the surveyed country. */
  wild!: THREE.DataArrayTexture;
  /** Which layer each square kilometre has, counting from 1. 0 for none. */
  readonly layers: THREE.DataTexture;
  /** The first column and row of "layers", in tiles. */
  readonly first: [number, number];
  readonly tiles: [number, number][] = [];
  private readonly has = new Set<number>();
  private readonly kept = new Set<number>();
  private readonly plots = new Map<string, Plot>();

  constructor(
    readonly info: SurveyInfo,
    bytes: Uint8Array,
    /** The side of the squares that everything is planted in. */
    readonly plot: number,
  ) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
      [tiles, cells, rows, steps, trees] = [0, 4, 8, 12, 16].map((i) => view.getUint32(i, true)),
      { west, north, tile: side } = info;
    let at = 20;
    const read = (count: number, size: number, get: (i: number) => number) => {
      const start = at;
      at += count * size;
      return (i: number) => get(start + i * size);
    };
    const short = (i: number) => view.getInt16(i, true),
      long = (i: number) => view.getUint16(i, true),
      tile = read(tiles * 4, 2, short),
      cell = read(cells * 2, 2, short),
      row = read(rows * 3, 2, long),
      tree = read(trees * 2, 2, long),
      step = read(steps * 2, 1, (i) => view.getInt8(i)),
      height = read(steps, 1, (i) => view.getUint8(i)),
      shape = read(trees * 3, 1, (i) => view.getUint8(i));
    for (let i = 0; i < cells; i++) this.kept.add(fieldAt.number(cell(i), cell(i + cells)));
    // Each row of hedge is a start, in tenths of a metre from the corner of its tile, and a run of short steps
    for (let t = 0, r = 0, k = 0, p = 0; t < tiles; t++) {
      const i = tile(t),
        j = tile(t + tiles),
        left = west + i * side,
        top = north + j * side;
      this.tiles.push([i, j]);
      this.has.add(Survey.key(i, j));
      for (const end = r + tile(t + tiles * 2); r < end; r++) {
        let x = row(r),
          z = row(r + rows);
        for (let n = row(r + rows * 2); n > 0; n--, k++) {
          const x0 = left + x / 10,
            z0 = top + z / 10,
            x1 = left + (x += step(k)) / 10,
            z1 = top + (z += step(k + steps)) / 10;
          this.near((x0 + x1) / 2, (z0 + z1) / 2).hedges.push({ x0, z0, x1, z1, tall: height(k) / 20 });
        }
      }
      for (const end = p + tile(t + tiles * 3); p < end; p++) {
        const x = left + tree(p) / 10,
          z = top + tree(p + trees) / 10;
        this.near(x, z).trees.push({
          x,
          z,
          tall: shape(p) / 5,
          wide: shape(p + trees) / 20,
          full: shape(p + trees * 2) / 255,
        });
      }
    }
    const is = this.tiles.map((t) => t[0]),
      js = this.tiles.map((t) => t[1]),
      wide = Math.max(...is) - Math.min(...is) + 1,
      map = new Uint8Array(wide * (Math.max(...js) - Math.min(...js) + 1));
    this.first = [Math.min(...is), Math.min(...js)];
    this.tiles.forEach(([i, j], n) => (map[(j - this.first[1]) * wide + i - this.first[0]] = n + 1));
    this.layers = new THREE.DataTexture(map, wide, map.length / wide, THREE.RedFormat);
    this.layers.unpackAlignment = 1;
    this.layers.needsUpdate = true;
  }

  static async load(
    info: SurveyInfo,
    plot: number,
    urls: { plants: string; banks: string; fields: string; owners: string; wild: string },
  ): Promise<Survey> {
    const unpack = async (url: string) =>
        new Uint8Array(
          await new Response(
            new Blob([await readBytes(url)]).stream().pipeThrough(new DecompressionStream('gzip')),
          ).arrayBuffer(),
        ),
      survey = new Survey(info, await unpack(urls.plants), plot);
    survey.sow(await unpack(urls.banks));
    const n = survey.tiles.length,
      fields = new Uint8Array(FIELD * FIELD * n * 2),
      wild = new Uint8Array(WILD * WILD * n * 2);
    // One at a time, because each picture is large once it's unpacked
    await spread(urls.fields, FIELD, n, fields, 0);
    await spread(urls.owners, FIELD, n, fields, 1);
    await spread(urls.wild, WILD, n, wild, 0);
    survey.measureRim(wild);
    survey.fields = stack(fields, FIELD, n);
    survey.wild = stack(wild, WILD, n);
    return survey;
  }

  /** Add the low growth on the river banks, from banks.bin. tools/prepare_banks.py says what's in it. */
  sow(bytes: Uint8Array): void {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
      n = view.getUint32(0, true),
      { west, north, tile } = this.info;
    for (let k = 0; k < n; k++) {
      const [i, j] = this.tiles[view.getUint8(4 + k)],
        x = west + i * tile + view.getUint16(4 + n + k * 2, true) / 10,
        z = north + j * tile + view.getUint16(4 + n * 3 + k * 2, true) / 10;
      // Not in the invented fields round the edge, where nothing else is real either
      if (this.real(x, z))
        this.near(x, z).low.push({
          x,
          z,
          tall: view.getUint8(4 + n * 5 + k) / 50,
          wide: view.getUint8(4 + n * 6 + k) / 50,
        });
    }
  }

  /** How far each texel is from ground with no survey, so that detail can fade out before it. */
  private measureRim(wild: Uint8Array): void {
    const { tile } = this.info,
      step = tile / (WILD - 4);
    this.tiles.forEach(([i, j], n) => {
      const bare: [number, number][] = [];
      for (let b = -1; b <= 1; b++)
        for (let a = -1; a <= 1; a++) if (!this.has.has(Survey.key(i + a, j + b))) bare.push([a * tile, b * tile]);
      for (let r = 0, k = n * WILD * WILD; r < WILD; r++)
        for (let c = 0; c < WILD; c++, k++) {
          const x = (c - 1.5) * step,
            z = (r - 1.5) * step;
          let least = RIM;
          for (const [bx, bz] of bare)
            least = Math.min(least, Math.hypot(Math.max(bx - x, 0, x - bx - tile), Math.max(bz - z, 0, z - bz - tile)));
          wild[k * 2 + 1] = least;
        }
    });
  }

  private static key = (i: number, j: number) => (i + 512) * 1024 + j + 512;
  private tiled(x: number, z: number): boolean {
    const { west, north, tile } = this.info;
    return this.has.has(Survey.key(Math.floor((x - west) / tile), Math.floor((z - north) / tile)));
  }
  /** Whether a place is real, not in the invented fields. */
  real(x: number, z: number): boolean {
    return this.tiled(x, z) && !this.kept.has(fieldAt(x, z));
  }
  /** Whether any of a plot is in a tile. Plots are smaller than tiles, so the corners are enough. */
  touches(x: number, z: number): boolean {
    const far = this.plot - 0.01;
    return this.tiled(x, z) || this.tiled(x + far, z) || this.tiled(x, z + far) || this.tiled(x + far, z + far);
  }
  /** What stands in the plot with its corner here. */
  standing(x: number, z: number): Plot {
    return this.plots.get(this.name(x + 1, z + 1)) || EMPTY;
  }

  private name(x: number, z: number): string {
    return `${Math.floor(x / this.plot)},${Math.floor(z / this.plot)}`;
  }
  private near(x: number, z: number): Plot {
    const name = this.name(x, z);
    let plot = this.plots.get(name);
    if (!plot) this.plots.set(name, (plot = { hedges: [], trees: [], low: [] }));
    return plot;
  }
}

function stack(data: Uint8Array<ArrayBuffer>, size: number, count: number): THREE.DataArrayTexture {
  const t = new THREE.DataArrayTexture(data, size, size, count);
  t.format = THREE.RGFormat;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

/** Copy a grey picture of many tiles into one colour of a stack of them. */
async function spread(url: string, size: number, count: number, into: Uint8Array, colour: number): Promise<void> {
  const image = new Image(),
    canvas = document.createElement('canvas');
  image.src = url;
  await image.decode();
  canvas.width = image.width;
  canvas.height = size;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  for (let first = 0; first < count; first += ACROSS) {
    context.drawImage(image, 0, (-first / ACROSS) * size);
    const { data } = context.getImageData(0, 0, image.width, size);
    for (let n = first; n < Math.min(count, first + ACROSS); n++)
      for (let r = 0, k = (n * size * size * 2 + colour) | 0; r < size; r++)
        for (let c = 0, p = (r * image.width + (n - first) * size) * 4; c < size; c++, k += 2, p += 4)
          into[k] = data[p];
  }
  canvas.width = canvas.height = 1;
}
