import { Matrix4, PerspectiveCamera, Vector3, Vector4 } from 'three';
import { expect, it } from 'vitest';
import { screenBox } from '../../src/core/frame-box.ts';

let seed = 9;
const random = (a: number, b: number) => a + (b - a) * ((seed = (seed * 48271) % 2147483647) / 2147483647);
const low = [-7.1, -1.9, -10.2],
  high = [7.1, 3.9, 10.4];
const camera = (aspect: number) => {
  const c = new PerspectiveCamera(70, aspect, 1, 42000);
  c.updateMatrixWorld();
  return c;
};

it('never leaves out any point of the box', () => {
  const box = new Vector4(),
    p = new Vector3();
  let whole = 0,
    checked = 0;
  for (let n = 0; n < 400; n++) {
    const c = camera(n % 2 ? 0.53 : 1.9),
      place = new Matrix4()
        .makeRotationFromEuler(c.rotation.clone().set(random(-3, 3), random(-3, 3), random(-3, 3)))
        .setPosition(random(-60, 60), random(-60, 60), random(-200, 12));
    screenBox(low, high, new Matrix4().multiplyMatrices(c.projectionMatrix, place), box);
    if (box.z === 2) whole++;
    for (let i = 0; i < 60; i++) {
      p.set(random(low[0], high[0]), random(low[1], high[1]), random(low[2], high[2])).applyMatrix4(place);
      if (p.z > -1) continue; // behind the camera, or too close to be drawn
      p.applyMatrix4(c.projectionMatrix);
      const x = p.x / 2 + 0.5,
        y = p.y / 2 + 0.5;
      if (x < 0 || x > 1 || y < 0 || y > 1) continue; // off the screen
      checked++;
      expect(x >= box.x && x <= box.z && y >= box.y && y <= box.w).toBe(true);
    }
  }
  expect(checked).toBeGreaterThan(3000);
  expect(whole).toBeGreaterThan(5);
  expect(whole).toBeLessThan(200);
});

it('covers only a small patch when the box is far away', () => {
  const box = screenBox(
    low,
    high,
    new Matrix4().multiplyMatrices(camera(1).projectionMatrix, new Matrix4().makeTranslation(0, 0, -500)),
    new Vector4(),
  );
  expect((box.z - box.x) * (box.w - box.y)).toBeLessThan(0.002);
});
