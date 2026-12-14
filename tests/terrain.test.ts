import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { loadMap } from '../src/maps/loader';
import { MEADOW } from '../src/maps/meadow';
import { Terrain } from '../src/render/terrain';

const instanced = (scene: T.Scene) =>
  scene.children.filter((o): o is T.InstancedMesh => o instanceof T.InstancedMesh);
const counts = (scene: T.Scene) => instanced(scene).map((o) => o.count);
// Upload versions of every instanced buffer, plus the depot (last child) geometry identity.
const uploads = (scene: T.Scene) => [
  ...instanced(scene).flatMap((o) => [o.instanceMatrix.version, o.instanceColor?.version ?? -1]),
  (scene.children.at(-1) as T.Mesh).geometry.id,
];

describe('terrain follows per-tile grid edits', () => {
  it('re-lays instanced tile layers when the grid version changes', () => {
    const scene = new T.Scene(),
      map = loadMap(MEADOW),
      terrain = new Terrain(scene, map);
    // ground, brick, steel, water
    expect(counts(scene)).toEqual([169, 116, 6, 8]);
    map.set(2, 1, '.');
    terrain.sync(map);
    expect(counts(scene)).toEqual([169, 112, 6, 8]);
    map.set(0, 0, 's');
    terrain.sync(map);
    expect(counts(scene).sort((a, b) => a - b)).toEqual([7, 8, 112, 169]);
    terrain.sync(loadMap(MEADOW));
    expect(counts(scene).includes(116)).toBe(true);
  });
  it('updates only the brick layer for partial damage and restores it on reset', () => {
    const scene = new T.Scene(),
      map = loadMap(MEADOW),
      terrain = new Terrain(scene, map);
    const before = uploads(scene);
    map.breakQuarter(2, 1, 0);
    terrain.sync(map);
    expect(counts(scene)).toEqual([169, 115, 6, 8]);
    const after = uploads(scene);
    expect(after[0]).toBe(before[0]);
    expect(after[2]).toBeGreaterThan(before[2]);
    expect(after.slice(3)).toEqual(before.slice(3));
    terrain.sync(loadMap(MEADOW));
    expect(counts(scene)).toEqual([169, 116, 6, 8]);
  });
  it('does no GPU work when a reset swaps in an identical map', () => {
    const scene = new T.Scene(),
      terrain = new Terrain(scene, loadMap(MEADOW));
    const before = uploads(scene);
    terrain.sync(loadMap(MEADOW));
    expect(uploads(scene)).toEqual(before);
  });
  it('touches only the layers whose tile kinds changed', () => {
    const scene = new T.Scene(),
      map = loadMap(MEADOW),
      terrain = new Terrain(scene, map);
    const [ground, brick, steel, water] = instanced(scene).map((o) => o.instanceMatrix.version);
    map.set(2, 1, '.');
    terrain.sync(map);
    const after = instanced(scene).map((o) => o.instanceMatrix.version);
    expect(after[0]).toBeGreaterThan(ground);
    expect(after[1]).toBeGreaterThan(brick);
    expect([after[2], after[3]]).toEqual([steel, water]);
  });
});

describe('tabletop stage texture', () => {
  it('darkens under the board drop shadow and stays opaque', async () => {
    const { tableTexture } = await import('../src/render/stage');
    const tex = tableTexture(13, 13);
    const { data, width } = tex.image as { data: Uint8Array; width: number };
    const at = (u: number, v: number) =>
      data[(Math.floor(v * width) * width + Math.floor(u * width)) * 4];
    // Just outside the board's south-east corner (in shadow) vs. the open table to the west.
    expect(at(0.62, 0.37)).toBeLessThan(at(0.3, 0.5));
    for (let i = 3; i < data.length; i += 4) expect(data[i]).toBe(255);
  });
});
