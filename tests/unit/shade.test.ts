import { expect, it } from 'vitest';
import { cloudShade, DIMMEST } from '../../src/weather/shade.ts';

const places: [number, number][] = [];
for (let x = -15000; x < 16000; x += 170) for (let z = -15000; z < 16000; z += 170) places.push([x, z]);

it('leaves most of the country in the sun, and never makes the shade too dark to fly in', () => {
  const all = places.map(([x, z]) => cloudShade(x, z));
  expect(Math.min(...all)).toBeGreaterThan(DIMMEST - 0.001);
  expect(Math.max(...all)).toBe(1);
  const shaded = all.filter((v) => v < 0.8).length / all.length;
  expect(shaded).toBeGreaterThan(0.12);
  expect(shaded).toBeLessThan(0.35);
});
it('has soft edges', () => {
  for (const [x, z] of places) expect(Math.abs(cloudShade(x + 12.5, z) - cloudShade(x, z))).toBeLessThan(0.08);
});
it('keeps the river bend near Machynlleth in the sun', () => {
  for (let x = -4300; x <= -2800; x += 50)
    for (let z = 7700; z <= 8900; z += 50) expect(cloudShade(x, z)).toBeGreaterThan(0.9);
});
