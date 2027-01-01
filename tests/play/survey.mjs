/* The surveyed hedges and trees, and the roads, against the map: every hedge must lie on a drawn field edge, and nothing may stand in water, on a
   road, in a building or in a mapped wood. A browser is only needed to read the pictures. node tests/play/survey.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { createServer } from 'vite';
import { browser } from './pages.mjs';

const root = path.resolve(import.meta.dirname, '../..'),
  data = path.join(root, 'src/missions/mach-loop/data');
globalThis.matchMedia ??= () => ({ matches: false });
const chrome = await browser(),
  page = await chrome.newPage();
/** One colour of a picture. */
async function read(name, channel) {
  const packed = await page.evaluate(
    async ([base64, channel]) => {
      const image = new Image();
      image.src = 'data:image/webp;base64,' + base64;
      await image.decode();
      const c = document.createElement('canvas');
      c.width = image.width;
      c.height = image.height;
      const q = c.getContext('2d', { willReadFrequently: true });
      q.drawImage(image, 0, 0);
      const { data } = q.getImageData(0, 0, c.width, c.height);
      let out = '';
      for (let i = channel; i < data.length; i += 4) out += String.fromCharCode(data[i]);
      return { width: c.width, bytes: btoa(out) };
    },
    [fs.readFileSync(path.join(data, name)).toString('base64'), channel],
  );
  return { width: packed.width, bytes: new Uint8Array(Buffer.from(packed.bytes, 'base64')) };
}
const cover = await Promise.all([0, 1, 2].map((c) => read('cover.webp', c))),
  fields = await read('fields.webp', 0),
  owners = await read('owners.webp', 0),
  clearings = await read('clearings.webp', 0),
  [tall, kinds] = await Promise.all([1, 2].map((c) => read('trees.webp', c)));
await chrome.close();

const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' }),
  json = (name) => JSON.parse(fs.readFileSync(path.join(data, name), 'utf8')),
  { Survey } = await vite.ssrLoadModule('/src/terrain/survey.ts'),
  { readLines, Roads, HALF } = await vite.ssrLoadModule('/src/terrain/roads.ts'),
  { Region } = await vite.ssrLoadModule('/src/geography/region.ts'),
  { paleAt } = await vite.ssrLoadModule('/src/terrain/fields.ts'),
  info = json('survey.json'),
  survey = new Survey(info, gunzipSync(fs.readFileSync(path.join(data, 'survey.bin'))), 200),
  region = Object.assign(new Region(json('region.json'), new Float32Array(0)), {
    woods: cover[0].bytes,
    water: cover[1].bytes,
    roads: cover[2].bytes,
  });
survey.sow(gunzipSync(fs.readFileSync(path.join(data, 'banks.bin'))));
await vite.close();
const roads = new Roads(
  json('region.json').cover,
  readLines(new Uint8Array(fs.readFileSync(path.join(data, 'roads.bin')))),
);

// Buildings at their real size and angle
const raw = fs.readFileSync(path.join(data, 'buildings.bin')),
  houses = [];
for (let i = 0; i + 8 <= raw.length; i += 8)
  houses.push({
    x: raw.readUInt16LE(i) - 32768,
    z: raw.readUInt16LE(i + 2) - 32768,
    long: raw[i + 4] / 2,
    wide: raw[i + 5] / 2,
    turn: (raw[i + 6] / 255) * Math.PI,
  });
const grid = new Map(),
  cell = (x, z) => `${Math.floor(x / 100)},${Math.floor(z / 100)}`;
for (const h of houses)
  for (const a of [-100, 0, 100])
    for (const b of [-100, 0, 100]) {
      const k = cell(h.x + a, h.z + b);
      grid.set(k, [...(grid.get(k) || []), h]);
    }
