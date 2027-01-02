import * as THREE from 'three';
import { jetLight, reflective } from './paint.js';
import { rng, TAU } from '../../core/math.js';
import { litMaterial } from '../../terrain/material.js';
/* ───────────────────────── The Strike Eagle's surface ──────────────────
   There's no painted texture. Two sheets are drawn here when the game loads: the detail, which is panel lines, dirt and how far each panel
   has faded, and the markings. All distances are metres on the aircraft: x to port, y up, z forward.                                       */

/** What each corner of the mesh is made of. tools/prepare_strike_eagle.py writes the first six and the last; crew.js makes the rest. */
export const HULL = 0,
  FRAME = 1,
  METAL = 2,
  STORE = 3,
  DARK = 4,
  GLASS = 5,
  HELMET = 6,
  VISOR = 7,
  MASK = 8,
  SUIT = 9,
  EDGE = 10;

/* Where each view of the aircraft sits on the detail sheet, in the order the tool writes them: seen from above, from below (one half, used for
   both), from port, from starboard, and the two sides of the fins. Each has its left and top edge on a sheet 2048 across, which way runs
   across it, from where to where in metres, how wide that is, then the same for z, which always runs down. */
const SHEET = 2048,
  NOSE = 10,
  TAIL = -9.69,
  VIEWS = [
    { x: 0, y: 0, axis: 0, from: -6.6, to: 6.6, w: 1096, z0: NOSE, z1: TAIL, h: 2048 },
    { x: 1104, y: 0, axis: 0, half: true, from: 0, to: 6.6, w: 548, z0: NOSE, z1: TAIL, h: 2048 },
    { x: 1660, y: 0, axis: 1, from: -0.95, to: 1.35, w: 190, z0: NOSE, z1: TAIL, h: 2048 },
    { x: 1858, y: 0, axis: 1, from: -0.95, to: 1.35, w: 190, z0: NOSE, z1: TAIL, h: 2048 },
    // The fins fill the empty corners either side of the nose, seen from above
    { x: 4, y: 4, axis: 1, from: 0.15, to: 3.55, w: 360, z0: -5, z1: -8.4, h: 740 },
    { x: 732, y: 4, axis: 1, from: 0.15, to: 3.55, w: 360, z0: -5, z1: -8.4, h: 740 },
  ];
/** Where on the detail sheet a point on the aircraft is, in the view it's seen from. Writes two numbers into out at i. */
export function place(view, x, y, z, out, i) {
  const v = VIEWS[view],
    a = v.axis ? y : v.half ? Math.abs(x) : x;
  out[i] = (v.x + ((a - v.from) / (v.to - v.from)) * v.w) / SHEET;
  out[i + 1] = (v.y + ((v.z0 - z) / (v.z0 - v.z1)) * v.h) / SHEET;
}

/* The wing's leading edge, and the line its flap and aileron hinge on */
const lead = (x) => 0.66 - (x - 2.03) * 0.993,
  hinge = (x) => -4.2 - Math.max(0, x - 3.91) * 0.378,
  wing = (x, f) => [x, lead(x) + (hinge(x) - lead(x)) * f],
  wingPanel = (x0, x1, f0, f1) => [wing(x0, f0), wing(x1, f0), wing(x1, f1), wing(x0, f1)],
  box = (a0, a1, z0, z1) => [
    [a0, z0],
    [a1, z0],
    [a1, z1],
    [a0, z1],
  ];
/* The panels, as they are on the real aircraft where you'd notice: [outline, how strong its line is, how much its grey can differ].
   Seen from above and below they're given for one wing, and the other gets its mirror image, faded in its own way. */
