import tokens from '../../art/design-tokens.json';

/** Graphics tier names and their budgets (design tokens are the single source). */
export type Tier = keyof typeof tokens.quality;
export const TIERS = tokens.quality;
export const isTier = (x: string | null): x is Tier =>
  x === 'high' || x === 'balanced' || x === 'low';
/** Real shadows on high/balanced, contact blobs only on low. */
export const shadowsEnabled = (tier: Tier) => tier !== 'low';
export const shadowMapSize = (tier: Tier) => (tier === 'high' ? 2048 : 1024);
