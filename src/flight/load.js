import { notify } from '../core/events.ts';
import { clamp, damp, lerp, smoothstep } from '../core/math.js';
import { state } from '../core/state.js';
/* The load on the pilot: how hard the jet is turning and pulling, times how fast. Above about 5 g the
   strain builds, quicker the harder you pull; below that it drains away. */
export const G_LIMIT = 5;
export function stepLoad(dt) {
  if (dt <= 0) return;
  const q = Math.pow(state.speed, 0.7),
    t = 2.7 * Math.tan(Math.min(Math.abs(state.roll), 1.3)) * q,
    raw = Math.sqrt(1 + t * t) + state.pitchRate * 10 * state.speed;
  state.g = damp(state.g, clamp(raw, -3, 12), 5, dt);
  const over = state.g - G_LIMIT,
    top = state.manual ? lerp(0.3, 1.08, smoothstep(Math.max(Math.abs(state.ix), Math.abs(state.iy)), 0.1, 0.45)) : 0.3; // only your own hard flying can knock you out
  state.strain =
    over > 0
      ? Math.min(Math.max(state.strain, top), state.strain + dt * (0.16 + over * 0.34))
      : Math.max(0, state.strain - dt * (state.out ? 0.4 : 0.24));
  if (state.manual && !state.out && state.strain >= 1) {
    state.out = true;
    notify('Blacked out', 1600);
  } else if (state.out && state.strain < 0.45) state.out = false;
  if (state.manual && !state.out && state.strain > 0.42 && !state.warned) {
    state.warned = true;
    notify('Too much G. Ease off');
  } else if (state.strain < 0.1) state.warned = false;
}