const WING = [
    [wingPanel(2.05, 4.1, 0, 0.085), 0.55, 0.5],
    [wingPanel(4.1, 5.72, 0, 0.12), 0.55, 0.5],
    [wingPanel(2.05, 3, 0.085, 0.37), 0.45, 0.7],
    [wingPanel(3, 3.91, 0.085, 0.37), 0.35, 0.8],
    [wingPanel(3.91, 5.72, 0.12, 0.45), 0.45, 0.7],
    [wingPanel(2.05, 3, 0.37, 0.72), 0.4, 0.8],
    [wingPanel(3, 3.91, 0.37, 0.72), 0.5, 1],
    [wingPanel(3.91, 4.85, 0.45, 0.76), 0.4, 0.8],
    [wingPanel(4.85, 5.72, 0.45, 0.76), 0.35, 0.9],
    [wingPanel(2.05, 3.91, 0.72, 1), 0.7, 0.7],
    [wingPanel(3.91, 5.72, 0.76, 1), 0.7, 0.6],
    [[wing(5.72, 0), [6.43, -3.71], [6.5, -4.05], [5.84, -5.42], [5.72, -5.42]], 0.6, 0.7],
    [box(2.07, 3.91, -4.2, -5.01), 1, 0.9], // flap
    [
      [
        [3.91, -4.2],
        [5.55, -4.82],
        [5.58, -5.42],
        [3.91, -5.01],
      ],
      1,
      0.9,
    ], // aileron
  ],
  TAILPLANE = [
    [
      [
        [1.97, -6.19],
        [2.7, -6.85],
        [2.7, -9.22],
        [1.8, -9.05],
      ],
      0.5,
      0.8,
    ],
    [
      [
        [2.7, -6.95],
        [4.05, -8.28],
        [4.05, -8.62],
        [2.7, -7.35],
      ],
      0.45,
      0.5,
    ],
    [
      [
        [2.7, -7.35],
        [4.05, -8.62],
        [3.95, -9.1],
        [2.7, -8.85],
      ],
      0.45,
      0.9,
    ],
    [
      [
        [2.7, -8.85],
        [3.95, -9.1],
        [3.87, -9.47],
        [2.7, -9.22],
      ],
      0.45,
      0.6,
    ],
  ],
  ABOVE = [
    ...WING,
    ...TAILPLANE,
    // The spine, either side of the speed brake, and the shoulders over the intakes
    [box(0.02, 0.62, 2.1, 1.16), 0.5, 0.6],
    [box(0.62, 1.53, 1.5, 0.15), 0.55, 0.7],
    [box(0.62, 1.53, 0.15, -1.25), 0.45, 0.8],
    [box(1.53, 2.03, 0.55, -1.25), 0.35, 0.8],
    [box(0.5, 2.03, -1.25, -2.6), 0.5, 0.7],
    // Doors over the engines
    [box(0.16, 1.3, -2.6, -4.25), 0.6, 0.8],
    [box(1.3, 2.03, -2.6, -4.25), 0.4, 0.8],
    [box(0.16, 1.3, -4.25, -6.05), 0.6, 1],
    [box(1.3, 1.62, -4.25, -6.05), 0.35, 0.8],
    [box(0.16, 1.3, -6.05, -6.95), 0.8, 1],
  ],
  BELOW = [
    ...WING,
    ...TAILPLANE,
    [box(0, 0.24, 5.62, 3.5), 0.8, 0.6], // nose wheel door
    [box(0.24, 0.62, 6.9, 5.1), 0.4, 0.7],
    [box(0.24, 0.62, 5.1, 3.1), 0.35, 0.7],
    [
      [
        [1.43, -0.92],
        [0.72, -0.33],
        [0.36, -0.33],
        [0.36, -1.08],
        [0.75, -1.28],
        [0.9, -2.14],
        [1.32, -2.18],
      ],
      0.8,
      0.6,
    ], // main wheel door
    // The big engine bay doors
    [box(0.28, 0.8, -2.35, -4.3), 0.75, 0.8],
    [box(0.8, 1.35, -2.35, -4.3), 0.75, 0.8],
    [box(0.28, 0.8, -4.3, -6.7), 0.75, 1],
    [box(0.8, 1.35, -4.3, -6.7), 0.75, 1],
    [box(1.4, 2.1, 1.3, -0.6), 0.45, 0.8],
    [box(1.4, 2.1, -0.6, -2.7), 0.45, 0.8],
    [box(1.4, 2.05, -2.7, -4.9), 0.45, 0.8],
  ],
  BESIDE = [
    [box(-0.62, 0.36, 7.75, 6.68), 0.4, 0.6],
    [box(-0.2, 0.36, 6.68, 5.1), 0.35, 0.6],
    [
      [
        [0.06, 6.38],
        [0.34, 6.36],
        [0.32, 5.5],
        [0.04, 5.52],
      ],
      1,
      0.9,
    ], // avionics door
    [box(-0.62, -0.2, 6.68, 5.1), 0.45, 0.7],
    [box(-0.62, 0.62, 5.1, 3.45), 0.4, 0.6],
    [box(-0.62, 0.95, 3.45, 2.2), 0.55, 0.6],
    // The fuel tank along the side
    [box(-0.42, 0.52, 2.15, 0.55), 0.45, 0.8],
    [box(-0.42, 0.52, 0.55, -1.15), 0.45, 0.8],
    [box(-0.42, 0.52, -1.15, -2.9), 0.45, 0.8],
    [box(-0.42, 0.3, -2.9, -4.55), 0.45, 0.8],
    [box(-0.9, -0.42, 1.6, -1.15), 0.5, 0.7],
    [box(-0.9, -0.42, -1.15, -4.55), 0.5, 0.7],
    [box(-0.75, 0.28, -4.55, -6.2), 0.5, 0.9],
  ],
  FIN = [
    // Its own leading edge, and the line the rudder hinges on, both lean back as they rise
    [
      [
        [0.35, -5.06],
        [3.1, -7.01],
        [3.1, -7.2],
        [0.35, -5.34],
      ],
      0.5,
      0.5,
    ],
    [
      [
        [0.35, -5.34],
        [1.3, -5.98],
        [1.3, -7.36],
        [0.35, -7.12],
      ],
      0.45,
      0.8,
    ],
    [
      [
        [1.3, -5.98],
        [2.05, -6.49],
        [2.05, -7.56],
        [1.3, -7.36],
      ],
      0.35,
      0.8,
    ],
    [
      [
        [2.05, -6.49],
        [3.1, -7.2],
        [3.1, -7.83],
        [2.05, -7.56],
      ],
      0.45,
      0.8,
    ],
    [
      [
        [0.59, -7.18],
        [2.05, -7.56],
        [2.05, -8.14],
        [0.59, -8.08],
      ],
      1,
      0.9,
    ], // rudder
    [
      [
        [2.05, -7.56],
        [3.1, -7.83],
        [3.1, -8.2],
        [2.05, -8.14],
      ],
      0.45,
      0.7,
    ],
  ];

