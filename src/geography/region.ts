import * as THREE from 'three';
import { readBytes } from '../core/bytes.ts';

/** What tools/prepare_region.py writes to region.json. Positions are game metres: x east, z south. */
export interface RegionInfo {
  west: number;
  north: number;
  cell: number;
  cols: number;
  rows: number;
  cover: { west: number; north: number; texel: number; size: number };
}

const smooth = (v: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Repeatable noise for the crags, from a table so that it costs next to nothing
const TABLE = new Float32Array(65536);
{
  let s = 77;
  for (let i = 0; i < TABLE.length; i++) TABLE[i] = (s = (s * 48271) % 2147483647) / 2147483647;
}
const at = (i: number, j: number) => TABLE[((Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) >>> 7) & 65535];
function noise(x: number, z: number): number {
  const i = Math.floor(x),
    j = Math.floor(z);
  let u = x - i,
    v = z - j;
  u *= u * (3 - 2 * u);
  v *= v * (3 - 2 * v);
  const a = at(i, j),
    b = at(i, j + 1);
  return (a + (at(i + 1, j) - a) * u) * (1 - v) + (b + (at(i + 1, j + 1) - b) * u) * v;
}
/** The edge of a wood or of water, in the maps of distances. */
const EDGE = 128;
const ridge = (n: number) => 1 - Math.abs(2 * n - 1);

/** A real place: the height of its ground, and what covers it. */
export class Region {
  readonly east: number;
  readonly south: number;
  /**
   * Land cover for the graphics chip. Red: standing trees, green: water, blue: roads. Alpha is two things at once. Among trees
   * it's how broadleaved they are, and elsewhere it's 0 on felled ground and full on open country. So conifers and felled ground, which
   * mostly meet each other, are the same, and so are broadleaves and fields. Nothing in between shows along those edges.
   */
  cover!: THREE.Texture;
  private woods!: Uint8Array;
  private standing!: Uint8Array;
  /** Every 32 m. How tall the trees are, and how broadleaved from 1 to 6, or 0 where there's no wood. */
  private tall!: Uint8Array;
  private kinds!: Uint8Array;
  private water!: Uint8Array;
  private roads!: Uint8Array;

  constructor(
    readonly info: RegionInfo,
    private readonly heights: Float32Array,
  ) {
    this.east = info.west + info.cols * info.cell;
    this.south = info.north + info.rows * info.cell;
  }

  static async load(
    info: RegionInfo,
    heightUrl: string,
    coverUrl: string,
    /** From tools/prepare_woods.py. */
    woodUrls: { clearings: string; trees: string },
  ): Promise<Region> {
    // Heights are stored as the change from the one before, in tenths of a metre, low bytes then high bytes
    const packed = new Response(
      new Blob([await readBytes(heightUrl)]).stream().pipeThrough(new DecompressionStream('gzip')),
    );
    const bytes = new Uint8Array(await packed.arrayBuffer()),
      n = info.cols * info.rows,
      heights = new Float32Array(n);
    let first = 0;
    for (let r = 0, i = 0; r < info.rows; r++) {
      let v = first;
      for (let c = 0; c < info.cols; c++, i++) {
        v += ((bytes[i] | (bytes[i + n] << 8)) << 16) >> 16;
        if (c === 0) first = v;
        heights[i] = v / 10;
      }
    }
    const region = new Region(info, heights),
      { size } = info.cover,
      half = size / 2,
      layer = (n = size) => new Uint8Array(n * n);
    [region.woods, region.water, region.roads] = [layer(), layer(), layer()];
    [region.tall, region.kinds] = [layer(half), layer(half)];
    const clearings = layer();
    // One at a time, because each picture is large once it's unpacked
    await spread(coverUrl, size, [region.woods, region.water, region.roads]);
    await spread(woodUrls.clearings, size, [clearings]);
    await spread(woodUrls.trees, half, [null, region.tall, region.kinds]);
    region.cover = region.plant(clearings);
    return region;
  }

  /** Take the clearings out of the woods, and put it all together for the graphics chip. */
  private plant(clearings: Uint8Array): THREE.Texture {
    const { woods, water, roads, kinds } = this,
      { size } = this.info.cover,
      n = size * size,
      all = new Uint8Array(n * 4);
    this.standing = clearings;
    for (let k = 0, i = 0; k < n; k++, i += 4) {
      const trees = (clearings[k] = Math.min(woods[k], clearings[k])),
        kind = kinds[((k / size) >> 1) * (size >> 1) + ((k % size) >> 1)];
      all[i] = trees;
      all[i + 1] = water[k];
      all[i + 2] = roads[k];
      all[i + 3] = trees > EDGE ? (Math.max(1, kind) - 1) * 51 : woods[k] > EDGE ? 0 : 255;
    }
    const texture = new THREE.DataTexture(all, size, size);
    texture.generateMipmaps = true;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    // 16 MB that nothing needs once the graphics chip has its copy
    texture.onUpdate = () => {
      texture.onUpdate = () => {};
      texture.image = { data: null as unknown as Uint8ClampedArray, width: size, height: size };
    };
    return texture;
  }

  /** The surveyed height, straight lines between points. Quick, for shadows and looking ahead. */
  rough(x: number, z: number): number {
    const { west, north, cell, cols, rows } = this.info,
      u = Math.min(cols - 1.001, Math.max(0, (x - west) / cell - 0.5)),
      v = Math.min(rows - 1.001, Math.max(0, (z - north) / cell - 0.5)),
      c = u | 0,
      r = v | 0,
      fu = u - c,
      fv = v - r,
      i = r * cols + c,
      h = this.heights;
    return (h[i] * (1 - fu) + h[i + 1] * fu) * (1 - fv) + (h[i + cols] * (1 - fu) + h[i + cols + 1] * fu) * fv;
  }

  /**
   * The ground as it is drawn and as you hit it: a smooth curve through the surveyed heights, plus crags on steep slopes.
   * The curve passes through every surveyed point, so summits keep their height.
   */
  groundAt(x: number, z: number): number {
    const { west, north, cell, cols, rows } = this.info,
      u = Math.min(cols - 2.001, Math.max(1, (x - west) / cell - 0.5)),
      v = Math.min(rows - 2.001, Math.max(1, (z - north) / cell - 0.5)),
      c = u | 0,
      r = v | 0,
      t = u - c,
      s = v - r,
      h = this.heights;
    const w0 = t * (-0.5 + t * (1 - 0.5 * t)),
      w1 = 1 + t * t * (-2.5 + 1.5 * t),
      w2 = t * (0.5 + t * (2 - 1.5 * t)),
      w3 = t * t * (-0.5 + 0.5 * t),
      // and the slope of the same curve, so that crags fade in without a step
      d0 = -0.5 + t * (2 - 1.5 * t),
      d1 = t * (-5 + 4.5 * t),
      d2 = 0.5 + t * (4 - 4.5 * t),
      d3 = t * (-1 + 1.5 * t);
    let i = (r - 1) * cols + c - 1;
    const p0 = h[i] * w0 + h[i + 1] * w1 + h[i + 2] * w2 + h[i + 3] * w3;
    i += cols;
    const p1 = h[i] * w0 + h[i + 1] * w1 + h[i + 2] * w2 + h[i + 3] * w3,
      sx1 = h[i] * d0 + h[i + 1] * d1 + h[i + 2] * d2 + h[i + 3] * d3;
    i += cols;
    const p2 = h[i] * w0 + h[i + 1] * w1 + h[i + 2] * w2 + h[i + 3] * w3,
      sx2 = h[i] * d0 + h[i + 1] * d1 + h[i + 2] * d2 + h[i + 3] * d3;
    i += cols;
    const p3 = h[i] * w0 + h[i + 1] * w1 + h[i + 2] * w2 + h[i + 3] * w3;
    const y =
        p0 * s * (-0.5 + s * (1 - 0.5 * s)) +
        p1 * (1 + s * s * (-2.5 + 1.5 * s)) +
        p2 * s * (0.5 + s * (2 - 1.5 * s)) +
        p3 * s * s * (-0.5 + 0.5 * s),
      dx = sx1 * (1 - s) + sx2 * s,
      dz =
        p0 * (-0.5 + s * (2 - 1.5 * s)) +
        p1 * s * (-5 + 4.5 * s) +
        p2 * (0.5 + s * (4 - 4.5 * s)) +
        p3 * s * (-1 + 1.5 * s),
      steep = Math.sqrt(dx * dx + dz * dz) / cell;
    if (steep < 0.12) return y < 0 ? 0 : y;
    const crag = smooth(steep, 0.4, 0.95),
      swell = (noise(x * 0.021, z * 0.021) - 0.5) * 3 * smooth(steep, 0.12, 0.4);
    if (crag <= 0) return y + swell;
    const a = ridge(noise(x * 0.0085 + 40, z * 0.0085)),
      b = ridge(noise(x * 0.021 + 9, z * 0.021 + 70)),
      d = noise(x * 0.052, z * 0.052 + 30);
    return y + swell + crag * (a * a * 9 + b * b * 5 + d * 2.6 - 6.5);
  }

  /** Metres inside a wood or a stretch of water. Negative outside. Nothing is known beyond the covered area. */
  private inside(map: Uint8Array, x: number, z: number): number {
    const { west, north, texel, size } = this.info.cover,
      u = (x - west) / texel - 0.5,
      v = (z - north) / texel - 0.5;
    if (u < 0 || v < 0 || u >= size - 1 || v >= size - 1) return -64;
    const c = u | 0,
      r = v | 0,
      fu = u - c,
      fv = v - r,
      i = r * size + c;
    return (
      ((map[i] * (1 - fu) + map[i + 1] * fu) * (1 - fv) +
        (map[i + size] * (1 - fu) + map[i + size + 1] * fu) * fv -
        EDGE) /
      2
    );
  }
  /** Metres inside a wood on the map, whether or not its trees are still standing. */
  woodsAt(x: number, z: number): number {
    return this.inside(this.woods, x, z);
  }
  /** Metres inside standing trees. Negative in the open, and in a clearing. */
  treesAt(x: number, z: number): number {
    return this.inside(this.standing, x, z);
  }
  /** About how tall a wood is here, in metres. */
  tallAt(x: number, z: number): number {
    return this.tall[this.patch(x, z)] || 0;
  }
  /** How much of a wood is broadleaved here, from 0 to 1. Nothing is known away from the woods. */
  broadAt(x: number, z: number): number | undefined {
    const kind = this.kinds[this.patch(x, z)];
    return kind ? (kind - 1) / 5 : undefined;
  }
  private patch(x: number, z: number): number {
    const { west, north, texel, size } = this.info.cover,
      u = Math.floor((x - west) / texel / 2),
      v = Math.floor((z - north) / texel / 2),
      half = size / 2;
    return u < 0 || v < 0 || u >= half || v >= half ? -1 : v * half + u;
  }
  /** Metres inside a river or lake. Negative on land. */
  waterAt(x: number, z: number): number {
    return this.inside(this.water, x, z);
  }
  /** On a road or right beside it. */
  onRoad(x: number, z: number): boolean {
    return this.inside(this.roads, x, z) > -40;
  }
  /** The map decides. Beyond the area it covers there is only the sea, which is wherever the ground is at sea level. */
  isWater(x: number, z: number): boolean {
    return this.mapped(x, z) ? this.inside(this.water, x, z) > 0 : this.rough(x, z) < 0.25;
  }
  private mapped(x: number, z: number): boolean {
    const { west, north, texel, size } = this.info.cover,
      span = texel * size;
    return x > west && z > north && x < west + span && z < north + span;
  }

  /** Metres to the nearest edge of the map. Negative beyond it. */
  margin(x: number, z: number): number {
    return Math.min(x - this.info.west, this.east - x, z - this.info.north, this.south - z);
  }
}

/** Copy the colours of a square picture into arrays, red first. */
async function spread(url: string, size: number, into: (Uint8Array | null)[]): Promise<void> {
  const image = new Image(),
    canvas = document.createElement('canvas');
  image.src = url;
  await image.decode();
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(image, 0, 0);
  for (let y = 0; y < size; y += 256) {
    const { data } = context.getImageData(0, y, size, 256);
    for (const [c, layer] of into.entries())
      if (layer) for (let i = c, k = y * size; i < data.length; i += 4, k++) layer[k] = data[i];
  }
  canvas.width = canvas.height = 1;
}
