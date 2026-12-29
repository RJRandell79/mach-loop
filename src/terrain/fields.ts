/*
 * The pattern of fields on the valley floors. The game makes them up, because no open map shows them.
 * The ground shader draws the pattern and the hedges are planted along it, so both have to work it out the same way:
 * "PATTERN" is the shader's version, and "owner" is the same sum in script.
 */

/** Fields each way before the pattern repeats. */
export const FIELDS = 24;
// From metres to fields, with a slight turn so that the pattern doesn't line up with the map
const A = 0.0056,
  B = 0.0021;
export const TURN = `mat2(${A},${B},-${B},${A})`;

/** For a point in fields: how far it is from the edge, and a number for the field it's in. */
export const PATTERN = `
  vec2 bend(vec2 p){ float t=6.2831853/${FIELDS}.; return p+vec2(sin(p.y*t*5.)+.6*sin(p.y*t*13.+p.x*t*3.), sin(p.x*t*4.+1.)+.6*sin(p.x*t*11.-p.y*t*2.))*.07; }
  vec2 fieldAt(vec2 at){ vec2 p=bend(at), i=floor(p), f=p-i; float a=9., b=9., id=0.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y), c=mod(i+g,${FIELDS}.), o=g+.15+.7*vec2(h21(c),h21(c+31.7))-f;
      float d=max(abs(o.x),abs(o.y))*.6+length(o)*.4; if(d<a){ b=a; a=d; id=h21(c+7.3); } else if(d<b) b=d; }
    return vec2(b-a,id); }`;

const fract = (v: number) => v - Math.floor(v);
function h21(x: number, y: number): number {
  let a = fract(x * 0.1031),
    b = fract(y * 0.1031),
    c = a;
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d;
  b += d;
  c += d;
  return fract((a + b) * c);
}
/** Where the middle of each field is, worked out once. */
const MIDDLES = new Float64Array(FIELDS * FIELDS * 2);
for (let y = 0; y < FIELDS; y++)
  for (let x = 0; x < FIELDS; x++) {
    MIDDLES[(y * FIELDS + x) * 2] = 0.15 + 0.7 * h21(x, y);
    MIDDLES[(y * FIELDS + x) * 2 + 1] = 0.15 + 0.7 * h21(x + 31.7, y + 31.7);
  }
const wrap = (v: number) => ((v % FIELDS) + FIELDS) % FIELDS,
  T = (Math.PI * 2) / FIELDS;

// The column and row of the field found last, before the pattern repeats
let column = 0,
  row = 0;

/** Which field a place is in. Neighbours always have different numbers. */
export function owner(x: number, z: number): number {
  const u = x * A + z * B,
    v = z * A - x * B,
    p = u + (Math.sin(v * T * 5) + 0.6 * Math.sin(v * T * 13 + u * T * 3)) * 0.07,
    q = v + (Math.sin(u * T * 4 + 1) + 0.6 * Math.sin(u * T * 11 - v * T * 2)) * 0.07,
    i = Math.floor(p),
    j = Math.floor(q);
  let least = 9,
    which = 0;
  for (let y = -1; y <= 1; y++)
    for (let x1 = -1; x1 <= 1; x1++) {
      const k = wrap(j + y) * FIELDS + wrap(i + x1),
        dx = Math.abs(x1 + MIDDLES[k * 2] - (p - i)),
        dy = Math.abs(y + MIDDLES[k * 2 + 1] - (q - j)),
        d = Math.max(dx, dy) * 0.6 + Math.sqrt(dx * dx + dy * dy) * 0.4;
      if (d < least) {
        least = d;
        which = k;
        column = i + x1;
        row = j + y;
      }
    }
  return which;
}

/** Which field a place is in, with a number of its own however often the pattern repeats. */
export function fieldAt(x: number, z: number): number {
  owner(x, z);
  return fieldAt.number(column, row);
}
fieldAt.number = (column: number, row: number) => (column + 1000) * 4096 + row + 1000;

export interface Edge {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** The same for the whole length of an edge between two fields, from 0 to 1. */
  kind: number;
}

const STEP = 10;

/** The field edges inside a square, in pieces no longer than about 14 m. Squares side by side join up exactly. */
export function edges(x0: number, z0: number, size: number): Edge[] {
  const n = Math.round(size / STEP),
    own = new Uint16Array((n + 1) * (n + 1)),
    out: Edge[] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) own[j * (n + 1) + i] = owner(x0 + i * STEP, z0 + j * STEP);
  // where the field changes between two neighbouring points, to within half a metre
  const cross = (x: number, z: number, dx: number, dz: number, from: number): [number, number] => {
    let low = 0,
      high = STEP;
    for (let k = 0; k < 4; k++) {
      const mid = (low + high) / 2;
      if (owner(x + dx * mid, z + dz * mid) === from) low = mid;
      else high = mid;
    }
    const at = (low + high) / 2;
    return [x + dx * at, z + dz * at];
  };
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const k = j * (n + 1) + i,
        a = own[k],
        b = own[k + 1],
        c = own[k + n + 1],
        d = own[k + n + 2];
      if (a === b && a === c && a === d) continue;
      const x = x0 + i * STEP,
        z = z0 + j * STEP,
        hits: [number, number][] = [];
      if (a !== b) hits.push(cross(x, z, 1, 0, a));
      if (c !== d) hits.push(cross(x, z + STEP, 1, 0, c));
      if (a !== c) hits.push(cross(x, z, 0, 1, a));
      if (b !== d) hits.push(cross(x + STEP, z, 0, 1, b));
      const low = Math.min(a, b, c, d),
        kind = h21(low, Math.max(a, b, c, d) + 0.37);
      if (hits.length === 2) out.push({ x0: hits[0][0], z0: hits[0][1], x1: hits[1][0], z1: hits[1][1], kind });
      else {
        // three or more fields meet here
        const mx = hits.reduce((s, h) => s + h[0], 0) / hits.length,
          mz = hits.reduce((s, h) => s + h[1], 0) / hits.length;
        for (const [hx, hz] of hits) out.push({ x0: hx, z0: hz, x1: mx, z1: mz, kind });
      }
    }
  return out;
}
