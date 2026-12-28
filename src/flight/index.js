import * as free from './free.ts';
import * as guided from './guided.js';
import { mission } from '../core/mission.ts';
/* Each run says how it is flown. Both ways take the same stick and leave the same state behind. */
export const controls = () => (mission.flight === 'free' ? free : guided);
