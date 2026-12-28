import * as THREE from 'three';
import { TOUCH } from '../../core/device.js';
import { clamp, matrix, rng } from '../../core/math.js';
import { groundAt, noise, sunlit } from './geology.js';
import { chunks, lods } from './rock.js';
import { BRIDGES, centreAt, CHUNK, past, slopeAt } from './route.js';
import { boulderGeo, boulderMat, leafMat, pineGeo, poplarGeo, scrubGeo } from '../../terrain/foliage.js';
const nearBridge = (z, m) => BRIDGES.some((b) => Math.abs(past(z, b)) < m);
export function buildScatter(ci) {
  const r = rng(100 + ci),
    z0 = ci * CHUNK,
    pines = [],
    poplars = [],
    scrub = [],
    rocks = [],
    few = TOUCH ? 0.62 : 1;
  const spot = (d0, d1, p = 1.3) => {
    const z = z0 + r() * CHUNK,
      d = (d0 + Math.pow(r(), p) * (d1 - d0)) * (r() < 0.5 ? -1 : 1),
      x = centreAt(z) + d * Math.sqrt(1 + slopeAt(z) ** 2);
    return [x, groundAt(x, z), z, d];
  };
  const slope = (x, z) =>
    Math.hypot(groundAt(x + 1.8, z) - groundAt(x - 1.8, z), groundAt(x, z + 3) - groundAt(x, z - 3)) / 3.8;
  const fill = (list, n, tries, d0, d1, ok, size) => {
    const end = list.length + n * few;
    for (let k = 0; k < tries && list.length < end; k++) {
      const [x, y, z, d] = spot(d0, d1);
      if (ok(x, y, z, d)) list.push([x, y, z, size()]);
    }
  };
  // Cottonwoods and willow by the water, pines on the flood plain and rim, scrub on every ledge that will hold it
  fill(
    poplars,
    46,
    900,
    29,
    58,
    (x, y, z) => y > 2.8 && y < 13 && slope(x, z) < 0.6 && noise(x + 300, z, 95) > 0.52 && !nearBridge(z, 14),
    () => 0.55 + r() * 0.75,
  );
  fill(
    pines,
    60,
    900,
    34,
    80,
    (x, y, z) => y > 5 && slope(x, z) < 0.95 && noise(x, z, 130) > 0.46 && !nearBridge(z, 14),
    () => 0.5 + r() * 0.75,
  );
  fill(
    pines,
    95,
    700,
    84,
    330,
    (x, y, z) => y > 40 && slope(x, z) < 0.75 && noise(x, z, 90) > 0.42,
    () => 0.5 + r() * 0.8,
  );
  fill(
    scrub,
    210,
    2200,
    27,
    78,
    (x, y, z) => y > 2.3 && slope(x, z) < 1.15 && noise(x + 80, z, 170) > 0.36,
    () => 0.5 + Math.pow(r(), 2) * 1.3,
  );
  fill(
    scrub,
    190,
    2400,
    60,
    210,
    (x, y, z) => y > 16 && slope(x, z) < 1.0,
    () => 0.6 + Math.pow(r(), 2) * 1.5,
  );
  fill(
    rocks,
    26,
    500,
    17,
    31,
    (x, y, z, d) => y > -3 && y < 2.2 && !nearBridge(z, 9) && Math.abs(d) > 18.5,
    () => 0.45 + Math.pow(r(), 3) * 2.6,
  );
  fill(
    rocks,
    120,
    1200,
    36,
    84,
    (x, y, z) => y > 4 && slope(x, z) < 1.3 && !nearBridge(z, 9),
    () => 0.35 + Math.pow(r(), 4) * 4.6,
  );
  const inst = (geo, mat, list, place, small, shadow = true) => {
    if (!list.length) return;
    const g = new THREE.BufferGeometry();
    for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    const li = new Float32Array(list.length * 2),
      m = new THREE.InstancedMesh(g, mat, list.length);
    list.forEach((t, i) => {
      li[i * 2] = sunlit(t[0], t[1] + 3 * Math.min(1, t[3]), t[2]);
      li[i * 2 + 1] = mat === boulderMat ? 0.46 + 0.4 * clamp(t[1] / 110, 0, 1) : 0.55 + 0.4 * clamp(t[1] / 110, 0, 1);
      place(m, t, i);
    });
    g.setAttribute('aLight', new THREE.InstancedBufferAttribute(li, 2));
    m.castShadow = shadow;
    m.receiveShadow = true;
    m.computeBoundingSphere();
    chunks[ci].add(m);
    if (small) lods[ci].small.push(m);
  };
  const tint = (h, s, l) => new THREE.Color().setHSL(h, s, l);
  inst(pineGeo, leafMat, pines, (m, t, i) => {
    m.setMatrixAt(
      i,
      matrix(
        t[0],
        t[1] - 0.2,
        t[2],
        (r() - 0.5) * 0.08,
        r() * 6.3,
        (r() - 0.5) * 0.08,
        t[3] * (0.85 + r() * 0.3),
        t[3] * (0.9 + r() * 0.45),
        t[3],
      ),
    );
    m.setColorAt(i, tint(0.2 + r() * 0.08, 0.18 + r() * 0.16, 0.5 + r() * 0.2));
  });
  inst(poplarGeo, leafMat, poplars, (m, t, i) => {
    m.setMatrixAt(
      i,
      matrix(
        t[0],
        t[1] - 0.2,
        t[2],
        (r() - 0.5) * 0.12,
        r() * 6.3,
        (r() - 0.5) * 0.12,
        t[3] * (0.95 + r() * 0.4),
        t[3] * (0.8 + r() * 0.4),
        t[3],
      ),
    );
    m.setColorAt(i, tint(0.155 + r() * 0.075, 0.34 + r() * 0.22, 0.6 + r() * 0.16));
  });
  inst(
    scrubGeo,
    leafMat,
    scrub,
    (m, t, i) => {
      m.setMatrixAt(
        i,
        matrix(t[0], t[1] - 0.08, t[2], 0, r() * 6.3, 0, t[3] * (0.8 + r() * 0.6), t[3] * (0.6 + r() * 0.5), t[3]),
      );
      m.setColorAt(i, tint(0.12 + r() * 0.12, 0.14 + r() * 0.2, 0.4 + r() * 0.24));
    },
    true,
    !TOUCH,
  );
  inst(
    boulderGeo,
    boulderMat,
    rocks,
    (m, t, i) => {
      m.setMatrixAt(
        i,
        matrix(
          t[0],
          t[1] + t[3] * 0.12,
          t[2],
          r() * 3,
          r() * 6,
          r() * 3,
          t[3] * (0.8 + r() * 0.6),
          t[3] * (0.6 + r() * 0.5),
          t[3],
        ),
      );
      m.setColorAt(
        i,
        new THREE.Color(0.37, 0.215, 0.135)
          .lerp(new THREE.Color(0.31, 0.245, 0.18), r())
          .multiplyScalar(0.7 + r() * 0.55),
      );
    },
    true,
  );
}
