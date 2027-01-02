import { beforeEach, describe, expect, it } from 'vitest';
import { engines, setPower, stepPower, wanted } from '../../src/aircraft/f15/power.js';

const flying = (speed, want = speed, g = 1) => ({ speed, want, g }),
  /** So many seconds at 60 frames a second. */
  run = (seconds, state, guided) => {
    for (let i = 0; i < seconds * 60; i++) stepPower(1 / 60, state, guided);
    return engines.lit;
  };

describe('how hard the engines should be working', () => {
  it('is nearly nothing in cruise, and everything flat out', () => {
    expect(wanted(flying(1))).toBeLessThan(0.05);
    expect(wanted(flying(1.15))).toBeCloseTo(0.23, 1);
    expect(wanted(flying(1.3))).toBeCloseTo(0.55, 1);
    expect(wanted(flying(1.6))).toBe(1);
    expect(wanted(flying(2))).toBe(1);
  });
  it('rises as a climb or a hard turn holds the jet below the speed asked for', () => {
    // Measured round the loop: a climb costs the autopilot about 0.07, and a pilot flying hard loses up to 0.18
    expect(wanted(flying(1.08, 1.15))).toBeGreaterThan(0.45);
    expect(wanted(flying(0.97, 1.15))).toBeGreaterThan(0.9);
    expect(wanted(flying(0.82, 1))).toBeGreaterThan(0.55);
  });
  it('goes out when you ease off, however fast the jet still is', () => {
    expect(wanted(flying(1.6, 1))).toBe(0);
  });
  it('counts a hard turn in guided flight, where speed never drops, and only there', () => {
    expect(wanted(flying(1, 1, 5), true)).toBeGreaterThan(wanted(flying(1, 1, 1), true) + 0.2);
    expect(wanted(flying(1, 1, 5), false)).toBe(wanted(flying(1, 1, 1), false));
    // Level flight must be as calm as in the Mach Loop, and pushing over the top mustn't put them out
    expect(wanted(flying(1, 1, 1), true)).toBe(wanted(flying(1), false));
    expect(wanted(flying(1.15, 1.15, -2), true)).toBe(wanted(flying(1.15), true));
  });
});

describe('the power itself', () => {
  beforeEach(() => setPower(flying(1)));

  it('settles where it should', () => {
    expect(run(4, flying(1.3))).toBeCloseTo(wanted(flying(1.3)), 3);
  });
  it('lights faster than it dies', () => {
    const up = run(0.2, flying(1.6));
    setPower(flying(1.6));
    const down = 1 - run(0.2, flying(0.9));
    expect(up).toBeGreaterThan(down * 1.2);
  });
  it('holds quite still while no time passes', () => {
    run(0.1, flying(1.6));
    const before = engines.lit;
    for (let i = 0; i < 600; i++) stepPower(0, flying(2));
    expect(engines.lit).toBe(before);
  });
  it('is right at once after a cut, with nothing left of the last flight', () => {
    run(2, flying(2));
    setPower(flying(1));
    expect(engines.lit).toBe(wanted(flying(1)));
  });
});
