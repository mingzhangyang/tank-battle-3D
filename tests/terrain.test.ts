import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { loadMap } from '../src/maps/loader';
import { MEADOW } from '../src/maps/meadow';
import { Terrain } from '../src/render/terrain';

const counts = (scene: T.Scene) =>
  scene.children.filter((o) => o instanceof T.InstancedMesh).map((o) => o.count);

describe('terrain follows per-tile grid edits', () => {
  it('re-lays instanced tile layers when the grid version changes', () => {
    const scene = new T.Scene(),
      map = loadMap(MEADOW),
      terrain = new Terrain(scene, map);
    // ground, brick, steel, water
    expect(counts(scene)).toEqual([169, 29, 6, 8]);
    map.set(2, 1, '.');
    terrain.sync(map);
    expect(counts(scene)).toEqual([169, 28, 6, 8]);
    map.set(0, 0, 's');
    terrain.sync(map);
    expect(
      counts(scene)
        .slice(0, 4)
        .sort((a, b) => a - b),
    ).toEqual([7, 8, 28, 169]);
    terrain.sync(loadMap(MEADOW));
    expect(counts(scene).includes(29)).toBe(true);
  });
});
