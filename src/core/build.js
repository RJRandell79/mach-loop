import * as THREE from 'three';
import { Vector3 } from './math.js';
/* ───────────────────────── Low-poly mesh builder ───────────────────── */
export class Build {
  constructor() {
    this.p = [];
    this.c = [];
  }
  tri(a, b, c, col) {
    this.p.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    for (let i = 0; i < 3; i++) this.c.push(col.r, col.g, col.b);
    return this;
  }
  quad(a, b, c, d, col) {
    return this.tri(a, b, c, col).tri(a, c, d, col);
  }
  hexa(q, col) {
    const [a, b, c, d, e, f, g, h] = q;
    return this.quad(a, b, c, d, col)
      .quad(e, f, g, h, col)
      .quad(a, b, f, e, col)
      .quad(b, c, g, f, col)
      .quad(c, d, h, g, col)
      .quad(d, a, e, h, col);
  }
  box(w, h, d, x, y, z, col) {
    return this.taper(w, d, w, d, h, x, y, z, col);
  }
  taper(w0, d0, w1, d1, h, x, y, z, col) {
    // y = centre
    const a = w0 / 2,
      b = d0 / 2,
      c = w1 / 2,
      e = d1 / 2,
      l = y - h / 2,
      t = y + h / 2;
    return this.hexa(
      [
        new Vector3(x - a, l, z - b),
        new Vector3(x + a, l, z - b),
        new Vector3(x + a, l, z + b),
        new Vector3(x - a, l, z + b),
        new Vector3(x - c, t, z - e),
        new Vector3(x + c, t, z - e),
        new Vector3(x + c, t, z + e),
        new Vector3(x - c, t, z + e),
      ],
      col,
    );
  }
  beam(p, q, w, h, col) {
    // box from p to q
    const f = q.clone().sub(p).normalize(),
      s = new Vector3().crossVectors(Math.abs(f.y) > 0.95 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0), f).normalize(),
      u = new Vector3().crossVectors(f, s);
    const k = (o, i, j) =>
      o
        .clone()
        .addScaledVector(s, (i * w) / 2)
        .addScaledVector(u, (j * h) / 2);
    return this.hexa(
      [k(p, -1, -1), k(p, 1, -1), k(p, 1, 1), k(p, -1, 1), k(q, -1, -1), k(q, 1, -1), k(q, 1, 1), k(q, -1, 1)],
      col,
    );
  }
  add(geo, col, m) {
    const g = geo.index ? geo.toNonIndexed() : geo,
      a = g.attributes.position,
      v = new Vector3();
    for (let i = 0; i < a.count; i++) {
      v.fromBufferAttribute(a, i);
      if (m) v.applyMatrix4(m);
      this.p.push(v.x, v.y, v.z);
      this.c.push(col.r, col.g, col.b);
    }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals();
    return g;
  }
}
