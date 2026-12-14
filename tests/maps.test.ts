import { describe, expect, it } from 'vitest';
import { World } from '../src/core/world';
import { blocked, firstHit } from '../src/core/collision';
import { loadMap, validateMap } from '../src/maps/loader';
import { MEADOW } from '../src/maps/meadow';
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
