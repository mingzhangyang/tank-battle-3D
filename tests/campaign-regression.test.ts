import { describe, expect, it } from 'vitest';
import { World } from '../src/core/world';
import { STAGES } from '../src/maps/campaign';
import { HZ, RADIUS } from '../src/core/rules';
import type { PickupKind } from '../src/core/pickups';
import { blocked } from '../src/core/collision';

const idle = { direction: null, fire: false };

describe('T3 campaign regressions', () => {
  it('offers every pickup before stage clear via scheduled kills on all boards', () => {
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
      expect(w.tick).toBe(120 + [210, 180, 165, 180, 180][stage]);
    }
  });
});

describe('T6 mission deadlines', () => {
  for (const stage of [3, 4]) {
    const map = STAGES[stage];
    it('resolves ' + map.name + ' on the exact tick with destruction taking priority', () => {
      for (const outcome of ['deadline', 'kill', 'base', 'lives']) {
        const w = new World(1, 0, { map, stage, rules: 'campaign' });
        const c = w.campaign!;
        w.tick = map.objective!.seconds * HZ - 1;
        c.advance(w);
        expect(c.status).toBe('playing');
        expect(c.secondsLeft(w.tick)).toBe(1);
        w.tick++;
        if (outcome !== 'deadline') c.defeated = 12;
        if (outcome === 'base') w.baseHp = 0;
        if (outcome === 'lives') c.lives = 0;
        c.advance(w);
        expect(c.status).toBe(
          outcome === 'kill' || (stage === 3 && outcome === 'deadline') ? 'cleared' : 'lost',
        );
        expect(c.warning).toBeNull();
      }
    });
    it('announces its variant before spawn on ' + map.name, () => {
      const w = new World(1, 0, { map, stage, rules: 'campaign' });
      const kind = stage === 3 ? 4 : 5;
      for (let i = 0; i < 400 && w.campaign!.warning?.kind !== kind; i++) w.step(idle);
      const warning = w.campaign!.warning!;
      expect(warning.kind).toBe(kind);
      expect(warning.due - w.tick).toBe(HZ);
      while (w.tick < warning.due) w.step(idle);
      expect(w.tanks.find((t) => t.kind === kind)?.hp).toBe(stage === 3 ? 1 : 2);
    });
  }
});

import { FIXTURE_SEED } from '../src/core/fixture';
it('keeps stationary north fire from clearing more than half of any field', () => {
  for (const [stage, map] of STAGES.entries()) {
    const w = new World(FIXTURE_SEED + stage, 0, { rules: 'campaign', stage, map });
    const campaign = w.campaign!;
    while (campaign.status === 'playing' && w.tick < 120 * HZ)
      w.step({ direction: null, fire: true });
    expect(campaign.status, map.name).toBe('lost');
    expect(campaign.defeated, map.name).toBeLessThanOrEqual(6);
  }
});

it('clears all five fields in sequence with movement and fire alone', () => {
  let carry: { lives: number; score: number } | undefined;
  // Each patrol chooses an initial depth, a firing tolerance and a sidestep distance.
  const patrols = [
    { depth: 7.5, tolerance: 0.35, dodge: 2 },
    { depth: 11.5, tolerance: 0.4, dodge: 0 },
    { depth: 8.5, tolerance: 0.4, dodge: 1.5 },
    null, // Twin Locks uses the back rank instead.
    { depth: 7.5, tolerance: 0.4, dodge: 0 },
  ];
  for (const [stage, map] of STAGES.entries()) {
    const w = new World(FIXTURE_SEED + stage, 0, { rules: 'campaign', stage, map, carry });
    const c = w.campaign!;
    const patrol = patrols[stage];
    while (c.status === 'playing' && w.tick <= 120 * HZ) {
      const p = w.player;
      let direction: number | null = null;
      if (!patrol) {
        // Cross from the left bank to cover the depot, then face north.
        if (p.x < 6.47) direction = 1;
        else if (p.z > 11.45) direction = 0;
      } else {
        // Track the southernmost enemy and step aside for incoming shells.
        const target = w.tanks.filter((t) => t.team === 'enemy').sort((a, b) => b.z - a.z)[0];
        const x = target?.x ?? c.base.x;
        const bullet = w.bullets.find(
          (b) =>
            b.team === 'enemy' &&
            b.dir === 2 &&
            b.z < p.z &&
            p.z - b.z < patrol.dodge &&
            Math.abs(b.x - p.x) < 0.6,
        );
        if (bullet) direction = p.x >= bullet.x ? 1 : 3;
        else if (p.z > patrol.depth) direction = 0;
        else if (Math.abs(p.x - x) > patrol.tolerance) direction = p.x < x ? 1 : 3;
        else if (p.dir !== 0) direction = 0;
      }
      w.step({ direction, fire: true });
    }
    expect(c.status, map.name).toBe('cleared');
    carry = { lives: c.lives, score: c.score };
  }
});

import { GENTLE_START } from '../src/core/world';
describe('first field learning start', () => {
  const opening = (gentle?: typeof GENTLE_START) =>
    new World(FIXTURE_SEED, 0, { rules: 'campaign', gentle });
  it('gives an idle player at least half as long again without making the field winnable', () => {
    const survive = (w: World) => {
      while (w.campaign!.status === 'playing' && w.tick < 120 * HZ) w.step(idle);
      expect(w.campaign!.status).toBe('lost');
      return w.tick;
    };
    expect(survive(opening(GENTLE_START))).toBeGreaterThan(survive(opening()) * 1.5);
  });
  it('returns to the normal cadence after the first wave and keeps longer shields', () => {
    const w = opening(GENTLE_START),
      items = w.campaign!.pickups;
    w.spawnCampaignTank('enemy', 1, { x: 0.5, z: 0.5 });
    const enemy = w.tanks[1];
    for (const [defeated, cooldown] of [
      [0, 48 * GENTLE_START.cooldown],
      [4, 48],
    ]) {
      w.campaign!.defeated = defeated;
      enemy.cooldown = 0;
      w.fire(enemy);
      expect(enemy.cooldown).toBe(cooldown);
    }
    items.active = { ...w.player, expires: 60, kind: 'reinforce' };
    items.advance(w);
    expect(items.baseShieldUntil).toBe(GENTLE_START.shieldSeconds * HZ);
  });
});
