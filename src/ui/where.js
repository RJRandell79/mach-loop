import { byId } from '../core/dom.js';
import { formatNumber } from '../core/format.js';
/* Where a run gained and lost against the best one before it, in one view of the results card */
const WORST = 3;
const signed = (n) => (n ? (n < 0 ? '−' : '+') + formatNumber(Math.abs(n)) : '0'),
  time = (s) => `${Math.abs(s).toFixed(1)} s`,
  timed = (s) => (s ? `${time(s)} ${s > 0 ? 'slower' : 'quicker'}` : ''),
  capital = (t) => t[0].toUpperCase() + t.slice(1);

// What a stretch cost. Being quicker or scoring more doesn't always go with the other
function cost({ points, seconds }) {
  const lost = `${formatNumber(-points)} ${points === -1 ? 'point' : 'points'}`;
  if (points < 0)
    return lost + (seconds > 0 ? ` and ${time(seconds)}` : seconds < 0 ? `, though ${timed(seconds)}` : '');
  return (
    time(seconds) + (points > 0 ? `, though ${formatNumber(points)} ${points === 1 ? 'point' : 'points'} more` : '')
  );
}
/** Everything the view says, as words. "Best" is your best score, which may be from a run that was never recorded. */
export function summary({ stretches, loop, finish, total, against }, names, best) {
  const worst = stretches
      .filter((s) => s.worth < 0)
      .sort((a, b) => a.worth - b.worth)
      .slice(0, WORST),
    top = stretches.filter((s) => s.worth > 0).sort((a, b) => b.worth - a.worth),
    lost = stretches.filter((s) => s.worth < 0).length,
    level = stretches.length - top.length - lost,
    between = (s) => `${names[s.from]} to ${names[s.to]}`,
    row = (s) => [capital(between(s)), signed(s.points), timed(s.seconds)],
    missed = loop.missed.length === 1 ? names[loop.missed[0]] : `${loop.missed.length} markers`,
    run = `your best ${against === best ? 'run' : `recorded run, ${formatNumber(against)}`}`,
    sums = [
      [
        ['All stretches', timed(stretches.reduce((n, s) => n + s.seconds, 0))].filter(Boolean).join(', '),
        signed(stretches.reduce((n, s) => n + s.points, 0)),
      ],
    ];
  if (loop.points)
    sums.push([
      loop.points < 0
        ? `No points at ${missed}, so no full loop`
        : loop.missed.length
          ? `The full loop. No points at ${missed} last time`
          : 'The full loop',
      signed(loop.points),
    ]);
  if (finish !== null) sums.push(['Finish bonuses', signed(finish)]);
  return {
    title:
      (total ? `${formatNumber(Math.abs(total))} ${total > 0 ? 'ahead of' : 'behind'} ${run}` : `Level with ${run}`) +
      (finish === null ? ` at ${names[stretches[stretches.length - 1].to]}` : ''),
    lead: worst.length
      ? `Most to win back: ${between(worst[0])}, ${cost(worst[0]).replace(/(\d) (s|point)/g, '$1\u00a0$2')}.` // a number stays with its unit
      : `Level ${top.length ? 'or better ' : ''}on every stretch.`,
    rows: [...worst, ...top.slice(0, 1)].map(row),
    sums,
    strip: `Gained on ${top.length} ${top.length === 1 ? 'stretch' : 'stretches'}, lost on ${lost}, level on ${level}`,
  };
}

const make = (tag, text, name) => {
  const e = document.createElement(tag);
  if (text) e.textContent = text;
  if (name) e.className = name;
  return e;
};
const table = (rows) =>
  rows.map((cells) => {
    const line = make('div');
    line.append(...cells.map((c) => make('span', c)));
    return line;
  });
/** Fill in the view. */
export function drawWhere(c, names, best) {
  const said = summary(c, names, best),
    most = Math.max(...c.stretches.map((s) => Math.abs(s.worth)), 1);
  byId('lead').textContent = said.lead;
  byId('against').textContent = said.title;
  byId('strip').setAttribute('aria-label', said.strip);
  byId('bars').replaceChildren(
    ...c.stretches.map((s) => {
      const bar = make('i', '', s.worth > 0 ? 'gain' : s.worth < 0 ? 'loss' : 'level');
      bar.style.flexGrow = s.to - s.from;
      bar.style.setProperty('--size', (Math.abs(s.worth) / most).toFixed(3));
      return bar;
    }),
  );
  // After a crash the rest of the strip stays empty, so that each bar keeps its place on the way round
  const left = names.length - 1 - c.stretches.at(-1).to;
  if (left) {
    const rest = make('b');
    rest.style.flexGrow = left;
    byId('bars').append(rest);
  }
  byId('stretches').replaceChildren(...table(said.rows));
  byId('sums').replaceChildren(...table(said.sums));
}
