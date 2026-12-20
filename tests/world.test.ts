import { describe, it, expect } from 'vitest';
import { World } from '../src/core/world';
import { FixedClock } from '../src/core/clock';
import { blocked, firstHit } from '../src/core/collision';
import { scriptedCommand } from '../src/core/fixture';
import { RADIUS, MAX_BULLETS } from '../src/core/rules';
import { MEADOW } from '../src/maps/meadow';
import { loadMap } from '../src/maps/loader';
const map = loadMap(MEADOW);
const rows = MEADOW.rows;
describe('T1 deterministic battle simulation', () => {
  it('has a valid 13 x 13 fixture', () => {
    expect(rows).toHaveLength(13);
    expect(rows.every((r) => r.length === 13)).toBe(true);
  });
  it('stops the tank against a wall', () => {
    const w = new World(1, 0);
    for (let i = 0; i < 240; i++) w.step({ direction: 0, fire: false });
    expect(w.tanks[0].z).toBeGreaterThanOrEqual(4.43 - 1e-8);
    expect(w.tanks[0].z).toBeLessThan(4.49);
  });
  it('does not shoot through adjacent brick', () => {
    const w = new World(1, 0);
    Object.assign(w.tanks[0], { x: 2.5, z: 0.55, dir: 2 });
    w.step({ direction: null, fire: true });
    expect(w.brickHits).toBe(1);
    expect(w.bullets).toHaveLength(0);
  });
  it('allows shots over water, not hulls', () => {
    expect(blocked(map, 1.5, 3.5)).toBe(true);
    expect(firstHit(map, 1.5, 2.5, 1.5, 4.9)).toBeNull();
  });
  it('finds nearest swept hit', () => {
    const h = firstHit(map, 2.5, 0.5, 2.5, 7);
    expect(h?.kind).toBe('b');
    expect(h?.z).toBeCloseTo(1);
  });
  it('replays a busy 90 second fixture deterministically', () => {
    const a = new World(),
      b = new World();
    for (let i = 0; i < 5400; i++) {
      a.step(scriptedCommand(i));
      b.step(scriptedCommand(i));
    }
    expect(a).toEqual(b);
    expect(a.tanks).toHaveLength(7);
    expect(a.brickHits).toBeGreaterThan(100);
  });
  it('is independent of refresh rate and bounds catch-up', () => {
    const a = new World(),
      b = new World(),
      ac = new FixedClock(),
      bc = new FixedClock();
    for (let i = 0; i < 300; i++) ac.advance(1 / 30, () => a.step(scriptedCommand(a.tick)));
    for (let i = 0; i < 1440; i++) bc.advance(1 / 144, () => b.step(scriptedCommand(b.tick)));
    expect(a.tick).toBe(600);
    expect(a).toEqual(b);
    let n = 0;
    ac.reset();
    ac.advance(30, () => n++);
    expect(n).toBe(5);
  });
  it('bounds stress projectiles and prevents tank overlap', () => {
    const w = new World(5, 50);
    for (let i = 0; i < 600; i++) w.step(scriptedCommand(i));
    expect(w.tanks).toHaveLength(51);
    expect(w.bullets.length).toBeLessThanOrEqual(MAX_BULLETS);
    for (const t of w.tanks) expect(blocked(w.map, t.x, t.z)).toBe(false);
    for (let i = 0; i < w.tanks.length; i++)
      for (let j = i + 1; j < w.tanks.length; j++) {
        const a = w.tanks[i],
          b = w.tanks[j];
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(2 * RADIUS - 1e-8);
      }
  });
});

