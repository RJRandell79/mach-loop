import { mission } from '../core/mission.ts';
export const rankOf = (n) => mission.ranks.reduce((a, r, i) => (n >= r[0] ? i : a), 0);
export const rankName = (i) => (mission.ranks[i] ? mission.ranks[i][1] : '');
