// The player's graphics choice. Diagnostic routes keep their own fixed quality and never use it.
import { isTier, type Tier } from '../render/quality';

export const QUALITY_KEY = 'pocket-battlefield.quality.v1';

/** The saved fixed tier, or null for Auto, a malformed value or unavailable storage. */
export function readQuality(): Tier | null {
  try {
    const saved = localStorage.getItem(QUALITY_KEY);
    return isTier(saved) ? saved : null;
  } catch {
    return null;
  }
}

export function saveQuality(tier: Tier | null) {
  try {
    if (tier) localStorage.setItem(QUALITY_KEY, tier);
    else localStorage.removeItem(QUALITY_KEY);
  } catch {
    // The choice still applies to this session.
  }
}
