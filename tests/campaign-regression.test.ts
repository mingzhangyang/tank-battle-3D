import { describe, expect, it } from 'vitest';
import { World } from '../src/core/world';
import { STAGES } from '../src/maps/campaign';
import { HZ, RADIUS } from '../src/core/rules';
import type { PickupKind } from '../src/core/pickups';
import { blocked } from '../src/core/collision';

const idle = { direction: null, fire: false };

describe('T3 campaign regressions', () => {
  it('offers every pickup before stage clear via scheduled kills on all three boards', () => {
    let carry: { lives: number; score: number } | undefined;
    for (const [stage, map] of STAGES.entries()) {
      const world = new World(1, 0, {
        rules: 'campaign',
        controller: { spawn() {}, update() {} },
        stage,
        map,
        carry,
      });
      const campaign = world.campaign!;
      const collected: PickupKind[] = [];
      for (let tick = 0; tick < 4000 && campaign.status === 'playing'; tick++) {
        world.step(idle);
        for (const enemy of world.tanks.filter((tank) => tank.team === 'enemy')) {
          while (world.tanks.includes(enemy)) campaign.hit(world, enemy, 'player');
        }
        const pickup = campaign.pickups.active;
        if (!pickup) continue;
        expect(campaign.defeated).toBeLessThan(12);
        expect(campaign.status).toBe('playing');
        Object.assign(world.player, { x: pickup.x, z: pickup.z });
        world.step(idle);
        expect(campaign.pickups.active).toBeNull();
        collected.push(pickup.kind);
        if (pickup.kind === 'reinforce') {
          expect(campaign.pickups.baseShieldUntil).toBeGreaterThan(world.tick);
          world.bullets.push({ id: 999, x: 6.5, z: 11.95, dir: 2, team: 'enemy' });
          world.step(idle);
          expect(world.baseHp).toBe(3);
        }
        Object.assign(world.player, map.playerSpawn);
      }
      expect(collected).toEqual(['repair', 'shield', 'rapid', 'reinforce', 'repair']);
      expect(campaign.defeated).toBe(12);
      expect(campaign.status).toBe('cleared');
      expect(campaign.pickups.active).toBeNull();
      carry = { lives: campaign.lives, score: campaign.score };
    }
  });

  for (const x of [5.5, 6.1]) {
    it(`recovers and fires at an off-axis stationary player from x=${x}`, () => {
      const world = new World(1, 0, { rules: 'campaign' });
      Object.assign(world.player, { x: 6.9, z: 7.9, protectedUntil: 10 * HZ });
      world.spawnCampaignTank('enemy', 1, { x, z: 7.5 });
      const enemy = world.tanks[1];
      let fired = false;
      let moved = false;
      for (let tick = 0; tick < 4 * HZ && !fired; tick++) {
        world.step(idle);
        expect(blocked(world.map, enemy.x, enemy.z)).toBe(false);
        const clearance = Math.hypot(enemy.x - world.player.x, enemy.z - world.player.z);
        expect(clearance).toBeGreaterThanOrEqual(2 * RADIUS - 1e-8);
        moved ||= Math.hypot(enemy.x - x, enemy.z - 7.5) > (x === 5.5 ? 0.05 : 0.25);
        fired = world.events.some((event) => event.type === 'fire' && event.tankId === enemy.id);
      }
      expect(moved).toBe(true);
      expect(fired).toBe(true);
    });
  }
});
