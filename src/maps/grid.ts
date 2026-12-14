import { blocksShot, FULL_BRICK, type HitKind, type Quarter, type TileKind } from './schema';

export type Cell = { x: number; z: number; kind: TileKind; brickMask: number };
/** Decorative ground paths (render-only metadata carried with the grid). */
export type GroundPaths = { columns: readonly number[]; rows: readonly number[] };

/** Mutable per-World tile grid. Owned by one World; never shared between worlds. */
export class TileGrid {
  /** Incremented on every tile change so renderers/navigation can detect edits. */
  version = 0;
  private tiles: TileKind[];
  private masks: Uint8Array;
  private readonly initialMasks: Uint8Array;
  private blockers: Cell[] | null = null;
  constructor(
    readonly width: number,
    readonly height: number,
    tiles: readonly TileKind[],
    readonly paths: GroundPaths = { columns: [], rows: [] },
    readonly id = 'meadow',
    initialMasks: readonly { x: number; z: number; mask: number }[] = [],
  ) {
    if (tiles.length !== width * height) throw new Error('Tile count does not match map size');
    this.tiles = tiles.slice();
    this.masks = Uint8Array.from(tiles, (kind) => (kind === 'b' ? FULL_BRICK : 0));
    for (const { x, z, mask } of initialMasks) this.setBrickMask(x, z, mask);
    this.initialMasks = this.masks.slice();
  }
  inBounds(x: number, z: number) {
    return (
      Number.isInteger(x) &&
      Number.isInteger(z) &&
      x >= 0 &&
      z >= 0 &&
      x < this.width &&
      z < this.height
    );
  }
  /** Tile at integer cell (x, z); '#' outside the board. */
  get(x: number, z: number): HitKind {
    return this.inBounds(x, z) ? this.tiles[z * this.width + x] : '#';
  }
  set(x: number, z: number, kind: TileKind) {
    if (!this.inBounds(x, z)) throw new RangeError('Tile out of bounds: ' + x + ',' + z);
    const i = z * this.width + x;
    if (this.tiles[i] === kind) return;
    this.tiles[i] = kind;
    this.masks[i] = kind === 'b' ? FULL_BRICK : 0;
    this.blockers = null;
    this.version++;
  }
  /** Authored occupancy, including initial partial bricks; read-only art metadata. */
  initialBrickMask(x: number, z: number) {
    return this.inBounds(x, z) ? this.initialMasks[z * this.width + x] : 0;
  }
  /** Zero for non-brick cells. */
  brickMask(x: number, z: number) {
    return this.inBounds(x, z) ? this.masks[z * this.width + x] : 0;
  }
  setBrickMask(x: number, z: number, mask: number) {
    if (this.get(x, z) !== 'b') throw new Error('Expected brick at ' + x + ',' + z);
    if (!Number.isInteger(mask) || mask < 0 || mask > FULL_BRICK)
      throw new RangeError('Invalid brick mask: ' + mask);
    if (mask === 0) {
      this.set(x, z, '.');
      return;
    }
    const i = z * this.width + x;
    if (this.masks[i] === mask) return;
    this.masks[i] = mask;
    this.blockers = null;
    this.version++;
  }
  breakQuarter(x: number, z: number, quarter: Quarter) {
    const mask = this.brickMask(x, z);
    if (!(mask & (1 << quarter))) return false;
    this.setBrickMask(x, z, mask & ~(1 << quarter));
    return true;
  }
  /** All cells in row-major order (z, then x). */
  cells(): Cell[] {
    const out: Cell[] = [];
    for (let z = 0; z < this.height; z++)
      for (let x = 0; x < this.width; x++) {
        const i = z * this.width + x;
        out.push({ x, z, kind: this.tiles[i], brickMask: this.masks[i] });
      }
    return out;
  }
  /** Shot-blocking cells in row-major order; cached until the next edit. */
  shotBlockers(): readonly Cell[] {
    return (this.blockers ??= this.cells().filter((c) => blocksShot(c.kind)));
  }
}
