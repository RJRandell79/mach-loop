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

/** The moment the picture changed quality, and how things were going just before. */
export interface Move {
  at: number;
  from: string;
  to: string;
  fps: number;
  /** The longest the script took on any one frame, in milliseconds. */
  work: number;
}

/** A whole flight, however long, without keeping every frame. Times are sorted into slots a tenth of a millisecond wide. */
export class FlightFrames {
  private readonly bins = new Uint32Array(BINS);
  private frames = 0;
  private seconds = 0;
  private sharp = 0;
  private late = 0;
  private least = Infinity;
  private changes = 0;
  private last = 0;
  private look = '';
  private readonly before = new RecentFrames();
  private readonly worked = new RecentFrames();
  private readonly minutes: { frames: number; seconds: number }[] = [];
  readonly moves: Move[] = [];

  /** "Enough" is the drawing scale worth holding on to. */
  constructor(readonly enough = 1.28) {}

  /** "Look" names the quality the frame was drawn at, and "work" is how long the script took over it. */
  push(ms: number, scale: number, look = '', work = 0): void {
    if (this.look && look !== this.look) {
      const { fps } = this.before.read();
      this.moves.push({ at: this.seconds, from: this.look, to: look, fps, work: this.worked.most() });
    }
    this.look = look;
    this.before.push(ms);
    this.worked.push(work);
    const minute = (this.minutes[Math.floor(this.seconds / 60)] ??= { frames: 0, seconds: 0 });
    minute.frames++;
    minute.seconds += ms / 1000;
    this.bins[Math.min(BINS - 1, Math.floor(ms / BIN))]++;
    this.frames++;
    this.seconds += ms / 1000;
    if (scale >= this.enough - 0.001) this.sharp += ms / 1000;
    if (ms > 33.4) this.late++;
    if (this.last && this.last !== scale) this.changes++;
    this.last = scale;
    this.least = Math.min(this.least, scale);
  }

  private at(share: number): number {
    let left = this.frames * share;
    for (let i = 0; i < BINS; i++) if ((left -= this.bins[i]) <= 0) return (i + 0.5) * BIN;
    return BINS * BIN;
  }

  read() {
    const { frames, seconds } = this;
    if (!frames) return null;
    return {
      seconds,
      fps: frames / seconds,
      typical: this.at(0.5),
      slow: this.at(0.95),
      /** Share of frames that took longer than two screen refreshes. */
      late: this.late / frames,
      /** Share of the time spent at the wanted scale or sharper. */
      sharp: this.sharp / seconds,
      least: this.least,
      changes: this.changes,
      /** The frame rate in each minute that was flown for at least half of it. A phone that gets hot slows down over time. */
      minutes: this.minutes.filter((m) => m.seconds > 30).map((m) => m.frames / m.seconds),
    };
  }
}
