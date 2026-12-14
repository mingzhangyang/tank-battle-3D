import { blocksShot, type HitKind, type TileKind } from './schema';

export type Cell = { x: number; z: number; kind: TileKind };
/** Decorative ground paths (render-only metadata carried with the grid). */
export type GroundPaths = { columns: readonly number[]; rows: readonly number[] };

/** Mutable per-World tile grid. Owned by one World; never shared between worlds. */
export class TileGrid {
  /** Incremented on every tile change so renderers/navigation can detect edits. */
  version = 0;
  private tiles: TileKind[];
  private blockers: Cell[] | null = null;
  constructor(
    readonly width: number,
    readonly height: number,
    tiles: readonly TileKind[],
    readonly paths: GroundPaths = { columns: [], rows: [] },
  ) {
    if (tiles.length !== width * height) throw new Error('Tile count does not match map size');
    this.tiles = tiles.slice();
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
    this.blockers = null;
    this.version++;
  }
  /** All cells in row-major order (z, then x). */
  cells(): Cell[] {
    const out: Cell[] = [];
    for (let z = 0; z < this.height; z++)
      for (let x = 0; x < this.width; x++) out.push({ x, z, kind: this.tiles[z * this.width + x] });
    return out;
  }
  /** Shot-blocking cells in row-major order; cached until the next edit. */
  shotBlockers(): readonly Cell[] {
    return (this.blockers ??= this.cells().filter((c) => blocksShot(c.kind)));
  }
}
