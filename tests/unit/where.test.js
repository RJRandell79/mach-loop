import { expect, it } from 'vitest';
import { summary } from '../../src/ui/where.js';

const names = ['Machynlleth', 'Dovey Valley', 'Cad East', 'the Bwlch', 'Corris'];
const s = (from, to, points, seconds) => ({ from, to, points, seconds, worth: points - 60 * (seconds ?? 0) });
const say = (stretches, more = {}) =>
  summary({ stretches, loop: { points: 0, missed: [] }, finish: 0, total: 0, against: 15845, ...more }, names, 15845);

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
    c = { stretches, loop: { points: 0, missed: [] }, finish: 0, total: 7126, against: 15845 };
  expect(summary(c, names, 15845).title).toBe('7,126 ahead of your best run');
  expect(summary({ ...c, total: -5 }, names, 20000).title).toBe('5 behind your best recorded run, 15,845');
  expect(summary({ ...c, total: 0 }, names, 15845).title).toBe('Level with your best run');
  // after a crash there's no final score to compare
  expect(summary({ ...c, total: 306, finish: null }, names, 15845)).toMatchObject({
    title: '306 ahead of your best run at Corris',
    sums: [['All stretches, 49.0 s quicker', '+306']],
  });
});
