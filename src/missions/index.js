import { load } from '../core/storage.ts';
/* The runs on offer. Each is loaded only when it's chosen, so one place never costs another anything. */
export const RUNS = { canyon: () => import('./canyon/index.js').then((m) => m.canyon) };
export function chosenRun() {
  const want = new URLSearchParams(location.search).get('run') || load('run');
  return Object.hasOwn(RUNS, want) ? want : 'canyon';
}
