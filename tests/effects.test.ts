import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { World } from '../src/core/world';
import { CameraImpulse, MAX_SHAKE } from '../src/render/camera-impulse';
import { Effects } from '../src/render/effects';
import { ProjectileLayer } from '../src/render/projectiles';
import { TIERS } from '../src/render/quality';
import { TankLayer } from '../src/render/tanks';
import { WaterMotion } from '../src/render/water-motion';

describe('combat effects', () => {
  it('allocates trail colors before the first shot and reuses them for both teams', () => {
    const scene = new T.Scene();
    const layer = new ProjectileLayer(scene);
    const world = new World(1, 0);
    const trails = scene.children.find(
      (mesh): mesh is T.InstancedMesh => mesh instanceof T.InstancedMesh && !!mesh.instanceColor,
    )!;
    expect(trails).toBeDefined();
    const colors = trails.instanceColor!;
    expect(trails.count).toBe(0);
    layer.render(world, 1);
    world.bullets.push(
      { id: 1, team: 'enemy', x: 2, z: 2, dir: 2 },
      { id: 2, team: 'player', x: 4, z: 4, dir: 0 },
    );
    layer.render(world, 1);
    expect(trails.instanceColor).toBe(colors);
    expect(colors.getX(0)).toBeGreaterThan(colors.getX(1));
    expect(colors.getZ(0)).toBeLessThan(colors.getZ(1));
  });

  it('starts empty, respects combined tier caps and resets every batch', () => {
    const scene = new T.Scene();
    const fx = new Effects(scene);
    const world = new World(1, 0);
    expect(fx.count).toBe(0);
    fx.beforeTick(world);
    for (let i = 0; i < 100; i++) {
      world.events.push({ type: 'fire', x: 2, z: 2, tankId: 0, dir: 0 });
      world.events.push({ type: 'impact', kind: 'b', x: 3, z: 3 });
    }
    expect(fx.onTick(world, 'high')).toBe(0);
    fx.render(0, 'high', false);
    expect(fx.count).toBeGreaterThan(0);
    expect(fx.count).toBeLessThanOrEqual(TIERS.high.particles);
    fx.render(0, 'low', false);
    expect(fx.count).toBeLessThanOrEqual(TIERS.low.particles);
    fx.render(0, 'low', true);
    expect(fx.count).toBe(0);
    expect(scene.children.every((o) => !o.visible)).toBe(true);
    fx.beforeTick(world);
    fx.onTick(world, 'low');
    fx.render(0, 'low', false);
    fx.render(1, 'low', false);
    expect(fx.count).toBe(0);
    fx.reset();
    expect(fx.count).toBe(0);
  });

  it('distinguishes actual armor damage, protected impacts, defeats and base damage', () => {
    const scene = new T.Scene();
    const fx = new Effects(scene);
    const world = new World(1, 0, { rules: 'campaign' });
    world.spawnCampaignTank('enemy', 3, { x: 6.5, z: 0.5 });
    expect(world.tanks).toHaveLength(2);
    const enemy = world.tanks[1];
    expect(enemy.team).toBe('enemy');
    expect(enemy.hp).toBe(3);
    fx.beforeTick(world);
    world.events.push({ type: 'impact', kind: 'tank', x: enemy.x, z: enemy.z });
    expect(fx.onTick(world, 'balanced')).toBe(0);
    fx.reset();
    fx.beforeTick(world);
    enemy.hp = 2;
    expect(fx.onTick(world, 'balanced')).toBeGreaterThan(0);
    fx.reset();
    fx.beforeTick(world);
    world.tanks.splice(world.tanks.indexOf(enemy), 1);
    expect(fx.onTick(world, 'balanced')).toBeGreaterThan(0);
    fx.render(0, 'balanced', false);
    expect(fx.count).toBeGreaterThan(5);
    fx.reset();
    fx.beforeTick(world);
    world.baseHp--;
    expect(fx.onTick(world, 'balanced')).toBeGreaterThan(0.5);
    fx.reset();
    fx.beforeTick(world);
    world.baseHp = 0;
    expect(fx.onTick(world, 'balanced')).toBe(1);
    fx.reset();
    // Reset or world replacement without a tick must not fabricate a defeat.
    expect(fx.onTick(new World(2, 0, { rules: 'campaign' }), 'balanced')).toBe(0);
  });

  it('cools and lifts defeat puffs without spawning a third batch', () => {
    const scene = new T.Scene(),
      fx = new Effects(scene);
    const world = new World(1, 0, { rules: 'campaign' });
    fx.beforeTick(world);
    world.baseHp = 0;
    fx.onTick(world, 'low');
    const puffs = scene.getObjectByName('fx-puffs') as T.InstancedMesh;
    const initial = new T.Color(),
      late = new T.Color();
    const matrix = new T.Matrix4();
    fx.render(0, 'low', false);
    puffs.getColorAt(0, initial);
    puffs.getMatrixAt(0, matrix);
    const start = matrix.elements[13];
    fx.render(0.38, 'low', false);
    expect(scene.children).toHaveLength(2);
    expect(puffs.count).toBe(5);
    puffs.getColorAt(0, late);
    puffs.getMatrixAt(0, matrix);
    expect(late.r).toBeLessThan(initial.r);
    expect(matrix.elements[13]).toBeGreaterThan(start);
    fx.render(0.22, 'low', false);
    expect(fx.count).toBe(0);
  });

  it('suppresses turret recoil immediately in reduced-motion mode', () => {
    const scene = new T.Scene();
    const layer = new TankLayer(scene);
    const world = new World(1, 0);
    const turret = scene.children[1] as T.InstancedMesh;
    const matrix = new T.Matrix4();
    const position = () => {
      turret.getMatrixAt(0, matrix);
      return new T.Vector3().setFromMatrixPosition(matrix);
    };
    layer.render(world, 1, 0, false);
    const rest = position();
    layer.onEvents([{ type: 'fire', x: 1, z: 1, tankId: 0, dir: 0 }]);
    layer.render(world, 1, 0, false);
    expect(position().distanceTo(rest)).toBeGreaterThan(0);
    layer.render(world, 1, 0, true);
    expect(position().distanceTo(rest)).toBe(0);
    layer.render(world, 1, 0, false);
    expect(position().distanceTo(rest)).toBe(0);
  });
});

