import { route } from '../ai/combat';
import { loadMap } from './loader';
import { MEADOW } from './meadow';
import type { MapDefinition } from './schema';

export function parseField(raw: string): MapDefinition {
  if (raw.length > 4096) throw Error('Field file exceeds 4096 characters.');
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw Error('Invalid JSON.');
  }
  if (
    data?.version !== 1 ||
    typeof data.name !== 'string' ||
    !/^[^\x00-\x1f]{1,18}$/u.test(data.name.trim()) ||
    !Array.isArray(data.rows) ||
    data.rows.length !== 13 ||
    data.rows.some((r: unknown) => typeof r !== 'string' || !/^[.bswA]{13}$/.test(r))
  )
    throw Error('Expected version 1, a name (1–18 characters) and 13 rows of 13 tiles.');
  const field = { ...MEADOW, id: 'custom', name: data.name.trim(), rows: data.rows };
  const grid = loadMap(field);
  for (const lane of field.enemySpawns ?? []) {
    const end = route(grid, lane, field.playerSpawn).at(-1);
    if (end?.x !== field.playerSpawn.x || end.z !== field.playerSpawn.z)
      throw Error('Leave a clear route from each enemy to the player.');
  }
  return field;
}
