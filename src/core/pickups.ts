// A single deterministic, reachable pickup at a time. All durations are simulation ticks.
import { route } from '../ai/combat';
import { blocked } from './collision';
import { BASE_MAX_HP, HZ, RADIUS } from './rules';
import type { World } from './world';

export const PICKUP_KINDS = ['repair', 'shield', 'rapid', 'reinforce'] as const;
export type PickupKind = (typeof PICKUP_KINDS)[number];
export const PICKUP_LABELS: Record<PickupKind, string> = {
  repair: 'Depot repair',
  shield: 'Tank shield',
  rapid: 'Rapid fire',
  reinforce: 'Depot shield',
};
type Position = { x: number; z: number };
export type Pickup = Position & { kind: PickupKind; expires: number };

export class Pickups {
  active: Pickup | null = null;
  rapidUntil = 0;
  baseShieldUntil = 0;
  private next = 0;

  drop(world: World, near: Position) {
    if (this.active || !world.tanks.includes(world.player)) return;
    const distance = (p: Position) => Math.hypot(p.x - near.x, p.z - near.z);
    const candidates = world.map
      .cells()
      .filter((c) => c.kind === '.')
      .map((c) => ({ x: c.x + 0.5, z: c.z + 0.5 }))
      .filter(
        (c) =>
          !blocked(world.map, c.x, c.z) &&
          !world.tanks.some((t) => Math.hypot(t.x - c.x, t.z - c.z) < 2 * RADIUS) &&
          !world.campaign?.lanes.some((s) => Math.hypot(s.x - c.x, s.z - c.z) < 0.9),
      )
      .sort((a, b) => distance(a) - distance(b));
    for (const c of candidates) {
      const path = route(world.map, world.player, c);
      const end = path.at(-1);
      if (!end || end.x !== c.x || end.z !== c.z) continue;
      this.active = {
        ...c,
        kind: PICKUP_KINDS[this.next++ % PICKUP_KINDS.length],
        expires: world.tick + 15 * HZ,
      };
      return;
    }
  }

  advance(world: World) {
    const item = this.active;
    if (!item) return;
    if (world.tick >= item.expires) {
      this.active = null;
      return;
    }
    const player = world.player;
    if (!world.tanks.includes(player) || Math.hypot(player.x - item.x, player.z - item.z) > 0.55)
      return;
    this.active = null;
    world.feedback?.push({ type: 'pickup' });
    switch (item.kind) {
      case 'repair':
        if (world.baseHp < BASE_MAX_HP) world.baseHp++;
        else this.baseShieldUntil = Math.max(this.baseShieldUntil, world.tick + 4 * HZ);
        break;
      case 'shield':
        player.protectedUntil = Math.max(player.protectedUntil ?? 0, world.tick + 5 * HZ);
        break;
      case 'rapid':
        this.rapidUntil = world.tick + 8 * HZ;
        player.cooldown = Math.min(player.cooldown, 11);
        break;
      case 'reinforce':
        this.baseShieldUntil = Math.max(this.baseShieldUntil, world.tick + 8 * HZ);
        break;
    }
  }
}
