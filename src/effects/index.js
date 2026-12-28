import { stepMist } from './spray.js';
import { stepTrails } from './trails.js';
/* Everything that streams off the jet */
export function stepEffects(dt) {
  if (dt <= 0) return;
  stepMist(dt);
  stepTrails(dt);
}
