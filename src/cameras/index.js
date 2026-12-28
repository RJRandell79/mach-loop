import * as THREE from 'three';
import { cam, shot } from './state.js';
import { behind } from './trail.js';
import { CALM } from '../core/device.js';
import { emit, on } from '../core/events.ts';
import { clamp, damp, lerp, rightOf, smoothstep, wobble, wrapA } from '../core/math.js';
import { world } from '../core/mission.ts';
import { _a, _b, _f, _g, _q, _s, UP, Zax } from '../core/scratch.js';
import { camera } from '../core/stage.js';
import { BASE, pose, state } from '../core/state.js';
import { blur } from '../core/view.js';
import { gate } from '../flight/pilot.js';
/* ───────────────────────── Cameras ─────────────────────────────────── */
export function setCam(m, byDemo) {
  emit('camera', m, byDemo);
  state.mode = m;
  cam.cut = true;
  shot.kind = '';
  cam.yaw = cam.tilt = 0;
}
on('cut', () => {
  cam.cut = true;
  shot.kind = '';
});
on('shift', (dz) => {
  for (const v of [cam.pos, cam.look, shot.pos, shot.look]) v.z += dz;
});
function pickShot() {
  if (!world.guide) return pickOpenShot();
  const { at, slope, path: pathAt, dir: dirAt } = world.guide,
    { groundAt } = world,
    v = BASE * state.speed,
    ahead = world.gates.map((B) => ({ B, g: world.gap(B) })).sort((a, b) => a.g - b.g)[0];
  shot.n++;
  shot.t = 0;
  shot.side = shot.n % 2 ? 1 : -1;
  const place = (z, d, y) => {
    shot.pos.set(at(z) + d * Math.sqrt(1 + slope(z) ** 2), 0, z);
    shot.pos.y = Math.max(y, groundAt(shot.pos.x, z) + 3, 3);
  };
  if (ahead.g > v * 0.5 && ahead.g < v * 1.7) {
    // Wait just past the bridge, looking straight back through the opening the jet will use
    shot.kind = 'bridge';
    const z = state.z + ahead.g;
    pathAt(z, _a);
    const y = _a.y * 0.62;
    pathAt(z + 100, _a);
    dirAt(z + 100, _f);
    _s.crossVectors(UP, _f).normalize();
    shot.pos.copy(_a).addScaledVector(_s, shot.side * 4);
    shot.pos.y = Math.max(y, groundAt(shot.pos.x, shot.pos.z) + 3, 4);
    shot.end = z + 100 + v * 0.7;
  } else {
    shot.kind = shot.kind === 'wing' ? 'bank' : shot.kind === 'bank' ? 'nose' : 'wing';
    if (shot.kind === 'bank') {
      const z = state.z + v * 1.15;
      pathAt(z, _a);
      place(z, shot.side * 24, Math.min(_a.y * 0.5, 26) + 3);
      shot.end = z + v * 1.1;
    } else shot.dur = 4.2;
  }
  shot.look.copy(pose.pos);
  cam.cut = true;
}
// Out in the open: wait on a hillside or by the valley floor ahead, somewhere the jet can be seen from
function pickOpenShot() {
  const v = BASE * state.speed,
    h = Math.atan2(pose.fwd.x, pose.fwd.z);
  shot.n++;
  shot.t = 0;
  shot.dur = 4.2;
  shot.side = shot.n % 2 ? 1 : -1;
  shot.kind = shot.kind === 'wing' ? 'bank' : shot.kind === 'bank' ? 'nose' : 'wing';
  if (shot.kind === 'bank') {
    const s = world.route.nearest(pose.pos.x, pose.pos.z);
    world.route.at(world.route.wrap(s + v * 1.5), _a);
    world.route.at(world.route.wrap(s + v * 1.5 + 50), _b);
    _b.sub(_a).setY(0).normalize();
    shot.pos.set(_a.x + _b.z * shot.side * 34, 0, _a.z - _b.x * shot.side * 34);
    shot.pos.y = Math.max(world.groundAt(shot.pos.x, shot.pos.z) + 4, _a.y - 38);
    // nothing in the way, and roughly where the jet is going
    let clear = Math.abs(wrapA(Math.atan2(shot.pos.x - pose.pos.x, shot.pos.z - pose.pos.z) - h)) < 0.6;
    for (let t = 0.1; t < 1 && clear; t += 0.1) {
      _g.copy(shot.pos).lerp(pose.pos, t);
      clear = _g.y > world.groundAt(_g.x, _g.z) + 3;
    }
    if (!clear) shot.kind = 'nose';
  }
  shot.look.copy(pose.pos);
  cam.cut = true;
}
const gone = (v) => {
  _g.copy(pose.pos).sub(shot.pos);
  return (_g.dot(pose.fwd) > 0 && _g.length() > v * 1.1) || _g.length() > v * 6;
};
export function stepCamera(dt, rt) {
  const { path: pathAt, dir: dirAt, across, slope } = world.guide || {},
    open = !world.guide,
    { groundAt, past, gates, gap } = world;
  if (state.crashed) return watchWreck(dt, rt);
  wreck = false;
  const portrait = camera.aspect < 1,
    wide = portrait ? lerp(1.35, 1, clamp((camera.aspect - 0.45) / 0.55, 0, 1)) : 1,
    sp = clamp((state.speed - 0.4) / 1.6, 0, 1);
  const amp = CALM ? 0 : state.shake;
  let shakeP = 0,
    shakeR = 0,
    fov = 60,
    near = 1;
  if (state.mode === 'chase') {
    // The camera rides the same curve a little behind the jet, so turns swing the jet across frame
    cam.back = damp(cam.back, (19 + 7 * sp + (state.speed - state.want) * -9) * wide, 2.4, dt);
    const own = open || state.manual || state.off;
    if (own) {
      behind(cam.back + 5, pose.pos, _b);
      behind(cam.back, pose.pos, _a);
      behind(cam.back - 5, pose.pos, _f);
      _f.sub(_b).normalize();
    } else {
      const zc = state.z - cam.back * pose.fwd.z;
      pathAt(zc, _a);
      dirAt(zc, _f);
    }
    if (!cam.drag && state.playing) {
      cam.yaw = damp(cam.yaw, 0, 2.2, rt);
      cam.tilt = damp(cam.tilt, 0, 2.2, rt);
    }
    _g.copy(_a).sub(pose.pos);
    _g.y += (5.4 - 2.3 * (state.spray || 0)) * wide;
    _s.crossVectors(UP, _f).normalize();
    _g.addScaledVector(_s, -Math.sin(state.roll) * 2.4);
    if (cam.yaw || cam.tilt) {
      _g.applyAxisAngle(UP, cam.yaw);
      _s.crossVectors(UP, _g).normalize();
      _g.applyAxisAngle(_s, -cam.tilt);
    }
    _g.add(pose.pos);
    if (cam.cut) cam.pos.copy(_g);
    else {
      const k = 9;
      cam.pos.z = _g.z;
      cam.pos.x = damp(cam.pos.x - state.camRefX, _g.x - pose.pos.x, k, dt || rt) + pose.pos.x;
      cam.pos.y = damp(cam.pos.y - state.camRefY, _g.y - pose.pos.y, k, dt || rt) + pose.pos.y;
    }
    state.camRefX = pose.pos.x;
    state.camRefY = pose.pos.y;
    if (own) {
      _b.copy(pose.pos).addScaledVector(pose.fwd, 60);
      _b.addScaledVector(rightOf(Math.atan2(pose.fwd.x, pose.fwd.z), _s), state.turn * 1500);
    } else pathAt(state.z + 60 * pose.fwd.z, _b);
    const w = (portrait ? 0.22 : 0.34) * (1 - clamp(Math.abs(cam.yaw) + Math.abs(cam.tilt) * 0.8, 0, 1));
    cam.look.copy(pose.pos).lerp(_b, w);
    cam.look.y -= portrait ? 0.6 : 1.4;
    cam.roll = damp(cam.roll, state.roll * 0.34, 3, dt);
    fov = (portrait ? 72 : 58) + 15 * sp;
    shakeP = 0.34 * amp;
    shakeR = 0.01 * amp;
  } else if (state.mode === 'cockpit') {
    cam.pos.set(0, 1.43, 4.22).applyQuaternion(pose.quat).add(pose.pos);
    fov = (portrait ? 88 : 76) + 5 * sp;
    near = 0.06;
    if (!cam.drag && state.playing) {
      cam.yaw = damp(cam.yaw, 0, 2.6, rt);
      cam.tilt = damp(cam.tilt, 0, 2.6, rt);
    }
    shakeP = 0.022 * amp;
    shakeR = 0.007 * amp;
  } else {
    shot.t += dt;
    const v = BASE * state.speed;
    if (
      !shot.kind ||
      (shot.kind === 'wing' || shot.kind === 'nose'
        ? shot.t > shot.dur
        : open
          ? gone(v)
          : state.z > shot.end || state.z < shot.end - v * 8) ||
      (!open && shot.kind !== 'bridge' && shot.t > 1.8 && gates.some((B) => gap(B) < v * 1.5 && gap(B) > v * 0.6))
    )
      pickShot();
    if (shot.kind === 'wing' || shot.kind === 'nose') {
      const u = shot.t / shot.dur,
        a =
          shot.kind === 'wing'
            ? (portrait ? lerp(0.35, 1, u) : lerp(0.95, 2.0, u)) * shot.side
            : lerp(2.75, 3.4, u) * shot.side,
        r = shot.kind === 'wing' && portrait ? 30 : 20 * wide;
      if (open) _f.copy(pose.fwd);
      else dirAt(state.z, _f);
      const h = Math.atan2(_f.x, _f.z) + Math.PI + a;
      cam.pos.set(
        pose.pos.x + Math.sin(h) * r,
        pose.pos.y + (shot.kind === 'wing' ? lerp(1, 4, u) : lerp(4.5, 1.5, u)),
        pose.pos.z + Math.cos(h) * r,
      );
      cam.look.copy(pose.pos);
      fov = portrait ? 62 : 46;
      shakeP = 0.12 * amp;
    } else {
      cam.pos.copy(shot.pos);
      shot.look.lerp(pose.pos, cam.cut ? 1 : 1 - Math.exp(-16 * dt));
      cam.look.copy(shot.look);
      const d = cam.pos.distanceTo(pose.pos);
      const br = shot.kind === 'bridge';
      fov = clamp(2 * Math.atan((br ? 24 : portrait ? 15 : 11) / d) * 57.3, br ? 52 : 12, portrait ? 68 : 58);
      shakeP = CALM ? 0 : 0.5 * clamp(1 - d / 70, 0, 1);
    }
    cam.roll = 0;
  }
  // Follow the jet under a gate rather than through its deck
  if (!open && state.mode === 'chase' && (state.manual || state.off))
    for (const B of gates) {
      const g = Math.abs(past(cam.pos.z, B));
      const far = 40 + BASE * state.speed * 0.14;
      const gone = past(pose.pos.z, B) > 0;
      if (g < far && (gone && gate.last === B ? gate.under : pose.pos.y < B.deck)) {
        const top = B.room.top(clamp(across(cam.pos), B.room.lo, B.room.hi)) + 0.6;
        const k = 1 - smoothstep(g, 14, far),
          X = across(cam.pos);
        cam.pos.y -= Math.max(0, cam.pos.y - top) * k;
        cam.pos.x += (clamp(X, B.room.lo - 1, B.room.hi + 1) - X) * k * Math.sqrt(1 + slope(cam.pos.z) ** 2);
      }
    }
  const floor = Math.max(1.5, groundAt(cam.pos.x, cam.pos.z) + 2.2);
  if (state.mode !== 'cockpit' && cam.pos.y < floor) cam.pos.y = floor;
  camera.position.copy(cam.pos);
  if (state.mode === 'cockpit')
    camera.quaternion
      .copy(pose.quat)
      .multiply(_q.setFromAxisAngle(UP, Math.PI))
      .multiply(_q.setFromAxisAngle(UP, cam.yaw))
      .multiply(_q.setFromAxisAngle(_s.set(1, 0, 0), cam.tilt - (camera.aspect < 1 ? 0.2 : 0.19)));
  else {
    camera.up.copy(UP);
    camera.lookAt(cam.look);
    if (cam.roll) camera.quaternion.multiply(_q.setFromAxisAngle(Zax, -cam.roll));
  }
  if (shakeP || shakeR) {
    const t = state.t * 17;
    _a.set(wobble(t, 1), wobble(t, 7), 0).multiplyScalar(shakeP).applyQuaternion(camera.quaternion);
    camera.position.add(_a);
    camera.quaternion.multiply(
      _q.setFromEuler(new THREE.Euler(wobble(t, 3) * shakeR, wobble(t, 5) * shakeR, wobble(t, 9) * shakeR * 1.6)),
    );
  }
  cam.fov = cam.cut || state.mode === 'flyby' ? fov : damp(cam.fov, fov, 4, rt);
  if (cam.cut) blur.reset = true;
  cam.cut = false;
  camera.fov = cam.fov;
  camera.near = near;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
// Stand off from where the jet hit, and pull back slowly
let wreck = false;
function watchWreck(dt, rt) {
  if (cam.cut || !wreck)
    cam.pos
      .copy(pose.pos)
      .addScaledVector(pose.fwd, -58)
      .setY(pose.pos.y + 20);
  wreck = true;
  cam.cut = false;
  _g.copy(cam.pos).sub(pose.pos).setY(0).normalize();
  if (_g.lengthSq() < 0.5) _g.set(0, 0, 1);
  _g.multiplyScalar(120).add(pose.pos);
  _g.y = Math.max(pose.pos.y + 38, world.groundAt(_g.x, _g.z) + 8);
  cam.pos.lerp(_g, 1 - Math.exp(-1.4 * rt));
  cam.pos.y = Math.max(cam.pos.y, world.groundAt(cam.pos.x, cam.pos.z) + 3);
  camera.position.copy(cam.pos);
  camera.up.copy(UP);
  camera.lookAt(_f.copy(pose.pos).setY(pose.pos.y + 4));
  camera.near = 1;
  camera.fov = cam.fov = damp(cam.fov, 58, 3, rt);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
