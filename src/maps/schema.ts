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

/** Quarter occupancy bits, ordered north-west, north-east, south-west, south-east. */
export const FULL_BRICK = 15;
export const QUARTERS = [0, 1, 2, 3] as const;
export type Quarter = (typeof QUARTERS)[number];
export const quarterX = (q: Quarter) => (q % 2) * 0.5;
export const quarterZ = (q: Quarter) => Math.floor(q / 2) * 0.5;

/** Serializable, render-independent map description. */
export type MapDefinition = {
  objective?: { type: 'hold' | 'blitz'; seconds: number };
  id: string;
  name: string;
  width: number;
  height: number;
  /** One string per row (z), one tile code per column (x). */
  rows: readonly string[];
  /** World-space centre of the player spawn. */
  playerSpawn: { x: number; z: number };
  /** Optional non-empty initial occupancy masks for brick tiles. */
  brickMasks?: readonly { x: number; z: number; mask: number }[];
  /** Optional initial proxy positions, also used as spawn lanes in T3. */
  enemySpawns?: readonly { x: number; z: number }[];
  /** Decorative dirt paths drawn on the ground; no gameplay effect. */
  paths?: { columns?: readonly number[]; rows?: readonly number[] };
};