/** The detail sheet. Red is panel lines, green dirt, and blue how far each panel has faded: 0.5 is the plain paint. */
function drawDetail(size) {
  const r = rng(91324),
    k = size / SHEET,
    canvas = () => Object.assign(document.createElement('canvas'), { width: size, height: size }),
    sheet = canvas(),
    onto = sheet.getContext('2d'),
    one = canvas(),
    q = one.getContext('2d'),
    grey = (v, a) => `rgba(${v},${v},${v},${a})`;
  /** Draw in metres, in one view: across it, then z. */
  const within = (view, draw) => {
    const v = VIEWS[view];
    q.save();
    q.scale(k, k);
    q.beginPath();
    q.rect(v.x - 2, v.y - 2, v.w + 4, v.h + 4);
    q.clip();
    q.translate(v.x, v.y);
    q.scale(v.w / (v.to - v.from), -v.h / (v.z0 - v.z1));
    q.translate(-v.from, -v.z0);
    draw(v);
    q.restore();
  };
  const trace = (pts, closed = true) => {
      q.beginPath();
      for (const [a, z] of pts) q.lineTo(a, z);
      if (closed) q.closePath();
    },
    /** A mark that fades out as it runs back from a point. */
    streak = (a, z, long, wide, dark, v = 255) => {
      const g = q.createLinearGradient(0, z, 0, z - long);
      g.addColorStop(0, grey(v, dark));
      g.addColorStop(0.3, grey(v, dark * 0.55));
      g.addColorStop(1, grey(v, 0));
      q.fillStyle = g;
      q.fillRect(a - wide / 2, z - long, wide, long);
    },
    patch = (a, z, ra, rz, dark, v = 255) => {
      q.save();
      q.translate(a, z);
      q.scale(ra, rz);
      const g = q.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, grey(v, dark));
      g.addColorStop(0.6, grey(v, dark * 0.5));
      g.addColorStop(1, grey(v, 0));
      q.fillStyle = g;
      q.fillRect(-1, -1, 2, 2);
      q.restore();
    },
    along = ([a0, z0], [a1, z1], t) => [a0 + (a1 - a0) * t, z0 + (z1 - z0) * t],
    flip = ([pts, ...rest]) => [pts.map(([a, z]) => [-a, z]), ...rest],
    both = (list) => [...list, ...list.map(flip)],
    panels = [both(ABOVE), BELOW, BESIDE, BESIDE, FIN, FIN];
  /** Add what's been drawn, in grey, to one colour of the sheet, and start again. */
  const keep = (colour, from = '#000') => {
    q.globalCompositeOperation = 'multiply';
    q.fillStyle = colour;
    q.fillRect(0, 0, size, size);
    onto.globalCompositeOperation = 'lighter';
    onto.drawImage(one, 0, 0);
    q.globalCompositeOperation = 'source-over';
    q.fillStyle = from;
    q.fillRect(0, 0, size, size);
  };
  onto.fillStyle = q.fillStyle = '#000';
  onto.fillRect(0, 0, size, size);
  q.fillRect(0, 0, size, size);

  /* Lines */
  const line = (pts, strong, closed, wide = 0.011) => {
      q.lineWidth = wide;
      // No line is the same all the way along
      const ends = closed ? [...pts, pts[0]] : pts;
      for (let i = 1; i < ends.length; i++) {
        const n = Math.max(1, Math.round(Math.hypot(ends[i][0] - ends[i - 1][0], ends[i][1] - ends[i - 1][1]) / 0.35));
        for (let j = 0; j < n; j++) {
          q.strokeStyle = grey(255, Math.min(1, strong * (0.6 + r() * 0.5)));
          trace([along(ends[i - 1], ends[i], j / n), along(ends[i - 1], ends[i], (j + 1) / n)], false);
          q.stroke();
        }
      }
    },
    /** Rivets or fasteners, just inside a panel's edge. */
    rivets = (pts) => {
      q.save();
      q.setLineDash([0.012, 0.055]);
      q.lineWidth = 0.012;
      q.strokeStyle = grey(255, 0.2);
      const [a, z] = pts.reduce(([a, z], p) => [a + p[0] / pts.length, z + p[1] / pts.length], [0, 0]);
      trace(
        pts.map(([pa, pz]) => {
          const d = Math.hypot(pa - a, pz - z),
            s = Math.max(0, 1 - 0.05 / d);
          return [a + (pa - a) * s, z + (pz - z) * s];
        }),
      );
      q.stroke();
      q.restore();
    },
    grille = (a0, a1, z0, z1, bars) => {
      q.fillStyle = grey(255, 0.55);
      q.fillRect(Math.min(a0, a1), z1, Math.abs(a1 - a0), z0 - z1);
      q.fillStyle = grey(255, 1);
      for (let i = 0; i < bars; i++)
        q.fillRect(Math.min(a0, a1), z1 + ((i + 0.2) * (z0 - z1)) / bars, Math.abs(a1 - a0), ((z0 - z1) / bars) * 0.62);
    };
  panels.forEach((list, view) =>
    within(view, () => {
      for (const [pts, strong] of list) {
        line(pts, strong, true);
        if (k > 1) rivets(pts); // on a phone they'd be finer than a pixel, and crawl
      }
    }),
  );
  const brake = [
    [0.43, -2.15],
    [0.55, -1.21],
    [0.56, 0.13],
    [0.42, 0.8],
    [-0.42, 0.8],
    [-0.56, 0.13],
    [-0.55, -1.21],
    [-0.43, -2.15],
  ];
  within(0, () => {
    line(brake, 1, true, 0.016);
    for (const s of [1, -1]) {
      // The joint round the top of each fuel tank
      line(
        [
          [1.51, -1.81],
          [1.78, -1.21],
          [1.94, -0.52],
          [1.99, 0.3],
          [1.97, 0.9],
          [1.88, 1.7],
          [1.72, 2.5],
          [1.57, 3.08],
        ].map(([a, z]) => [s * a, z]),
        0.9,
        false,
        0.014,
      );
      // Grilles: air let out of the intakes, the cooling behind the cockpit, and by the wing root
      grille(s * 0.86, s * 1.42, 1.9, 1.58, 5);
      grille(s * 0.03, s * 0.34, 2.48, 2.14, 5);
      grille(s * 0.34, s * 0.5, 1.5, 1.34, 3);
      grille(s * 1.6, s * 1.78, 1.1, 0.92, 3);
      for (const [a, z] of [
        [2.5, -0.9],
        [3.35, -2.05],
        [4.45, -2.75],
        [2.6, -3.6],
        [0.72, -3.4],
        [0.5, -5.1],
        [3.3, -8.2],
      ]) {
        q.beginPath();
        q.ellipse(s * a, z, 0.06, 0.06, 0, 0, TAU);
        q.lineWidth = 0.01;
        q.strokeStyle = grey(255, 0.4);
        q.stroke();
      }
    }
    line(
      [
        [-0.75, 7.75],
        [0.75, 7.75],
      ],
      1,
      false,
      0.016,
    );
  });
  within(1, () => {
    line(
      [
        [0, 7.75],
        [0.75, 7.75],
      ],
      1,
      false,
      0.016,
    );
    line(
      [
        [1.37, 2.5],
        [1.37, -5.4],
      ],
      0.9,
      false,
      0.014,
    );
  });
  for (const view of [2, 3])
    within(view, () => {
      line(
        [
          [-0.9, 7.75],
          [1, 7.75],
        ],
        1,
        false,
        0.016,
      );
      grille(0.42, 0.53, 2.9, 2.68, 3);
      grille(0.18, 0.3, 1.9, 1.72, 3);
    });
  keep('#f00');

  /* Dirt */
  const sides = [1, -1];
  panels.forEach((list, view) =>
    within(view, () => {
      // Streaks running back from the back edge of each panel, thicker the stronger the line
      for (const [pts, strong] of list) {
        const back = Math.min(...pts.map((p) => p[1])),
          a0 = Math.min(...pts.map((p) => p[0])),
          a1 = Math.max(...pts.map((p) => p[0])),
          n = Math.round((a1 - a0) * (view > 1 ? 14 : 7) * (0.5 + strong));
        for (let i = 0; i < n; i++) {
          // Where a line straight back from here crosses the panel's edge for the last time
          const a = a0 + r() * (a1 - a0);
          let z = Infinity;
          pts.forEach((p, j) => {
            const o = pts[(j + 1) % pts.length],
              t = (a - p[0]) / (o[0] - p[0]);
            if (t >= 0 && t <= 1) z = Math.min(z, p[1] + (o[1] - p[1]) * t);
          });
          streak(a, Number.isFinite(z) ? z : back, 0.15 + r() ** 2 * 1.5, 0.012 + r() ** 2 * 0.07, 0.15 + r() * 0.4);
        }
        // Grime held along the line itself
        q.lineWidth = 0.05;
        q.strokeStyle = grey(255, 0.14 * strong);
        trace(pts);
        q.stroke();
      }
    }),
  );
  within(0, () => {
    for (const s of sides) {
      // Behind the grilles and the hinges
      for (const [a0, a1, z, long] of [
        [0.86, 1.42, 1.58, 1.5],
        [0.08, 0.33, 2.16, 1.1],
        [0.34, 0.5, 1.34, 0.9],
        [1.6, 1.78, 0.92, 1.6],
        [2.1, 3.9, -4.2, 0.6],
        [1.45, 2, -4.6, 1.4],
      ])
        for (let i = 0; i < 9; i++)
          streak(
            s * (a0 + r() * (a1 - a0)),
            z + r() * 0.05,
            long * (0.3 + r() * 0.8),
            0.02 + r() * 0.08,
            0.2 + r() * 0.35,
          );
      // Boots, on the way from the ladder to the cockpit and back along the intakes
      for (let i = 0; i < 46; i++)
        patch(s * (0.78 + r() * 0.72), 2.45 - r() ** 1.3 * 3.1, 0.05 + r() * 0.1, 0.08 + r() * 0.2, 0.12 + r() * 0.25);
      for (let i = 0; i < 26; i++)
        patch(s * (0.2 + r() * 1.1), -2 - r() * 4.2, 0.1 + r() * 0.3, 0.2 + r() * 0.6, 0.1 + r() * 0.2);
    }
    for (let i = 0; i < 9; i++) streak(-0.4 + r() * 0.8, -2.15, 0.5 + r() * 1.4, 0.03 + r() * 0.08, 0.3 + r() * 0.3);
    // The gun, in the starboard wing root
    for (let i = 0; i < 16; i++)
      streak(-1.74 + (r() - 0.5) * 0.24, 2.1, 0.8 + r() * 2.4, 0.03 + r() * 0.1, 0.35 + r() * 0.4);
  });
  within(1, () => {
    // Oil and hydraulic fluid find their way down here
    for (let i = 0; i < 60; i++)
      streak(0.1 + r() * 1.8, 0.8 - r() * 5.5, 0.6 + r() * 2.6, 0.02 + r() ** 2 * 0.12, 0.2 + r() * 0.4);
    for (let i = 0; i < 24; i++)
      patch(0.2 + r() * 1.3, -1 - r() * 5, 0.1 + r() * 0.25, 0.2 + r() * 0.8, 0.15 + r() * 0.2);
  });
  for (const view of [2, 3])
    within(view, () => {
      for (let i = 0; i < 30; i++)
        streak(-0.85 + r() * 1.3, -0.5 - r() * 3.5, 0.6 + r() * 2, 0.02 + r() * 0.05, 0.15 + r() * 0.3);
      // Soot at the back of the fuel tank
      for (let i = 0; i < 24; i++)
        patch(-0.7 + r() * 0.9, -4.6 - r() * 1.7, 0.08 + r() * 0.16, 0.3 + r() * 0.7, 0.2 + r() * 0.25);
      if (view === 3)
        for (let i = 0; i < 18; i++)
          streak(0.44 + (r() - 0.5) * 0.2, 2.1, 0.8 + r() * 2.6, 0.02 + r() * 0.06, 0.35 + r() * 0.4);
    });
  for (const view of [4, 5])
    within(view, () => {
      for (let i = 0; i < 18; i++)
        patch(0.3 + r() * 0.5, -5.6 - r() * 2.5, 0.08 + r() * 0.2, 0.2 + r() * 0.5, 0.15 + r() * 0.2);
    });
  keep('#0f0', '#808080');

  /* Fading. Half grey is the plain paint, lighter is more faded */
  panels.forEach((list, view) =>
    within(view, () => {
      for (const [pts, , range] of list) {
        const v = (r() * 2 - 1) * range;
        q.fillStyle = grey(v > 0 ? 255 : 0, Math.abs(v) * 0.34);
        trace(pts);
        q.fill();
        // Sun and rain don't do it evenly
        q.save();
        q.clip();
        const a0 = Math.min(...pts.map((p) => p[0])),
          a1 = Math.max(...pts.map((p) => p[0])),
          z0 = Math.max(...pts.map((p) => p[1])),
          z1 = Math.min(...pts.map((p) => p[1]));
        for (let i = 0; i < 7; i++)
          patch(
            a0 + r() * (a1 - a0),
            z1 + r() * (z0 - z1),
            0.1 + r() * 0.5,
            0.2 + r() * 0.8,
            0.05 + r() * 0.13,
            r() < 0.6 ? 255 : 0,
          );
        q.restore();
      }
    }),
  );
  /** Paint worn through along an edge that meets the air or a boot. */
  const worn = (p0, p1, deep, n) => {
    for (let i = 0; i < n; i++) {
      const t = r(),
        [a, z] = along(p0, p1, t),
        long = 0.03 + r() ** 2 * 0.22,
        [a1, z1] = along(p0, p1, Math.min(1, t + long / Math.hypot(p1[0] - p0[0], p1[1] - p0[1])));
      q.lineWidth = deep * (0.3 + r());
      q.strokeStyle = grey(255, 0.25 + r() * 0.5);
      trace(
        [
          [a, z],
          [a1, z1],
        ],
        false,
      );
      q.stroke();
    }
  };
  for (const view of [0, 1])
    within(view, () => {
      for (const s of view ? [1] : sides) {
        worn([s * 2.03, 0.64], [s * 6.43, -3.73], 0.05, 130);
        worn([s * 2.7, -6.64], [s * 4.27, -8.48], 0.04, 50);
        worn([s * 0.76, 4.36], [s * 1.53, 4.36], 0.06, 26);
        worn([s * 1.98, -6.2], [s * 2.68, -6.98], 0.04, 18);
      }
      if (!view)
        for (const s of sides)
          for (let i = 0; i < 60; i++)
            patch(
              s * (0.8 + r() * 0.68),
              2.4 - r() ** 1.2 * 2.9,
              0.015 + r() * 0.03,
              0.06 + r() * 0.24,
              0.08 + r() * 0.2,
            );
    });
  for (const view of [4, 5])
    within(view, () => {
      worn([0.35, -5.1], [3.3, -7.19], 0.05, 90);
    });
  for (const view of [2, 3]) within(view, () => worn([-0.44, 2.52], [0.6, 4.36], 0.05, 40));
  keep('#00f');

  const t = new THREE.CanvasTexture(sheet);
  t.flipY = false;
  t.anisotropy = 8;
  return t;
}

