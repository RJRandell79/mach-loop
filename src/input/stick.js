import { cam } from '../cameras/state.js';
import { TOUCH } from '../core/device.js';
import { byId } from '../core/dom.js';
import { on } from '../core/events.ts';
import { clamp } from '../core/math.js';
import { camera } from '../core/stage.js';
import { state } from '../core/state.js';
import { keyIn, stickIn } from './state.js';
export const STEER = { arrowleft: 'l', a: 'l', arrowright: 'r', d: 'r', arrowup: 'u', w: 'u', arrowdown: 'd', s: 'd' };
{
  const el = byId('view');
  let x = 0,
    y = 0; // drag to steer by hand; on autopilot or paused, drag to look around
  el.onpointerdown = (e) => {
    if (state.mode === 'flyby') return;
    if (state.manual && state.playing) {
      if (stickIn.on) return;
      stickIn.on = true;
      stickIn.id = e.pointerId;
      stickIn.x0 = e.clientX;
      stickIn.y0 = e.clientY;
      stickIn.x = stickIn.y = 0;
      el.setPointerCapture(e.pointerId);
      showStick();
      return;
    }
    cam.drag = true;
    x = e.clientX;
    y = e.clientY;
    el.setPointerCapture(e.pointerId);
  };
  el.onpointermove = (e) => {
    if (stickIn.on && e.pointerId === stickIn.id) {
      steerTo(e.clientX, e.clientY);
      return;
    }
    if (!cam.drag) return;
    if (state.mode === 'cockpit') {
      const k = camera.fov / 57.3 / innerHeight;
      cam.yaw = clamp(cam.yaw + (e.clientX - x) * k, -1.35, 1.35);
      cam.tilt = clamp(cam.tilt + (e.clientY - y) * k, -0.75, 0.7);
      x = e.clientX;
      y = e.clientY;
      return;
    }
    cam.yaw -= (e.clientX - x) * 0.007;
    cam.tilt = clamp(cam.tilt + (e.clientY - y) * 0.005, -0.35, 1.1);
    x = e.clientX;
    y = e.clientY;
  };
  el.onpointerup = el.onpointercancel = (e) => {
    if (stickIn.on && e.pointerId === stickIn.id) {
      stickIn.on = false;
      stickIn.x = stickIn.y = 0;
      showStick();
      return;
    }
    cam.drag = false;
    cam.yaw = Math.atan2(Math.sin(cam.yaw), Math.cos(cam.yaw));
  };
}
function showStick() {
  const e = byId('stick');
  e.classList.toggle('on', stickIn.on);
  if (stickIn.on) {
    e.style.transform = `translate(${stickIn.x0}px,${stickIn.y0}px)`;
    e.firstElementChild.style.transform = `translate(${stickIn.x * 46}px,${-stickIn.y * 46}px)`;
  }
}
addEventListener('keyup', (e) => {
  const m = STEER[e.key.toLowerCase()];
  if (m) keyIn[m] = 0;
});
addEventListener('blur', () => {
  keyIn.l = keyIn.r = keyIn.u = keyIn.d = 0;
});
function steerTo(x, y) {
  const R = TOUCH ? 74 : 110;
  let dx = x - stickIn.x0,
    dy = stickIn.y0 - y;
  const l = Math.hypot(dx, dy);
  if (l > R) {
    stickIn.x0 += dx * (1 - R / l);
    stickIn.y0 -= dy * (1 - R / l);
    dx *= R / l;
    dy *= R / l;
  }
  stickIn.x = dx / R;
  stickIn.y = dy / R;
  showStick();
}
on('control', () => {
  stickIn.on = false;
  showStick();
});
