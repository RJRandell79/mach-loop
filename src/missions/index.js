import { load } from '../core/storage.ts';
import { changeRun } from './session.js';
/* The runs on offer. Each is loaded only when it's chosen, so one place never costs another anything. */
export const RUNS = {
  'mach-loop': () => import('./mach-loop/index.ts').then((m) => m.machLoop),
  canyon: () => import('./canyon/index.js').then((m) => m.canyon),
};
export function chosenRun() {
  const want = new URLSearchParams(location.search).get('run') || load('run');
  return Object.hasOwn(RUNS, want) ? want : 'mach-loop';
}
const built = new Set();
const breathe = () => new Promise((r) => setTimeout(r, 0));
export async function openRun(id) {
  const next = await RUNS[id]();
  if (!built.has(id)) {
    await next.world.build(breathe);
    built.add(id);
  }
  changeRun(next);
}
