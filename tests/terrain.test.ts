import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { STAGES } from '../src/maps/campaign';
import { loadMap } from '../src/maps/loader';
import { MEADOW } from '../src/maps/meadow';
import { C, p } from '../src/render/kit';
import { Stage } from '../src/render/stage';
import { SHELF_TOP, SHELF_DEPTH, TRAY_RIM_X, TRAY_RIM_Z, TRAY_BOTTOM } from '../src/render/framing';
import { Terrain } from '../src/render/terrain';
import { BRICK_TINTS } from '../src/render/terrain-finish';
import { themeFor } from '../src/render/terrain-theme';

const instanced = (scene: T.Scene) =>
  scene.children.filter(
    (o): o is T.InstancedMesh =>
      o instanceof T.InstancedMesh && o.name !== 'brick-rubble' && o.name !== 'wall-contacts',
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
    const contacts = scene.getObjectByName('wall-contacts') as T.InstancedMesh;
    expect(contacts.count).toBe(122);
    map.breakQuarter(2, 1, 0);
    terrain.sync(map);
    expect(counts(scene)).toEqual([169, 115, 6, 8]);
    expect(contacts.count).toBe(121);
    const after = uploads(scene);
    expect(after[0]).toBe(before[0]);
    expect(after[2]).toBeGreaterThan(before[2]);
    expect(after[3]).toBeGreaterThan(before[3]);
    expect(after.slice(4)).toEqual(before.slice(4));
    terrain.sync(loadMap(MEADOW));
    expect(contacts.count).toBe(122);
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
    const { tableTexture, TABLE_SIZE } = await import('../src/render/stage');
    const tex = tableTexture(13, 13);
    const { data, width } = tex.image as { data: Uint8Array; width: number };
    // Sample by world offset (tiles) from the board centre; +z is the near, south edge.
    const at = (x: number, z: number) => {
      const u = 0.5 + x / TABLE_SIZE,
        v = 0.5 - z / TABLE_SIZE;
      return data[(Math.floor(v * width) * width + Math.floor(u * width)) * 4];
    };
    // Just outside the board's south-east corner (in shadow) vs. the open table to the west.
    expect(at(6.72, 7.28)).toBeLessThan(at(-11.2, 0));
    // Check every alpha byte without constructing 147,456 assertion objects.
    expect(data.findIndex((value, i) => i % 4 === 3 && value !== 255)).toBe(-1);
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

describe('T5.2 material finish', () => {
  const batch = (scene: T.Scene, kind: string) =>
    scene.getObjectByName(`terrain-${kind}`) as T.InstancedMesh<
      T.BufferGeometry,
      T.MeshStandardMaterial
    >;

  it('keeps brick tint and orientation stable across damage and reset', () => {
    const scene = new T.Scene();
    const map = loadMap(MEADOW);
    const terrain = new Terrain(scene, map);
    const finishes = () => {
      const mesh = batch(scene, 'b');
      const m = new T.Matrix4();
      const c = new T.Color();
      const result = new Map<string, number[]>();
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m);
        mesh.getColorAt(i, c);
        result.set(m.elements.slice(12, 15).join(','), [...m.elements, ...c.toArray()]);
      }
      return result;
    };
    const before = finishes();
    expect(new Set([...before.values()].map((v) => v[16])).size).toBe(4);
    const geometry = batch(scene, 'b').geometry;
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    const extent = Math.max(Math.abs(min.x), Math.abs(max.x), Math.abs(min.z), Math.abs(max.z));
    expect(extent).toBeLessThan(0.23);
    map.breakQuarter(2, 1, 0);
    terrain.sync(map);
    const after = finishes();
    expect(after.size).toBe(before.size - 1);
    for (const [key, value] of after) expect(value).toEqual(before.get(key));
    terrain.sync(loadMap(MEADOW));
    expect(finishes()).toEqual(before);
  });

  it('preserves material identities when steel and water instance capacity grows', () => {
    const scene = new T.Scene();
    const map = loadMap(MEADOW);
    const terrain = new Terrain(scene, map);
    const steel = batch(scene, 's').material;
    const water = batch(scene, 'w').material;
    expect(steel.roughness).toBe(0.42);
    expect(steel.metalness).toBe(0.22);
    expect(water.roughness).toBe(0.32);
    expect(water.metalness).toBe(0);
    map.set(0, 0, 's');
    map.set(1, 0, 'w');
    terrain.sync(map);
    expect(batch(scene, 's').material).toBe(steel);
    expect(batch(scene, 'w').material).toBe(water);
    expect(batch(scene, 's').count).toBe(7);
    expect(batch(scene, 'w').count).toBe(9);
    const tint = new T.Color();
    batch(scene, 'w').getColorAt(8, tint);
    expect(tint.equals(C(themeFor(map.id).waterTint))).toBe(true);
  });

  it('keeps the water plane fixed and ripples within the tile, including Low reset', () => {
    const scene = new T.Scene();
    const terrain = new Terrain(scene, loadMap(MEADOW));
    const position = batch(scene, 'w').geometry.getAttribute('position');
    const original = Array.from(position.array);
    terrain.animateWater(Math.PI / 3.6, true);
    let moved = 0;
    for (let i = 0; i < position.count; i++) {
      if (original[i * 3 + 1] <= -0.029) expect(position.getX(i)).toBe(original[i * 3]);
      else {
        if (position.getX(i) !== original[i * 3]) moved++;
        expect(Math.abs(position.getX(i))).toBeLessThan(0.5);
        expect(Math.abs(position.getZ(i))).toBeLessThan(0.5);
      }
    }
    expect(moved).toBeGreaterThan(0);
    terrain.animateWater(1, false);
    expect(Array.from(position.array)).toEqual(original);
    expect(position.count / 3).toBeLessThanOrEqual(40);
  });

  it('bakes low rim plants into the tray without occupying playable cells', () => {
    const scene = new T.Scene();
    new Terrain(scene, loadMap(MEADOW));
    const tray = scene.getObjectByName('tray') as T.Mesh;
    const position = tray.geometry.getAttribute('position');
    let leaves = 0;
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) <= -0.055) continue;
      leaves++;
      expect(Math.abs(position.getZ(i))).toBeGreaterThan(6.61);
      expect(Math.abs(position.getZ(i))).toBeLessThan(6.95);
      expect(position.getY(i)).toBeLessThanOrEqual(0.021);
    }
    expect(leaves).toBeGreaterThan(0);
    expect(position.count / 3).toBeLessThanOrEqual(700);
    expect(counts(scene)).toEqual([169, 116, 6, 8]);
  });

  it('keeps nominal ground, roads, clay, steel and enemy hulls readable', () => {
    // Machado full-severity protan/deutan/tritan matrices, applied in linear sRGB.
    // This is an albedo guard, not a simulation of lit/shadowed screenshot pixels.
    const matrices = [
      [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      [
        [0.152286, 1.052583, -0.204868],
        [0.114503, 0.786281, 0.099216],
        [-0.003882, -0.048116, 1.051998],
      ],
      [
        [0.367322, 0.860646, -0.227968],
        [0.280085, 0.672501, 0.047413],
        [-0.01182, 0.04294, 0.968881],
      ],
      [
        [1.255528, -0.076749, -0.178779],
        [-0.078411, 0.930809, 0.147602],
        [0.004733, 0.691367, 0.3039],
      ],
    ];
    const lab = (hex: string, scale: number, matrix: number[][]) => {
      const rgb = C(hex).multiplyScalar(scale).toArray();
      const [r, g, b] = matrix.map((row) => {
        const value = row.reduce((sum, coefficient, i) => sum + coefficient * rgb[i], 0);
        return Math.max(0, Math.min(1, value));
      });
      const [x, y, z] = [
        (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047,
        0.2126729 * r + 0.7151522 * g + 0.072175 * b,
        (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883,
      ].map((v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116));
      return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
    };
    const delta = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]));
    for (const matrix of matrices)
      for (const tint of BRICK_TINTS)
        for (const enemy of [p.scout, p.gunner, p.heavy]) {
          const a = lab(p.brickLight, tint, matrix);
          const b = lab(enemy, 1, matrix);
          expect(delta(a, b)).toBeGreaterThanOrEqual(28);
        }
    for (const stage of STAGES) {
      const theme = themeFor(stage.id);
      const checker = delta(
        lab(theme.ground, 1, matrices[0]),
        lab(theme.groundLight, 1, matrices[0]),
      );
      expect(checker).toBeGreaterThanOrEqual(1);
      expect(checker).toBeLessThanOrEqual(3);
      for (const matrix of matrices) {
        const road = lab(theme.path, 1, matrix);
        for (const ground of [theme.ground, theme.groundLight])
          expect(delta(road, lab(ground, 1, matrix))).toBeGreaterThanOrEqual(10);
        for (const tint of BRICK_TINTS)
          expect(delta(road, lab(p.brickLight, tint, matrix))).toBeGreaterThanOrEqual(12);
        // Raised steel plates and flat field-guide obstacles share these tokens.
        for (const steel of [p.steelDark, p.steel, p.steelLight, p.steelHighlight])
          expect(delta(road, lab(steel, 1, matrix))).toBeGreaterThanOrEqual(12);
      }
    }
  });
});

