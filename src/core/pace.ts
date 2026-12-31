/**
 * Whether to draw at each refresh of the screen. In flight, always. While paused nothing moves, so the picture is redrawn
 * about ten times a second, which keeps a phone cooler. Times here are in milliseconds.
 */
const REST = 95, // a little under a tenth of a second, so that it lands on the sixth refresh and not the seventh
  /** The camera takes about this long to settle after a pause, a turn or a change. */
  SETTLE = 1000,
  /** Seconds. The game never moves on by more than this at once, however long a frame took. */
  MOST = 0.25;

export class Pace {
  private seen: number;
  private drawn: number;
  private awake = 0;
  private last = false;
  /** Whether the refresh before was drawn too. If not, the time since says nothing about how fast frames can come. */
  even = false;
  /** Seconds the last frame really took. The read-out goes by this, because what step() returns is held to a quarter of a second. */
  took = 0;

  constructor(now: number) {
    this.seen = this.drawn = now;
  }

  /** Something has changed that ought to be seen straight away. */
  wake(now: number): void {
    this.awake = now + SETTLE;
  }
  /** Leave out the time up to now, which was spent in the background. */
  skip(now: number): void {
    this.seen = this.drawn = now;
  }

  /**
   * Call at every refresh. Returns how many seconds to move on by, or 0 to leave the last picture up. "Still" means paused,
   * and "turning" that the camera is being dragged.
   */
  step(now: number, still: boolean, turning: boolean): number {
    if (now <= this.seen) return 0;
    if (!still || turning) this.wake(now);
    const draw = now < this.awake || now - this.drawn >= REST,
      // Flight moves on by one refresh however long the last picture was up, so resuming never looks like a long frame
      since = still ? now - this.drawn : now - this.seen;
    this.even = this.last;
    this.last = draw;
    this.seen = now;
    if (!draw) return 0;
    this.drawn = now;
    this.took = since / 1000;
    return Math.min(this.took, MOST);
  }
}
