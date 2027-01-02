import { describe, expect, it } from 'vitest';
import { asProfile, Governor, levelsFor, type Level } from '../../src/core/quality.ts';

const scales = (levels: Level[]) => levels.map((l) => +l.scale.toFixed(3));

/** A made-up device: how long a frame takes to draw at each level, shown on a screen that refreshes "rate" times a second. */
const device =
  (fixed: number, perPixel: number, blur = 0, rate = 60) =>
  (l: Level) => {
    const work = fixed + perPixel * l.scale ** 2 + (l.blur ? blur * l.scale ** 2 : 0),
      tick = 1000 / rate;
    return (Math.max(1, Math.ceil(work / tick - 0.02)) * tick) / 1000;
  };
function fly(g: Governor, cost: (l: Level, t: number) => number, seconds: number) {
  const visits: [number, number][] = [[0, g.index]];
  let sharp = 0;
  for (let t = 0; t < seconds;) {
    const dt = cost(g.level, t);
    t += dt;
    if (g.level.scale >= 1.279) sharp += dt;
    if (g.frame(dt)) visits.push([t, g.index]);
  }
  return { visits, sharp: sharp / seconds };
}

describe('levels', () => {
  it('on an iPhone, keep 1.28 before giving up the scale', () => {
    const levels = levelsFor('auto', 1.6);
    expect(scales(levels)).toEqual([1.6, 1.28, 1.28, 1.024, 0.819, 0.75, 0.75]);
    expect(levels.map((l) => l.blur)).toEqual([true, true, false, false, false, false, false]);
    expect(levels.at(-1)!.glow).toBe(false);
  });
  it('on a phone, Auto starts at 1.28 with everything on, and only Quality goes higher', () => {
    const levels = levelsFor('auto', 1.6, 1.28);
    expect(scales(levels)).toEqual([1.28, 1.28, 1.024, 0.819, 0.75, 0.75]);
    expect(levels[0]).toEqual({ scale: 1.28, blur: true, glow: true, frost: true });
    expect(scales(levels)).toEqual(scales(levelsFor('auto', 1.6)).slice(1)); // the steps below are the same as ever
    expect(levelsFor('quality', 1.6, 1.28)).toEqual(levelsFor('quality', 1.6));
    expect(levelsFor('performance', 1.6, 1.28)).toEqual(levelsFor('performance', 1.6));
    // a screen with fewer pixels than that is given what it has
    expect(levelsFor('auto', 1, 1.28)).toEqual(levelsFor('auto', 1));
  });
  it('never rise as you go down, on any screen', () => {
    for (const top of [0.8, 1, 1.25, 1.5, 1.6, 1.75])
      for (const p of ['auto', 'performance'] as const) {
        const s = scales(levelsFor(p, top));
        expect(s).toEqual([...s].sort((a, b) => b - a));
        expect(Math.min(...s)).toBeGreaterThanOrEqual(0.75);
      }
  });
  it('performance starts lower without blur, quality never moves', () => {
    expect(levelsFor('performance', 1.6)[0]).toMatchObject({ scale: 1.6 * 0.64, blur: false, frost: false });
    expect(levelsFor('quality', 1.6)).toEqual([{ scale: 1.6, blur: true, glow: true, frost: true }]);
    const g = new Governor(levelsFor('quality', 1.6));
    expect(fly(g, () => 0.05, 60).visits).toHaveLength(1);
  });
  it('an unknown saved setting means auto', () => {
    expect(asProfile('quality')).toBe('quality');
    expect(asProfile('best')).toBe('auto');
    expect(asProfile(null)).toBe('auto');
  });
});

