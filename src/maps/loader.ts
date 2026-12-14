import { blocked } from '../core/collision';
import { TileGrid } from './grid';
import { TILE_KINDS, type MapDefinition, type TileKind } from './schema';

const isTile = (c: string): c is TileKind => (TILE_KINDS as readonly string[]).includes(c);

/** Validate structure before constructing a grid or checking hull clearance. */
function inspectMap(def: MapDefinition) {
  const errors: string[] = [];
  if (!Number.isInteger(def.width) || def.width < 1)
    errors.push('width must be a positive integer');
  if (!Number.isInteger(def.height) || def.height < 1)
    errors.push('height must be a positive integer');
  if (def.rows.length !== def.height)
    errors.push('expected ' + def.height + ' rows, found ' + def.rows.length);
  def.rows.forEach((row, z) => {
    if (row.length !== def.width)
      errors.push('row ' + z + ': expected ' + def.width + ' tiles, found ' + row.length);
    for (const c of row)
      if (!isTile(c)) errors.push('row ' + z + ': unknown tile ' + JSON.stringify(c));
  });
  if (!def.rows.some((row) => row.includes('A'))) errors.push('map has no base tile A');
  const { x, z } = def.playerSpawn;
  if (!(x > 0 && z > 0 && x < def.width && z < def.height))
    errors.push('player spawn is outside the board');
  else if (def.rows[Math.floor(z)]?.[Math.floor(x)] !== '.')
    errors.push('player spawn is not on open ground');
  if (errors.length) return { errors, grid: null };
  const grid = new TileGrid(
    def.width,
    def.height,
    def.rows.flatMap((row) => Array.from(row) as TileKind[]),
    { columns: def.paths?.columns ?? [], rows: def.paths?.rows ?? [] },
  );
  if (blocked(grid, x, z)) {
    errors.push('player spawn hull overlaps the board edge or tank-blocking terrain');
    return { errors, grid: null };
  }
  return { errors, grid };
}

/** Returns structural and spawn-clearance problems; empty means valid. */
export function validateMap(def: MapDefinition): string[] {
  return inspectMap(def).errors;
}

/** Validates a definition and builds a fresh, independently mutable grid for one World. */
export function loadMap(def: MapDefinition): TileGrid {
  const { errors, grid } = inspectMap(def);
  if (!grid) throw new Error('Invalid map ' + def.id + ': ' + errors.join('; '));
  return grid;
}
