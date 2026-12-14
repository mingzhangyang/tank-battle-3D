import { HZ } from './rules';

/** Fixed-step accumulator with bounded catch-up (at most five ticks per frame). */
export class FixedClock {
  remainder = 0;
  reset() {
    this.remainder = 0;
  }
  advance(seconds: number, step: () => void) {
    const dt = 1 / HZ;
    this.remainder += Math.max(0, Math.min(seconds, 5 * dt));
    let n = 0;
    while (this.remainder + 1e-10 >= dt && n < 5) {
      this.remainder = Math.max(0, this.remainder - dt);
      step();
      n++;
    }
    if (n === 5 && this.remainder >= dt) this.remainder %= dt;
    return this.remainder / dt;
  }
}
