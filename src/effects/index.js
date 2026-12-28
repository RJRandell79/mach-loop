import { state } from '../core/state.js';
import { stepBlast } from './blast.js';
import { stepMist } from './spray.js';
import { stepTrails } from './trails.js';
/* Everything that streams off the jet */
export function stepEffects(dt) {
  if (dt <= 0) return;
  stepBlast(dt);
  if (state.crashed) return;
  stepMist(dt);
  stepTrails(dt);
}
