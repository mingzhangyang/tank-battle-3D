/** Board tile codes: open ground, brick, steel, water and the friendly base (depot). */
export type TileKind = '.' | 'b' | 's' | 'w' | 'A';
/** A tile kind, or '#' for the out-of-bounds board edge. */
export type HitKind = TileKind | '#';
export const TILE_KINDS: readonly TileKind[] = ['.', 'b', 's', 'w', 'A'];
const TANK_BLOCKERS: readonly HitKind[] = ['b', 's', 'w', 'A'];
const SHOT_BLOCKERS: readonly HitKind[] = ['b', 's', 'A'];
/** Hulls cannot enter brick, steel, water or the base. */
export const blocksTank = (kind: HitKind) => TANK_BLOCKERS.includes(kind);
/** Shots stop at brick, steel and the base; water lets them pass. */
export const blocksShot = (kind: HitKind) => SHOT_BLOCKERS.includes(kind);

/** Serializable, render-independent map description. */
export type MapDefinition = {
  id: string;
  name: string;
  width: number;
  height: number;
  /** One string per row (z), one tile code per column (x). */
  rows: readonly string[];
  /** World-space centre of the player spawn. */
  playerSpawn: { x: number; z: number };
  /** Decorative dirt paths drawn on the ground; no gameplay effect. */
  paths?: { columns?: readonly number[]; rows?: readonly number[] };
};
