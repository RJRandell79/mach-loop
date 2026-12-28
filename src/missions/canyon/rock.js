import * as THREE from 'three';
import { TOUCH } from '../../core/device.js';
import { clamp, rng } from '../../core/math.js';
import { scene } from '../../core/stage.js';
import { groundAt, KC, MR, MX, MY, NM, sunlit } from './geology.js';
import { CHUNK, CHUNKS, DZ, ROWS } from './route.js';
import { litMaterial } from '../../terrain/material.js';
import { tRock, tSoil } from '../../terrain/textures.js';
/* ───────────────────────── Terrain, river, scatter ─────────────────── */
export const chunks = Array.from({ length: CHUNKS }, (_, i) => {
  const g = new THREE.Group();
  g.userData.mid = (i + 0.5) * CHUNK;
  scene.add(g);
  return g;
});
// Rock colour by height through the layers: shale at the foot, red then orange cliffs, pale cap
export const tStrata = {
  value: (() => {
    const n = 1024,
      a = new Uint8Array(n * 4),
      r = rng(41),
      c = new THREE.Color(),
      t = new THREE.Color();
    const L = [
      [0, '#80604f'],
      [0.12, '#8a6250'],
      [0.2, '#a06a4d'],
      [0.3, '#b27450'],
      [0.415, '#a86a48'],
      [0.43, '#87675a'],
      [0.495, '#93725f'],
      [0.51, '#bd8059'],
      [0.62, '#c98f65'],
      [0.735, '#b97a53'],
      [0.745, '#845848'],
      [0.782, '#93695a'],
      [0.79, '#d0ae88'],
      [0.88, '#dfc6a3'],
      [0.962, '#d2b28c'],
      [0.975, '#a68a70'],
      [1, '#a08a70'],
    ];
    const beds = [];
    for (let y = 0; y < 1;) {
      const h = 0.002 + Math.pow(r(), 3) * 0.022;
      beds.push([y + h, 0.84 + r() * 0.3, (r() - 0.5) * 0.02]);
      y += h;
    }
    let b = 0,
      k = 0;
    for (let i = 0; i < n; i++) {
      const f = i / (n - 1);
      while (k < L.length - 2 && L[k + 1][0] < f) k++;
      while (beds[b][0] < f && b < beds.length - 1) b++;
      c.setStyle(L[k][1]).convertLinearToSRGB();
      t.setStyle(L[k + 1][1]).convertLinearToSRGB();
      c.lerp(t, clamp((f - L[k][0]) / (L[k + 1][0] - L[k][0]), 0, 1));
      const e = Math.min(1, ((beds[b][0] - f) * n) / 2.5 + 0.72),
        m = beds[b][1] * e;
      a.set(
        [
          clamp(c.r * m + beds[b][2], 0, 1) * 255,
          clamp(c.g * m, 0, 1) * 255,
          clamp(c.b * m - beds[b][2], 0, 1) * 255,
          255,
        ],
        i * 4,
      );
    }
    const x = new THREE.DataTexture(a, n, 1);
    x.colorSpace = THREE.SRGBColorSpace;
    x.minFilter = THREE.LinearMipmapLinearFilter;
    x.magFilter = THREE.LinearFilter;
    x.generateMipmaps = true;
    x.needsUpdate = true;
    return x;
  })(),
};
const ROCKU = { tRock, tSoil, tStrata };
export const rockMat = litMaterial(new THREE.MeshLambertMaterial(), 'rock2', {
  uniforms: ROCKU,
  vpars: 'attribute float aS; varying float vS; varying vec3 vNw;',
  vert: 'vS = aS; vNw = normal;',
  pars: 'uniform sampler2D tRock,tSoil,tStrata; varying float vS; varying vec3 vNw; vec3 gWN;',
  normal: 'normal = normalize((viewMatrix*vec4(gWN,0.)).xyz);',
  albedo: `
{
  vec3 P = vLp, N0 = normalize(vNw); float camD = length(vViewPosition), nr = exp(-camD*.0045);
  vec3 w = pow(abs(N0), vec3(5.)); w /= w.x+w.y+w.z; float sw = w.x+w.z+1e-4;
  float side = 1.-smoothstep(.58,.80,N0.y);
  // Two scales of rock on the walls, soil and rubble on the flats. All repeat exactly at the world seam
  vec4 a1 = texture2D(tRock, P.zy*.05), a2 = texture2D(tRock, P.xy*.05+.37), b1 = texture2D(tRock, P.zy*.012+.21), b2 = texture2D(tRock, P.xy*.012+.63);
  vec4 s1 = texture2D(tSoil, P.zx*.07), s2 = texture2D(tSoil, P.zx*.008+.4);
  vec4 A = (a1*w.x+a2*w.z)/sw, B = (b1*w.x+b2*w.z)/sw;
  vec3 g = (vec3(0.,a1.b,a1.g)*w.x+vec3(a2.g,a2.b,0.)*w.z)/sw*2.-vec3(1.-0.), gm = (vec3(0.,b1.b,b1.g)*w.x+vec3(b2.g,b2.b,0.)*w.z)/sw*2.-1.;
  g.x = (a2.g*2.-1.)*w.z/sw; g.z = (a1.g*2.-1.)*w.x/sw; gm.x = (b2.g*2.-1.)*w.z/sw; gm.z = (b1.g*2.-1.)*w.x/sw;
  gWN = normalize(N0 + side*(g*(.35+.65*nr)*1.05+gm*.95) + (1.-side)*vec3(s1.b*2.-1.,0.,s1.g*2.-1.)*(.25+.55*nr));

  float S = vS + (B.r-.5)*.011 + (s2.r-.5)*.012;
  vec3 beds = texture2D(tStrata, vec2(S,.5)).rgb;
  vec3 bl = texture2D(tStrata, vec2(S-.0035,.5)).rgb, bh = texture2D(tStrata, vec2(S+.0035,.5)).rgb;                 // harder beds stand proud
  gWN = normalize(gWN + vec3(0.,clamp((bl.g-bh.g)*5.,-.7,.7),0.)*side*(.35+.65*nr));
  vec3 rock = beds*(.52+1.0*A.r)*(.60+.84*B.r)*mix(.55,1.,A.a)*mix(.62,1.,B.a);
  float st = texture2D(tRock, vec2(P.z*.0232+P.x*.019, P.y*.0021)).r, st2 = texture2D(tRock, vec2(P.z*.0074+P.x*.006, P.y*.0011+.5)).r;
  rock *= mix(1., .52, smoothstep(.52,.72,st)*smoothstep(.40,.62,st2)*side);                  // dark varnish running down the faces
  rock = mix(rock, rock*vec3(1.16,1.06,.92)+.018, smoothstep(.52,.30,st)*.5*side);

  float veg = smoothstep(.30,.85,s2.a*.6+s1.a*.55), low = 1.-smoothstep(5.,13.,P.y+(s2.r-.5)*8.), top = smoothstep(.985,1.02,vS);
  vec3 rubble = mix(beds, vec3(.30,.18,.105), .45)*(.45+1.05*s1.r);
  vec3 scrub = mix(vec3(.15,.135,.062), vec3(.24,.195,.098), s2.r)*(.5+1.*s1.r);
  vec3 river = mix(vec3(.29,.215,.13), vec3(.135,.128,.058), smoothstep(.25,.85,s2.r*.45+texture2D(tSoil,P.zx*.022+.7).a*.3+s1.a*.3))*(.55+.9*s1.r);
  vec3 flat_ = mix(rubble, scrub, veg*(.40+.35*top)); flat_ = mix(flat_, river, low);
  vec3 col = mix(flat_, rock, side);
  vec3 sand = vec3(.36,.255,.155)*(.62+.76*s1.r); col = mix(sand, col, smoothstep(1.9,4.4,P.y+(s1.r-.5)*3.+(s2.r-.5)*3.));
  col *= mix(.36, 1., smoothstep(.0,1.3,P.y+(s1.r-.5)*.8));
  diffuseColor.rgb = col;
}`,
});
export const lods = [];
export function buildTerrain(ci) {
  const n = ROWS / CHUNKS,
    pos = [],
    nor = [],
    light = [],
    strat = [],
    q = (r, i) => (((r % ROWS) + ROWS) % ROWS) * NM + clamp(i, 0, NM - 1);
  let sunRow = null,
    sunNext = null;
  const lightRow = (R) =>
    Float32Array.from({ length: NM }, (_, i) => {
      const k = q(R, i);
      return sunlit(MX[k], MY[k] + 1, R * DZ);
    });
  for (let r = 0; r <= n; r++) {
    const R = ci * n + r,
      z = R * DZ;
    if (r % 2 === 0) {
      sunRow = sunNext || lightRow(R);
      sunNext = r < n ? lightRow(R + 2) : sunRow;
    }
    for (let i = 0; i < NM; i++) {
      const k = q(R, i),
        x = MX[k],
        y = MY[k],
        a = q(R, i - 1),
        b = q(R, i + 1),
        c = q(R - 1, i),
        d = q(R + 1, i);
      // Smooth normal from the neighbouring columns and rows
      const ux = MX[b] - MX[a],
        uy = MY[b] - MY[a],
        vx = MX[d] - MX[c],
        vy = MY[d] - MY[c],
        vz = 2 * DZ;
      let nx = -uy * vz,
        ny = ux * vz,
        nz = uy * vx - ux * vy;
      const l = 1 / Math.hypot(nx, ny, nz);
      pos.push(x, y, z);
      nor.push(nx * l, ny * l, nz * l);
      const R0 = MR[(R % ROWS) * 2 + (i < KC - 1 ? 0 : 1)],
        around = r % 2 ? 0 : (groundAt(x - 8, z) + groundAt(x + 8, z) + groundAt(x, z - 9) + groundAt(x, z + 9)) / 4,
        ao =
          r % 2
            ? light[light.length - NM * 2 + 1]
            : clamp(1 - (around - y) / 46, 0.46, 1.1) * (0.76 + 0.24 * clamp(y / 115, 0, 1));
      light.push(r % 2 ? (sunRow[i] + sunNext[i]) / 2 : sunRow[i], ao);
      strat.push(Math.min(y / R0, 1.05));
    }
  }
  const attr = {
    position: new THREE.Float32BufferAttribute(pos, 3),
    normal: new THREE.Float32BufferAttribute(nor, 3),
    aLight: new THREE.Float32BufferAttribute(light, 2),
    aS: new THREE.Float32BufferAttribute(strat, 1),
  };
  // Full detail nearby; every third row far away. Chunk edges always match, so no cracks show
  const pair = [1, 3].map((step) => {
    const idx = [];
    for (let r = 0; r < n; r += step)
      for (let i = 0; i < NM - 1; i++) {
        const p = r * NM + i,
          s = p + NM * step;
        if ((r / step + i) & 1) idx.push(p, s, p + 1, p + 1, s, s + 1);
        else idx.push(p, s, s + 1, p, s + 1, p + 1);
      }
    const g = new THREE.BufferGeometry();
    for (const k in attr) g.setAttribute(k, attr[k]);
    g.setIndex(idx);
    const m = new THREE.Mesh(g, rockMat);
    m.receiveShadow = true;
    chunks[ci].add(m);
    return m;
  });
  lods.push({ ci, pair, small: [] });
}
export function stepDetail(z) {
  for (const l of lods) {
    const m = chunks[l.ci].position.z + (l.ci + 0.5) * CHUNK,
      d = Math.max(0, Math.abs(m - z) - CHUNK / 2),
      near = d < (TOUCH ? 420 : 620);
    l.pair[0].visible = near;
    l.pair[1].visible = !near;
    for (const s of l.small) s.visible = d < 700;
  }
}
