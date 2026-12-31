/** How smoothly frames are arriving. Nothing here draws or decides anything; it only counts. */

/** The latest frames, for a live reading. */
export class RecentFrames {
  private readonly ms: Float32Array;
  private at = 0;
  private count = 0;

  constructor(size = 120) {
    this.ms = new Float32Array(size);
  }

  push(ms: number): void {
    this.ms[this.at] = ms;
    this.at = (this.at + 1) % this.ms.length;
    this.count = Math.min(this.count + 1, this.ms.length);
  }

  most(): number {
    return this.ms.slice(0, this.count).reduce((a, b) => Math.max(a, b), 0);
  }

  read(): { fps: number; typical: number; slow: number } {
    if (!this.count) return { fps: 0, typical: 0, slow: 0 };
    const sorted = this.ms.slice(0, this.count).sort(),
      total = sorted.reduce((a, b) => a + b, 0);
    return {
      fps: (1000 * this.count) / total,
      typical: sorted[Math.floor((this.count - 1) * 0.5)],
      slow: sorted[Math.floor((this.count - 1) * 0.95)],
    };
  }
}

const BIN = 0.1,
  BINS = 2500;
/**
 * Any number of times, sorted into slots a tenth of a millisecond wide, so there's no need to keep them all. The few too long for
 * the slots are kept as they are, so that a freeze reads as long as it was.
 */
class Slots {
  private readonly bins = new Uint32Array(BINS);
  private readonly long: number[] = [];
  count = 0;
  most = 0;

  push(ms: number): void {
    const slot = Math.max(0, Math.floor(ms / BIN));
    if (slot < BINS) this.bins[slot]++;
    else this.long.push(ms);
    this.count++;
    this.most = Math.max(this.most, ms);
  }
  /** What this share of them came in under. It's the middle of a slot, so it's held to the longest there has been. */
  at(share: number): number {
    let left = this.count * share;
    for (let i = 0; i < BINS; i++) if ((left -= this.bins[i]) <= 0) return Math.min((i + 0.5) * BIN, this.most);
    return this.long.sort((a, b) => a - b)[Math.max(0, Math.ceil(left) - 1)] ?? this.most;
  }
}

/** What a frame spent its time on, not counting the graphics chip, which a phone won't tell us about. */
export interface Work {
  /** All of the script, in milliseconds. */
  script: number;
  /** How much of that went on building the world ahead. */
  building: number;
  /** Shaders prepared. There should never be any in flight. */
  shaders: number;
}
/** A frame that was slow to come, and where the jet was. */
export interface Stutter extends Work {
  at: number;
  ms: number;
  where: string;
}
const IDLE: Work = { script: 0, building: 0, shaders: 0 },
  /** Anything longer than this has missed a turn at 60 a second. */
  SLOW = 25,
  /** Slow frames within this many seconds of each other are one stutter. */
  SAME = 2,
  WORST = 3;

/** The moment the picture changed quality, and how things were going just before. */
export interface Move {
  at: number;
  from: string;
  to: string;
  fps: number;
  /** The longest the script took on any one frame, in milliseconds. */
  work: number;
}

/** A whole flight, however long, without keeping every frame. */
export class FlightFrames {
  private readonly times = new Slots();
  private readonly building = new Slots();
  private shaders = 0;
  private seconds = 0;
  private sharp = 0;
  /** Frames that took longer than two screen refreshes, than 50 ms and than 100 ms. */
  private readonly over = [0, 0, 0];
  private least = Infinity;
  private changes = 0;
  private last = 0;
  private look = '';
  private readonly before = new RecentFrames();
  private readonly worked = new RecentFrames();
  private readonly minutes: { frames: number; seconds: number }[] = [];
  readonly moves: Move[] = [];
  /** The worst few, worst first. */
  readonly stutters: Stutter[] = [];

  /** "Enough" is the drawing scale worth holding on to. */
  constructor(readonly enough = 1.28) {}

  /** "Look" names the quality the frame was drawn at. "Where" is only asked for when the frame was slow. */
  push(ms: number, scale: number, look = '', work = IDLE, where = () => ''): void {
    if (this.look && look !== this.look) {
      const { fps } = this.before.read();
      this.moves.push({ at: this.seconds, from: this.look, to: look, fps, work: this.worked.most() });
    }
    this.look = look;
    this.before.push(ms);
    this.worked.push(work.script);
    this.building.push(work.building);
    this.shaders += Math.max(0, work.shaders);
    const minute = (this.minutes[Math.floor(this.seconds / 60)] ??= { frames: 0, seconds: 0 });
    minute.frames++;
    minute.seconds += ms / 1000;
    this.times.push(ms);
    this.seconds += ms / 1000;
    [33.4, 50, 100].forEach((limit, i) => (this.over[i] += +(ms > limit)));
    if (ms > SLOW) this.stutter({ ...work, ms, at: this.seconds, where: where() });
    if (scale >= this.enough - 0.001) this.sharp += ms / 1000;
    if (this.last && this.last !== scale) this.changes++;
    this.last = scale;
    this.least = Math.min(this.least, scale);
  }

  private stutter(s: Stutter): void {
    const { stutters } = this,
      same = stutters.findIndex((v) => s.at - v.at < SAME);
    if (same >= 0) {
      if (stutters[same].ms >= s.ms) return;
      stutters.splice(same, 1);
    }
    stutters.push(s);
    stutters.sort((a, b) => b.ms - a.ms);
    if (stutters.length > WORST) stutters.pop();
  }

  read() {
    const { times, seconds, building } = this,
      frames = times.count;
    if (!frames) return null;
    return {
      seconds,
      fps: frames / seconds,
      typical: times.at(0.5),
      slow: times.at(0.95),
      /** What 99 in 100 frames came in under, then 999 in 1,000, and the longest of all. */
      worst: [times.at(0.99), times.at(0.999), times.most],
      over: [...this.over],
      building: [building.at(0.999), building.most],
      shaders: this.shaders,
      /** Share of frames that took longer than two screen refreshes. */
      late: this.over[0] / frames,
      /** Share of the time spent at the wanted scale or sharper. */
      sharp: this.sharp / seconds,
      least: this.least,
      changes: this.changes,
      /** The frame rate in each minute that was flown for at least half of it. A phone that gets hot slows down over time. */
      minutes: this.minutes.filter((m) => m.seconds > 30).map((m) => m.frames / m.seconds),
    };
  }
}
