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

import { depotThreatened } from '../src/ui/hud';

describe('T5.8 campaign controls and pressure', () => {
  const battle = () => new World(1, 0, { rules: 'campaign' });
  it('enters the meadow gap from nine offsets at normal speed and stops immediately', () => {
    for (let i = -4; i <= 4; i++) {
      const w = battle(),
        p = w.player;
      Object.assign(p, { x: 6.5 + i * 0.05, z: 10.5 });
      for (let tick = 0; tick < 40; tick++) {
        const { x, z } = p;
        w.step({ direction: 0, fire: false });
        expect(Math.hypot(x - p.x, z - p.z)).toBeLessThanOrEqual(0.050001);
        expect(blocked(w.map, p.x, p.z)).toBe(false);
      }
      expect(p.z).toBeLessThan(9);
      const { x, z } = p;
      w.step(idle);
      expect(p).toMatchObject({ x, z });
    }
  });
  it('buffers a late tap once, cancelling on turns and interruptions', () => {
    for (const mode of ['tap', 'turn', 'cancel', 'hold']) {
      const w = battle();
      for (let i = 0; i < 40; i++)
        w.step({
          direction: mode === 'turn' && i === 20 ? 1 : null,
          fire: i === 0 || i === 19 || (mode === 'hold' && i < 19),
          cancelFire: mode === 'cancel' && i === 20,
        });
      expect(w.playerShots).toBe(mode === 'tap' ? 2 : 1);
    }
  });
  it('warns only for inbound unblocked hostile shots and converts excess repair to protection', () => {
    const w = battle(),
      items = w.campaign!.pickups;
    w.bullets.push({ id: 99, x: 6.5, z: 8, dir: 2, team: 'enemy' });
    expect(depotThreatened(w)).toBe(true);
    w.map.set(6, 10, 'b');
    expect(depotThreatened(w)).toBe(false);
    w.map.set(6, 10, '.');
    w.bullets[0].dir = 0;
    expect(depotThreatened(w)).toBe(false);
    w.bullets[0].dir = 2;
    items.active = { ...w.player, expires: 60, kind: 'repair' };
    items.advance(w);
    expect(items.baseShieldUntil).toBe(4 * HZ);
    expect(depotThreatened(w)).toBe(false);
  });
  it('keeps advancing when a remote brick disappears mid-leg', () => {
    const w = battle();
    w.spawnCampaignTank('enemy', 1, { x: 0.5, z: 0.5 });
    const t = w.tanks[1];
    for (let i = 0; i < 15; i++) w.step(idle);
    const { x, z } = t;
    w.map.set(10, 1, '.');
    w.step(idle);
    expect(t.x + t.z).toBeGreaterThan(x + z);
  });
  it('spaces the first two arrivals by stage, including the warning', () => {
    for (const [stage, map] of STAGES.entries()) {
      const w = new World(1, 0, {
        rules: 'campaign',
        map,
        stage,
        controller: { spawn() {}, update() {} },
      });
      while (w.tick < 400 && w.campaign!.spawned < 2) w.step(idle);
      expect(w.tick).toBe(120 + [210, 180, 165][stage]);
    }
  });
});
