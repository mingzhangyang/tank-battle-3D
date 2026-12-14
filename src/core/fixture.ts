import type { Command } from './types';

/** The single source of the deterministic T1 fixture seed (game, lab and tests). */
export const FIXTURE_SEED = 20261214;
export const FIXTURE_REVISION = 't1-meadow-v4-environment-art';

/** Repeating cardinal movement with constant fire, used by the lab and determinism tests. */
export function scriptedCommand(tick: number, seed = FIXTURE_SEED): Command {
  return { direction: Math.floor(tick / 96 + (seed % 4)) % 4, fire: true };
}
