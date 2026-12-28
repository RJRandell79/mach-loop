import { Vector3 } from '../core/math.js';
/* Where the aircraft really is while you have control, and the gate it is heading for */
export const handPos = new Vector3(),
  gate = { B: null, over: false, last: null, under: false, y0: 0 };
