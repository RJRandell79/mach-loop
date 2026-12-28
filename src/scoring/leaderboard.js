import { call, tidy } from '../career/callsign.js';
import { emit, on } from '../core/events.ts';
import { mission } from '../core/mission.ts';
import { canSave, loadJson, save } from '../core/storage.ts';
/* ───────────────────────── Leaderboard ─────────────────────────────────
   The ten best runs flown on this device, and each callsign's own best, kept separately for each run. In
   browser storage where that works, and in memory for the visit where it doesn't.                        */
const BOARD_MAX = 10;
export let best = { score: 0, time: 0 },
  board = [],
  bests = {},
  latest = null,
  keeps = false;
const key = (name) => `${mission.id}/${name}`;
const rankRuns = () => {
    board.sort((a, b) => b.s - a.s || a.t - b.t);
    board.length = Math.min(board.length, BOARD_MAX);
  },
  ownBest = () => {
    best = { score: bests[call] || 0, time: 0 };
  };

export function openBoard() {
  // once the run is chosen
  keeps = canSave();
  board = [];
  bests = {};
  latest = null;
  const b = loadJson(key('board')),
    m = loadJson(key('bests')),
    one = loadJson(key('best'));
  if (Array.isArray(b))
    board = b
      .filter((r) => r && r.s > 0 && isFinite(r.s))
      .map((r) => ({ c: tidy(String(r.c || '')) || 'PILOT', s: Math.round(r.s), t: Math.round(r.t) || 0 }));
  if (m && typeof m === 'object') for (const k in m) if (m[k] > 0) bests[tidy(k)] = Math.round(m[k]);
  if (!b && one && one.score > 0) {
    board = [{ c: call || 'PILOT', s: one.score, t: one.time || 0 }];
    if (call) bests[call] = one.score;
  } // a score from before there was a board
  rankRuns();
  ownBest();
}
function saveBoard() {
  if (keeps) keeps = save(key('board'), JSON.stringify(board)) && save(key('bests'), JSON.stringify(bests));
}
export function clearBoard() {
  emit('board:clear', [...new Set([call, ...Object.keys(bests), ...board.map((r) => r.c)])]);
  board = [];
  bests = {};
  latest = null;
  ownBest();
  saveBoard();
}
export function enterRun(score, time) {
  // returns the place on the board, or 0
  if (!(score > 0)) return 0;
  const run = { c: call || 'PILOT', s: score, t: Math.round(time) };
  if (call && score > (bests[call] || 0)) bests[call] = score;
  ownBest();
  board.push(run);
  rankRuns();
  latest = board.includes(run) ? run : null;
  saveBoard();
  if (keeps && navigator.storage && navigator.storage.persist && !/firefox/i.test(navigator.userAgent))
    navigator.storage.persist().catch(() => {});
  return latest ? board.indexOf(run) + 1 : 0;
}
on('callsign', ownBest);