/* ───────────────────────── Markings ────────────────────────────────────
   A sheet of 2 x 2 cells: the fins' port faces, their starboard faces, the national star, and stencils by the cockpit, port above starboard.
   494th Fighter Squadron, RAF Lakenheath: LN, a red band edged in white, and serial 91-0324.                                             */
/** The square-cornered letters the US Air Force uses, as strokes in a box 0.6 wide and 1 tall. */
const LETTERS = {
  A: ['0,0 0,.8 .15,1 .45,1 .6,.8 .6,0', '0,.42 .6,.42'],
  F: ['0,0 0,1 .6,1', '0,.52 .48,.52'],
  L: ['0,1 0,0 .6,0'],
  N: ['0,0 0,1 .6,0 .6,1'],
  1: ['.12,.8 .32,1 .32,0'],
  2: ['0,.8 .15,1 .45,1 .6,.84 .6,.64 0,.12 0,0 .6,0'],
  3: ['0,.84 .15,1 .45,1 .6,.84 .6,.66 .46,.52 .2,.52', '.46,.52 .6,.38 .6,.16 .45,0 .15,0 0,.16'],
  4: ['.46,0 .46,1 0,.34 0,.28 .6,.28'],
  9: ['.04,.1 .15,0 .45,0 .6,.16 .6,.84 .45,1 .15,1 0,.84 0,.56 .15,.42 .6,.42'],
};
function drawMarks(size) {
  const c = Object.assign(document.createElement('canvas'), { width: size, height: size }),
    q = c.getContext('2d'),
    ink = 'rgba(9,10,12,.93)';
  q.scale(size / 2048, size / 2048);
  /** Letters with their middle at a point and a height, both in this sheet's pixels. */
  const letters = (str, x, y, tall, bold = 0.17) => {
    q.save();
    q.translate(x - ((str.length * 0.86 - 0.26) * tall) / 2, y + tall / 2);
    q.scale(tall, -tall);
    q.lineWidth = bold;
    q.lineJoin = 'miter';
    q.strokeStyle = ink;
    for (const ch of str) {
      for (const s of LETTERS[ch]) {
        q.beginPath();
        for (const p of s.split(' ')) q.lineTo(...p.split(',').map(Number));
        q.stroke();
      }
      q.translate(0.86, 0);
    }
    q.restore();
  };
  for (const port of [true, false]) {
    const X = (z) => (port ? (-5 - z) * 256 : 1024 + (z + 9) * 256),
      Y = (y) => (4.6 - y) * 256,
      band = (y0, y1, colour) => {
        q.fillStyle = colour;
        q.fillRect(port ? 0 : 1024, Y(y1), 1024, Y(y0) - Y(y1));
      };
    band(2.96, 3.24, 'rgb(214,214,210)');
    band(3.0, 3.2, 'rgb(168,18,24)');
    letters('LN', X(-6.72), Y(1.78), 150);
    letters('AF', X(port ? -5.78 : -6.98), Y(1.09), 38, 0.19);
    letters('91', X(port ? -5.78 : -6.98), Y(0.87), 38, 0.19);
    letters('324', X(port ? -6.52 : -6.2), Y(0.98), 104);
  }
  // A low-visibility star and bars
  q.save();
  q.translate(512, 1536);
  q.scale(230, 230);
  q.fillStyle = q.strokeStyle = ink;
  q.lineWidth = 0.085;
  q.strokeRect(-2, -0.27, 1.02, 0.5);
  q.strokeRect(0.98, -0.27, 1.02, 0.5);
  q.fillRect(-2, -0.075, 1.05, 0.11);
  q.fillRect(0.95, -0.075, 1.05, 0.11);
  q.beginPath();
  q.arc(0, 0, 0.98, 0, TAU);
  q.fill();
  q.globalCompositeOperation = 'destination-out'; // the star itself is bare paint
  q.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5,
      k = i % 2 ? 0.38 : 0.98;
    q.lineTo(Math.cos(a) * k, Math.sin(a) * k);
  }
  q.fill();
  q.restore();
  for (const port of [true, false]) {
    const X = (z) => 1024 + (port ? (9 - z) * 128 : (z - 1) * 128),
      Y = (y) => (port ? 1024 : 1536) + (2 - y) * 128,
      text = (z, y, str, px) => {
        q.font = `700 ${px}px "Arial Narrow",Arial,Helvetica,sans-serif`;
        q.textAlign = 'center';
        q.textBaseline = 'middle';
        q.fillStyle = ink;
        q.fillText(str, X(z), Y(y));
      };
    text(4.7, 0.5, 'RESCUE', 14);
    text(5.94, 0.42, 'NO STEP', 9);
  }
  const t = new THREE.CanvasTexture(c);
  t.flipY = false;
  t.premultiplyAlpha = true;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/* ───────────────────────── Materials ─────────────────────────────────── */
