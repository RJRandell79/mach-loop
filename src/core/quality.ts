/**
 * How finely to draw, and with which effects. This decides; core/view.js does the drawing.
 * It never touches the clock, the flight or the score.
 */
export type Profile = 'auto' | 'performance' | 'quality';
export const PROFILES: Profile[] = ['auto', 'performance', 'quality'];
export const asProfile = (name: string | null): Profile =>
  PROFILES.includes(name as Profile) ? (name as Profile) : 'auto';

export interface Level {
  /** Pixels drawn for each CSS pixel, along one side. */
  scale: number;
  blur: boolean;
  glow: boolean;
  /** Frosted glass behind the controls, which Safari has to redo on every frame. */
  frost: boolean;
}

const LEAST = 0.75;

/**
 * The steps a profile can move through, sharpest first. "Top" is the most this screen is ever given, and "steady" is the
 * most that Auto asks of it.
 * Sharpness matters more than motion blur, so the blur goes before the picture falls below about 1.2.
 */
export function levelsFor(profile: Profile, top: number, steady = top): Level[] {
  const all = { blur: true, glow: true, frost: true },
    plain = { blur: false, glow: true, frost: false };
  if (profile === 'quality') return [{ scale: top, ...all }];
  const most = profile === 'auto' ? Math.min(top, steady) : top,
    scales = [most, most * 0.8, most * 0.64, most * 0.512].filter((s) => s > LEAST + 0.03),
    levels: Level[] = [];
  if (profile === 'auto') {
    const rich = scales.filter((s, i) => i === 0 || s >= 1.2);
    for (const scale of rich) levels.push({ scale, ...all });
    for (const scale of scales.slice(rich.length - 1)) levels.push({ scale, ...plain });
  } else for (const scale of scales.filter((s) => s <= 1.2 || s === scales.at(-1))) levels.push({ scale, ...plain });
  levels.push({ scale: LEAST, ...plain }, { scale: LEAST, ...plain, glow: false });
  return levels;
}

const REFRESH = 60,
  /** What Low Power Mode allows. A flight is held to it as much as any screen is. */
  LOW_POWER = 30,
  /** Below this share of the target, step down at once; below the next, only if it lasts. */
  BAD = 0.7,
  POOR = 0.87,
  GOOD = 0.95,
  /** Seconds per reading, and seconds ignored after a change while things settle. */
  READING = 1,
  SETTLE = 0.75,
  /** Seconds of smooth flying needed before trying one step sharper. Three times as long after each time it didn't last. */
  PATIENCE = 8,
  /** For this long into a flight it takes less. The last flight may have ended somewhere hard, or been on another course. */
  OPENING = 15,
  EAGER = 2,
  /** After this many failures a level is left alone until the next flight. */
  TRIES = 3;

/**
 * Moves between levels to keep the frame rate up. It steps down within a second or two. It steps back up only after a
 * long smooth spell, one level at a time, and each level that fails has to wait longer for another go, so it can't
 * swing back and forth. If drawing less makes no difference, something else is holding the frame rate (Low Power Mode
 * allows 30 a second), so it puts the sharpness back and settles for that rate.
 */
export class Governor {
  index = 0;
  private target = REFRESH;
  private time = 0;
  private frames = 0;
  private settling = SETTLE;
  private poor = 0;
  private smooth = 0;
  private opening = 0;
  private failures: number[];
  private anchor: { index: number; fps: number } | null = null;
  /** Where the flight was when a screen went up over it. */
  private flight: { index: number; target: number } | null = null;
  private where = '';
  /** The frosted glass has been taken off a screen, and stays off until the next flight. Putting it back to see would show. */
  private bare = false;
  private drop: Governor['before'] = null;
  /** Where a screen before this flight ran slow, and how far down it took the scale. For the performance read-out. */
  before: { where: string; fps: number; from: number; to: number } | null = null;

