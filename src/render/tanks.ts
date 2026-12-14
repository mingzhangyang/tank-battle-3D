// Procedural tank models (hull + turret per archetype) and their instanced, interpolated view.
import * as T from 'three';
import { DIRS, MAX_PROXIES } from '../core/rules';
import type { BattleEvent } from '../core/types';
import type { World } from '../core/world';
import { bake, colorMat, cylinder, instance, p, part, setAt, type Part } from './kit';

const tankColors = [p.friendly, p.scout, p.gunner, p.heavy];
const tankWidths = [0.86, 0.7, 0.82, 0.92],
  tankDepths = [0.91, 0.77, 0.87, 0.94],
  tankHeights = [0.25, 0.2, 0.24, 0.3];
/** Instance capacity per archetype: every tank in the largest stress fixture. */
const CAPACITY = MAX_PROXIES + 1;

export function createHull(kind: number) {
  const w = tankWidths[kind],
    d = tankDepths[kind],
    h = tankHeights[kind],
    c = tankColors[kind];
  const parts: Part[] = [];
  for (const side of [-1, 1]) {
    const x = side * (w / 2 - 0.1);
    parts.push(
      part(0.2, 0.21, d, x, 0.125, 0, p.track, 0.075),
      part(0.12, 0.14, d * 0.71, x + side * 0.058, 0.125, 0, p.steelDark, 0.035),
    );
    for (const z of [-d * 0.25, 0, d * 0.25])
      parts.push(
        cylinder(0.066, 0.066, 0.028, x + side * 0.13, 0.125, z, p.steel, 8, 0, Math.PI / 2),
      );
    for (const z of [-0.3, -0.15, 0, 0.15, 0.3])
      parts.push(part(0.17, 0.025, 0.042, x, 0.236, z, p.steelDark, 0.008));
  }
  parts.push(
    part(w * 0.79, h, d * 0.84, 0, 0.2 + h / 2, 0, c, 0.065),
    part(w * 0.65, 0.048, d * 0.66, 0, 0.225 + h, 0, c, 0.023),
  );
  parts.push(
    part(w * 0.45, 0.036, 0.066, 0, 0.251 + h, d * 0.22, kind === 0 ? p.gold : p.enemy, 0.012),
  );
  if (kind === 3)
    for (const side of [-1, 1])
      parts.push(part(0.16, 0.1, 0.34, side * 0.31, 0.35, 0.03, p.track, 0.035));
  return bake(parts);
}
export function createTurret(kind: number) {
  const c = tankColors[kind],
    w = tankWidths[kind];
  const y = 0.24 + tankHeights[kind],
    r = kind === 3 ? 0.29 : kind === 1 ? 0.2 : 0.25,
    len = kind === 2 ? 0.36 : kind === 1 ? 0.23 : 0.27;
  const parts: Part[] = [
    cylinder(r * 0.9, r, 0.065, 0, y + 0.012, 0, p.track, 14),
    part(w * 0.59, 0.16, 0.43, 0, y + 0.1, -0.015, c, 0.075),
    cylinder(0.061, 0.068, len, 0, y + 0.105, -0.2 - len / 2, c, 10, Math.PI / 2),
    cylinder(0.083, 0.083, 0.085, 0, y + 0.105, -0.2 - len, p.track, 12, Math.PI / 2),
    cylinder(0.055, 0.055, 0.005, 0, y + 0.105, -0.245 - len, p.ink, 12, Math.PI / 2),
  ];
  parts.push(
    cylinder(
      0.095,
      0.095,
      0.018,
      0,
      y + 0.19,
      0.025,
      p.cream,
      kind === 1 ? 3 : kind === 3 ? 6 : 16,
    ),
  );
  if (kind === 2) {
    parts.push(
      part(0.065, 0.018, 0.027, -0.02, y + 0.204, 0.02, p.ink, 0.006),
      part(0.027, 0.018, 0.065, 0.023, y + 0.204, 0.001, p.ink, 0.006),
    );
  } else
    parts.push(
      cylinder(
        0.045,
        0.045,
        0.02,
        0,
        y + 0.204,
        0.025,
        kind === 0 ? p.friendlyDark : p.ink,
        kind === 1 ? 3 : kind === 3 ? 6 : 12,
      ),
    );
  return bake(parts);
}

type Pose = { x: number; z: number; angle: number };

/** Instanced hulls, turrets and contact shadows with tick interpolation and recoil. */
export class TankLayer {
  private meshes: { hull: T.InstancedMesh; turret: T.InstancedMesh }[] = [];
  private shadows: T.InstancedMesh;
  /** Cream ground ring under player tanks: a shape cue for "friendly" that needs no colour. */
  private rings: T.InstancedMesh;
  private poses = new Map<number, Pose>();
  private previous = new Map<number, { x: number; z: number }>();
  private recoil = new Map<number, number>();
  constructor(scene: T.Scene) {
    for (let i = 0; i < 4; i++) {
      this.meshes.push({
        hull: instance(scene, createHull(i), colorMat, CAPACITY, true),
        turret: instance(scene, createTurret(i), colorMat, CAPACITY, true),
      });
    }
    const shadowGeom = new T.CircleGeometry(0.48, 20);
    shadowGeom.rotateX(-Math.PI / 2);
    this.shadows = instance(
      scene,
      shadowGeom,
      new T.MeshBasicMaterial({
        color: p.shadow,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
      }),
      CAPACITY,
    );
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
    this.poses.clear();
    this.previous.clear();
    this.recoil.clear();
  }
  beforeTick(world: World) {
    this.previous.clear();
    for (const t of world.tanks) this.previous.set(t.id, { x: t.x, z: t.z });
  }
  onEvents(events: readonly BattleEvent[]) {
    for (const e of events) if (e.type === 'fire') this.recoil.set(e.tankId, 0.11);
  }
  render(world: World, alpha: number, dt: number, reducedMotion: boolean) {
    const slots = [0, 0, 0, 0];
    let rings = 0;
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
        m = this.meshes[k],
        r = this.recoil.get(tank.id) ?? 0;
      const [dx, dz] = DIRS[tank.dir];
      setAt(m.hull, slot, x, 0, z, pose.angle);
      setAt(
        m.turret,
        slot,
        x - dx * Math.max(0, r) * 0.38,
        0,
        z - dz * Math.max(0, r) * 0.38,
        target,
      );
      this.recoil.set(tank.id, Math.max(0, r - dt));
      setAt(this.shadows, i, x, 0.008, z, 0, k === 3 ? 1.1 : 0.96);
      if (tank.team === 'player') setAt(this.rings, rings++, x, 0.012, z);
    }
    this.meshes.forEach((m, i) => {
      m.hull.count = m.turret.count = slots[i];
      m.hull.instanceMatrix.needsUpdate = m.turret.instanceMatrix.needsUpdate = true;
    });
    this.shadows.count = world.tanks.length;
    this.shadows.instanceMatrix.needsUpdate = true;
    this.rings.count = rings;
    this.rings.instanceMatrix.needsUpdate = true;
  }
}