describe('T5.6 surface details', () => {
  it('reuses the finish through wall changes and restores identical banks after water edits', () => {
    const scene = new T.Scene(),
      map = loadMap(MEADOW),
      terrain = new Terrain(scene, map);
    const details = scene.getObjectByName('surface-details') as T.Mesh;
    const original = details.geometry;
    const banks = () => {
      const pos = details.geometry.getAttribute('position');
      let count = 0;
      // Shore highlights lie fully underwater. Reed tips rise above the surface.
      for (let i = 0; i < pos.count; i += 3)
        if (pos.getY(i) < 0 && pos.getY(i + 1) < 0 && pos.getY(i + 2) < 0) count++;
      return count;
    };
    const edges = banks();
    expect(edges).toBeGreaterThan(0);
    map.set(2, 1, '.');
    terrain.sync(map);
    expect(details.geometry).toBe(original);
    map.set(0, 0, 'w');
    terrain.sync(map);
    expect(banks()).toBe(edges + 4);
    map.set(1, 0, 'w');
    terrain.sync(map);
    expect(banks()).toBe(edges + 6);
    terrain.sync(loadMap(MEADOW));
    for (const name of ['position', 'color']) {
      expect(details.geometry.getAttribute(name).array).toEqual(original.getAttribute(name).array);
    }
  });
});

