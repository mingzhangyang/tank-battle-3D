import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { STAGES } from '../src/maps/campaign';
import { loadMap } from '../src/maps/loader';
import { MEADOW } from '../src/maps/meadow';
import { C } from '../src/render/kit';
import { Stage } from '../src/render/stage';
import { Terrain } from '../src/render/terrain';
import { themeFor } from '../src/render/terrain-theme';

const instanced = (scene: T.Scene) =>
  scene.children.filter(
    (o): o is T.InstancedMesh => o instanceof T.InstancedMesh && o.name !== 'brick-rubble',
  );
const counts = (scene: T.Scene) => instanced(scene).map((o) => o.count);
// Upload versions of every instanced buffer, plus the depot (last child) geometry identity.
const uploads = (scene: T.Scene) => [
  ...instanced(scene).flatMap((o) => [o.instanceMatrix.version, o.instanceColor?.version ?? -1]),
  (scene.getObjectByName('depot') as T.Mesh).geometry.id,
];

describe('terrain follows per-tile grid edits', () => {
  it('uses abutting ground tiles in a single batch', () => {
    const scene = new T.Scene();
    new Terrain(scene, loadMap(MEADOW));
    const ground = instanced(scene)[0];
    ground.geometry.computeBoundingBox();
    const size = ground.geometry.boundingBox!.getSize(new T.Vector3());
    expect(size.x).toBe(1);
    expect(size.z).toBe(1);
    expect(ground.count).toBe(169);
  });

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

describe('T4.2 environment art', () => {
  const rubble = (scene: T.Scene) => scene.getObjectByName('brick-rubble') as T.InstancedMesh;
  const depot = (scene: T.Scene) => scene.getObjectByName('depot') as T.Mesh;

  it('repaints identical board layouts when their map ID changes and falls back for custom maps', () => {
    const scene = new T.Scene();
    const terrain = new Terrain(scene, loadMap(MEADOW));
    const color = new T.Color();
    for (const id of ['meadow', 'river', 'citadel', 'unknown', 'meadow']) {
      terrain.sync(loadMap({ ...MEADOW, id }));
      instanced(scene)[0].getColorAt(0, color);
      expect(color.toArray()).toEqual(C(themeFor(id).groundLight).toArray().map(Math.fround));
    }
    expect(counts(scene)).toEqual([169, 116, 6, 8]);
    expect(rubble(scene).count).toBe(0);
  });

  it('switches real campaign themes and reuses the table texture on lab return', () => {
    const scene = new T.Scene();
    const stage = new Stage(scene, 6.5, 6.5, 13, 13);
    const terrain = new Terrain(scene, loadMap(STAGES[0]));
    const texture = stage.mesh.material.map;
    const color = new T.Color();
    for (const def of [...STAGES, STAGES[0], STAGES[2]]) {
      terrain.sync(loadMap(def));
      stage.setTheme(def.id);
      expect(stage.mesh.material.map).toBe(texture);
      expect(stage.mesh.material.color.equals(C(themeFor(def.id).tableTint))).toBe(true);
      instanced(scene)[0].getColorAt(0, color);
      expect(color.toArray()).toEqual(C(themeFor(def.id).groundLight).toArray().map(Math.fround));
    }
    texture?.dispose();
  });

  it('shows only newly lost quarters, not authored holes, and restores rubble across worlds', () => {
    const scene = new T.Scene();
    const def = { ...MEADOW, brickMasks: [{ x: 2, z: 1, mask: 5 }] };
    const map = loadMap(def);
    const terrain = new Terrain(scene, map);
    const chips = rubble(scene);
    expect(chips.count).toBe(0);
    expect(chips.visible).toBe(false);
    expect(map.initialBrickMask(2, 1)).toBe(5);
    map.breakQuarter(2, 1, 0);
    terrain.sync(map);
    expect(chips.count).toBe(1);
    expect(chips.visible).toBe(true);
    expect(map.initialBrickMask(2, 1)).toBe(5);
    const m = new T.Matrix4();
    chips.getMatrixAt(0, m);
    const position = new T.Vector3().setFromMatrixPosition(m);
    expect(position.toArray().map((v) => +v.toFixed(3))).toEqual([2.25, 0.003, 1.25]);
    terrain.sync(loadMap(STAGES[1]));
    expect(chips.count).toBe(0);
    terrain.sync(map);
    expect(chips.count).toBe(1);
    map.breakQuarter(2, 1, 2);
    terrain.sync(map);
    expect(chips.count).toBe(2);
    expect(map.get(2, 1)).toBe('.');
    terrain.sync(loadMap(def));
    expect(chips.count).toBe(0);
    expect(chips.visible).toBe(false);
  });

  it('rebuilds only depot art for damage and repair without changing the grid', () => {
    const scene = new T.Scene();
    const map = loadMap(MEADOW);
    const terrain = new Terrain(scene, map);
    const mesh = depot(scene);
    const initial = mesh.geometry;
    const before = uploads(scene).slice(0, -1);
    terrain.sync(map, 2);
    expect(mesh.geometry).not.toBe(initial);
    expect(mesh.visible).toBe(true);
    const damaged = mesh.geometry;
    terrain.sync(map, 2);
    expect(mesh.geometry).toBe(damaged);
    terrain.sync(map, 1);
    expect(mesh.geometry.attributes.position.count).toBeGreaterThan(
      damaged.attributes.position.count,
    );
    terrain.sync(map, 3);
    expect(mesh.geometry.attributes.position.count).toBe(initial.attributes.position.count);
    expect(uploads(scene).slice(0, -1)).toEqual(before);
    expect(map.version).toBe(0);
    map.set(6, 12, '.');
    terrain.sync(map, 0);
    expect(mesh.visible).toBe(false);
    terrain.sync(loadMap(MEADOW), 3);
    expect(mesh.visible).toBe(true);
  });
});