/** One material for everything but the glass. Each corner says what it's made of and where on the detail sheet it is. */
export function makeSkin(size) {
  const skin = litMaterial(
      reflective(
        new THREE.MeshStandardMaterial({
          envMapIntensity: 1.15,
          side: THREE.DoubleSide,
        }),
      ),
      'strike-eagle',
      {
        uniform: jetLight,
        uniforms: { uMarks: { value: drawMarks(2048) }, uDetail: { value: drawDetail(size) } },
        vpars: 'attribute float aKind; attribute vec2 aAt; varying float vKind; varying vec2 vAt; varying vec3 vNr;',
        vert: 'vKind = aKind; vAt = aAt; vNr = normal;',
        pars: `varying float vKind; varying vec2 vAt; varying vec3 vNr; uniform sampler2D uMarks, uDetail; float shine, metal, sun = 1.;
    float strip(vec2 p, vec2 at, vec2 size){ vec2 w = fwidth(p)+1e-4, e = 1. - smoothstep(size-w, size+w, abs(p-at)); return e.x*e.y; }`,
        albedo: `{
    float k = vKind; if (k > 9.5) { k = 0.; sun = .25; }                                        // a thin edge is painted like the rest, but gets less sun
    float ax = abs(vLp.x), port = step(0., vNr.x); vec3 an = abs(vNr), c;
    float mottle = pn(vec2(vLp.x*2.3+vLp.y*1.7+9., vLp.z*.9+60.), 512.), fine = pn(vec2(vLp.x*9.+vLp.y*7.+5., vLp.z*3.1+90.), 512.);
    if (k < .5) {
      vec3 d = texture2D(uDetail, vAt).rgb;
      float line = d.r, dirt = clamp(d.g*(.55+.9*mottle), 0., 1.), fade = (d.b-.502)*2.;
      c = vLp.z > 7.75 ? vec3(.060,.066,.0735) : vec3(.069,.078,.087);                          // another material, so another grey
      c *= (.90 + .20*mottle) * (1. + .62*fade);
      c = mix(c, c*vec3(.50,.46,.41), dirt);
      shine = .65 + .22*dirt - .14*fade + .12*(mottle-.5); metal = 0.;
      // Bare metal round the engines, stained by heat. It starts further forward underneath, and each panel has its own edge
      float from = mix(-4.3, -6.05, smoothstep(-.15, .25, vLp.y)), bare = step(vLp.z, from)*step(ax, 1.36)*step(vLp.y, .97)*step(-6.96, vLp.z) + step(vLp.z, -6.96)*step(ax, 1.3)*step(vLp.y, .97);
      if (bare > .5) {
        float hot = 1. - smoothstep(-7.3, -4.3, vLp.z), band = pn(vec2(vLp.x*1.7+vLp.y*2.3+20., vLp.z*1.9+44.), 512.);
        vec3 m = mix(vec3(.168,.156,.142), vec3(.150,.116,.078), smoothstep(.35,.75,band)*hot);
        m = mix(m, vec3(.086,.082,.100), smoothstep(.55,.9,band+.25*hot)*hot);
        c = m * (.78 + .44*fine) * (1. + .9*fade) * (1. - .55*dirt);
        shine = .54 + .22*dirt + .10*(fine-.5); metal = .45;
      }
      c *= 1. - .80*line; shine = mix(shine, .85, line*.8);
      // Inside the intakes there's only paint, darker the further in
      vec2 duct = vec2(ax-1.145, vLp.y-.1);
      if (abs(duct.x) < .40 && abs(duct.y) < .78 && vLp.z > -2.5 && vLp.z < 4.38 && dot(vec2(vNr.x*sign(vLp.x), vNr.y), duct) < 0.) { c = vec3(.10,.104,.106)*mix(.06, 1., smoothstep(1.6,4.1,vLp.z)); shine = .8; metal = 0.; }
      // The sun doesn't get between the cockpit and the intakes
      if (ax < .80 && an.x > .6 && vLp.y < .66 && vLp.z > -.5 && vLp.z < 4.4) sun = vLp.x*vNr.x < 0. ? .12 : .45;
      // The end of each engine, seen down its nozzle
      vec2 bore = vec2(ax-.73, vLp.y);
      if (vLp.z < -6.9 && (length(bore) < .465 || dot(vec2(vNr.x*sign(vLp.x), vNr.y), bore) < -.1) && length(bore) < .6) { c = vec3(.014,.012,.011); shine = .9; metal = 0.; sun = .2; }
      // Markings. The fins carry the letters on the outside only, and the band on both sides
      vec4 mk = vec4(0.);
      if (ax > 1.4 && ax < 2.15 && vLp.y > .6 && vLp.z < -5. && vLp.z > -9. && an.x > .55) {
        if (vLp.x*vNr.x > 0. || vLp.y > 2.7) mk = texture2D(uMarks, vec2(mix((vLp.z+9.)/4.+1., (-5.-vLp.z)/4., port), (4.6-vLp.y)/4.)*.5);
      } else {
        vec2 st = vec2(9.);                                                                      // stars, across and up, in radii: port wing above, starboard below
        if (vLp.x > 3. && vNr.y > .5) st = vec2(4.95-vLp.x, vLp.z+3.42)/.36;
        else if (vLp.x < -3. && vNr.y < -.5) st = vec2(vLp.x+4.95, vLp.z+3.42)/.36;
        if (abs(st.x) < 2.15 && abs(st.y) < 1.1) mk = texture2D(uMarks, vec2(.25,.75)+vec2(st.x,-st.y)*230./2048.);
        else if (an.x > .5 && ax < 1.7 && vLp.z > 2.2 && vLp.z < 8.9 && vLp.y > -.6 && vLp.y < .9)
          mk = texture2D(uMarks, vec2(.5+mix(vLp.z-1., 9.-vLp.z, port)/16., mix(.75,.5,port)+(2.-vLp.y)/16.));
      }
      c = c*(1.-mk.a) + mk.rgb*.62*(1.-.35*dirt)*(.85+.3*mottle);
      // Strips that glow for flying in formation at night, and look pale green by day
      float glow = an.x > .5 ? strip(vLp.zy, vec2(6.05,-.27), vec2(.46,.032)) + strip(vLp.zy, vec2(-6.02,.06), vec2(.42,.045))*step(1.55,ax) : an.y > .5 ? strip(vec2(vLp.z, ax+(vLp.z+4.1)*-.32), vec2(-4.5,6.28), vec2(.42,.035)) : 0.;
      c = mix(c, vec3(.34,.36,.20), glow*.9);
    } else if (k < 1.5) { c = vec3(.05,.055,.058); shine = .5; metal = 0.; }                     // canopy frame
    else if (k < 2.5) {                                                                          // nozzles: fifteen petals, no two burnt alike, and soot inside
      vec2 o = vec2(ax-.73, vLp.y); float turn = atan(o.y, o.x)*15./6.2832, petal = .25+.5*h21(vec2(floor(turn)+20., step(0.,vLp.x)*7.+3.)), inside = step(dot(vec2(vNr.x*sign(vLp.x), vNr.y), o), 0.);
      sun = .7 - .55*inside; c = mix(vec3(.074,.064,.056), vec3(.050,.043,.041), petal) * (.75+.5*fine) * (.65 + .35*smoothstep(-8.,-7.5,vLp.z));
      c = mix(c, vec3(.020,.018,.017), inside*.85); shine = .52 + .12*petal + .3*inside; metal = .25;
    }
    else if (k < 3.5) {                                                                          // pylons, and the two pods, with their seams and dark windows
      c = vec3(.098,.105,.111)*(.8+.4*mottle); shine = .6; metal = 0.; sun = .3; // they hang in the jet's shade
      if (vLp.y < -1.02 && vLp.z > .3) {
        float seam = strip(vec2(vLp.z), vec2(1.95), vec2(.008)) + strip(vec2(vLp.z), vec2(1.3), vec2(.008)) + strip(vec2(vLp.z), vec2(.72), vec2(.008));
        c *= .8 - .5*seam; if (vLp.z > 2.3) { c = vec3(.016,.015,.018); shine = .12; }
      }
    }
    else if (k < 4.5) { c = vec3(.020,.021,.022); shine = .8; metal = .1; }
    else if (k < 6.5) { c = vec3(.34,.35,.35); shine = .42; metal = 0.; }                         // helmets, then visors, masks, and suits
    else if (k < 7.5) { c = vec3(.012,.013,.016); shine = .1; metal = .3; }
    else if (k < 8.5) { c = vec3(.028,.030,.030); shine = .7; metal = 0.; }
    else { c = vec3(.040,.046,.028)*(.7+.6*fine); shine = .9; metal = 0.; }
    diffuseColor.rgb = c;
  }`,
      },
    ),
    compile = skin.onBeforeCompile;
  skin.onBeforeCompile = (s) => {
    compile(s);
    s.fragmentShader = s.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = shine;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace('directLight.color *= vLit.x;', 'directLight.color *= vLit.x * sun;')
      // Much brighter than white, a sunlit edge can't be smoothed, and jumps from pixel to pixel
      .replace('min(outgoingLight, vec3(40.))', 'min(outgoingLight, vec3(1.6))');
  };
  return skin;
}
/** The canopy's glass, faintly smoky, with the crew behind it. */
export const makeGlass = () =>
  litMaterial(
    reflective(
      new THREE.MeshStandardMaterial({
        color: 0x1a1712,
        roughness: 0.13,
        metalness: 0.9,
        envMapIntensity: 1.3,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      }),
    ),
    'canopy',
    { uniform: jetLight },
  );
