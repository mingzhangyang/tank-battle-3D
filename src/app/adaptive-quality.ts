import type { Tier } from '../render/quality';

const TIERS_ASCENDING: Tier[] = ['low', 'balanced', 'high'];
/** Frame-time target per tier in ms. */
export const frameTarget = (tier: Tier) => (tier === 'high' ? 16.7 : 33.3);

/**
 * Auto quality with hysteresis: step down after sustained slow frames (~2.2 s over budget),
 * step back up (never above the device's initial tier) after ~12 s of comfortably fast frames.
 */
export class AdaptiveQuality {
  private slowTime = 0;
  private fastTime = 0;
  constructor(readonly initialTier: Tier) {}
  reset() {
    this.slowTime = this.fastTime = 0;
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
    if (this.slowTime > 2200 && current !== 'low') return TIERS_ASCENDING[i - 1];
    if (this.fastTime > 12000 && i < TIERS_ASCENDING.indexOf(this.initialTier))
      return TIERS_ASCENDING[i + 1];
    return null;
  }
}