const place = new Map(survey.tiles.map((t, n) => [String(t), n])),
  indoors = (x, z) =>
    (grid.get(cell(x, z)) || []).some((h) => {
      const dx = x - h.x,
        dz = z - h.z,
        c = Math.cos(h.turn),
        s = Math.sin(h.turn);
      return Math.abs(dx * c - dz * s) < h.long && Math.abs(dx * s + dz * c) < h.wide;
    }),
  /** Metres from the nearest drawn field edge, as the ground shader reads it. */
  fromEdge = (x, z) => {
    const i = Math.floor((x - info.west) / info.tile),
      j = Math.floor((z - info.north) / info.tile),
      n = place.get(`${i},${j}`);
    if (n === undefined) return Infinity;
    const u = ((x - info.west) / info.tile - i) * 250 + 2.5,
      v = ((z - info.north) / info.tile - j) * 250 + 2.5,
      c = Math.floor(u),
      r = Math.floor(v),
      at = (a, b) => fields.bytes[(Math.floor(n / 16) * 256 + r + b) * fields.width + (n % 16) * 256 + c + a];
    const fu = u - c,
      fv = v - r;
    return (((at(0, 0) * (1 - fu) + at(1, 0) * fu) * (1 - fv) + (at(0, 1) * (1 - fu) + at(1, 1) * fu) * fv) / 255) * 42;
  };

let wrong = 0,
  hedges = 0,
  trees = 0,
  low = 0,
  long = 0,
  off = 0,
  furthest = 0;
const bad = {},
  check = (ok, what, x, z) => {
    if (ok) return;
    wrong++;
    (bad[what] ??= []).push([Math.round(x), Math.round(z)]);
  };
const across = survey.tiles.map(([i]) => i),
  down = survey.tiles.map(([, j]) => j),
  from = (list, start) => Math.floor((start + Math.min(...list) * info.tile) / 200) * 200,
  to = (list, start) => start + (Math.max(...list) + 1) * info.tile;
for (let z = from(down, info.north); z < to(down, info.north); z += 200)
  for (let x = from(across, info.west); x < to(across, info.west); x += 200) {
    const plot = survey.standing(x, z);
    for (const h of plot.hedges) {
      hedges++;
      long += Math.hypot(h.x1 - h.x0, h.z1 - h.z0);
      for (const t of [0.05, 0.5, 0.95]) {
        const px = h.x0 + (h.x1 - h.x0) * t,
          pz = h.z0 + (h.z1 - h.z0) * t,
          d = fromEdge(px, pz);
        furthest = Math.max(furthest, d);
        if (d > 2.5) off++;
        check(d < 3.7, 'hedge off its field edge', px, pz); // the line is drawn 2.6 m each side, and a hedge is at least 1 m each side
        check(!region.isWater(px, pz), 'hedge in water', px, pz);
        check(!region.onRoad(px, pz), 'hedge on a road', px, pz);
        check(region.woodsAt(px, pz) < 0, 'hedge in a mapped wood', px, pz);
        check(!indoors(px, pz), 'hedge in a building', px, pz);
      }
    }
    for (const t of plot.low) {
      low++;
      const from = region.waterAt(t.x, t.z);
      check(from > -11, 'low growth a long way from the water', t.x, t.z);
      const i = Math.floor((t.x - info.west) / info.tile),
        j = Math.floor((t.z - info.north) / info.tile),
        n = place.get(`${i},${j}`),
        c = Math.floor((t.x - info.west - i * info.tile) / 4) + 3,
        r = Math.floor((t.z - info.north - j * info.tile) / 4) + 3,
        shade = owners.bytes[(Math.floor(n / 16) * 256 + r) * owners.width + (n % 16) * 256 + c];
      check(shade !== 255, 'low growth on bare gravel', t.x, t.z);
    }
    for (const t of [...plot.trees, ...plot.low]) {
      trees++;
      check(!region.isWater(t.x, t.z), 'tree in water', t.x, t.z);
      check(!region.onRoad(t.x, t.z), 'tree on a road', t.x, t.z);
      check(region.woodsAt(t.x, t.z) < 0.5, 'tree in a mapped wood', t.x, t.z);
      check(!indoors(t.x, t.z), 'tree in a building', t.x, t.z);
    }
  }