describe('T5.7 stage finishes', () => {
  it('replaces trim on theme changes and restores the meadow on custom maps', () => {
    const scene = new T.Scene();
    const terrain = new Terrain(scene, loadMap(MEADOW));
    const tray = scene.getObjectByName('tray') as T.Mesh;
    const details = scene.getObjectByName('surface-details') as T.Mesh;
    const original = [tray, details].map((mesh) => mesh.geometry.getAttribute('position').array);
    const children = scene.children.length;
    const finishes = new Set<string>();
    for (const stage of STAGES) {
      const map = loadMap(stage);
      terrain.sync(map);
      finishes.add(themeFor(stage.id).finish);
      expect(scene.children).toHaveLength(children);
      const trim = tray.geometry.getAttribute('position');
      for (let i = 0; i < trim.count; i++) {
        if (trim.getY(i) > -0.055) expect(Math.abs(trim.getZ(i))).toBeGreaterThan(stage.height / 2);
      }
      const surface = details.geometry.getAttribute('position');
      for (let i = 0; i < surface.count; i++) {
        const x = surface.getX(i),
          z = surface.getZ(i);
        if (!(x >= 0 && x <= stage.width && z >= 0 && z <= stage.height && surface.getY(i) < 0.3))
          throw new Error('Out-of-bounds surface detail on ' + stage.id);
      }
      const before = tray.geometry;
      terrain.sync(loadMap(stage));
      expect(tray.geometry).toBe(before);
    }
    expect(finishes.size).toBe(3);
    terrain.sync(loadMap({ ...MEADOW, id: 'custom' }));
    [tray, details].forEach((mesh, i) =>
      expect(mesh.geometry.getAttribute('position').array).toEqual(original[i]),
    );
  });
});

describe('T5.7 display shelf', () => {
  it('keeps all landmarks behind the field and releases old geometry on stage changes', () => {
    const scene = new T.Scene();
    const terrain = new Terrain(scene, loadMap(MEADOW));
    const shelf = scene.getObjectByName('scenery') as T.Mesh;
    const bounds = new T.Box3(
      new T.Vector3(-TRAY_RIM_X, TRAY_BOTTOM, -TRAY_RIM_Z - SHELF_DEPTH),
      new T.Vector3(13 + TRAY_RIM_X, SHELF_TOP, 0),
    ).expandByScalar(1e-5);
    for (const stage of [...STAGES, MEADOW]) {
      const previous = shelf.geometry;
      let disposed = false;
      previous.addEventListener('dispose', () => {
        disposed = true;
      });
      const map = loadMap(stage);
      terrain.sync(map);
      expect(disposed).toBe(previous !== shelf.geometry);
      expect(bounds.containsBox(new T.Box3().setFromObject(shelf))).toBe(true);
      expect(shelf.geometry.getAttribute('position').count / 3).toBeLessThan(2400);
      const geometry = shelf.geometry;
      const brick = map.cells().find((c) => c.kind === 'b')!;
      map.breakQuarter(brick.x, brick.z, 0);
      terrain.sync(map);
      expect(shelf.geometry).toBe(geometry);
    }
  });
});
