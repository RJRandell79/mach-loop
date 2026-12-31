import { byId } from '../core/dom.js';
import { formatNumber } from '../core/format.js';
/* Where a run gained and lost against the best one before it, in one view of the results card */
const WORST = 3;
const points = (n) => `${formatNumber(n)} ${n === 1 ? 'point' : 'points'}`,
  // Figures are rounded here and nowhere else
  signed = (n) => {
    const v = Math.round(n);
    return v ? (v < 0 ? '−' : '+') + formatNumber(Math.abs(v)) : '0';
  },
  tenths = (s) => Math.round((s ?? 0) * 10),
  time = (s) => `${Math.abs(s).toFixed(1)} s`,
  timed = (s) => (tenths(s) ? `${time(s)} ${s > 0 ? 'slower' : 'quicker'}` : ''),
  capital = (t) => t[0].toUpperCase() + t.slice(1),
  list = (parts) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : (parts[0] ?? ''));

/** What a stretch is ranked by. Time too short to show is left out, because it's hardly more than the error in timing a crossing. */
const rank = (s) => (tenths(s.seconds) ? s.worth : s.points + s.loop + s.clean),
  /** 1 for gained, -1 for lost, 0 for level. Anything that would read as no difference is level. */
  side = (s) => Math.sign(Math.round(rank(s))) || -Math.sign(tenths(s.seconds));
// What a stretch cost. Being quicker or scoring more doesn't always go with the other, but it hardly matters beside a lost bonus
function cost({ points: more, seconds, loop = 0, clean = 0 }, whole) {
  const p = Math.round(more),
    t = tenths(seconds),
    lost = [
      p < 0 && points(-p),
      t > 0 && time(seconds),
      loop < 0 && clean < 0 && 'both bonuses',
      loop < 0 && !clean && (loop > whole ? 'part of the full loop' : 'the full loop'),
      clean < 0 && !loop && 'the no-blackout bonus',
    ],
    won = [p > 0 && `${points(p)} more`, t < 0 && timed(seconds)].filter(Boolean);
  return list(lost.filter(Boolean)) + (won.length && !loop && !clean ? `, though ${list(won)}` : '');
}
/** Everything the view says, as words. "Best" is your best score, which may be from a run that was never recorded. */
export function summary(c, names, best) {
  const { stretches, loop, finish, total, against } = c,
    order = (a, b) => rank(a) - rank(b) || b.seconds - a.seconds,
    lost = stretches.filter((s) => side(s) < 0).sort(order),
    won = stretches.filter((s) => side(s) > 0).sort((a, b) => order(b, a)),
    level = stretches.length - won.length - lost.length,
    between = (s) => `${names[s.from]} to ${names[s.to]}`,
    row = (s) => [capital(between(s)), signed(s.points), timed(s.seconds)],
    missed = loop.missed.length === 1 ? names[loop.missed[0]] : `${loop.missed.length} markers`,
    run = `your best ${against === best ? 'run' : `recorded run, ${formatNumber(against)}`}`,
    spread = !won.length && cost({ points: Math.min(0, c.points), seconds: Math.max(0, c.seconds) }),
    sums = [[['All stretches', timed(c.seconds)].filter(Boolean).join(', '), signed(c.points)]],
    lead = lost.length
      ? `Most to win back: ${between(lost[0])}, ${cost(lost[0], loop.points)}.`
      : spread
        ? `No one stretch stands out: ${spread} went a little at a time.`
        : `Level ${won.length ? 'or better ' : ''}on every stretch.`;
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
    lead: lead.replace(/(\d) (s|point)/g, '$1\u00a0$2'), // a number stays with its unit
    rows: [...lost.slice(0, WORST), ...won.slice(0, 1)].map(row),
    sums,
    strip: `Gained on ${won.length} ${won.length === 1 ? 'stretch' : 'stretches'}, lost on ${lost.length}, level on ${level}`,
  };
}
/** Why there's no comparison. "Total" is left out after a crash, "against" is the best recorded run, and "passed" is how many markers this run got to. */
export function nothing({ total, best, against, passed }) {
  if (against)
    return passed
      ? 'Your best run was flown round different markers, so it can’t be compared.'
      : 'You didn’t reach the first marker, so there’s no stretch to compare with your best run.';
  if (best)
    return (
      'Your best score wasn’t recorded. ' +
      (total ? 'Later runs will be compared with this one.' : 'Finish a run to have one to compare with.')
    );
  return `Nothing to compare with yet. ${total ? 'This run is now the one to beat.' : 'Finish a run to have one to beat.'}`;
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
    // A lost bonus dwarfs everything else, so it fills its own bar and the rest are drawn to their own scale
    own = (s) => Math.abs(rank(s) - s.loop - s.clean),
    most = Math.max(...c.stretches.map(own), 1);
  byId('lead').textContent = said.lead;
  byId('against').textContent = said.title;
  byId('strip').setAttribute('aria-label', said.strip);
  byId('bars').replaceChildren(
    ...c.stretches.map((s) => {
      const bar = make('i', '', { 1: 'gain', '-1': 'loss' }[side(s)] ?? 'level');
      bar.style.flexGrow = s.to - s.from;
      bar.style.setProperty('--size', (s.loop || s.clean ? 1 : own(s) / most).toFixed(3));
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
