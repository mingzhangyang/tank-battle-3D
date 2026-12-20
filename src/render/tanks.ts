// Procedural tank models (hull + turret per archetype) and their instanced, interpolated view.
import * as T from 'three';
import { DIRS, MAX_PROXIES } from '../core/rules';
import type { BattleEvent } from '../core/types';
import type { World } from '../core/world';
import { contactMaterial, contactPatch, instance, p, setAt } from './kit';
import { createHull, createTurret, MODEL_COUNT } from './tank-models';

export { createHull, createTurret } from './tank-models';

/** Same two instanced batches per archetype; satin paint is shared by all tank parts. */
const tankPaint = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.43,
  metalness: 0,
});
/** Instance capacity per archetype: every tank in the largest stress fixture. */
const CAPACITY = MAX_PROXIES + 1;
const RECOIL_DURATION = 0.13;
const RECOIL_DISTANCE = 0.05;

type Pose = { x: number; z: number; angle: number };

/** Instanced hulls, turrets and contact shadows with tick interpolation and recoil. */
export class TankLayer {
  private meshes: { hull: T.InstancedMesh; turret: T.InstancedMesh }[] = [];
  private shadows: T.InstancedMesh;
  /** Cream ground ring under player tanks: a shape cue for "friendly" that needs no colour. */
  private rings: T.InstancedMesh;
  private wrecks: { group: T.Group; material: T.MeshStandardMaterial; age: number }[] = [];
  private poses = new Map<number, Pose>();
  private previous = new Map<number, { x: number; z: number }>();
  private recoil = new Map<number, number>();
  private readonly slots = new Uint16Array(MODEL_COUNT);
  private batches(kind: number) {
    return (this.meshes[kind] ??= {
      hull: instance(this.scene, createHull(kind), tankPaint, CAPACITY, true),
      turret: instance(this.scene, createTurret(kind), tankPaint, CAPACITY, true),
    });
  }
  constructor(private readonly scene: T.Scene) {
    // Keep the original training footprint and only bake rare variants on first use.
    for (let kind = 0; kind < 4; kind++) this.batches(kind);
    this.shadows = instance(scene, contactPatch(0.4, 2, 0.32), contactMaterial(), CAPACITY);
    this.shadows.receiveShadow = false;
    const ringGeom = new T.RingGeometry(0.5, 0.58, 32);
    ringGeom.rotateX(-Math.PI / 2);
    this.rings = instance(
      scene,
      ringGeom,
      new T.MeshBasicMaterial({
        color: p.cream,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      }),
      CAPACITY,
    );
    this.rings.receiveShadow = false;
  }
  reset() {
    this.updateWrecks(Infinity);
    this.poses.clear();
    this.previous.clear();
    this.recoil.clear();
  }
  beforeTick(world: World) {
    this.previous.clear();
    for (const t of world.tanks) this.previous.set(t.id, { x: t.x, z: t.z });
  }
  onEvents(events: readonly BattleEvent[]) {
    for (const e of events) {
      if (e.type === 'fire') this.recoil.set(e.tankId, RECOIL_DURATION);
      if (e.type !== 'impact' || !e.wreck) continue;
      const { kind, x, z, dir } = e.wreck;
      // Reuse the live geometry but ignore its painted vertex colours.
      const model = this.batches(kind);
      const material = new T.MeshStandardMaterial({
        color: 0x565654,
        roughness: 1,
        transparent: true,
      });
      const group = new T.Group();
      group.position.set(x, 0, z);
      group.rotation.y = (-dir * Math.PI) / 2;
      const turret = new T.Mesh(model.turret.geometry, material);
      turret.rotation.set(-0.16, 0.38, 0.13);
      turret.position.set(0.06, -0.06, 0);
      group.add(new T.Mesh(model.hull.geometry, material), turret);
      this.scene.add(group);
      this.wrecks.push({ group, material, age: 0 });
    }
  }
  private updateWrecks(dt: number) {
    for (let i = this.wrecks.length - 1; i >= 0; i--) {
      const wreck = this.wrecks[i];
      wreck.age += dt;
      if (wreck.age >= 1.5) {
        wreck.group.removeFromParent();
        wreck.material.dispose();
        this.wrecks.splice(i, 1);
        continue;
      }
      const settle = T.MathUtils.smoothstep(wreck.age, 0, 0.25);
      const fade = T.MathUtils.smoothstep(wreck.age, 0.85, 1.5);
      wreck.group.scale.y = 1 - 0.22 * settle;
      wreck.group.position.y = -0.25 * fade;
      wreck.material.opacity = 1 - fade;
    }
  }
  render(world: World, alpha: number, dt: number, reducedMotion: boolean) {
    this.updateWrecks(reducedMotion ? Infinity : dt);
    const slots = this.slots.fill(0);
    let rings = 0;
    if (reducedMotion) this.recoil.clear();
    const angleFactor = reducedMotion ? 1 : 1 - Math.exp(-dt * 24);
    for (let i = 0; i < world.tanks.length; i++) {
      const tank = world.tanks[i],
        prev = this.previous.get(tank.id) ?? tank,
        x = T.MathUtils.lerp(prev.x, tank.x, alpha),
        z = T.MathUtils.lerp(prev.z, tank.z, alpha),
        target = (-tank.dir * Math.PI) / 2;
      const pose = this.poses.get(tank.id) ?? { x, z, angle: target };
      const delta = Math.atan2(Math.sin(target - pose.angle), Math.cos(target - pose.angle));
      pose.angle += delta * angleFactor;
      pose.x = x;
      pose.z = z;
      this.poses.set(tank.id, pose);
      const k = tank.kind,
        slot = slots[k]++,
        m = this.batches(k),
        r = this.recoil.get(tank.id) ?? 0;
      const recoil = (r / RECOIL_DURATION) * RECOIL_DISTANCE;
      const [dx, dz] = DIRS[tank.dir];
      setAt(m.hull, slot, x, 0, z, pose.angle);
      setAt(m.turret, slot, x - dx * recoil, 0, z - dz * recoil, target);
      if (r > dt) this.recoil.set(tank.id, r - dt);
      else this.recoil.delete(tank.id);
      setAt(this.shadows, i, x, 0.008, z, 0, k === 3 || k === 5 ? 1.1 : 0.96);
      if (tank.team === 'player') setAt(this.rings, rings++, x, 0.012, z);
    }
    this.meshes.forEach((m, i) => {
      m.hull.count = m.turret.count = slots[i];
      m.hull.visible = m.turret.visible = slots[i] > 0;
      if (!slots[i]) return;
      m.hull.instanceMatrix.needsUpdate = m.turret.instanceMatrix.needsUpdate = true;
    });
    this.shadows.count = world.tanks.length;
    this.shadows.instanceMatrix.needsUpdate = true;
    this.rings.count = rings;
    this.rings.instanceMatrix.needsUpdate = true;
  }
}