  constructor(readonly levels: Level[]) {
    this.failures = levels.map(() => 0);
  }
  get level(): Level {
    const level = this.levels[this.index];
    return this.bare ? { ...level, frost: false } : level;
  }
  /** What it's doing, in a few words, for the performance read-out. */
  get note(): string {
    if (this.levels.length === 1) return 'fixed';
    const step = `step ${this.index + 1} of ${this.levels.length}`,
      held = this.target < REFRESH ? `, held to ${Math.round(this.target)} fps` : '';
    if (!this.index) return step + held;
    const wait = this.patience();
    return `${step}${held}, ${wait === Infinity ? 'staying here' : `sharper in ${Math.max(1, Math.ceil(wait - this.smooth))} s if smooth`}`;
  }

  /** A new flight: every level gets another chance, and soon. */
  fresh(): void {
    this.failures.fill(0);
    this.smooth = 0;
    this.opening = OPENING;
  }
  /**
   * The title or the results are up. They have a cost of their own, with frosted glass over a moving scene, which says nothing
   * about how the flight will go. Levels still move, so that they stay smooth, but the flight's own level is kept.
   */
  aside(where: string): void {
    this.where = where;
    if (this.flight) return;
    this.flight = { index: this.index, target: this.target };
    this.drop = null;
  }
  /** Flying again, from the level the last flight had. Returns true if the level has changed. */
  back(): boolean {
    const { flight, index, bare } = this;
    if (!flight) return false;
    this.before = this.drop;
    this.bare = false;
    this.flight = this.anchor = null;
    if (Math.abs(this.target - LOW_POWER) > 1.5) this.target = flight.target;
    // A screen that went smoothly may have earned the flight a better level, so that's kept
    if (index <= flight.index) return bare;
    return this.move(flight.index);
  }
  /** Ignore what comes next for a moment, after a pause or a jump somewhere new. */
  settle(): void {
    this.settling = SETTLE;
    this.time = this.frames = 0;
  }

  private patience(): number {
    const failed = this.failures[this.index - 1];
    if (!failed && this.opening > 0) return EAGER;
    return failed >= TRIES ? Infinity : PATIENCE * 3 ** failed;
  }
  private move(to: number): boolean {
    this.index = to;
    this.poor = this.smooth = 0;
    this.settle();
    return true;
  }

  /** One frame, in seconds. Returns true if the level has changed. */
  frame(seconds: number): boolean {
    if (this.levels.length === 1) return false;
    if (this.settling > 0) {
      this.settling -= seconds;
      return false;
    }
    this.time += seconds;
    this.frames++;
    if (this.time < READING) return false;
    const fps = this.frames / this.time;
    this.opening -= this.time;
    this.time = this.frames = 0;
    return this.judge(fps);
  }

  private judge(fps: number): boolean {
    if (this.target < REFRESH && fps > this.target * 1.15) this.target = fps >= REFRESH * GOOD ? REFRESH : fps; // whatever held it has gone
    if (fps >= this.target * GOOD) {
      this.poor = 0;
      this.anchor = null;
      this.smooth += READING;
      return this.index > 0 && this.smooth >= this.patience() && this.move(this.index - 1);
    }
    this.smooth = 0;
    if (fps >= this.target * POOR) {
      this.poor = 0;
      return false;
    }
    if (++this.poor < 2 && fps >= this.target * BAD) return false;
    return this.lower(fps);
  }

  private lower(fps: number): boolean {
    // Compare with where the trouble began, or with the last step that helped
    if (!this.anchor || fps > this.anchor.fps * 1.08) this.anchor = { index: this.index, fps };
    const last = this.levels.length - 1,
      steps = this.index - this.anchor.index;
    if (steps >= 3 || (steps > 0 && this.index === last)) {
      const { index, fps: held } = this.anchor;
      this.anchor = null;
      this.target = held;
      this.bare = false;
      return this.move(index);
    }
    if (this.index === last) return false;
    this.failures[this.index]++;
    if (this.flight) {
      this.drop ??= { where: this.where, fps, from: this.level.scale, to: 0 };
      this.drop.to = this.levels[this.index + 1].scale;
      this.bare ||= !this.levels[this.index + 1].frost;
    }
    return this.move(this.index + 1);
  }
}
