import type { ViaductPlan } from '../../terrain/bridges.ts';
import type { ArchesPlan } from '../../terrain/stone-bridge.ts';

/*
 * The two road bridges over the Dyfi at Machynlleth. Distances are in metres and heights are above sea level. docs/sprint-8.md says
 * where each figure comes from and which are guesses.
 */

/**
 * The A487 viaduct, opened in 2024. The figures are from the scheme's published design. The laser survey was flown before it was built, so
 * nothing here could be measured.
 */
export const viaduct: ViaductPlan = {
  // from the north bank to the edge of the flood plain
  spans: [74, 50, ...Array<number>(16).fill(34), 27, 27],
  heights: [
    [-90, 17.6],
    [0, 17.3],
    [722, 12.5],
    [942, 7.5],
  ],
  // The river is crossed by the first two, on four deeper girders. The rest have two
  river: 124,
  abutments: [7.5, 8.5],
};

/** Pont ar Ddyfi, five stone arches of 1805. The line and the heights are from the laser survey, a point every metre. */
export const oldBridge: ArchesPlan = {
  line: [
    [-586.1, 6052],
    [-585.4, 6062],
    [-584.7, 6073],
    [-583.9, 6084],
    [-582.9, 6097],
    [-582, 6109],
    [-581.4, 6116],
  ],
  heights: [
    [0, 10.2],
    [6, 10.5],
    [20, 10.9],
    [36, 10.9],
    [56, 10.2],
    [64, 9.75],
    [74, 9.1],
  ],
  arches: 5,
  width: 5.5,
};
