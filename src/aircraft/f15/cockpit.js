import * as THREE from 'three';
import { interior } from './model.js';
import { jetMat } from './paint.js';
import { Build } from '../../core/build.js';
import { colour, lerp, matrix, rng, TAU, Vector3 } from '../../core/math.js';
/* ───────────────────────── Cockpit ───────────────────────────────────
   Laid out after a photo of a modern F-15 front seat: canopy bow, head-up display over a keypad, one wide
   display, and side consoles. Coordinates are metres from the pilot's eye: X right, Y up, Z ahead.      */
export const EYE = new Vector3(0, 1.43, 4.22),
  HUD = { w: 0.215, h: 0.25, y: 0.012, z: 0.6, px: 640, py: 744 },
  LAD = { w: 0.56, h: 0.285, y: -0.408, z: 0.7, px: 1280, py: 652 };
export const stick = new THREE.Group(),
  throttles = new THREE.Group(),
  panes = {};
{
  const v = (X, Y, Z) => new Vector3(-X, Y, Z),
    k0 = colour('#0c0d10'),
    k1 = colour('#15171b'),
    k2 = colour('#212429'),
    k3 = colour('#343840'),
    steel = colour('#7d8188'),
    red = colour('#b3261c'),
    amber = colour('#d8941c'),
    olive = colour('#4b5529'),
    white = colour('#c9c8c0');
  interior.position.copy(EYE);
  interior.visible = false;
  const mat = (o = {}) =>
      jetMat(
        { roughness: 0.72, metalness: 0.12, envMapIntensity: 0.7, color: new THREE.Color(2.5, 2.5, 2.45), ...o },
        'jet',
      ),
    put = (B, to = interior, o) => {
      const m = new THREE.Mesh(B.geometry(), mat(o));
      m.frustumCulled = false;
      to.add(m);
      return m;
    };
  const box = (B, X, Y, Z, w, h, d, c) => B.box(w, h, d, -X, Y, Z, c),
    cyl = (B, X, Y, Z, r0, r1, h, c, rx = 0, rz = 0, n = 14) =>
      B.add(new THREE.CylinderGeometry(r0, r1, h, n), c, matrix(-X, Y, Z, rx, 0, rz));
  // A flat card facing the pilot, tipped back by `tip`, carrying a canvas drawing
  const card = (X, Y, Z, w, h, tip, px, py, draw, o = {}) => {
    const c = document.createElement('canvas');
    c.width = px;
    c.height = py;
    const q = c.getContext('2d');
    if (draw) draw(q, px, py);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    const { lit: isLit, ...rest } = o;
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h).rotateY(Math.PI),
      isLit
        ? new THREE.MeshLambertMaterial({
            map: t,
            fog: false,
            emissive: 0xffffff,
            emissiveMap: t,
            emissiveIntensity: 0.42,
          })
        : new THREE.MeshBasicMaterial({ map: t, fog: false, ...rest }),
    );
    m.position.set(-X, Y, Z);
    m.rotation.x = tip;
    m.frustumCulled = false;
    interior.add(m);
    return { q, t, m, px, py };
  };
  const B = new Build();

  // Canopy bow: a deep, flattened hoop, with the sills running fore and aft from its feet
  {
    const N = 44,
      a0 = -0.5,
      ring = (k) => {
        const a = lerp(a0, Math.PI - a0, k / N),
          c = Math.cos(a),
          s = Math.sin(a),
          f = (r, z) => v(c * (0.615 + r), -0.2 + s * (0.6 + r), z);
        return [f(0, 0.8), f(0.055, 0.8), f(0.062, 0.9), f(0.012, 0.93)];
      };
    for (let k = 0; k < N; k++) {
      const p = ring(k),
        q = ring(k + 1);
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        B.quad(p[i], p[j], q[j], q[i], [k2, k1, k0, k3][i]);
      }
    }
    for (const s of [-1, 1]) {
      for (let k = 1; k < 9; k++) {
        const a = lerp(-0.2, 1.45, k / 9),
          c = Math.cos(a) * s,
          y = Math.sin(a);
        B.add(
          new THREE.CylinderGeometry(0.006, 0.006, 0.006, 8),
          steel,
          matrix(-c * 0.643, -0.2 + y * 0.628, 0.797, Math.PI / 2),
        );
      }
      B.hexa(
        [
          v(s * 0.545, -0.5, 0.86),
          v(s * 0.655, -0.5, 0.86),
          v(s * 0.655, -0.5, -1.4),
          v(s * 0.545, -0.5, -1.4),
          v(s * 0.565, -0.41, 0.86),
          v(s * 0.65, -0.4, 0.86),
          v(s * 0.65, -0.4, -1.4),
          v(s * 0.565, -0.41, -1.4),
        ],
        k2,
      );
      box(B, s * 0.575, -0.402, 0.2, 0.02, 0.012, 1.1, k3);
      B.beam(v(s * 0.6, -0.46, 0.86), v(s * 0.3, -0.5, 2.2), 0.07, 0.1, k2);
      B.quad(v(s * 0.56, -0.47, 0.9), v(s * 0.56, -0.47, -1.4), v(s * 0.6, -0.95, -1.4), v(s * 0.6, -0.95, 0.9), k1);
      for (let i = 0; i < 6; i++) cyl(B, s * 0.61, -0.398, 0.6 - i * 0.22, 0.007, 0.007, 0.006, steel, 0, 0, 8);
    }
    const bow2 = new THREE.TorusGeometry(0.6, 0.035, 6, 30, Math.PI);
    B.add(bow2, k2, matrix(0, -0.36, -0.95, 0, 0, 0, 1, 1.0, 1));
  }

  // Coaming: a contoured hood wrapped round the instrument panel, and the deck ahead of it
  const O = [
    [-0.5, -0.72],
    [-0.505, -0.44],
    [-0.42, -0.335],
    [-0.375, -0.215],
    [-0.315, -0.165],
    [-0.17, -0.14],
    [0.17, -0.14],
    [0.315, -0.165],
    [0.375, -0.215],
    [0.42, -0.335],
    [0.505, -0.44],
    [0.5, -0.72],
  ];
  for (let i = 0; i < O.length - 1; i++) {
    const [x0, y0] = O[i],
      [x1, y1] = O[i + 1],
      g = (x, y, k) => [x * k, -0.44 + (y + 0.44) * k];
    const f = (p, z, k = 1) => v(...g(p[0], p[1], k), z);
    B.quad(f(O[i], 0.6, 1.035), f(O[i + 1], 0.6, 1.035), f(O[i + 1], 0.6, 0.985), f(O[i], 0.6, 0.985), k3);
    B.quad(f(O[i], 0.6, 1.035), f(O[i + 1], 0.6, 1.035), f(O[i + 1], 1.0, 1.03), f(O[i], 1.0, 1.03), k1);
    B.quad(f(O[i], 0.6, 0.985), f(O[i + 1], 0.6, 0.985), f(O[i + 1], 0.8, 0.985), f(O[i], 0.8, 0.985), k0);
    B.tri(v(0, -0.44, 0.76), f(O[i], 0.76), f(O[i + 1], 0.76), k1);
  }
  {
    const deck = colour('#0b0b0e'),
      D = new Build(),
      W = (z) => lerp(0.56, 0.27, (z - 0.7) / 1.5),
      T = (z) => lerp(-0.2, -0.47, (z - 0.7) / 1.5);
    for (let i = 0; i < 6; i++) {
      const a = 0.7 + i * 0.25,
        c = a + 0.25;
      for (const s of [-1, 1]) {
        D.quad(
          v(0, T(a), a),
          v(0, T(c), c),
          v(s * W(c) * 0.62, T(c) - 0.03, c),
          v(s * W(a) * 0.62, T(a) - 0.03, a),
          deck,
        );
        D.quad(
          v(s * W(a) * 0.62, T(a) - 0.03, a),
          v(s * W(c) * 0.62, T(c) - 0.03, c),
          v(s * W(c), -0.52, c),
          v(s * W(a), -0.52, a),
          deck,
        );
      }
    }
    const m = new THREE.Mesh(
      D.geometry(),
      new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true, fog: false }),
    );
    m.frustumCulled = false;
    interior.add(m);
  }

  // Head-up display: projector, side struts, two angled combiner glasses with a curved top
  box(B, 0, -0.16, 0.71, 0.2, 0.045, 0.17, k0);
  for (const s of [-1, 1]) {
    B.hexa(
      [
        v(s * 0.112, -0.2, 0.575),
        v(s * 0.13, -0.2, 0.575),
        v(s * 0.13, -0.2, 0.625),
        v(s * 0.112, -0.2, 0.625),
        v(s * 0.111, 0.085, 0.602),
        v(s * 0.121, 0.085, 0.602),
        v(s * 0.121, 0.085, 0.628),
        v(s * 0.111, 0.085, 0.628),
      ],
      k2,
    );
    box(B, s * 0.121, -0.1, 0.6, 0.006, 0.05, 0.03, k3);
  }
  const arch = (z, y, h, c) => {
    for (let i = 0; i < 14; i++) {
      const f = (k) => {
        const t = (k / 14) * 2 - 1;
        return v(t * 0.118, y + h * (1 - t * t), z);
      };
      B.beam(f(i), f(i + 1), 0.005, 0.006, c);
    }
  };
  arch(0.606, 0.122, 0.022, k3);
  arch(0.655, 0.15, 0.02, k2);
  const glassShape = (w, y0, y1, b) => {
    const s = new THREE.Shape();
    s.moveTo(-w, y0);
    s.lineTo(w, y0);
    s.lineTo(w, y1);
    s.quadraticCurveTo(0, y1 + b * 2, -w, y1);
    return new THREE.ShapeGeometry(s, 14);
  };
  for (const [z, o] of [
    [0.612, 0.1],
    [0.655, 0.05],
  ]) {
    const m = new THREE.Mesh(
      glassShape(0.112, -0.13, 0.122, 0.022),
      new THREE.MeshBasicMaterial({
        color: 0x8a6fb0,
        transparent: true,
        opacity: o * 0.6,
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: false,
      }),
    );
    m.position.z = z;
    m.renderOrder = 6;
    interior.add(m);
  }
  panes.hud = card(0, HUD.y, HUD.z, HUD.w, HUD.h, 0, HUD.px, HUD.py, null, {
    transparent: true,
    depthWrite: true,
    blending: THREE.AdditiveBlending,
    color: new THREE.Color(1.9, 1.9, 1.9),
  });
  panes.hud.m.renderOrder = 7;

  // Keypad panel under the HUD
  {
    const L = new Build(),
      g = new THREE.Group();
    g.position.set(0, -0.166, 0.575);
    g.rotation.x = 0.2;
    g.scale.setScalar(0.88);
    interior.add(g);
    box(L, 0, 0, 0.03, 0.262, 0.082, 0.05, k2);
    box(L, 0, 0, 0.002, 0.118, 0.07, 0.008, k0);
    for (const s of [-1, 1])
      for (const y of [-1, 1]) cyl(L, s * 0.124, y * 0.034, 0.003, 0.003, 0.003, 0.004, steel, Math.PI / 2, 0, 8);
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 5; c++) box(L, -0.044 + c * 0.022, 0.013 - r * 0.0145, -0.004, 0.0185, 0.0115, 0.008, k3);
    for (const [X, Y, R] of [
      [-0.098, 0.018, 0.0125],
      [-0.074, -0.02, 0.0105],
      [-0.103, -0.022, 0.008],
      [0.098, 0.018, 0.0125],
      [0.076, -0.02, 0.0105],
      [0.104, -0.022, 0.008],
    ]) {
      cyl(L, X, Y, -0.008, R, R * 1.12, 0.018, k3, Math.PI / 2, 0, 16);
      cyl(L, X, Y, -0.019, R * 0.62, R * 0.7, 0.008, k1, Math.PI / 2, 0, 12);
      box(L, X, Y + R * 0.35, -0.0235, 0.0018, R * 0.6, 0.001, white);
    }
    put(L, g);
    const key = card(
      0,
      0,
      0,
      0.114,
      0.068,
      0,
      512,
      304,
      (q, w, h) => {
        q.clearRect(0, 0, w, h);
        q.fillStyle = '#07130c';
        q.fillRect(14, 6, 484, 54);
        q.fillStyle = '#7dffb0';
        q.font = '600 36px ui-monospace,Menlo,monospace';
        q.textBaseline = 'middle';
        q.fillText('U 243.000', 26, 35);
        q.textAlign = 'right';
        q.fillText('NAV 1', 486, 35);
        q.fillStyle = '#d9dcd2';
        q.textAlign = 'center';
        q.font = '700 28px Arial';
        const T = [
          'A/P',
          '1',
          '2',
          '3',
          'M',
          'GREC',
          '4',
          '5',
          '6',
          'B',
          'IFF',
          '7',
          '8',
          '9',
          'R',
          'MENU',
          'CLR',
          '0',
          'ENT',
          'G',
        ];
        T.forEach((s, i) =>
          q.fillText(
            s,
            256 + ((-0.044 + (i % 5) * 0.022) / 0.114) * 512,
            152 - ((0.013 - ((i / 5) | 0) * 0.0145) / 0.068) * 304,
          ),
        );
      },
      { transparent: true },
    );
    interior.remove(key.m);
    key.m.position.set(0, 0, -0.0087);
    g.add(key.m);
  }

  // Wide display with a ring of bezel keys
  {
    const L = new Build(),
      g = new THREE.Group();
    g.position.set(0, LAD.y, LAD.z);
    g.rotation.x = 0.2;
    interior.add(g);
    const { w, h } = LAD;
    box(L, 0, 0, 0.026, w + 0.055, h + 0.05, 0.03, k2);
    for (const s of [-1, 1])
      for (let i = 0; i < 10; i++) box(L, s * (w / 2 + 0.0145), ((i - 4.5) * h) / 10.6, 0.006, 0.014, 0.019, 0.012, k3);
    for (let i = 0; i < 16; i++) box(L, ((i - 7.5) * w) / 16.4, -h / 2 - 0.0125, 0.006, 0.022, 0.01, 0.012, k3);
    for (const s of [-1, 1])
      for (const y of [-1, 1])
        cyl(L, s * (w / 2 + 0.0145), y * (h / 2 + 0.013), 0.008, 0.0045, 0.0045, 0.008, steel, Math.PI / 2, 0, 8);
    put(L, g);
    panes.lad = card(0, 0, 0.0095, w, h, 0, LAD.px, LAD.py);
    interior.remove(panes.lad.m);
    panes.lad.m.position.set(0, 0, 0.0095);
    g.add(panes.lad.m);
  }

  // Standby instrument (left) and engine/fuel display (right)
  box(B, -0.405, -0.485, 0.7, 0.1, 0.084, 0.05, k2);
  panes.stby = card(-0.405, -0.485, 0.671, 0.084, 0.066, 0, 256, 200);
  box(B, 0.41, -0.44, 0.7, 0.098, 0.19, 0.05, k2);
  panes.eng = card(0.41, -0.44, 0.671, 0.082, 0.172, 0, 256, 536);
  for (const s of [-1, 1])
    for (let i = 0; i < 5; i++) box(B, 0.41 + s * 0.045, -0.375 - i * 0.03, 0.672, 0.006, 0.016, 0.008, k3);
  // Guarded switches, gear handle, warning lamps
  for (const [X, Y] of [
    [-0.435, -0.385],
    [-0.4, -0.4],
    [-0.375, -0.375],
  ]) {
    cyl(B, X, Y, 0.7, 0.01, 0.012, 0.02, k3, Math.PI / 2);
    B.beam(v(X, Y, 0.69), v(X, Y + 0.012, 0.665), 0.005, 0.005, steel);
  }
  B.add(new THREE.TorusGeometry(0.022, 0.0065, 8, 20), amber, matrix(0.475, -0.5, 0.655));
  cyl(B, -0.475, -0.5, 0.67, 0.013, 0.013, 0.03, k3, Math.PI / 2);
  B.beam(v(-0.475, -0.5, 0.7), v(-0.475, -0.5, 0.655), 0.012, 0.012, k3);
  const lamp = (X, Y, Z, w, h, col) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h).rotateY(Math.PI),
      new THREE.MeshBasicMaterial({ color: col, fog: false }),
    );
    m.position.set(-X, Y, Z);
    m.frustumCulled = false;
    interior.add(m);
    return m;
  };
  panes.warn = lamp(0.335, -0.215, 0.758, 0.012, 0.008, new THREE.Color(1.6, 0.12, 0.05));
  lamp(0.4, -0.325, 0.757, 0.01, 0.007, new THREE.Color(0.15, 1.5, 0.35));
  for (const [i, j] of [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
    [0, 2],
    [1, 2],
  ])
    lamp(0.452 + i * 0.016, -0.585 - j * 0.014, 0.62, 0.012, 0.009, new THREE.Color(1.1, 0.85, 0.12));
  for (let i = 0; i < 3; i++) lamp(-0.43 + i * 0.018, -0.575, 0.62, 0.013, 0.009, new THREE.Color(0.15, 1.25, 0.35));
  box(B, -0.41, -0.6, 0.645, 0.13, 0.1, 0.04, k2);
  box(B, 0.45, -0.6, 0.645, 0.13, 0.1, 0.04, k2);

  // Centre pedestal
  B.hexa(
    [
      v(-0.125, -0.98, 0.42),
      v(0.125, -0.98, 0.42),
      v(0.125, -0.98, 0.72),
      v(-0.125, -0.98, 0.72),
      v(-0.135, -0.565, 0.6),
      v(0.135, -0.565, 0.6),
      v(0.135, -0.565, 0.74),
      v(-0.135, -0.565, 0.74),
    ],
    k2,
  );

  /* Side consoles: each is a list of small panels. The same list draws the lettering and places the switches. */
  const R = rng(77),
    names = {
      L: ['FUEL', 'THROTTLE', 'EXT LTS', 'CAS', 'RADAR', 'VOL / COMM', 'SENSOR', 'ARMT', 'OXY TEST'],
      R: ['ECS', 'ENG START', 'ANTI-ICE', 'INT LTS', 'NAV', 'COMPASS', 'CANOPY', 'GEN L / R', 'TEMP'],
    };
  for (const side of ['L', 'R']) {
    const s = side === 'L' ? -1 : 1,
      x0 = 0.285,
      x1 = 0.555,
      zA = 0.62,
      zB = -0.42,
      Y = -0.62,
      cw = (x1 - x0) / 2,
      items = [],
      cells = [];
    B.hexa(
      [
        v(s * x0, -1.0, zA),
        v(s * x1, -1.0, zA),
        v(s * x1, -1.0, zB),
        v(s * x0, -1.0, zB),
        v(s * x0, Y - 0.004, zA),
        v(s * x1, Y - 0.004, zA),
        v(s * x1, Y - 0.004, zB),
        v(s * x0, Y - 0.004, zB),
      ],
      k1,
    );
    let n = 0;
    for (const col of [0, 1])
      for (let z = zA - 0.01; z > zB + 0.12;) {
        const d = 0.13 + R() * 0.07;
        cells.push([col, z, d, names[side][n++ % 9]]);
        z -= d + 0.008;
      }
    for (const [col, z, d] of cells) {
      if (side === 'L' && col === 0 && z < 0.5 && z - d > -0.25) continue;
      const nx = 3,
        nz = Math.max(2, Math.round(d / 0.055));
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < nz; j++)
          if (R() < 0.86)
            items.push([x0 + col * cw + (cw * (i + 0.6)) / (nx + 0.2), z - (d * (j + 0.75)) / (nz + 0.3), R()]);
    }
    for (const [X, Z, t] of items) {
      if (t < 0.42) {
        cyl(B, s * X, Y + 0.004, Z, 0.0075, 0.0085, 0.01, k3, 0, 0, 10);
        const a = (R() - 0.5) * 0.012;
        B.beam(v(s * X, Y + 0.008, Z), v(s * X + a, Y + 0.032, Z + (R() < 0.5 ? 0.01 : -0.01)), 0.0045, 0.0045, steel);
      } else if (t < 0.72) {
        cyl(B, s * X, Y + 0.01, Z, 0.0115, 0.0135, 0.022, k3, 0, 0, 14);
        box(B, s * X, Y + 0.0215, Z + 0.004, 0.0022, 0.001, 0.012, white);
      } else if (t < 0.84) box(B, s * X, Y + 0.006, Z, 0.018, 0.012, 0.018, k3);
      else if (t < 0.93) {
        cyl(B, s * X, Y + 0.006, Z, 0.009, 0.01, 0.012, k3, 0, 0, 12);
        box(B, s * X, Y + 0.016, Z, 0.014, 0.008, 0.026, red);
      } else {
        const m = lamp(
          0,
          0,
          0,
          0.016,
          0.014,
          R() < 0.5 ? new THREE.Color(0.15, 1.3, 0.35) : new THREE.Color(1.3, 0.85, 0.12),
        );
        m.rotation.x = Math.PI / 2;
        m.position.set(-s * X, Y + 0.004, Z);
      }
    }
    const W = x1 - x0,
      D = zA - zB,
      plate = card(
        (s * (x0 + x1)) / 2,
        Y,
        (zA + zB) / 2,
        W,
        D,
        Math.PI / 2,
        512,
        Math.round((512 * D) / W),
        (q, w, h) => {
          const u = w / W,
            X = (X) => (s > 0 ? X - x0 : x1 - X) * u,
            Zp = (Z) => (zA - Z) * u;
          q.fillStyle = '#121418';
          q.fillRect(0, 0, w, h);
          for (const [col, z, d, name] of cells) {
            const l = Math.min(X(x0 + col * cw), X(x0 + (col + 1) * cw)) + 4;
            q.fillStyle = '#1f2227';
            q.fillRect(l, Zp(z), cw * u - 8, d * u);
            q.strokeStyle = '#3b4047';
            q.lineWidth = 2;
            q.strokeRect(l, Zp(z), cw * u - 8, d * u);
            q.fillStyle = '#d6d8cf';
            q.font = '700 19px "Arial Narrow",Arial';
            q.textAlign = 'center';
            q.fillText(name, l + (cw * u) / 2 - 4, Zp(z) + 20);
            q.fillStyle = '#6d727a';
            for (const [a, b] of [
              [9, 9],
              [cw * u - 17, 9],
              [9, d * u - 9],
              [cw * u - 17, d * u - 9],
            ]) {
              q.beginPath();
              q.arc(l + a, Zp(z) + b, 4, 0, TAU);
              q.fill();
            }
          }
          q.font = '600 12px Arial';
          for (const [IX, IZ, t] of items) {
            q.fillStyle = '#b9bdb6';
            q.fillText(
              ['ON', 'OFF', 'AUTO', 'TEST', 'NORM', 'L', 'R', 'HI', 'LO'][((t * 97) % 9) | 0],
              X(IX),
              Zp(IZ) - 15,
            );
            if (t >= 0.42 && t < 0.72) {
              q.strokeStyle = '#b9bdb6';
              q.lineWidth = 1.5;
              for (let k = -3; k <= 3; k++) {
                const a = -Math.PI / 2 + k * 0.5;
                q.beginPath();
                q.moveTo(X(IX) + Math.cos(a) * 26, Zp(IZ) + Math.sin(a) * 26);
                q.lineTo(X(IX) + Math.cos(a) * 31, Zp(IZ) + Math.sin(a) * 31);
                q.stroke();
              }
            }
          }
        },
        { lit: true },
      );
  }
  // Canopy-sill placard
  const plac = card(
    0.548,
    -0.45,
    0.42,
    0.34,
    0.034,
    0,
    512,
    52,
    (q, w, h) => {
      q.fillStyle = '#7c1d17';
      q.fillRect(0, 0, w, h);
      q.fillStyle = '#f0ddcf';
      q.font = '700 25px Arial';
      q.textAlign = 'center';
      q.textBaseline = 'middle';
      q.fillText('KEEP CLEAR OF CANOPY SILL', w / 2, h / 2 + 1);
    },
    { lit: true },
  );
  plac.m.rotation.set(0, Math.PI / 2, 0);
  plac.m.position.set(-0.553, -0.462, 0.4);

  // Striped ejection handles either side of the seat, oxygen hose, seat and flight suit
  for (const s of [-1, 1]) {
    const f = (k) => {
      const a = (k / 14) * Math.PI;
      return v(s * 0.262, -0.7 + Math.sin(a) * 0.085, 0.3 - Math.cos(a) * 0.1);
    };
    for (let i = 0; i < 14; i++) B.beam(f(i), f(i + 1), 0.026, 0.02, i % 2 ? k0 : amber);
  }
  {
    let p = null;
    for (let i = 0; i <= 46; i++) {
      const t = i / 46,
        q = v(0.5 - 0.24 * Math.sin(t * 2.6) - 0.02 * t, -0.585 + 0.045 * Math.sin(t * 3.1), 0.1 - 0.34 * t);
      if (p) B.beam(p, q, i % 2 ? 0.03 : 0.024, i % 2 ? 0.03 : 0.024, i % 2 ? colour('#2c5a45') : colour('#1c3c2f'));
      p = q;
    }
  }
  box(B, 0, -0.9, -0.12, 0.46, 0.12, 0.62, colour('#1b1d18'));
  box(B, 0, -0.42, -0.4, 0.44, 1.0, 0.12, colour('#1d2019'));
  box(B, 0, 0.12, -0.42, 0.24, 0.16, 0.14, k1);
  box(B, 0, -0.99, 0.4, 1.1, 0.03, 1.6, k0);
  B.quad(v(-0.62, -0.44, -0.5), v(0.62, -0.44, -0.5), v(0.45, -0.42, -2.35), v(-0.45, -0.42, -2.35), k1);
  B.quad(v(-0.62, -0.44, -0.5), v(0.62, -0.44, -0.5), v(0.62, -1, -0.5), v(-0.62, -1, -0.5), k0);
  {
    const L = new Build();
    for (const s of [-1, 1]) {
      const seg = (X0, Y0, Z0, R0, X1, Y1, Z1, R1) => {
        const a = v(X0, Y0, Z0),
          b = v(X1, Y1, Z1),
          d = b.clone().sub(a),
          m = new THREE.Matrix4().compose(
            a.clone().add(b).multiplyScalar(0.5),
            new THREE.Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.clone().normalize()),
            new Vector3(1, 1, 0.82),
          );
        L.add(new THREE.CylinderGeometry(R1, R0, d.length(), 18, 3, true), olive, m);
      };
      seg(s * 0.095, -0.75, -0.2, 0.098, s * 0.15, -0.7, 0.24, 0.086);
      L.add(new THREE.SphereGeometry(0.086, 18, 12), olive, matrix(-s * 0.15, -0.7, 0.24, 0, 0, 0, 1, 0.82, 1));
      seg(s * 0.15, -0.71, 0.26, 0.08, s * 0.185, -1.02, 0.44, 0.058);
      box(L, s * 0.13, -0.632, 0.08, 0.085, 0.012, 0.12, colour('#3f3d21'));
    }
    const m = L.geometry(),
      P = m.attributes.position,
      N = new Float32Array(P.count * 3); // smooth cloth: share normals between touching corners
    const map = new Map(),
      key = (i) => [P.getX(i), P.getY(i), P.getZ(i)].map((x) => Math.round(x * 2000)).join();
    for (let i = 0; i < P.count; i++) {
      const k = key(i),
        n = map.get(k) || map.set(k, new Vector3()).get(k);
      n.add(new Vector3().fromBufferAttribute(m.attributes.normal, i));
    }
    for (let i = 0; i < P.count; i++)
      map
        .get(key(i))
        .clone()
        .normalize()
        .toArray(N, i * 3);
    m.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    const mesh = new THREE.Mesh(m, mat({ flatShading: false, color: 0xffffff, roughness: 0.95, metalness: 0 }));
    mesh.material.customProgramCacheKey = () => 'suit';
    mesh.frustumCulled = false;
    interior.add(mesh);
  }

  // Control stick: pivots at the floor and follows the aircraft's own roll and pitch rates
  {
    const L = new Build();
    L.add(new THREE.CylinderGeometry(0.045, 0.06, 0.1, 14), k1, matrix(0, 0.03, 0));
    L.add(new THREE.CylinderGeometry(0.016, 0.02, 0.24, 12), k2, matrix(0, 0.15, 0));
    L.add(new THREE.CylinderGeometry(0.021, 0.0235, 0.115, 14), k1, matrix(0, 0.31, -0.004, -0.12));
    L.add(new THREE.CylinderGeometry(0.033, 0.023, 0.024, 14), k1, matrix(0, 0.262, 0));
    L.add(new THREE.SphereGeometry(0.029, 16, 12), k2, matrix(0, 0.378, 0.0, -0.2, 0, 0, 1.18, 0.85, 1.1));
    L.add(new THREE.CylinderGeometry(0.0075, 0.0075, 0.012, 12), red, matrix(0.017, 0.392, -0.021, -0.9));
    L.add(new THREE.CylinderGeometry(0.007, 0.009, 0.012, 10), k3, matrix(-0.004, 0.405, -0.01, -0.5));
    L.add(new THREE.CylinderGeometry(0.006, 0.008, 0.012, 10), k3, matrix(-0.022, 0.392, -0.016, -0.8));
    L.box(0.014, 0.034, 0.014, 0, 0.335, 0.024, k3);
    stick.position.set(0, -0.85, 0.46);
    put(L, stick);
    interior.add(stick);
  }
  // Twin throttles
  {
    const L = new Build();
    for (const o of [0, 0.052]) {
      box(L, o, 0.045, 0, 0.012, 0.09, 0.022, k3);
      cyl(L, o + 0.004, 0.1, 0, 0.021, 0.021, 0.048, k1, 0, Math.PI / 2, 14);
      box(L, o, 0.122, 0.006, 0.018, 0.01, 0.022, k3);
    }
    cyl(L, 0.082, 0.106, -0.004, 0.007, 0.007, 0.01, red, 0, Math.PI / 2, 10);
    throttles.position.set(0.385, -0.605, 0.27);
    put(L, throttles);
    interior.add(throttles);
    box(B, -0.36, -0.612, 0.2, 0.13, 0.012, 0.5, k0);
    for (const o of [-0.045, 0.0, 0.045]) box(B, -0.36 + o, -0.604, 0.2, 0.006, 0.006, 0.48, k3);
  }
  put(B);
}
