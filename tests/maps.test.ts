import { describe, expect, it } from 'vitest';
import { World } from '../src/core/world';
import { blocked, firstHit } from '../src/core/collision';
import { RADIUS, SPEED } from '../src/core/rules';
import { loadMap, validateMap } from '../src/maps/loader';
import { MEADOW } from '../src/maps/meadow';
import { STAGES } from '../src/maps/campaign';
import { route } from '../src/ai/combat';
import type { MapDefinition } from '../src/maps/schema';

const withRows = (rows: string[], extra: Partial<MapDefinition> = {}): MapDefinition => ({
  ...MEADOW,
  rows,
  ...extra,
});

describe('map schema, loader and per-World grids', () => {
  it('accepts the meadow fixture', () => {
    expect(validateMap(MEADOW)).toEqual([]);
  });
  it('rejects malformed maps', () => {
    expect(validateMap(withRows(MEADOW.rows.slice(1)))).toContain('expected 13 rows, found 12');
    expect(validateMap(withRows([...MEADOW.rows.slice(0, 12), '.....bAb....']))).toContain(
      'row 12: expected 13 tiles, found 12',
    );
    expect(validateMap(withRows([...MEADOW.rows.slice(0, 12), '.....bAbX....'])).join()).toMatch(
      /unknown tile "X"/,
    );
    expect(validateMap(withRows([...MEADOW.rows.slice(0, 12), '.....b.b.....']))).toContain(
      'map has no base tile A',
    );
    expect(validateMap({ ...MEADOW, playerSpawn: { x: 6.5, z: 12.5 } })).toContain(
      'player spawn is not on open ground',
    );
    expect(() => loadMap(withRows([]))).toThrow(/Invalid map meadow/);
  });
  it.each([
    { name: 'left edge', x: 0.1, z: 0.5 },
    { name: 'right edge', x: 12.9, z: 0.5 },
    { name: 'top edge', x: 0.5, z: 0.1 },
    { name: 'bottom edge', x: 0.5, z: 12.9 },
    { name: 'board corner', x: 0.1, z: 0.1 },
    { name: 'brick', x: 1.8, z: 1.5 },
    { name: 'steel', x: 5.8, z: 1.5 },
    { name: 'water', x: 0.8, z: 3.5 },
    { name: 'base', x: 6.5, z: 11.8 },
    { name: 'diagonal brick corner', x: 1.8, z: 0.8 },
  ])('rejects a spawn hull overlapping $name', ({ x, z }) => {
    const map = { ...MEADOW, enemySpawns: undefined, playerSpawn: { x, z } };
    expect(MEADOW.rows[Math.floor(z)][Math.floor(x)]).toBe('.');
    expect(validateMap(map)).toContain(
      'player spawn hull overlaps the board edge or tank-blocking terrain',
    );
    expect(() => loadMap(map)).toThrow(/player spawn hull overlaps/);
    expect(() => new World(1, 0, { map })).toThrow(/player spawn hull overlaps/);
  });
  it.each([
    { name: 'board corner tangency', x: RADIUS, z: RADIUS, direction: 1 },
    { name: 'brick tangency', x: 2 - RADIUS, z: 1.5, direction: 3 },
    { name: 'clear diagonal corner', x: 1.65, z: 0.65, direction: 0 },
  ])('accepts a clear spawn at $name', ({ x, z, direction }) => {
    const map = { ...MEADOW, enemySpawns: undefined, playerSpawn: { x, z } };
    expect(validateMap(map)).toEqual([]);
    const world = new World(1, 0, { map });
    expect(blocked(world.map, x, z)).toBe(false);
    expect(world.move(world.player, direction, SPEED)).toBe(true);
  });
  it('gives each World its own mutable grid', () => {
    const a = new World(1, 0),
      b = new World(1, 0);
    expect(a.map).not.toBe(b.map);
    expect(a.map.get(2, 1)).toBe('b');
    a.map.set(2, 1, '.');
    expect(a.map.version).toBe(1);
    expect(b.map.get(2, 1)).toBe('b');
    expect(firstHit(a.map, 2.5, 0.5, 2.5, 1.5)).toBeNull();
    expect(firstHit(b.map, 2.5, 0.5, 2.5, 1.5)?.kind).toBe('b');
    expect(blocked(a.map, 2.5, 1.5)).toBe(false);
    expect(a.map.get(-1, 0)).toBe('#');
  });
  it('marks exactly one player and the rest as enemies', () => {
    const w = new World(1, 6);
    expect(w.tanks.filter((t) => t.team === 'player')).toEqual([w.player]);
    expect(w.tanks.slice(1).every((t) => t.team === 'enemy')).toBe(true);
  });
});

