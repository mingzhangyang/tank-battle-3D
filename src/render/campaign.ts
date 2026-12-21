// Render-only campaign cues. No animation is required to understand any marker.
import * as T from 'three';
import { HZ } from '../core/rules';
import type { World } from '../core/world';
import { PICKUP_KINDS, type PickupKind } from '../core/pickups';
import { bake, block, C, cylinder, instance, p, setAt, type Part } from './kit';

/** White tokens tinted per kind; the relief on top identifies the upgrade without colour. */
export function pickupGeometry(kind: PickupKind) {
  const white = '#FFFFFF',
    dark = '#6F7F84';
  const parts: Part[] = [
    cylinder(0.25, 0.285, 0.1, 0, -0.05, 0, white, 12),
    cylinder(0.215, 0.215, 0.012, 0, 0.004, 0, dark, 12),
  ];
  if (kind === 'repair') {
    parts.push(
      block(0.32, 0.12, 0.11, 0, 0.07, 0, white),
      block(0.11, 0.12, 0.32, 0, 0.07, 0, white),
    );
  } else if (kind === 'shield') {
    // A heater shield lying face up, with a raised central ridge.
    const shape = new T.Shape();
    shape.moveTo(-0.15, 0.15);
    shape.lineTo(0.15, 0.15);
    shape.lineTo(0.14, -0.04);
    shape.lineTo(0, -0.19);
    shape.lineTo(-0.14, -0.04);
    shape.closePath();
    const g = new T.ExtrudeGeometry(shape, {
      depth: 0.08,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelOffset: -0.03,
      bevelSegments: 1,
    });
    parts.push({ g, x: 0, y: 0.01, z: 0, c: white, rx: -Math.PI / 2 });
    parts.push(block(0.035, 0.05, 0.24, 0, 0.13, 0, white, 0.012));
  } else if (kind === 'rapid') {
    for (const x of [-0.1, 0, 0.1]) {
      parts.push(
        cylinder(0.038, 0.038, 0.15, x, 0.08, 0.05, white, 8, -Math.PI / 2),
        cylinder(0.004, 0.038, 0.12, x, 0.08, -0.085, white, 8, -Math.PI / 2),
        cylinder(0.043, 0.043, 0.03, x, 0.08, 0.13, dark, 8, -Math.PI / 2),
      );
    }
  } else {
    for (const [x, y, z] of [
      [-0.085, 0.05, 0],
      [0.085, 0.05, 0],
      [0, 0.14, 0],
    ])
      parts.push(block(0.155, 0.085, 0.2, x, y, z, white, 0.018));
  }
  return bake(parts);
}

export class CampaignMarkers {
  private pickups: Record<PickupKind, T.BufferGeometry>;
  private rings: T.InstancedMesh;
  private pickup: T.InstancedMesh;
  constructor(scene: T.Scene) {
    const geometry = new T.RingGeometry(0.53, 0.68, 32);
    geometry.rotateX(-Math.PI / 2);
    this.rings = instance(
      scene,
      geometry,
      // The transparent pass runs after the ground, which is drawn last among opaque models.
      new T.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
      }),
      12,
    );
    this.rings.receiveShadow = false;
    this.pickups = Object.fromEntries(
      PICKUP_KINDS.map((kind) => [kind, pickupGeometry(kind)]),
    ) as Record<PickupKind, T.BufferGeometry>;
    this.pickup = instance(
      scene,
      this.pickups.repair,
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.38 }),
      1,
      true,
    );
    this.rings.visible = this.pickup.visible = false;
  }
  /** Only one token geometry is in the scene at a time; release the others explicitly. */
  dispose() {
    for (const geometry of Object.values(this.pickups)) geometry.dispose();
  }
  render(world: World, reduced = false) {
    const campaign = world.campaign;
    let count = 0;
    const ring = (x: number, z: number, color: string, scale = 1) => {
      setAt(this.rings, count, x, 0.024, z, 0, scale);
      this.rings.setColorAt(count++, C(color));
    };
    if (campaign) {
      const warning = campaign.warning;
      const marker = (kind: number) => (kind === 4 ? '#00ced1' : kind === 5 ? '#be65ff' : p.gold);
      if (warning) ring(warning.x, warning.z, marker(warning.kind));
      for (const tank of world.tanks) {
        if (tank.kind >= 4) ring(tank.x, tank.z, marker(tank.kind), 0.78);
        if ((tank.telegraphUntil ?? 0) > world.tick) ring(tank.x, tank.z, p.enemy, 1.05);
        if ((tank.protectedUntil ?? 0) > world.tick) ring(tank.x, tank.z, p.friendly, 1.12);
      }
      if (campaign.pickups.baseShieldUntil > world.tick)
        ring(campaign.base.x, campaign.base.z, p.friendly, 1.2);
    }
    const item = campaign?.pickups.active;
    if (item) {
      const colors = {
        repair: p.friendly,
        shield: p.cream,
        rapid: p.gold,
        reinforce: p.steelLight,
      };
      ring(item.x, item.z, colors[item.kind], 0.62);
      this.pickup.geometry = this.pickups[item.kind];
      // Hover and sway gently; the raised icon always faces the player.
      const t = reduced ? 0 : world.tick / HZ;
      const y = 0.2 + 0.045 * Math.sin(t * 3.2);
      setAt(this.pickup, 0, item.x, y, item.z, 0.35 * Math.sin(t * 1.7), 1.2);
      this.pickup.setColorAt(0, C(colors[item.kind]));
      this.pickup.instanceMatrix.needsUpdate = true;
      if (this.pickup.instanceColor) this.pickup.instanceColor.needsUpdate = true;
    }
    this.pickup.count = item ? 1 : 0;
    this.pickup.visible = !!item;
    this.rings.count = count;
    this.rings.visible = count > 0;
    if (count) {
      this.rings.instanceMatrix.needsUpdate = true;
      if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
    }
  }
}
