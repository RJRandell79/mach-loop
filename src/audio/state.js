import { load } from '../core/storage.ts';
/* What is playing. "live" is true once the browser has let sound start. */
export const sound = { on: load('sound') !== 'off', fx: null, live: false };
export const radio = {
  queue: [],
  line: null,
  t: 0,
  gap: 0,
  talking: false,
  home: false,
  clip: null,
  said: 0,
  last: -1,
};
