import { clamp, damp, smoothstep } from '../../core/math.js';
/* How hard the engines are working. Everything that burns goes by this one number: the flames, the glow in the nozzles and the
   puffs behind. The sound and the cockpit gauge still have rules of their own. */

/** 0 is easy, with the flames out. 1 is everything they have. */
export const engines = { lit: 0 };

const PUSH = 3, // how much more a shortfall in speed counts than speed itself
  TURN = 0.06, // what each G adds in guided flight
  EASY = 0.95,
  FULL = 1.6;

/**
 * Where the power is heading. What counts most is how far the jet is below the speed asked for, which grows in climbs and hard
 * turns. Guided flight never slows down in those, so there the G stands in for it.
 */
export function wanted({ speed, want, g }, guided = false) {
  const push = clamp(want - speed, -0.6, 1),
    turning = guided ? Math.max(0, g - 1) * TURN : 0;
  return smoothstep(speed + push * PUSH + turning, EASY, FULL);
}
/** They light faster than they die. With no time passing, as when paused, nothing moves. */
export function stepPower(dt, state, guided) {
  const to = wanted(state, guided);
  engines.lit = damp(engines.lit, to, to > engines.lit ? 5 : 3, dt);
}
/** Straight there, for a jump to somewhere new. */
export function setPower(state, guided) {
  engines.lit = wanted(state, guided);
}
