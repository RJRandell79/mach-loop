import fs from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';

it('never gives smoothstep its edges the wrong way round', () => {
  // GLSL doesn't say what happens then. It works on every chip tried so far, but the next one needn't agree. Use 1.-smoothstep(low,high,x)
  const root = path.resolve(import.meta.dirname, '../../src'),
    wrong: string[] = [];
  for (const file of fs.readdirSync(root, { recursive: true }) as string[]) {
    if (!/\.[jt]s$/.test(file)) continue;
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    for (const [all, a, b] of text.matchAll(/smoothstep\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,/g))
      if (+a > +b) wrong.push(`${file}: ${all}`);
    for (const [all, , a, b] of text.matchAll(/smoothstep\(\s*((-?)\w+)\s*,\s*-(\w+)\s*,/g))
      if (!a && all.includes(`(${b}`)) wrong.push(`${file}: ${all}`);
  }
  expect(wrong).toEqual([]);
});