describe('bounded cosmetic motion', () => {
  it('caps repeated camera impulses and recenters on decay, pause or reduced motion', () => {
    const shake = new CameraImpulse();
    expect(shake.step(0.02, false)).toBe(0);
    shake.kick(10);
    expect(Math.abs(shake.step(0.02, false))).toBeGreaterThan(0);
    for (let i = 0; i < 30; i++) {
      shake.kick(1);
      expect(Math.abs(shake.step(0.02, false))).toBeLessThanOrEqual(MAX_SHAKE);
    }
    expect(shake.step(1, false)).toBe(0);
    shake.kick(1);
    expect(shake.step(0, false)).toBe(0);
    expect(shake.step(0.02, false)).toBe(0);
    shake.kick(1);
    expect(shake.step(0.02, true)).toBe(0);
    expect(shake.step(0.02, false)).toBe(0);
  });

  it('moves only ripple vertices and restores them without redundant uploads', () => {
    const geometry = new T.BufferGeometry();
    const positions = new T.Float32BufferAttribute([0, -0.03, 0, 0.2, -0.023, -0.2], 3);
    geometry.setAttribute('position', positions);
    const motion = new WaterMotion(geometry);
    const initial = Array.from(positions.array);
    motion.update(0.8, true);
    expect(positions.getX(0)).toBe(initial[0]);
    expect(positions.getX(1)).not.toBe(initial[3]);
    expect(positions.getZ(1)).not.toBe(initial[5]);
    const version = positions.version;
    motion.update(0.8, true);
    expect(positions.version).toBe(version);
    motion.update(0.8, false);
    expect(Array.from(positions.array)).toEqual(initial);
    geometry.dispose();
  });
});
