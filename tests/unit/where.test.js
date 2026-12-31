import { expect, it } from 'vitest';
import { nothing, summary } from '../../src/ui/where.js';

const names = ['Machynlleth', 'Dovey Valley', 'Cad East', 'the Bwlch', 'Corris'];
const s = (from, to, points, seconds, loop = 0, clean = 0) => ({
  ...{ from, to, points, seconds, loop, clean },
  worth: points - 60 * (seconds ?? 0) + loop + clean,
});
const whole = (stretches) => ({
  stretches,
  points: Math.round(stretches.reduce((n, v) => n + v.points, 0)),
  seconds: stretches.reduce((n, v) => n + v.seconds, 0),
});
const say = (stretches, more = {}) =>
  summary(
    { ...whole(stretches), loop: { points: 0, missed: [] }, finish: 0, total: 0, against: 15845, ...more },
    names,
    15845,
  );
const lead = (stretches, more) => say(stretches, more).lead.replaceAll('\u00a0', ' ');

it('leads with the stretch that cost the most, points and time together', () => {
  const r = say([s(0, 1, -100, 0.2), s(1, 2, -640, 1.8), s(2, 3, 0, 0), s(3, 4, 90, -1)]);
  expect(r.lead.replaceAll('\u00a0', ' ')).toBe('Most to win back: Dovey Valley to Cad East, 640 points and 1.8 s.');
  expect(r.rows).toEqual([
    ['Dovey Valley to Cad East', '−640', '1.8 s slower'],
    ['Machynlleth to Dovey Valley', '−100', '0.2 s slower'],
    ['The Bwlch to Corris', '+90', '1.0 s quicker'],
  ]);
  expect(r.strip).toBe('Gained on 1 stretch, lost on 2, level on 1');
});
it('says when points and time disagree', () => {
  expect(say([s(0, 1, -640, -1.8)]).lead.replaceAll('\u00a0', ' ')).toBe(
    'Most to win back: Machynlleth to Dovey Valley, 640 points, though 1.8 s quicker.',
  );
  expect(say([s(0, 1, 50, 2)]).lead.replaceAll('\u00a0', ' ')).toBe(
    'Most to win back: Machynlleth to Dovey Valley, 2.0 s, though 50 points more.',
  );
  expect(say([s(0, 1, -5, 0)]).lead.replaceAll('\u00a0', ' ')).toBe(
    'Most to win back: Machynlleth to Dovey Valley, 5 points.',
  );
  expect(say([s(0, 1, -1, null)]).rows[0]).toEqual(['Machynlleth to Dovey Valley', '−1', '']);
});
it('has something to say when nothing was lost', () => {
  expect(say([s(0, 1, 10, 0), s(1, 2, 0, 0)]).lead.replaceAll('\u00a0', ' ')).toBe('Level or better on every stretch.');
  expect(say([s(0, 1, 0, 0), s(1, 2, 0, 0)]).lead.replaceAll('\u00a0', ' ')).toBe('Level on every stretch.');
  expect(say([s(0, 1, 0, 0), s(1, 2, 0, 0)]).rows).toEqual([]);
});
it('shows three of the worst at most, and one of the best', () => {
  const r = say([s(0, 1, -1, 0), s(1, 2, -2, 0), s(2, 3, -3, 0), s(3, 4, -4, 0), s(0, 1, 5, 0), s(1, 2, 6, 0)]);
  expect(r.rows.map((v) => v[1])).toEqual(['−4', '−3', '−2', '+6']);
});
it('puts the bonuses on lines of their own, and blames the marker that was missed', () => {
  const r = say([s(0, 4, 306, -49)], { finish: 5820, loop: { points: -3000, missed: [2] }, total: 3126 });
  expect(r.sums).toEqual([
    ['All stretches, 49.0 s quicker', '+306'],
    ['No points at Cad East, so no full loop', '−3,000'],
    ['Finish bonuses', '+5,820'],
  ]);
  const other = (missed) => say([s(0, 4, 0, 0)], { loop: { points: 3000, missed } }).sums[1][0];
  expect(other([2])).toBe('The full loop. No points at Cad East last time');
  expect(other([2, 3])).toBe('The full loop. No points at 2 markers last time');
  expect(other([])).toBe('The full loop');
  expect(say([s(0, 4, 0, 0)], { loop: { points: -3000, missed: [1, 2, 3] } }).sums[1][0]).toBe(
    'No points at 3 markers, so no full loop',
  );
});
it('says which run it’s comparing with, when the best score was never recorded', () => {
  const stretches = [s(0, 4, 306, -49)],
    c = { ...whole(stretches), loop: { points: 0, missed: [] }, finish: 0, total: 7126, against: 15845 };
  expect(summary(c, names, 15845).title).toBe('7,126 ahead of your best run');
  expect(summary({ ...c, total: -5 }, names, 20000).title).toBe('5 behind your best recorded run, 15,845');
  expect(summary({ ...c, total: 0 }, names, 15845).title).toBe('Level with your best run');
  // after a crash there's no final score to compare
  expect(summary({ ...c, total: 306, finish: null }, names, 15845)).toMatchObject({
    title: '306 ahead of your best run at Corris',
    sums: [['All stretches, 49.0 s quicker', '+306']],
  });
});
it('rounds only what it shows', () => {
  // a fraction of a point or a few hundredths of a second is level, and never reads as "−0"
  const r = say([s(0, 1, -0.4, 0.04), s(1, 2, 0.4, -0.03), s(2, 3, -12.6, 0.06), s(3, 4, 8.4, 0)]);
  expect(r.strip).toBe('Gained on 1 stretch, lost on 1, level on 2');
  expect(r.rows).toEqual([
    ['Cad East to the Bwlch', '−13', '0.1 s slower'],
    ['The Bwlch to Corris', '+8', ''],
  ]);
  // the whole is taken from the ends, not added up from what's shown
  expect(say([s(0, 4, 0, 0)], { points: 5, seconds: 1.32 }).sums[0]).toEqual(['All stretches, 1.3 s slower', '+5']);
});
it('doesn’t claim to be level when a little went everywhere', () => {
  expect(lead([s(0, 1, 0, 0.04), s(1, 2, 0, 0.04)], { seconds: 0.88 })).toBe(
    'No one stretch stands out: 0.9 s went a little at a time.',
  );
  expect(lead([s(0, 1, 30, 0.04), s(1, 2, 0, 0.04)], { seconds: 0.08 })).toBe('Level or better on every stretch.');
});
it('says when a stretch cost a bonus as well', () => {
  expect(lead([s(0, 1, -600, 0), s(1, 2, -453, 0.4, -3000)])).toBe(
    'Most to win back: Dovey Valley to Cad East, 453 points, 0.4 s and the full loop.',
  );
  expect(lead([s(0, 1, 30, 0, -3000)])).toBe('Most to win back: Machynlleth to Dovey Valley, the full loop.');
  expect(lead([s(0, 1, -400, 0, -1500)], { loop: { points: -3000, missed: [1, 3] } })).toBe(
    'Most to win back: Machynlleth to Dovey Valley, 400 points and part of the full loop.',
  );
  expect(lead([s(0, 1, -90, -1, 0, -1500)])).toBe(
    'Most to win back: Machynlleth to Dovey Valley, 90 points and the no-blackout bonus.',
  );
});
it('keeps it short when a stretch cost both', () => {
  expect(lead([s(0, 1, -453, 0.4, -3000, -1500)])).toBe(
    'Most to win back: Machynlleth to Dovey Valley, 453 points, 0.4 s and both bonuses.',
  );
});
it('puts time first only when nothing separates the points', () => {
  // neither run got under the target, so a second is worth nothing
  const free = (to, points, seconds) => ({ ...s(to - 1, to, points, seconds), worth: points });
  expect(lead([free(1, 0, 3), free(2, -150, 0)])).toMatch('Dovey Valley to Cad East, 150 points.');
  expect(lead([free(1, 0, 1), free(2, 0, 3)])).toMatch('Dovey Valley to Cad East, 3.0 s.');
});
it('doesn’t let time too small to show change the order', () => {
  // two hundredths of a second is as fine as a crossing can be timed
  const r = say([s(0, 1, -1, 0.04), s(1, 2, -2, 0), s(2, 3, 1, -0.04), s(3, 4, 2, 0)]);
  expect(r.rows.map((v) => v[1])).toEqual(['−2', '−1', '+2']);
});
it('gives the real reason when there’s nothing to compare', () => {
  const best = { score: 15845 };
  // crashed before the first marker, with a best run on file
  expect(nothing({ best: 15845, against: best, passed: 0 })).toBe(
    'You didn’t reach the first marker, so there’s no stretch to compare with your best run.',
  );
  expect(nothing({ best: 0, against: null, passed: 0 })).toBe(
    'Nothing to compare with yet. Finish a run to have one to beat.',
  );
  expect(nothing({ total: 9000, best: 0, against: null, passed: 22 })).toBe(
    'Nothing to compare with yet. This run is now the one to beat.',
  );
  // a best score from before runs were recorded
  expect(nothing({ total: 9000, best: 30000, against: null, passed: 22 })).toBe(
    'Your best score wasn’t recorded. Later runs will be compared with this one.',
  );
  expect(nothing({ best: 30000, against: null, passed: 4 })).toBe(
    'Your best score wasn’t recorded. Finish a run to have one to compare with.',
  );
  expect(nothing({ total: 9000, best: 15845, against: best, passed: 22 })).toBe(
    'Your best run was flown round different markers, so it can’t be compared.',
  );
});
