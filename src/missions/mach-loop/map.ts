import { pose } from '../../core/state.js';
import type { Region } from '../../geography/region.ts';
import { markers, route } from './course.ts';
import * as THREE from 'three';

/** The cockpit's moving map: the real hills, water and woods, drawn once and turned to match the jet. */
const SCALE = 40; // metres to a pixel
let picture: HTMLCanvasElement | null = null,
  west = 0,
  north = 0;
const line: [number, number][] = [];

export function prepareMap(region: Region): void {
  const { info } = region;
  west = info.west;
  north = info.north;
  const w = Math.round((region.east - west) / SCALE),
    h = Math.round((region.south - north) / SCALE),
    c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const q = c.getContext('2d')!,
    d = q.createImageData(w, h);
  for (let j = 0, i = 0; j < h; j++)
    for (let k = 0; k < w; k++, i += 4) {
      const x = west + (k + 0.5) * SCALE,
        z = north + (j + 0.5) * SCALE,
        y = region.rough(x, z),
        shade = 1 + Math.max(-0.5, Math.min(0.6, (region.rough(x - 45, z - 45) - y) / -34)),
        t = Math.min(1, y / 700),
        wet = region.isWater(x, z),
        wood = !wet && region.woodsAt(x, z) > 0;
      d.data[i] = wet ? 40 : (wood ? 34 : 66 + 100 * t) * shade;
      d.data[i + 1] = wet ? 104 : (wood ? 74 : 104 + 34 * t) * shade;
      d.data[i + 2] = wet ? 140 : (wood ? 50 : 72 + 30 * t) * shade;
      d.data[i + 3] = 255;
    }
  q.putImageData(d, 0, 0);
  picture = c;
  const p = new THREE.Vector3();
  for (let s = 0; s <= route.length; s += 200) {
    route.at(s, p);
    line.push([p.x, p.z]);
  }
}

export function drawMap(
  q: CanvasRenderingContext2D,
  toMap: (x: number, z: number) => [number, number],
  scale: number,
  width: number,
  next: unknown,
): void {
  if (!picture) return;
  // the map shows 1.5 km at the canyon's scale. Out here you need to see further
  const k = 0.3,
    at = (x: number, z: number): [number, number] =>
      toMap(pose.pos.x + (x - pose.pos.x) * k, pose.pos.z + (z - pose.pos.z) * k),
    [ox, oy] = at(west, north),
    [ax, ay] = at(west + 1000, north),
    [bx, by] = at(west, north + 1000);
  q.save();
  q.transform((ax - ox) / 1000, (ay - oy) / 1000, (bx - ox) / 1000, (by - oy) / 1000, ox, oy);
  q.imageSmoothingEnabled = true;
  q.drawImage(picture, 0, 0, picture.width * SCALE, picture.height * SCALE);
  q.restore();
  q.lineWidth = 3;
  q.strokeStyle = '#ffe9b0';
  q.setLineDash([9, 8]);
  q.beginPath();
  line.forEach(([x, z], i) => (i ? q.lineTo(...at(x, z)) : q.moveTo(...at(x, z))));
  q.stroke();
  q.setLineDash([]);
  q.font = '700 21px Arial';
  q.textBaseline = 'middle';
  for (const m of markers) {
    const [x, y] = at(m.x, m.z),
      hot = m === next;
    if (Math.abs(x) > width || Math.abs(y) > 520) continue;
    q.fillStyle = hot ? '#ffd23c' : '#eafff2';
    q.beginPath();
    q.arc(x, y, hot ? 8 : 5, 0, 7);
    q.fill();
    const left = x > width / 2 - 170;
    q.textAlign = left ? 'right' : 'left';
    q.fillText(m.name.toUpperCase(), x + (left ? -13 : 13), y);
  }
  void scale;
}
