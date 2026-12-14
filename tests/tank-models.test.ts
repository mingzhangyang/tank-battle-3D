import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { FIXTURE_SEED } from '../src/core/fixture';
import { World } from '../src/core/world';
import { createHull, createTurret, TankLayer } from '../src/render/tanks';

describe('T4.1 tank production geometry', () => {
  it('keeps each archetype within its art budget with finite coloured vertices', () => {
    const budgets = [2800, 1600, 2400, 3600];
    for (let kind = 0; kind < budgets.length; kind++) {
      const hull = createHull(kind),
        turret = createTurret(kind);
      try {
        let triangles = 0;
        for (const geometry of [hull, turret]) {
          const { position, normal, color } = geometry.attributes;
          expect(geometry.index).toBeNull();
          expect(position.count % 3).toBe(0);
          expect(normal.count).toBe(position.count);
          expect(color.count).toBe(position.count);
          expect(Array.from(position.array).every(Number.isFinite)).toBe(true);
          expect(Array.from(normal.array).every(Number.isFinite)).toBe(true);
          expect(Array.from(color.array).every((v) => Number.isFinite(v) && v >= 0 && v <= 1)).toBe(
            true,
          );
          triangles += position.count / 3;
        }
        expect(triangles).toBeGreaterThan(0);
        expect(triangles).toBeLessThanOrEqual(budgets[kind]);
        hull.computeBoundingBox();
        turret.computeBoundingBox();
        const size = hull.boundingBox!.getSize(new T.Vector3());
        expect(size.x).toBeLessThanOrEqual(1.02);
        expect(size.z).toBeLessThanOrEqual(0.95);
        expect(turret.boundingBox!.min.z).toBeLessThan(-0.47);
        expect(turret.boundingBox!.min.z).toBeGreaterThan(-0.66);
        expect(turret.boundingBox!.max.y).toBeLessThan(0.82);
      } finally {
        hull.dispose();
        turret.dispose();
      }
    }
  });

  it('keeps exactly eight shared-material model batches and two ground-cue batches', () => {
    const scene = new T.Scene();
    const layer = new TankLayer(scene);
    const world = new World(FIXTURE_SEED, 6, { rules: 'training' });
    layer.render(world, 1, 0, true);
    const meshes = scene.children.filter((o): o is T.InstancedMesh => o instanceof T.InstancedMesh);
    expect(meshes).toHaveLength(10);
    const counts = [0, 0, 0, 0];
    for (const tank of world.tanks) counts[tank.kind]++;
    for (let kind = 0; kind < 4; kind++) {
      expect(meshes[kind * 2].count).toBe(counts[kind]);
      expect(meshes[kind * 2 + 1].count).toBe(counts[kind]);
      expect(meshes[kind * 2].material).toBe(meshes[0].material);
      expect(meshes[kind * 2 + 1].material).toBe(meshes[0].material);
    }
    expect(meshes[8].count).toBe(world.tanks.length);
    expect(meshes[9].count).toBe(1);
    for (const mesh of meshes) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
  });
});
