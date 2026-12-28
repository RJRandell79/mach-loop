import { call } from '../career/callsign.js';
import { byId } from '../core/dom.js';
import { on } from '../core/events.ts';
import { formatNumber, ordinal } from '../core/format.js';
import { mission } from '../core/mission.ts';
import { startRun } from '../missions/session.js';
import { rankName } from '../scoring/ranks.js';
/* The results card */
export function showCard(on) {
  byId('card').classList.toggle('on', on);
  byId('card').inert = !on;
  if (on) setTimeout(() => byId('again').focus({ preventScroll: true }), 60);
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
on('run:finish', showResults);
on('run:crash', ({ rows, total, best }) => {
  showResults({ rows, total, best, old: best, record: false, place: 0, rank: 0 });
  byId('done').textContent = call ? `${call}, you hit the ground` : 'You hit the ground';
  byId('verdict').textContent = 'Crashed. Only finished runs go on the leaderboard';
  byId('next').textContent = best ? `Your best is ${formatNumber(best)}` : '';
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
