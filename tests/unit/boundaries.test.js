import fs from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';

const src = path.resolve(import.meta.dirname, '../../src');
const files = fs
  .readdirSync(src, { recursive: true })
  .filter((f) => /\.(js|ts)$/.test(f))
  .map((f) => f.replaceAll('\\', '/'));
const imports = (f) =>
  [...fs.readFileSync(path.join(src, f), 'utf8').matchAll(/from\s+'(\.[^']+)'/g)].map((m) =>
    path.posix.join(path.posix.dirname(f), m[1]),
  );
const breaks = (from, to) =>
  files.filter(from).flatMap((f) =>
    imports(f)
      .filter(to)
      .map((i) => `${f} → ${i}`),
  );
const within =
  (...dirs) =>
  (f) =>
    dirs.some((d) => f.startsWith(d + '/'));

it('nothing outside the Mach Loop depends on it, and no run depends on another', () => {
  const loader = 'missions/index.js';
  expect(breaks((f) => !f.startsWith('missions/mach-loop/') && f !== loader, within('missions/mach-loop'))).toEqual([]);
  expect(breaks(within('missions/mach-loop'), within('missions/canyon'))).toEqual([]);
});
it('only the canyon knows about the canyon', () => {
  expect(breaks((f) => !f.startsWith('missions/canyon/'), within('missions/canyon'))).toEqual([]);
});
it('flight knows nothing about scoring, runs or the screen', () => {
  expect(breaks(within('flight'), within('scoring', 'missions', 'ui', 'audio', 'career'))).toEqual([]);
});
it('scoring knows nothing about the screen, sound or places', () => {
  expect(breaks(within('scoring'), within('ui', 'audio', 'missions', 'terrain', 'cameras'))).toEqual([]);
});
