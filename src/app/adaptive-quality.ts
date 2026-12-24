import type { Tier } from '../render/quality';

const TIERS_ASCENDING: Tier[] = ['low', 'balanced', 'high'];
/** Frame-time target per tier in ms. */
export const frameTarget = (tier: Tier) => (tier === 'high' ? 16.7 : 33.3);

/**
 * Auto quality with hysteresis: step down after sustained slow frames (~2.2 s over budget),
 * step back up (never above the device's initial tier) after ~12 s of comfortably fast frames.
 * A tier that fails again after an automatic step up is not retried, so a device sitting between
 * two tiers settles on the lower one instead of alternating.
 */
export class AdaptiveQuality {
  private slowTime = 0;
  private fastTime = 0;
  private ceiling: Tier;
  private promoted: Tier | null = null;
  constructor(readonly initialTier: Tier) {
    this.ceiling = initialTier;
  }
  /** Clears the timers for a new field or tier; keeps what the device has already failed. */
  reset() {
    this.slowTime = this.fastTime = 0;
  }
  /** Starts over from the initial tier, when the player picks a quality setting. */
  restart() {
    this.reset();
    this.ceiling = this.initialTier;
    this.promoted = null;
  }
  /** Feeds one frame time; returns the tier to switch to, or null to stay. */
  sample(ms: number, current: Tier): Tier | null {
    // A single suspend/compile stall is not sustained pressure.
    if (!Number.isFinite(ms) || ms <= 0) return null;
    ms = Math.min(ms, 250);
    const target = frameTarget(current);
    this.slowTime = ms > target * 1.18 ? this.slowTime + ms : Math.max(0, this.slowTime - ms * 2);
    this.fastTime =
      ms < (current === 'balanced' ? frameTarget('high') * 1.1 : target * 0.78)
        ? this.fastTime + ms
        : 0;
    const i = TIERS_ASCENDING.indexOf(current);
    if (this.slowTime > 2200 && current !== 'low') {
      const lower = TIERS_ASCENDING[i - 1];
      if (current === this.promoted) this.ceiling = lower;
      return lower;
    }
    if (this.fastTime > 12000 && i < TIERS_ASCENDING.indexOf(this.ceiling))
      return (this.promoted = TIERS_ASCENDING[i + 1]);
    return null;
  }
}
