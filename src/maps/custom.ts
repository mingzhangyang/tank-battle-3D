import { SPAWN_CLEARANCE } from '../core/rules';
import { route } from '../ai/combat';
import { loadMap } from './loader';
import { MEADOW } from './meadow';
import type { MapDefinition } from './schema';

export const missions = {
  clear: undefined,
  hold: { type: 'hold', seconds: 55 },
  blitz: { type: 'blitz', seconds: 120 },
} as const;

export type Draft = { name: string; rows: string[]; mission: keyof typeof missions };

export function toDraft(field: MapDefinition): Draft {
  const rows = [...field.rows];
  function mark({ x, z }: MapDefinition['playerSpawn'], code: string) {
    const i = Math.floor(z),
      j = Math.floor(x);
    rows[i] = rows[i].slice(0, j) + code + rows[i].slice(j + 1);
  }
  mark(field.playerSpawn, 'P');
  field.enemySpawns?.forEach((p) => mark(p, 'E'));
  return { name: field.name, rows, mission: field.objective?.type ?? 'clear' };
}

export class SpawnError extends Error {
  constructor(
    readonly lane: MapDefinition['playerSpawn'],
    reason: string,
  ) {
    super('Enemy at column ' + Math.ceil(lane.x) + ', row ' + Math.ceil(lane.z) + ' ' + reason);
  }
}

export function parseField(raw: string): MapDefinition {
  if (raw.length > 4096) throw Error('Field file exceeds 4096 characters.');
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw Error('Invalid JSON.');
  }
  const legacy = data?.version === 1;
  const pattern = legacy ? /^[.bswA]{13}$/ : /^[.bswAPE]{13}$/;
  if (
    (!legacy && data?.version !== 2) ||
    typeof data.name !== 'string' ||
    !/^[^\x00-\x1f]{1,18}$/u.test(data.name.trim()) ||
    !Array.isArray(data.rows) ||
    data.rows.length !== 13 ||
    data.rows.some((r: unknown) => typeof r !== 'string' || !pattern.test(r))
  )
    throw Error('Expected version 1 or 2, a name (1–18 characters) and 13 rows of 13 tiles.');
  const field: MapDefinition = { ...MEADOW, id: 'custom', name: data.name.trim(), rows: data.rows };
  if (!legacy) {
    const mission = data.mission;
    if (mission !== 'clear' && mission !== 'hold' && mission !== 'blitz')
      throw Error('Unknown mission.');
    field.objective = missions[mission as keyof typeof missions];
    const players: MapDefinition['playerSpawn'][] = [],
      enemies: MapDefinition['playerSpawn'][] = [];
    field.rows = field.rows.map((row, z) =>
      row.replace(/[PE]/g, (code, x) => {
        const list = code === 'P' ? players : enemies;
        list.push({ x: x + 0.5, z: z + 0.5 });
        return '.';
      }),
    );
    if (players.length !== 1) throw Error('Place exactly one player (P).');
    if (!enemies.length || enemies.length > 6) throw Error('Place 1–6 enemy spawns (E).');
    if (!field.rows.some((row) => row.includes('A')))
      throw Error('Place the depot with Move depot (A).');
    for (const lane of enemies) {
      if (Math.hypot(lane.x - players[0].x, lane.z - players[0].z) <= SPAWN_CLEARANCE)
        throw new SpawnError(lane, 'is too close to P. Move E or P farther apart.');
    }
    field.playerSpawn = players[0];
    field.enemySpawns = enemies;
  }
  const grid = loadMap(field);
  for (const lane of field.enemySpawns ?? []) {
    const end = route(grid, lane, field.playerSpawn).at(-1);
    if (end?.x !== field.playerSpawn.x || end.z !== field.playerSpawn.z)
      throw new SpawnError(lane, 'is blocked. Paint a ground path to P.');
  }
  return field;
}