describe('T2 map data', () => {
  it('rejects duplicate bases, invalid masks, path indices and overlapping spawns', () => {
    expect(validateMap(withRows(['A............', ...MEADOW.rows.slice(1)]))).toContain(
      'map must have exactly one base tile A',
    );
    expect(validateMap({ ...MEADOW, brickMasks: [{ x: 0, z: 0, mask: 1 }] })).toContain(
      'invalid brick mask entry',
    );
    expect(validateMap({ ...MEADOW, brickMasks: [{ x: 2, z: 1, mask: 16 }] })).toContain(
      'invalid brick mask entry',
    );
    expect(validateMap({ ...MEADOW, paths: { rows: [-1] } })).toContain(
      'invalid decorative path index',
    );
    expect(
      validateMap({
        ...MEADOW,
        enemySpawns: [
          { x: 0.5, z: 0.5 },
          { x: 0.6, z: 0.5 },
        ],
      }),
    ).toContain('enemy spawn hulls overlap');
  });
  it('loads independent initial damage and explicit enemy spawns', () => {
    const map = {
      ...MEADOW,
      brickMasks: [{ x: 2, z: 1, mask: 5 }],
      enemySpawns: [{ x: 0.5, z: 0.5 }],
    };
    const a = new World(1, 6, { map, rules: 'destructible' }),
      b = new World(1, 6, { map, rules: 'destructible' });
    expect(a.tanks).toHaveLength(2);
    expect(a.tanks[1].x).toBe(0.5);
    a.map.breakQuarter(2, 1, 0);
    expect(a.map.brickMask(2, 1)).toBe(4);
    expect(b.map.brickMask(2, 1)).toBe(5);
  });
});

describe('T3 campaign boards', () => {
  it.each(STAGES)('validates $name and connects each lane to the player', (stage) => {
    expect(validateMap(stage)).toEqual([]);
    const map = loadMap(stage);
    for (const spawn of stage.enemySpawns ?? []) {
      expect(route(map, spawn, stage.playerSpawn).at(-1)).toEqual(stage.playerSpawn);
    }
  });
});

import { parseField, toDraft } from '../src/maps/custom';
it('checks version, tile shape, base, spawns and connectivity before playing a field', () => {
  const field = { version: 1, name: 'Test', rows: MEADOW.rows };
  expect(parseField(JSON.stringify({ ...field, id: 'relay' })).id).toBe('custom');
  for (const invalid of [
    '{',
    ' '.repeat(4097),
    JSON.stringify({ ...field, version: 2 }),
    ...['x', 'A............', 'b............', 'sssssssssssss'].map((row, i) => {
      const rows = [...field.rows];
      rows[i === 3 ? 7 : 0] = row;
      return JSON.stringify({ ...field, rows });
    }),
  ])
    expect(() => parseField(invalid)).toThrow();
});

describe('custom field v2', () => {
  const draft = { version: 2, ...toDraft(MEADOW) };
  it('upgrades a v1 save without changing terrain or spawn order', () => {
    const old = parseField(JSON.stringify({ version: 1, name: MEADOW.name, rows: MEADOW.rows }));
    const upgraded = parseField(JSON.stringify({ version: 2, ...toDraft(old) }));
    expect(upgraded).toEqual(old);
  });
  it.each(['hold', 'blitz', 'clear'])('round trips the %s mission and moved spawns', (mission) => {
    const rows = draft.rows.map((row) => row.replace(/[PE]/g, '.'));
    rows[7] = 'E.......P...E';
    const input = { ...draft, mission, rows };
    const field = parseField(JSON.stringify(input));
    expect(field.playerSpawn).toEqual({ x: 8.5, z: 7.5 });
    expect(field.enemySpawns).toEqual([
      { x: 0.5, z: 7.5 },
      { x: 12.5, z: 7.5 },
    ]);
    expect(field.objective?.seconds).toBe(
      mission === 'hold' ? 55 : mission === 'blitz' ? 120 : undefined,
    );
    expect(toDraft(field)).toEqual({ name: draft.name, mission, rows });
  });
  it('rejects ambiguous or inaccessible spawn points and unsupported missions', () => {
    const edit = (index: number, row: string) => draft.rows.map((r, i) => (i === index ? row : r));
    for (const rows of [
      edit(0, '.............'),
      edit(0, 'EEEEEEE......'),
      edit(7, 'P............'),
      edit(11, '.....b.b.....'),
      edit(7, 'sssssssssssss'),
      edit(11, '.....EPb.....').map((r, i) => (i === 0 ? '.............' : r)),
    ])
      expect(() => parseField(JSON.stringify({ ...draft, rows }))).toThrow();
    for (const mission of [null, 'constructor', {}, 'other'])
      expect(() => parseField(JSON.stringify({ ...draft, mission }))).toThrow(/mission/);
  });
});

it('locates an invalid enemy in the editor using one-based column and row labels', () => {
  const draft = toDraft(MEADOW);
  draft.rows[7] = 'sssssssssssss';
  const load = () => parseField(JSON.stringify({ version: 2, ...draft }));
  expect(load).toThrow(/column 1, row 1.*blocked/);
  draft.rows[7] = '.............';
  draft.rows[0] = '.............';
  draft.rows[10] = '....b.E.b....';
  expect(load).toThrow(/column 7, row 11.*too close/);
});
