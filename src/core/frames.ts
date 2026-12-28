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

  /** "Enough" is the drawing scale worth holding on to. */
  constructor(readonly enough = 1.28) {}

  push(ms: number, scale: number): void {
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
    };
  }
}
