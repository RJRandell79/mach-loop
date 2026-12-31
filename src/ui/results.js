import { call } from '../career/callsign.js';
import { byId } from '../core/dom.js';
import { on } from '../core/events.ts';
import { formatNumber, ordinal } from '../core/format.js';
import { mission } from '../core/mission.ts';
import { startRun } from '../missions/session.js';
import { rankName } from '../scoring/ranks.js';
import { bestRun, comparison } from '../scoring/replay.ts';
import { drawWhere } from './where.js';
/* The results card */
export function showCard(on) {
  byId('card').classList.toggle('on', on);
  byId('card').inert = !on;
  if (on) setTimeout(() => byId('again').focus({ preventScroll: true }), 60);
}
// Where the points came from, or what they were for
const views = [...document.querySelectorAll('[data-view]')];
function showView(name) {
  for (const b of views) b.setAttribute('aria-pressed', b.dataset.view === name);
  byId('where').hidden = name !== 'where';
  byId('rows').hidden = name !== 'what';
}
for (const b of views) b.onclick = () => showView(b.dataset.view);
/** Compare with the best run there was before this one, where the course has stretches to compare. "Old" is the best score until now. */
function compare(total, old) {
  const c = comparison(total),
    first = !c && call && mission.stretches;
  byId('card').classList.toggle('compared', !!c);
  byId('views').hidden = !c;
  byId('first').hidden = !first;
  if (c) drawWhere(c, mission.stretches.names, old);
  if (first)
    byId('first').textContent =
      'Nothing to compare with yet. ' +
      (total && bestRun?.score === total ? 'This run is now the one to beat.' : 'Finish a run to have one to beat.');
  showView(c ? 'where' : 'what');
}
function showResults({ rows, total, old, record, best, place, rank }) {
  byId('place').hidden = !place;
  byId('place').firstElementChild.textContent = place ? `${ordinal(place)} on the leaderboard` : '';
  const up = mission.ranks[rank + 1];
  byId('next').textContent = up ? `${up[1]} at ${formatNumber(up[0])}` : 'The highest rank there is';
  byId('done').textContent = call ? `${call}, run complete` : 'Run complete';
  byId('total').textContent = formatNumber(total);
  byId('verdict').textContent =
    `${rankName(rank)}. ` +
    (record
      ? old
        ? `New best, up from ${formatNumber(old)}`
        : 'Your first score to beat'
      : `Your best is ${formatNumber(best)}`);
  byId('rows').replaceChildren(
    ...rows.map(([a, b]) => {
      const t = document.createElement('div'),
        x = document.createElement('span'),
        y = document.createElement('span');
      x.textContent = a;
      y.textContent = formatNumber(b);
      if (!Math.round(b)) t.className = 'nil';
      t.append(x, y);
      return t;
    }),
  );
}
on('run:finish', (result) => {
  showResults(result);
  compare(result.total, result.old);
});
on('run:crash', ({ rows, total, best }) => {
  showResults({ rows, total, best, old: best, record: false, place: 0, rank: 0 });
  byId('done').textContent = call ? `${call}, you hit the ground` : 'You hit the ground';
  byId('verdict').textContent = 'Crashed. Only finished runs go on the leaderboard';
  byId('next').textContent = best ? `Your best is ${formatNumber(best)}` : '';
  compare(undefined, best);
});
on('run:debrief', (said) => {
  byId('call').textContent = said;
  byId('call').hidden = !said;
  showCard(true);
});
for (const e of ['restart', 'run:reset', 'run:prepare']) on(e, () => showCard(false));
byId('again').onclick = startRun;
byId('onward').onclick = () => {
  showCard(false);
  byId('onward').blur();
};
