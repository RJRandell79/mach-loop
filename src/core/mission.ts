import type { Mission, World } from './types';

/** The run being flown and the place it is flown in. Set once, before anything moves. */
export let mission: Mission;
export let world: World;

export function setMission(next: Mission): void {
  mission = next;
  world = next.world;
}