describe('the governor', () => {
  const auto = () => new Governor(levelsFor('auto', 1.6));

  it('leaves a fast device alone', () => {
    expect(fly(auto(), device(3, 3), 240).visits).toHaveLength(1);
  });
  it('steps down within three seconds on a slow one', () => {
    const { visits } = fly(auto(), device(4, 7.5), 10);
    expect(visits[1][0]).toBeLessThan(3);
  });
  it('comes back once a busy stretch is over, but not straight away', () => {
    const quick = device(4, 4),
      busy = device(4, 12);
    const g = auto();
    const { visits } = fly(g, (l, t) => (t < 12 ? busy(l) : quick(l)), 90);
    expect(g.index).toBe(0);
    const up = visits.filter(([t], i) => i && t > 12);
    expect(up[0][0]).toBeGreaterThan(12 + 7);
    for (let i = 1; i < up.length; i++) expect(up[i][0] - up[i - 1][0]).toBeGreaterThan(8);
  });
  it('gives up on a level that keeps failing instead of swinging', () => {
    // 1.28 without blur is fine; anything more isn't
    const g = auto(),
      { visits, sharp } = fly(g, device(4, 7, 4), 600);
    expect(visits.length).toBeLessThanOrEqual(9);
    expect(visits.at(-1)![0]).toBeLessThan(200);
    expect(sharp).toBeCloseTo(1, 3);
  });
  it('waits longer after each failure', () => {
    const { visits } = fly(auto(), device(4, 7, 4), 300);
    const ups = visits.filter(([, i], k) => k && i < visits[k - 1][1]).map(([t]) => t),
      downs = visits
        .filter(([, i], k) => k && i > visits[k - 1][1])
        .map(([t]) => t)
        .slice(1);
    const waits = ups.map((t, i) => t - downs[i]);
    expect(waits.length).toBeGreaterThan(1);
    for (let i = 1; i < waits.length; i++) expect(waits[i]).toBeGreaterThan(waits[i - 1] * 2);
  });
  it('gives every level another chance on a new flight', () => {
    const g = auto();
    fly(g, device(4, 7, 4), 600);
    expect(g.index).toBeGreaterThan(0);
    g.fresh();
    fly(g, device(3, 3), 60);
    expect(g.index).toBe(0);
  });
  it('climbs quickly at the start of a flight, instead of staying where the last one ended', () => {
    const g = new Governor(levelsFor('auto', 1.6, 1.28));
    fly(g, device(6, 45), 30);
    expect(g.index).toBeGreaterThan(3);
    const from = g.index;
    g.fresh();
    const { visits } = fly(g, device(3, 3), 60);
    expect(g.index).toBe(0);
    expect(visits.at(-1)![0]).toBeLessThan(from * 3.5);
  });
  it('a climb that fails at the start waits as long as any other', () => {
    const g = new Governor(levelsFor('auto', 1.6, 1.28)),
      slow = device(4, 10.5); // manages 1.02 and no more
    fly(g, slow, 120);
    g.fresh();
    const { visits } = fly(g, slow, 30);
    expect(visits.filter(([, i], k) => k && i < visits[k - 1][1]).length).toBeLessThanOrEqual(2);
  });
  it('keeps the picture sharp when Low Power Mode is what limits the frame rate', () => {
    const g = auto();
    fly(g, device(3, 3, 1, 30), 60);
    expect(g.index).toBe(0);
    expect(g.note).toMatch(/held to 30 fps/);
    // and notices when it's switched off
    fly(g, device(3, 3), 10);
    expect(g.note).not.toMatch(/held/);
  });
  it('goes all the way down on a device that is simply too slow', () => {
    const g = auto();
    fly(g, device(6, 45), 60);
    expect(g.level.scale).toBe(0.75);
  });
  it('holds still on a phone that manages 1.28 but not 1.6', () => {
    const phone = device(4, 7);
    expect(fly(auto(), phone, 240).visits.length).toBeGreaterThan(1);
    const { visits, sharp } = fly(new Governor(levelsFor('auto', 1.6, 1.28)), phone, 240);
    expect(visits).toHaveLength(1);
    expect(sharp).toBeCloseTo(1, 3);
  });
  it('ignores one long frame', () => {
    let n = 0;
    expect(fly(auto(), () => (++n % 400 ? 1 / 60 : 0.12), 60).visits).toHaveLength(1);
  });

  // The title and the results put screens of their own over the scene, and those can be slow when the flight isn't
  const phone = () => new Governor(levelsFor('auto', 1.6, 1.28));
  it('starts a flight where the last one left off, however slow the screens in between', () => {
    const g = phone();
    g.aside('title');
    fly(g, device(4, 14), 20);
    expect(g.index).toBeGreaterThan(1); // it still gives way on the title itself
    expect(g.back()).toBe(true);
    expect(g.index).toBe(0);
    expect(fly(g, device(4, 7), 60).visits).toHaveLength(1);
  });
  it('doesn’t bring back sharpness that a flight couldn’t hold', () => {
    const g = phone(),
      slow = device(4, 10.5); // manages 1.02 and no more
    fly(g, slow, 120);
    const was = g.index;
    expect(was).toBeGreaterThan(0);
    g.aside('results');
    fly(g, device(6, 45), 20);
    g.back();
    expect(g.index).toBe(was);
  });
  it('forgets a frame rate it settled for on the title', () => {
    const g = phone();
    g.aside('title');
    fly(g, () => 1 / 40, 30); // nothing it can do makes any difference, so it stops trying
    expect(g.note).toMatch(/held to 40 fps/);
    g.back();
    expect(g.before).toMatchObject({ where: 'title', from: 1.28, to: 0.8192 }); // as far down as it went
    expect(g.note).not.toMatch(/held/);
    expect(fly(g, () => 1 / 40, 4).visits.length).toBeGreaterThan(1); // but in flight it tries again
  });
  it('but remembers Low Power Mode, so the first flight doesn’t have to find it out again', () => {
    const g = phone();
    g.aside('title');
    fly(g, device(3, 3, 1, 30), 30);
    g.back();
    expect(g.note).toMatch(/held to 30 fps/);
    expect(fly(g, device(3, 3, 1, 30), 60).visits).toHaveLength(1);
  });
  it('still steps down within three seconds in flight', () => {
    const g = phone();
    g.aside('title');
    fly(g, device(3, 3), 10);
    expect(g.back()).toBe(false); // nothing to put back
    expect(fly(g, device(6, 20), 10).visits[1][0]).toBeLessThan(3);
  });
  it('remembers the flight through one screen after another, and says where things got slow', () => {
    const g = phone();
    g.aside('results');
    fly(g, device(3, 3), 5);
    g.aside('title');
    fly(g, device(4, 14), 20);
    const low = g.level.scale;
    g.back();
    expect(g.index).toBe(0);
    expect(g.before).toMatchObject({ where: 'title', from: 1.28, to: low });
    expect(g.before!.fps).toBeLessThan(52);
    // a flight that follows a smooth screen has nothing to say
    g.aside('title');
    fly(g, device(3, 3), 5);
    g.back();
    expect(g.before).toBe(null);
  });
  /** A title that runs at 40 frames a second with frosted glass over it, and at 60 without. Counts how often the glass comes or goes. */
  const glass = (g: Governor, seconds: number) => {
    let changes = 0,
      was = g.level.frost;
    fly(
      g,
      (l) => {
        changes += +(l.frost !== was);
        was = l.frost;
        return l.frost ? 1 / 40 : 1 / 60;
      },
      seconds,
    );
    return changes;
  };
  it('takes frosted glass off a screen once, and doesn’t keep putting it back to see', () => {
    const g = phone();
    g.aside('title');
    expect(glass(g, 150)).toBe(1);
    expect(g.level).toEqual({ scale: 1.28, blur: true, glow: true, frost: false }); // everything else has come back
    expect(g.back()).toBe(true); // the flight has its one small panel, so it's frosted again
    expect(g.level.frost).toBe(true);
    g.aside('title');
    expect(glass(g, 30)).toBe(1); // each screen gets a fresh go
  });
  it('puts the glass back if taking it off made no difference', () => {
    const g = phone();
    g.aside('title');
    fly(g, () => 1 / 30, 30);
    expect(g.note).toMatch(/held to 30 fps/);
    expect(g.level.frost).toBe(true);
  });
  it('still lets a flight have its glass back', () => {
    const g = phone();
    fly(g, (l, t) => (t < 5 ? 1 / 40 : 1 / 60), 200);
    expect(g.level.frost).toBe(true);
  });
});
