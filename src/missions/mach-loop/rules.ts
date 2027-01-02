import type { Rules, Words } from '../../core/types.ts';
import { LIMIT, markers, next } from './course.ts';

export const RULES: Rules = {
  started: () => next > 0,
  low: [LIMIT, 38],
  rock: 72,
  isTight: ({ clear }) => clear < LIMIT,
  laps: 1,
  bridges: markers.length - 1,
  set: markers.length - 1,
  minimum: 16,
  par: 210,
  isFinish: (gate) => gate === markers[markers.length - 1],
};
export const PAY: Record<string, number> = {
  low: 20,
  deck: 45,
  rock: 45,
  turn: 40,
  hard: 70,
  bridge: 200,
  tight: 200,
  sweep: 3000,
  clean: 1500,
  par: 3000,
  second: 60,
}; // rates are per 100 m
export const RANKS: [number, string][] = [
  [0, 'Cadet'],
  [8000, 'Pilot'],
  [14000, 'Wingman'],
  [20000, 'Flight lead'],
  [27000, 'Ace'],
  [36000, 'Legend'],
];
export const WORDS: Words = {
  gate: 'marker',
  gates: 'markers',
  passed: (g) => g.name,
  missed: (g) => `Missed ${g.label}`,
  tight: (g) => `${g.name}, under 250 ft`,
  sweep: 'The full loop',
  rows: {
    gates: (n, of) => `Markers, ${n} of ${of}`,
    tight: 'Markers under 250 ft',
    sweeps: (n) => (n ? 'The full loop' : 'The full loop, not flown'),
  },
  hint: 'Missed. Fly through the amber square',
  restart: 'From the river',
  title: `${markers.length - 1} markers, target 3:30`,
  credit:
    'Contains OS data © Crown copyright and database right 2026. Houses, hedges, trees and roads from Welsh Government LiDAR. Contains modified Copernicus Sentinel data 2023. Contains, or is based on, information supplied by the Forestry Commission. © Crown copyright and database right 2022 Ordnance Survey [100021242]. Contains public sector information licensed under the Open Government Licence v3.0.',
};
