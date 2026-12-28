/* The new build must play exactly like the original: same pilots, same random numbers, same scores and flight path */
import { browser, buildForTest, open } from './pages.mjs';
import { fly } from './pilots.js';

const FLIGHTS = [
  ['none', 1, 1, 9],
  ['dive', 1, 1, 9],
  ['dive', 1, 2, 9],
  ['weave', 1, 2, 9],
  ['casual', 3, 1, 9],
  ['casual', 4, 1.5, 9],
  ['casual', 5, 2, 9],
  ['skilled', 3, 1, 9],
  ['skilled', 4, 1.5, 9],
  ['skilled', 5, 2, 9],
  ['skilled', 6, 0.5, 9],
];
buildForTest();
const chrome = await browser(),
  a = await open(chrome, 'prototype'),
  b = await open(chrome, 'new');
let wrong = 0;
for (const flight of FLIGHTS) {
  const [x, y] = await Promise.all([a.page.evaluate(fly, flight), b.page.evaluate(fly, flight)]);
  let drift = 0,
    at = -1;
  x.track.forEach((p, i) =>
    p.forEach((v, j) => {
      const d = Math.abs(v - (y.track[i]?.[j] ?? 1e9));
      if (d > drift) {
        drift = d;
        if (at < 0 && d > 1e-3) at = i * 2;
      }
    }),
  );
  const { track: _, ...p } = x,
    { track: __, ...q } = y,
    same = JSON.stringify(p) === JSON.stringify(q) && drift < 1e-3;
  if (!same) wrong++;
  console.log(
    `${same ? 'same ' : 'DIFFERS'} ${flight[0]} ${flight[2]}x  ${Math.round(x.score)} / ${Math.round(y.score)}  drift ${drift.toFixed(6)}${at >= 0 ? ` from ${at}s` : ''}`,
  );
  if (!same) console.log('  ', JSON.stringify(p).slice(0, 420), '\n  ', JSON.stringify(q).slice(0, 420));
}
for (const e of [...a.errors.map((m) => 'prototype: ' + m), ...b.errors.map((m) => 'new: ' + m)]) {
  console.log('ERROR', e);
  wrong++;
}
await chrome.close();
console.log(wrong ? `${wrong} problem(s)` : 'All flights identical');
process.exit(wrong ? 1 : 0);