describe('T2 destructible battlefield', () => {
  const battle = () => new World(1, 0, { rules: 'destructible' });
  it('breaks one quarter per shot and restores all quarters on reset', () => {
    const w = battle();
    const shoot = () => {
      Object.assign(w.player, { x: 2.25, z: 0.55, dir: 2, cooldown: 0 });
      w.fire(w.player);
      for (let i = 0; i < 12; i++) w.step({ direction: null, fire: false });
    };
    shoot();
    expect(w.map.brickMask(2, 1)).toBe(14);
    shoot();
    expect(w.map.brickMask(2, 1)).toBe(10);
    expect(firstHit(w.map, 2.25, 0.5, 2.25, 1.9)).toBeNull();
    expect(blocked(w.map, 2.25, 1.5)).toBe(true);
    w.map.breakQuarter(2, 1, 1);
    w.map.breakQuarter(2, 1, 3);
    expect(w.map.get(2, 1)).toBe('.');
    expect(blocked(w.map, 2.5, 1.5)).toBe(false);
    expect(battle().map.brickMask(2, 1)).toBe(15);
  });
  it('resolves fast shots and seam ties, and preserves steel', () => {
    const w = battle();
    expect(firstHit(w.map, 2.5, 0.5, 2.5, 7)?.cell).toEqual({ x: 2, z: 1, quarter: 0 });
    w.bullets.push({ id: 10, x: 6.5, z: 0.95, dir: 2, team: 'player' });
    w.step({ direction: null, fire: false });
    expect(w.bullets).toHaveLength(0);
    expect(w.map.get(6, 1)).toBe('s');
  });
  it('damages the base only with enemy shots and resets its HP', () => {
    const w = battle();
    Object.assign(w.player, { x: 6.5, z: 11.55, dir: 2 });
    w.fire(w.player);
    expect(w.baseHp).toBe(3);
    for (let i = 0; i < 3; i++) {
      w.bullets.push({ id: 100 + i, x: 6.5, z: 11.95, dir: 2, team: 'enemy' });
      w.step({ direction: null, fire: false });
      expect(w.baseHp).toBe(2 - i);
    }
    expect(w.map.get(6, 12)).toBe('.');
    expect(battle().baseHp).toBe(3);
  });
  it('replays destruction deterministically', () => {
    const a = new World(2, 6, { rules: 'destructible' }),
      b = new World(2, 6, { rules: 'destructible' });
    for (let i = 0; i < 1800; i++) {
      a.step(scriptedCommand(i));
      b.step(scriptedCommand(i));
    }
    expect(a).toEqual(b);
    expect(a.map.version).toBeGreaterThan(0);
  });
});

describe('T3 campaign simulation', () => {
  const battle = () => new World(1, 0, { rules: 'campaign' });
  it('warns before spawning and creates the enemy after the warning', () => {
    const w = battle();
    for (let i = 0; i < 60; i++) w.step({ direction: null, fire: false });
    expect(w.campaign?.warning).not.toBeNull();
    expect(w.tanks).toHaveLength(1);
    for (let i = 0; i < 60; i++) w.step({ direction: null, fire: false });
    expect(w.campaign?.spawned).toBe(1);
    expect(w.tanks).toHaveLength(2);
  });
  it('resolves nearest tank hit, heavy HP and scoring', () => {
    const w = battle();
    w.spawnCampaignTank('enemy', 3, { x: 6.5, z: 10.5 });
    const enemy = w.tanks[1];
    for (let i = 0; i < 3; i++) {
      Object.assign(w.player, { x: 6.5, z: 11.5, dir: 0, cooldown: 0 });
      w.fire(w.player);
      // The shot at muzzle distance intersects the heavy hull.
      expect(enemy.hp).toBe(2 - i);
    }
    expect(w.tanks).toHaveLength(1);
    expect(w.campaign?.score).toBe(300);
  });
  it('consumes a life, waits, and respawns with invulnerability', () => {
    const w = battle();
    w.player.protectedUntil = 0;
    expect(w.player.hp).toBe(3);
    for (const hp of [2, 1]) {
      w.bullets.push({ id: 90 + hp, team: 'enemy', x: 6.5, z: 11, dir: 2 });
      w.step({ direction: null, fire: false });
      expect(w.player.hp).toBe(hp);
      expect(w.campaign?.lives).toBe(3);
      expect(w.tanks).toContain(w.player);
    }
    w.bullets.push({ id: 99, team: 'enemy', x: 6.5, z: 11, dir: 2 });
    w.step({ direction: null, fire: false });
    expect(w.campaign?.lives).toBe(2);
    expect(w.tanks.some((t) => t.team === 'player')).toBe(false);
    for (let i = 0; i < 60; i++) w.step({ direction: null, fire: false });
    expect(w.tanks).toContain(w.player);
    expect(w.player.hp).toBe(3);
    expect(w.player.protectedUntil).toBeGreaterThan(w.tick);
  });
  it('freezes a lost stage and is deterministic under a seeded replay', () => {
    const a = battle(),
      b = battle();
    for (let i = 0; i < 900; i++) {
      a.step(scriptedCommand(i));
      b.step(scriptedCommand(i));
    }
    expect(a).toEqual(b);
    a.baseHp = 0;
    a.step({ direction: null, fire: false });
    expect(a.campaign?.status).toBe('lost');
    const tick = a.tick;
    a.step({ direction: null, fire: false });
    expect(a.tick).toBe(tick);
  });
});

