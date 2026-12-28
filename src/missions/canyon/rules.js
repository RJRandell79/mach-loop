import { BRIDGES, MOUTH } from './route.js';
/* ───────────────────────── The scored run ──────────────────────────────
   A fixed course: from the mouth of the canyon to the 27th bridge. The run in over the sea is free. A steady
   1.0× takes a couple of seconds longer than the target, so time lost in the bends has to be won back.   */
export const RULES = {
  start: MOUTH,
  laps: 5,
  bridges: 27,
  set: BRIDGES.length,
  minimum: 14,
  par: 135,
  isFinish: (B, lap) => lap >= 5 && B.z >= 1420,
};
export const PAY = {
  low: 15,
  deck: 35,
  rock: 60,
  turn: 50,
  hard: 90,
  bridge: 250,
  tight: 150,
  sweep: 1000,
  clean: 1000,
  par: 2500,
  second: 50,
}; // rates are per 100 m
export const RANKS = [
  [0, 'Cadet'],
  [20000, 'Pilot'],
  [32000, 'Wingman'],
  [45000, 'Flight lead'],
  [60000, 'Ace'],
  [75000, 'Legend'],
];
