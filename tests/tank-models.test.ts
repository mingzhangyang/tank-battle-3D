import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { prepareCapture } from '../src/app/capture-world';
import { DIRS } from '../src/core/rules';
import { FIXTURE_SEED } from '../src/core/fixture';
import { World } from '../src/core/world';
import { createHull, createTurret, TankLayer } from '../src/render/tanks';
import { muzzlePose } from '../src/render/tank-models';
import { View } from '../src/render/view';

describe('T4.1 tank production geometry', () => {
  it('keeps each archetype within its art budget with finite coloured vertices', () => {
    const budgets = [2800, 1600, 2400, 3600, 1900, 2800];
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
        expect(turret.boundingBox!.min.z).toBeCloseTo(-muzzlePose(kind).distance - 0.004, 5);
        expect(turret.boundingBox!.min.z).toBeLessThan(-0.47);
        expect(turret.boundingBox!.min.z).toBeGreaterThan(-0.66);
        expect(turret.boundingBox!.max.y).toBeLessThan(0.82);
      } finally {
        hull.dispose();
        turret.dispose();
      }
    }
  });

  it('allocates independent Siege and Dart batches once and hides them on return to training', () => {
    const scene = new T.Scene();
    const layer = new TankLayer(scene);
    const world = new World(FIXTURE_SEED, 0, { rules: 'campaign' });
    world.spawnCampaignTank('enemy', 5, { x: 0.5, z: 0.5 });
    layer.render(world, 1, 0, true);
    expect(scene.children).toHaveLength(12);
    world.spawnCampaignTank('enemy', 4, { x: 2.5, z: 0.5 });
    world.spawnCampaignTank('enemy', 4, { x: 5.5, z: 0.5 });
    layer.render(world, 1, 0, true);
    layer.render(world, 1, 0, true);
    const meshes = scene.children.filter((o): o is T.InstancedMesh => o instanceof T.InstancedMesh);
    expect(meshes).toHaveLength(14);
    expect(meshes.slice(10).map((m) => m.count)).toEqual([1, 1, 2, 2]);
    expect(meshes.slice(10).every((m) => m.visible && m.material === meshes[0].material)).toBe(
      true,
    );
    layer.reset();
    layer.render(new World(FIXTURE_SEED, 6, { rules: 'training' }), 1, 0, true);
    expect(meshes.slice(10).every((m) => !m.visible && m.count === 0)).toBe(true);
    for (const mesh of meshes) {
      mesh.geometry.dispose();
      mesh.dispose();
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

describe('T4.5 vehicle capture facing', () => {
  it('faces all four tank fronts toward the camera, sides across it, and rears away', () => {
    // The View constructor only sets renderer properties; no WebGL context is needed.
    const view = new View(new T.Scene(), {} as T.WebGLRenderer, 6.5, 6.5);
    const towardCamera = view.camera.getWorldDirection(new T.Vector3()).negate();
    for (const scenario of ['front', 'side', 'rear']) {
      const world = new World(FIXTURE_SEED, 0, { rules: 'campaign' });
      expect(prepareCapture(world, scenario, () => {})).toBe('still');
      expect(world.tanks.map((tank) => tank.kind)).toEqual([0, 1, 2, 3]);
      for (const tank of world.tanks) {
        const [dx, dz] = DIRS[tank.dir];
        const facing = new T.Vector3(dx, 0, dz).dot(towardCamera);
        if (scenario === 'front') expect(facing).toBeGreaterThan(0);
        else if (scenario === 'rear') expect(facing).toBeLessThan(0);
        else expect(facing).toBeCloseTo(0);
      }
    }
  });

  it('preserves the opposing player and enemy directions in the combat fixture', () => {
    const world = new World(FIXTURE_SEED, 0, { rules: 'campaign' });
    expect(prepareCapture(world, 'combat', () => {})).toBe('still');
    expect(world.tanks.map((tank) => tank.dir)).toEqual([0, 2, 2, 2]);
  });
});

it('leaves a fading wreck only on the lethal hit and clears it on reset', () => {
  const scene = new T.Scene();
  const layer = new TankLayer(scene);
  const world = new World(FIXTURE_SEED, 0, { rules: 'campaign' });
  world.spawnCampaignTank('enemy', 3, { x: 6.5, z: 10.5 });
  const groups = () => scene.children.filter((o) => o instanceof T.Group);
  for (let i = 0; i < 3; i++) {
    world.events.length = 0;
    Object.assign(world.player, { x: 6.5, z: 11.5, dir: 0, cooldown: 0 });
    world.fire(world.player);
    layer.onEvents(world.events);
    expect(groups()).toHaveLength(i === 2 ? 1 : 0);
  }
  layer.render(world, 1, 1, false);
  const hull = groups()[0].children[0] as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
  expect(hull.material.opacity).toBeLessThan(1);
  expect(hull.material.opacity).toBeGreaterThan(0);
  layer.render(world, 1, 0.6, false);
  expect(groups()).toHaveLength(0);
  layer.onEvents(world.events);
  layer.reset();
  expect(groups()).toHaveLength(0);
});
