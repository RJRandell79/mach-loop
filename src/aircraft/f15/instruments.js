import * as THREE from 'three';
import { EYE, HUD, panes, stick, throttles } from './cockpit.js';
import { TOUCH } from '../../core/device.js';
import { on } from '../../core/events.ts';
import { clamp, lerp, TAU, Vector3, wrapTo } from '../../core/math.js';
import { world } from '../../core/mission.ts';
import { BASE, pose, state } from '../../core/state.js';
/* Live displays. Everything shown is read from the flight itself. */
const G = '#5dffa0',
  MONO = 'ui-monospace,Menlo,Consolas,monospace',
  _h = new Vector3(),
  _hq = new THREE.Quaternion();
const heading = () => wrapTo(-Math.atan2(pose.fwd.x, pose.fwd.z) * 57.2958, 360),
  gLoad = () => state.g;
function drawHud() {
  const { q, t, px, py } = panes.hud,
    k = (HUD.z * px) / HUD.w,
    y0 = ((HUD.y + HUD.h / 2) / HUD.h) * py,
    deg = k * Math.tan(1 / 57.2958),
    pitch = Math.asin(clamp(pose.fwd.y, -1, 1)) * 57.2958 + 2,
    hdg = heading();
  q.setTransform(1, 0, 0, 1, 0, 0);
  q.clearRect(0, 0, px, py);
  q.strokeStyle = q.fillStyle = G;
  q.lineWidth = TOUCH ? 5 : 4;
  q.lineCap = 'round';
  q.textBaseline = 'middle';
  q.textAlign = 'center';
  q.font = `700 27px ${MONO}`;
  // Heading tape
  q.save();
  q.beginPath();
  q.rect(120, 50, px - 240, 90);
  q.clip();
  for (let h = Math.floor(hdg / 5) * 5 - 20; h <= hdg + 25; h += 5) {
    const x = px / 2 + (h - hdg) * 13;
    q.beginPath();
    q.moveTo(x, 118);
    q.lineTo(x, h % 10 ? 108 : 100);
    q.stroke();
    if (h % 10 === 0) q.fillText(String((wrapTo(h, 360) / 10) | 0).padStart(2, '0'), x, 78);
  }
  q.restore();
  q.beginPath();
  q.moveTo(px / 2 - 11, 138);
  q.lineTo(px / 2, 122);
  q.lineTo(px / 2 + 11, 138);
  q.stroke();
  // Pitch ladder, true to the outside world
  const F = 210;
  q.save();
  q.beginPath();
  q.rect(60, F, px - 120, py - F - 110);
  q.clip();
  q.translate(px / 2, y0);
  q.rotate(-state.roll);
  for (let d = -40; d <= 40; d += 5) {
    const y = (pitch - d) * deg;
    if (Math.abs(y) > 420) continue;
    const a = d ? 82 : 60,
      b = d ? 172 : 290;
    q.setLineDash(d < 0 ? [15, 11] : []);
    q.beginPath();
    q.moveTo(-b, y);
    q.lineTo(-a, y);
    q.moveTo(a, y);
    q.lineTo(b, y);
    q.stroke();
    q.setLineDash([]);
    if (d) {
      q.beginPath();
      q.moveTo(-b, y);
      q.lineTo(-b, y + (d > 0 ? 14 : -14));
      q.moveTo(b, y);
      q.lineTo(b, y + (d > 0 ? 14 : -14));
      q.stroke();
      q.fillText(Math.abs(d), b + 27, y + 3);
    }
  }
  q.restore();
  // Flight-path marker and the box over the next bridge
  const fy = y0 + 2 * deg;
  q.beginPath();
  q.arc(px / 2, fy, 13, 0, TAU);
  q.moveTo(px / 2 - 37, fy);
  q.lineTo(px / 2 - 13, fy);
  q.moveTo(px / 2 + 13, fy);
  q.lineTo(px / 2 + 37, fy);
  q.moveTo(px / 2, fy - 13);
  q.lineTo(px / 2, fy - 27);
  q.stroke();
  const [gap, B] = world.next();
  world.gatePoint(gap, _h);
  _h.sub(pose.pos).applyQuaternion(_hq.copy(pose.quat).invert()).sub(EYE);
  if (_h.z > 12) {
    let x = px / 2 - (_h.x / _h.z) * k,
      y = y0 - (_h.y / _h.z) * k;
    const inside = x > 70 && x < px - 70 && y > 170 && y < py - 130;
    x = clamp(x, 70, px - 70);
    y = clamp(y, 170, py - 130);
    const r = clamp((9 / _h.z) * k, 22, 60);
    q.setLineDash(inside ? [] : [9, 8]);
    q.strokeRect(x - r, y - r, r * 2, r * 2);
    q.setLineDash([]);
  }
  // Speed, height and data block
  q.font = `700 33px ${MONO}`;
  const v = Math.round(BASE * state.speed * 1.94384),
    ft = Math.round((pose.pos.y * 3.28084) / 10) * 10;
  q.strokeRect(16, 176, 112, 50);
  q.fillText(v, 72, 203);
  q.strokeRect(px - 128, 176, 112, 50);
  q.fillText(ft, px - 72, 203);
  q.font = `700 25px ${MONO}`;
  q.textAlign = 'left';
  q.fillText(`M ${((BASE * state.speed) / 340).toFixed(2)}`, 18, py - 88);
  q.fillText(`G ${gLoad().toFixed(1)}`, 18, py - 54);
  q.textAlign = 'right';
  q.fillText(B.name.toUpperCase().slice(0, 12), px - 18, py - 88);
  q.fillText(`${(gap / 1852).toFixed(2)} NM`, px - 18, py - 54);
  t.needsUpdate = true;
}
function ball(q, x, y, r, k) {
  const pitch = Math.asin(clamp(pose.fwd.y, -1, 1)) * 57.2958;
  q.save();
  q.beginPath();
  q.arc(x, y, r, 0, TAU);
  q.clip();
  q.translate(x, y);
  q.rotate(-state.roll);
  const o = pitch * k;
  q.fillStyle = '#2f78c9';
  q.fillRect(-r * 2, -r * 3, r * 4, r * 3 + o);
  q.fillStyle = '#a8871f';
  q.fillRect(-r * 2, o, r * 4, r * 3);
  q.strokeStyle = q.fillStyle = '#fff';
  q.lineWidth = r * 0.022;
  q.beginPath();
  q.moveTo(-r * 2, o);
  q.lineTo(r * 2, o);
  q.stroke();
  for (let d = -60; d <= 60; d += r > 100 ? 5 : 10)
    if (d) {
      const w = d % 10 ? r * 0.12 : r * 0.28;
      if (d % 10 === 0 && r > 100) {
        q.font = '700 17px Arial';
        q.fillText(Math.abs(d), w + 17, o - d * k + 1);
      }
      q.beginPath();
      q.moveTo(-w, o - d * k);
      q.lineTo(w, o - d * k);
      q.stroke();
    }
  q.restore();
  q.strokeStyle = '#ffd23c';
  q.lineWidth = r * 0.05;
  q.beginPath();
  q.moveTo(x - r * 0.5, y);
  q.lineTo(x - r * 0.18, y);
  q.lineTo(x - r * 0.09, y + r * 0.1);
  q.moveTo(x + r * 0.5, y);
  q.lineTo(x + r * 0.18, y);
  q.lineTo(x + r * 0.09, y + r * 0.1);
  q.stroke();
  q.beginPath();
  q.arc(x, y, r * 0.03, 0, TAU);
  q.stroke();
}
function drawPanels() {
  const { q, t, px, py } = panes.lad,
    hdg = heading(),
    [gap, B] = world.next(),
    thr = clamp((state.speed - 0.4) / 1.6, 0, 1),
    ab = state.speed > 1.05;
  q.setTransform(1, 0, 0, 1, 0, 0);
  q.fillStyle = '#040a12';
  q.fillRect(0, 0, px, py);
  q.textBaseline = 'middle';
  q.textAlign = 'center';
  const keys = [
      'TPOD',
      'CONFIG',
      'A/P',
      'MAP',
      'HSI',
      'RDR',
      'LINK',
      'STORES',
      'HUD',
      'CAS',
      'ENG',
      'FUEL',
      'TEST',
      'MENU',
    ],
    kw = px / keys.length;
  q.font = '700 19px Arial';
  keys.forEach((s, i) => {
    const on = i === 3 || i === 8 || (i === 2 && !state.manual);
    q.fillStyle = on ? '#1f7a3a' : '#dfe3dc';
    q.fillRect(i * kw + 3, 5, kw - 6, 40);
    q.fillStyle = on ? '#d6ffe2' : '#0a0e14';
    q.fillText(s, (i + 0.5) * kw, 26);
  });
  q.strokeStyle = '#2a4a5c';
  q.lineWidth = 2;
  for (const x of [400, 850]) {
    q.beginPath();
    q.moveTo(x, 54);
    q.lineTo(x, 470);
    q.stroke();
  }
  q.beginPath();
  q.moveTo(0, 470);
  q.lineTo(px, 470);
  q.stroke();
  // Attitude with compass ring
  {
    const x = 200,
      y = 278,
      r = 122;
    ball(q, x, y, r, 4.4);
    q.strokeStyle = q.fillStyle = '#cfe6f2';
    q.lineWidth = 2.5;
    q.beginPath();
    q.arc(x, y, r + 4, 0, TAU);
    q.stroke();
    q.font = '700 20px Arial';
    for (let a = 0; a < 360; a += 10) {
      const A = (a - hdg) / 57.2958 - Math.PI / 2,
        c = Math.cos(A),
        s = Math.sin(A),
        m = a % 30 ? 8 : 15;
      q.beginPath();
      q.moveTo(x + c * (r + 8), y + s * (r + 8));
      q.lineTo(x + c * (r + 8 + m), y + s * (r + 8 + m));
      q.stroke();
      if (a % 30 === 0)
        q.fillText({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[a] || a / 10, x + c * (r + 39), y + s * (r + 39));
    }
    q.fillStyle = '#ffd23c';
    q.beginPath();
    q.moveTo(x, y - r - 6);
    q.lineTo(x - 10, y - r - 24);
    q.lineTo(x + 10, y - r - 24);
    q.fill();
    q.fillStyle = G;
    q.font = `700 25px ${MONO}`;
    q.textAlign = 'left';
    q.fillText(String(Math.round(hdg) % 360).padStart(3, '0') + '°', 14, 76);
    q.textAlign = 'right';
    q.fillText(`${Math.round(state.roll * 57.3)}°`, 388, 76);
  }
  // Moving map: the ground ahead, nose up
  {
    const X = 404,
      Y = 56,
      W = 442,
      Hh = 412,
      sc = 0.26,
      ox = X + W / 2,
      oy = Y + Hh - 76;
    q.save();
    q.beginPath();
    q.rect(X, Y, W, Hh);
    q.clip();
    q.fillStyle = '#24372c';
    q.fillRect(X, Y, W, Hh);
    q.translate(ox, oy);
    const th = Math.atan2(pose.fwd.x, pose.fwd.z),
      c = Math.cos(th),
      s = Math.sin(th),
      P = (wx, wz) => {
        const dx = wx - pose.pos.x,
          dz = wz - pose.pos.z;
        return [-(dx * c - dz * s) * sc, -(dx * s + dz * c) * sc];
      };
    world.drawMap(q, P, sc, W, B);
    q.fillStyle = '#fff';
    q.beginPath();
    q.moveTo(0, -17);
    q.lineTo(12, 15);
    q.lineTo(0, 8);
    q.lineTo(-12, 15);
    q.fill();
    q.restore();
    q.fillStyle = 'rgba(4,10,18,.82)';
    q.fillRect(X, Y, W, 36);
    q.fillStyle = '#eafff2';
    q.font = `700 21px ${MONO}`;
    q.textAlign = 'left';
    q.fillText('MAP  NOSE UP', X + 12, Y + 19);
    q.textAlign = 'right';
    q.fillText(world.mapSpan, X + W - 12, Y + 19);
  }
  // Engines and stores
  {
    q.fillStyle = G;
    q.font = '700 20px Arial';
    q.textAlign = 'center';
    q.fillText('ENGINES', 958, 78);
    q.fillText('STORES', 1170, 78);
    const rpm = 72 + thr * 26 + Math.sin(state.t * 3) * 0.25,
      tmp = 610 + thr * 330,
      nz = ab ? 35 + thr * 60 : 18 + thr * 20;
    [
      ['RPM %', rpm, 110, rpm.toFixed(0)],
      ['TEMP', tmp, 1100, tmp.toFixed(0)],
      ['NOZ %', nz, 100, nz.toFixed(0)],
    ].forEach(([n, val, max, s], i) => {
      const y = 120 + i * 114;
      q.fillStyle = '#cfe6f2';
      q.font = '700 18px Arial';
      q.fillText(n, 958, y);
      for (const e of [0, 1]) {
        const x = e ? 996 : 872,
          w = 48;
        q.strokeStyle = '#5a7686';
        q.lineWidth = 2;
        q.strokeRect(x, y + 14, w, 58);
        const f = clamp(val / max, 0, 1) * 56;
        q.fillStyle = f > 50 ? '#ffb02e' : G;
        q.fillRect(x + 1, y + 71 - f, w - 2, f);
      }
      q.fillStyle = '#fff';
      q.font = `700 24px ${MONO}`;
      q.fillText(s, 958, y + 44);
    });
    q.strokeStyle = '#7fb3c8';
    q.lineWidth = 3;
    q.beginPath();
    [
      [0, -100],
      [10, -62],
      [28, -40],
      [30, -10],
      [104, 58],
      [100, 82],
      [32, 78],
      [28, 104],
      [52, 128],
      [14, 128],
    ].forEach(([a, b], i) => (i ? q.lineTo(1170 + a, 240 + b) : q.moveTo(1170 + a, 240 + b)));
    [
      [-14, 128],
      [-52, 128],
      [-28, 104],
      [-32, 78],
      [-100, 82],
      [-104, 58],
      [-30, -10],
      [-28, -40],
      [-10, -62],
      [0, -100],
    ].forEach(([a, b]) => q.lineTo(1170 + a, 240 + b));
    q.stroke();
    for (const [a, b, col] of [
      [-62, 44, G],
      [-76, 54, G],
      [62, 44, G],
      [76, 54, G],
      [-24, 6, G],
      [24, 6, G],
      [-24, 62, G],
      [24, 62, G],
      [-48, 40, '#ffb02e'],
      [48, 40, '#ffb02e'],
      [0, 30, '#ffb02e'],
    ]) {
      q.fillStyle = col;
      q.fillRect(1170 + a - 3.5, 240 + b - 14, 7, 30);
    }
    q.font = '700 19px Arial';
    q.fillStyle = '#cfe6f2';
    q.fillText('SAFE', 1170, 404);
    q.fillText('3 TANKS   8 AAM', 1170, 434);
  }
  // Data table
  const mm = (n) => String(n | 0).padStart(2, '0'),
    eta = gap / (BASE * state.speed),
    D = [
      [
        ['SPEED', `${Math.round(BASE * state.speed * 1.94384)} KT`],
        ['MACH', ((BASE * state.speed) / 340).toFixed(2)],
        ['LOAD', `${gLoad().toFixed(1)} G`],
      ],
      [
        [`${world.surface().toUpperCase()} HT`, `${Math.round(world.heightNow() * 3.28084)} FT`],
        [
          'CLEARANCE',
          `${Math.round(Math.max(0, pose.pos.y - Math.max(0, world.groundAt(pose.pos.x, pose.pos.z))) * 3.28084)} FT`,
        ],
        ['HEADING', `${String(Math.round(hdg) % 360).padStart(3, '0')}°`],
      ],
      [
        ['NEXT', B.name.toUpperCase()],
        ['DISTANCE', `${Math.round(gap)} M`],
        ['TIME', `${eta.toFixed(1)} S`],
      ],
      [
        ['FUEL', `${((20400 - ((state.t * 1.6 * state.speed) % 9000)) / 100) | 0}00 LB`],
        ['BURNERS', ab ? 'ON' : 'OFF'],
        ['ELAPSED', `${mm(state.t / 60)}:${mm(state.t % 60)}`],
      ],
    ];
  D.forEach((c, i) =>
    c.forEach(([a, b], j) => {
      const x = 22 + i * 318,
        y = 512 + j * 62;
      q.textAlign = 'left';
      q.fillStyle = '#8fb0bf';
      q.font = '700 19px Arial';
      q.fillText(a, x, y);
      q.fillStyle = G;
      q.font = `700 25px ${MONO}`;
      q.textAlign = 'right';
      q.fillText(b, x + 290, y);
    }),
  );
  t.needsUpdate = true;

  {
    const { q, t, px, py } = panes.stby;
    q.fillStyle = '#05080c';
    q.fillRect(0, 0, px, py);
    ball(q, px / 2, py / 2, 72, 2.4);
    q.fillStyle = '#fff';
    q.font = `700 24px ${MONO}`;
    q.textAlign = 'left';
    q.textBaseline = 'middle';
    q.fillText(Math.round(BASE * state.speed * 1.94384), 6, 24);
    q.textAlign = 'right';
    q.fillText(Math.round(world.heightNow() * 3.28084), px - 6, 24);
    t.needsUpdate = true;
  }
  {
    const { q, t, px, py } = panes.eng;
    q.fillStyle = '#05080c';
    q.fillRect(0, 0, px, py);
    q.textAlign = 'center';
    q.textBaseline = 'middle';
    q.fillStyle = '#cfe6f2';
    q.font = '700 30px Arial';
    q.fillText('L     FF     R', px / 2, 36);
    for (const s of [-1, 1]) {
      const x = px / 2 + s * 62;
      q.strokeStyle = '#ffb02e';
      q.lineWidth = 9;
      q.beginPath();
      q.arc(x, 130, 44, Math.PI * 0.8, Math.PI * (0.8 + 1.4 * (0.35 + 0.6 * thr)));
      q.stroke();
      q.fillStyle = '#ffb02e';
      const f = 90 + thr * 90;
      q.fillRect(x - 20, 390 - f, 40, f);
      q.strokeStyle = '#5a7686';
      q.lineWidth = 3;
      q.strokeRect(x - 24, 206, 48, 188);
    }
    q.fillStyle = '#27b04c';
    q.fillRect(28, 426, px - 56, 38);
    q.fillStyle = '#04120a';
    q.font = '700 27px Arial';
    q.fillText(ab ? 'AFTERBURN' : 'MIL POWER', px / 2, 446);
    q.fillStyle = G;
    q.font = `700 30px ${MONO}`;
    q.fillText(`${(8 + thr * 52).toFixed(1)}K`, px / 2, 502);
    t.needsUpdate = true;
  }
}
let paneT = 0;
export function stepCockpit(rt) {
  // redrawn only while the pilot's view is showing
  stick.rotation.set(clamp(-state.pitchRate * 0.16, -0.16, 0.16), 0, clamp(state.rollRate * 0.16, -0.2, 0.2));
  throttles.rotation.x = lerp(-0.45, 0.5, clamp((state.want - 0.4) / 1.6, 0, 1));
  panes.warn.visible = state.shake > 0.55 && (state.t * 4) % 1 < 0.6;
  drawHud();
  if ((paneT -= rt) <= 0) {
    paneT = TOUCH ? 0.1 : 0.066;
    drawPanels();
  }
}

on('camera', () => {
  paneT = 0;
});