describe('T3 pickups and progression', () => {
  const battle = () => new World(1, 0, { rules: 'campaign' });
  it('collects repair, shield, rapid fire and depot protection in simulation time', () => {
    const w = battle();
    const campaign = w.campaign!;
    const grant = (kind: 'repair' | 'shield' | 'rapid' | 'reinforce') => {
      campaign.pickups.active = {
        x: w.player.x,
        z: w.player.z,
        kind,
        expires: w.tick + 100,
      };
      campaign.pickups.advance(w);
      expect(campaign.pickups.active).toBeNull();
    };
    w.baseHp = 2;
    grant('repair');
    expect(w.baseHp).toBe(3);
    grant('shield');
    expect(w.player.protectedUntil).toBeGreaterThan(w.tick);
    grant('rapid');
    w.fire(w.player);
    expect(w.player.cooldown).toBe(11);
    grant('reinforce');
    w.bullets.push({ id: 88, team: 'enemy', x: 6.5, z: 11.95, dir: 2 });
    w.step({ direction: null, fire: false });
    expect(w.baseHp).toBe(3);
  });
  it('clears after all twelve enemies and gives loss precedence', () => {
    const w = battle();
    const campaign = w.campaign!;
    campaign.defeated = 12;
    w.step({ direction: null, fire: false });
    expect(campaign.status).toBe('cleared');
    const lost = battle();
    lost.campaign!.defeated = 12;
    lost.baseHp = 0;
    lost.step({ direction: null, fire: false });
    expect(lost.campaign?.status).toBe('lost');
  });
});

describe('T3 scheduled wave regression', () => {
  const idle = { direction: null, fire: false };
  const controller = { spawn() {}, update() {} };
  const battle = () => new World(1, 0, { rules: 'campaign', controller });
  it('cancels an obstructed warning and retries a clear lane', () => {
    const w = battle();
    for (let i = 0; i < 60; i++) w.step(idle);
    const warning = w.campaign!.warning!;
    Object.assign(w.player, { x: warning.x, z: warning.z });
    for (let i = 0; i < 60; i++) w.step(idle);
    expect(w.campaign!.spawned).toBe(0);
    expect(w.campaign!.warning).toBeNull();
    Object.assign(w.player, { x: 6.5, z: 11.5 });
    for (let i = 0; i < 90; i++) w.step(idle);
    expect(w.campaign!.spawned).toBe(1);
  });
  it('runs all scheduled waves to completion without changing counters by hand', () => {
    const w = battle();
    const campaign = w.campaign!;
    let expectedScore = 0;
    for (let tick = 0; tick < 4000 && campaign.status === 'playing'; tick++) {
      w.step(idle);
      for (const enemy of w.tanks.filter((t) => t.team === 'enemy')) {
        expectedScore += [0, 100, 150, 300][enemy.kind];
        while (w.tanks.includes(enemy)) campaign.hit(w, enemy, 'player');
      }
    }
    expect(campaign.spawned).toBe(12);
    expect(campaign.defeated).toBe(12);
    expect(campaign.remaining).toBe(0);
    expect(campaign.wave).toBe(3);
    expect(campaign.score).toBe(expectedScore);
    expect(campaign.status).toBe('cleared');
  });
  it('does not damage allied tanks or score a removed tank twice', () => {
    const w = battle();
    const campaign = w.campaign!;
    w.spawnCampaignTank('enemy', 1, { x: 6.5, z: 10.5 });
    const enemy = w.tanks[1];
    campaign.hit(w, enemy, 'enemy');
    expect(enemy.hp).toBe(1);
    campaign.hit(w, enemy, 'player');
    campaign.hit(w, enemy, 'player');
    expect(campaign.score).toBe(100);
    expect(campaign.defeated).toBe(1);
    expect(w.tanks).toEqual([w.player]);
  });
});