// The ground looks for roads only where the map's rough picture of them isn't black, so that has to take in every road and its verge
let metres = 0;
for (const { kind, points: p } of roads.lines)
  for (let i = 0; i + 3 < p.length; i += 2) {
    const dx = p[i + 2] - p[i],
      dz = p[i + 3] - p[i + 1],
      l = Math.hypot(dx, dz) || 1;
    metres += l;
    for (const side of [-1, 1]) {
      const o = (side * (HALF[kind] + (kind > 1 ? 1 : 0))) / l,
        x = p[i] + dx / 2 - dz * o,
        z = p[i + 1] + dz / 2 + dx * o;
      if (region.mapped(x - 40, z - 40) && region.mapped(x + 40, z + 40))
        check(region.inside(region.roads, x, z) > -64, 'road that the map has nothing for', x, z);
    }
  }
// Every wood that's still standing needs to know how tall its trees are, and what kind
let woods = 0,
  open = 0;
const edge = 128,
  { texel, west, north } = json('region.json').cover;
for (let i = 0; i < clearings.bytes.length; i++) {
  if (cover[0].bytes[i] <= edge) continue;
  woods++;
  if (clearings.bytes[i] <= edge) {
    open++;
    continue;
  }
  const c = i % clearings.width,
    r = Math.floor(i / clearings.width),
    k = (r >> 1) * tall.width + (c >> 1),
    at = [west + (c + 0.5) * texel, north + (r + 0.5) * texel];
  check(tall.bytes[k] >= 3 && tall.bytes[k] <= 60, 'wood with no height, or a silly one', ...at);
  check(kinds.bytes[k] >= 1 && kinds.bytes[k] <= 6, 'wood of no known kind', ...at);
}
// Fields have shades up to 225 and bars of gravel are 255, so nothing should be in between. The bars have to be beside water, and a field
// that the game made up has to be the same shade on both sides of the survey's edge
let bars = 0,
  made = 0;
survey.tiles.forEach(([i, j], n) => {
  for (let r = 0; r < 250; r++)
    for (let c = 0; c < 250; c++) {
      const v = owners.bytes[(Math.floor(n / 16) * 256 + r + 3) * owners.width + (n % 16) * 256 + c + 3],
        x = info.west + i * info.tile + c * 4 + 2,
        z = info.north + j * info.tile + r * 4 + 2;
      check(v <= 225 || v === 255, 'shade between a field and gravel', x, z);
      if (v === 255) {
        bars++;
        const nearest = Math.max(
          ...[0, 1, 2, 3, 4, 5, 6, 7].flatMap((k) =>
            [0, 20, 40, 60, 80, 100, 120].map((d) =>
              region.waterAt(x + d * Math.cos((k * Math.PI) / 4), z + d * Math.sin((k * Math.PI) / 4)),
            ),
          ),
        );
        check(nearest > -8, 'gravel a long way from any water', x, z);
      } else if ((r * 7 + c) % 23 === 0 && !survey.real(x, z)) {
        made++;
        check(Math.abs(v - paleAt(x, z) * 225) < 2, "invented field that isn't the shade it has outside", x, z);
      }
    }
});
console.log(`${((bars * 16) / 1e4).toFixed(1)} ha of gravel, and ${made} places looked at in invented fields`);
console.log(
  `${((woods * texel * texel) / 1e6).toFixed(0)} square km of mapped wood, ${((open / woods) * 100).toFixed(0)}% of it open`,
);
console.log(`${(metres / 1000).toFixed(0)} km of road`);
console.log(
  `${hedges} pieces of hedge, ${(long / 1000).toFixed(1)} km, and ${trees} trees and bushes, ${low} of them low growth on the banks`,
);
console.log(
  `hedges lie within ${furthest.toFixed(1)} m of a drawn field edge, ${((1 - off / hedges / 3) * 100).toFixed(1)}% within 2.5 m`,
);
for (const what in bad) console.log(`  WRONG: ${what}, ${bad[what].length} times, first at ${bad[what][0]}`);
console.log(wrong ? `${wrong} problem(s)` : 'Everything stands where it should');
process.exit(wrong ? 1 : 0);
