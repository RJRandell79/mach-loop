import { Vector3 } from '../../core/math.js';
import { state } from '../../core/state.js';
import { pathAt } from './path.js';
import { bridgeGap, BRIDGES, centreAt, LOOP, MOUTH, seaOn, slopeAt } from './route.js';
import { MX0 } from './shore.js';
/* The canyon on the cockpit's moving map: the coast, the river between its walls, the planned line and the bridges */
const _line = new Vector3();
export function drawMap(q, P, sc, W, B) {
  const lane = (w, col) => {
    q.strokeStyle = col;
    q.lineWidth = w * sc;
    q.lineJoin = 'round';
    q.lineCap = 'butt';
    q.beginPath();
    let on = 0;
    for (let z = -420; z <= 1720; z += 40) {
      const Z = state.z + z;
      if (seaOn && Z < MOUTH - 120) continue;
      const p = P(centreAt(Z), Z);
      on++ ? q.lineTo(...p) : q.moveTo(...p);
    }
    q.stroke();
  };
  if (seaOn && state.z < MOUTH + 700) {
    q.fillStyle = '#17394a';
    q.beginPath();
    [
      [-3500, -150],
      [-120, -150],
      [-60, -40],
      [60, -40],
      [120, -150],
      [3500, -150],
      [3500, -6000],
      [-3500, -6000],
    ].forEach(([x, z], i) => {
      const p = P(MX0 + x, MOUTH + z);
      i ? q.lineTo(...p) : q.moveTo(...p);
    });
    q.fill();
  }
  lane(330, '#33503f');
  lane(225, '#4a6f58');
  lane(150, '#6f9c7d');
  lane(58, '#a9dcc6');
  q.setLineDash([9, 8]);
  q.strokeStyle = seaOn && state.z < MOUTH ? '#9fd8ea' : '#07130c';
  q.lineWidth = 2.5;
  q.beginPath();
  for (let z = 0; z <= 1700; z += 40) {
    pathAt(state.z + z, _line);
    const p = P(_line.x, _line.z);
    z ? q.lineTo(...p) : q.moveTo(...p);
  }
  q.stroke();
  q.setLineDash([]);
  q.font = '700 21px Arial';
  q.textAlign = 'left';
  for (const b of BRIDGES)
    for (const o of [0, -LOOP]) {
      const Z = state.z + bridgeGap(b) + o;
      if (Z - state.z > 1330 || Z - state.z < -420 || (seaOn && Z < MOUTH)) continue;
      const n = Math.hypot(1, slopeAt(Z)),
        a = P(centreAt(Z) - 88 / n, Z + (88 * slopeAt(Z)) / n),
        d = P(centreAt(Z) + 88 / n, Z - (88 * slopeAt(Z)) / n),
        hot = b === B;
      q.strokeStyle = hot ? '#ffd23c' : '#eafff2';
      q.lineWidth = hot ? 8 : 5;
      q.beginPath();
      q.moveTo(...a);
      q.lineTo(...d);
      q.stroke();
      q.fillStyle = hot ? '#ffd23c' : '#eafff2';
      const e = a[0] > d[0] ? a : d,
        f = e === a ? d : a,
        fits = e[0] < W / 2 - 175;
      q.textAlign = fits ? 'left' : 'right';
      q.fillText(b.name.toUpperCase(), fits ? e[0] + 10 : f[0] - 10, fits ? e[1] : f[1]);
    }
}
