import { blocked } from '../core/collision';
import { RADIUS, SPAWN_CLEARANCE } from '../core/rules';
import { TileGrid } from './grid';
import { FULL_BRICK, TILE_KINDS, type MapDefinition, type TileKind } from './schema';

const isTile = (c: string): c is TileKind => (TILE_KINDS as readonly string[]).includes(c);

/** Validate structure before constructing a grid or checking hull clearance. */
function inspectMap(def: MapDefinition) {
  const errors: string[] = [];
  if (!def || typeof def !== 'object') return { errors: ['expected map object'], grid: null };
  if (!Array.isArray(def.rows) || def.rows.some((row) => typeof row !== 'string'))
    return { errors: ['rows must be strings'], grid: null };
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
  const bases = def.rows.reduce((n, row) => n + Array.from(row).filter((c) => c === 'A').length, 0);
  if (bases === 0) errors.push('map has no base tile A');
  if (bases > 1) errors.push('map must have exactly one base tile A');
  if (
    !def.playerSpawn ||
    !Number.isFinite(def.playerSpawn.x) ||
    !Number.isFinite(def.playerSpawn.z)
  )
    return { errors: [...errors, 'player spawn must have finite x and z'], grid: null };
  const { x, z } = def.playerSpawn;
  if (!(x > 0 && z > 0 && x < def.width && z < def.height))
    errors.push('player spawn is outside the board');
  else if (def.rows[Math.floor(z)]?.[Math.floor(x)] !== '.')
    errors.push('player spawn is not on open ground');
  const masks = def.brickMasks ?? [];
  if (!Array.isArray(masks)) return { errors: [...errors, 'invalid brick masks'], grid: null };
  const seen = new Set<string>();
  for (const entry of masks) {
    if (
      !entry ||
      !Number.isInteger(entry.x) ||
      !Number.isInteger(entry.z) ||
      def.rows[entry.z]?.[entry.x] !== 'b' ||
      !Number.isInteger(entry.mask) ||
      entry.mask < 1 ||
      entry.mask > FULL_BRICK
    ) {
      errors.push('invalid brick mask entry');
      continue;
    }
    const key = entry.x + ',' + entry.z;
    if (seen.has(key)) errors.push('duplicate brick mask at ' + key);
    seen.add(key);
  }
  for (const [indices, limit] of [
    [def.paths?.columns, def.width],
    [def.paths?.rows, def.height],
  ] as const) {
    if (
      indices !== undefined &&
      (!Array.isArray(indices) || indices.some((i) => !Number.isInteger(i) || i < 0 || i >= limit))
    )
      errors.push('invalid decorative path index');
  }
  if (def.enemySpawns !== undefined && !Array.isArray(def.enemySpawns))
    errors.push('enemySpawns must be an array');
  if (errors.length) return { errors, grid: null };
  const grid = new TileGrid(
    def.width,
    def.height,
    def.rows.flatMap((row) => Array.from(row) as TileKind[]),
    { columns: [...(def.paths?.columns ?? [])], rows: [...(def.paths?.rows ?? [])] },
  );
  for (const entry of masks) grid.setBrickMask(entry.x, entry.z, entry.mask);
  const enemies: { x: number; z: number }[] = [];
  for (const spawn of def.enemySpawns ?? []) {
    if (
      !spawn ||
      !Number.isFinite(spawn.x) ||
      !Number.isFinite(spawn.z) ||
      grid.get(Math.floor(spawn.x), Math.floor(spawn.z)) !== '.' ||
      blocked(grid, spawn.x, spawn.z)
    ) {
      errors.push('enemy spawn hull must be on clear open ground');
      continue;
    }
    if (Math.hypot(spawn.x - x, spawn.z - z) <= SPAWN_CLEARANCE)
      errors.push('enemy spawn is too close to the player');
    if (enemies.some((s) => Math.hypot(s.x - spawn.x, s.z - spawn.z) < 2 * RADIUS))
      errors.push('enemy spawn hulls overlap');
    enemies.push(spawn);
  }
  if (blocked(grid, x, z)) {
    errors.push('player spawn hull overlaps the board edge or tank-blocking terrain');
    return { errors, grid: null };
  }
  return { errors, grid: errors.length ? null : grid };
}

/** Returns structural and spawn-clearance problems; empty means valid. */
export function validateMap(def: MapDefinition): string[] {
  return inspectMap(def).errors;
}

/** Validates a definition and builds a fresh, independently mutable grid for one World. */
export function loadMap(def: MapDefinition): TileGrid {
  const { errors, grid } = inspectMap(def);
  if (!grid) throw new Error('Invalid map ' + (def?.id ?? '?') + ': ' + errors.join('; '));
  return grid;
}
