// Render-only campaign cues. No animation is required to understand any marker.
import * as T from 'three';
import type { World } from '../core/world';
import { C, instance, p, setAt } from './kit';

export class CampaignMarkers {
  private rings: T.InstancedMesh;
  private pickup: T.InstancedMesh;
  constructor(scene: T.Scene) {
    const geometry = new T.RingGeometry(0.53, 0.68, 32);
    geometry.rotateX(-Math.PI / 2);
    this.rings = instance(
      scene,
      geometry,
      new T.MeshBasicMaterial({ color: 0xffffff, depthWrite: false, side: T.DoubleSide }),
      12,
    );
    this.rings.receiveShadow = false;
    this.pickup = instance(
      scene,
      new T.CylinderGeometry(0.24, 0.27, 0.18, 6),
      new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 }),
      1,
    );
    this.rings.visible = this.pickup.visible = false;
  }
  render(world: World) {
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
      setAt(this.pickup, 0, item.x, 0.13, item.z);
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
