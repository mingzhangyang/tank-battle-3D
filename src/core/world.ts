// Deterministic browser-independent simulation. No renderer or wall-clock state.
import type { TankController } from '../ai/controller';
import { ProxyWander } from '../ai/proxy';
import { CombatAI } from '../ai/combat';
import type { TileGrid } from '../maps/grid';
import { loadMap } from '../maps/loader';
import { MEADOW } from '../maps/meadow';
import type { MapDefinition } from '../maps/schema';
import { blocked, firstHit, segmentCircle } from './collision';
import { Campaign, ENEMY_HP, PLAYER_HP, type Carry, type Position } from './campaign';
import { FIXTURE_SEED } from './fixture';
import { Rng } from './rng';
import {
  BASE_MAX_HP,
  COOLDOWN,
  DIRS,
  HZ,
  MAX_BULLETS,
  MAX_PROXIES,
  MUZZLE_OFFSET,
  RADIUS,
  SHOT_SPEED,
  SPAWN_CLEARANCE,
  SPEED,
} from './rules';
import type { BattleEvent, Command, Hit, PresentationEvent, Projectile, Tank, Team } from './types';

export type BattleRules = 'destructible' | 'training' | 'campaign';
export { BASE_MAX_HP };

/** Gives new players time to find the controls on the first field. */
export const GENTLE_START = { shieldSeconds: 20, cooldown: 3 };

export type WorldOptions = {
  /** Map to load; a fresh mutable grid is built for this World. Defaults to Meadow Depot. */
  map?: MapDefinition;
  /** Behaviour for enemy tanks. Defaults to the T1 scripted proxy. */
  controller?: TankController;
  /** Training preserves the original T1 performance fixture. */
  rules?: BattleRules;
  stage?: number;
  practice?: boolean;
  carry?: Carry;
  /** Learning start: a timed depot shield, and a slower enemy cadence through the first wave. */
  gentle?: { shieldSeconds: number; cooldown: number };
  /** Opt-in presentation details; disabled for deterministic fixtures and the lab. */
  presentation?: boolean;
};

/** Fire cooldown in ticks after a shot; enemy proxies get a slower, staggered cadence. */
export function fireCooldown(tank: Tank) {
  return COOLDOWN + (tank.team === 'player' ? 0 : 12 + (tank.id % 9));
}

export class World {
  tick = 0;
  nextId = 1;
  tanks: Tank[] = [];
  bullets: Projectile[] = [];
  events: BattleEvent[] = [];
  readonly feedback: PresentationEvent[] | undefined;
  shots = 0;
  playerShots = 0;
  impacts = 0;
  brickHits = 0;
  baseHp = BASE_MAX_HP;
  readonly rules: BattleRules;
  readonly campaign: Campaign | undefined;
  private playerTank: Tank;
  readonly rng: Rng;
  readonly map: TileGrid;
  readonly controller: TankController;
  private readonly gentleCooldown: number;
  constructor(seed = FIXTURE_SEED, proxyCount = 6, options: WorldOptions = {}) {
    const def = options.map ?? MEADOW;
    this.rules = options.rules ?? 'training';
    this.feedback = options.presentation ? [] : undefined;
    this.gentleCooldown = options.gentle?.cooldown ?? 1;
    this.rng = new Rng(seed);
    this.map = loadMap(def);
    this.controller =
      options.controller ?? (this.rules === 'campaign' ? new CombatAI() : new ProxyWander());
    const spawn = def.playerSpawn;
    this.playerTank = {
      id: 0,
      team: 'player',
      x: spawn.x,
      z: spawn.z,
      dir: 0,
      kind: 0,
      cooldown: 0,
    };
    this.tanks.push(this.playerTank);
    if (this.rules === 'campaign') {
      this.playerTank.hp = PLAYER_HP;
      this.playerTank.protectedUntil = 2 * HZ;
      this.campaign = new Campaign(def, options.stage ?? 0, options.carry, options.practice);
      this.campaign.pickups.baseShieldUntil = (options.gentle?.shieldSeconds ?? 0) * HZ;
      return;
    }
    let cells = this.map
      .cells()
      .map((c) => ({ kind: c.kind, x: c.x + 0.5, z: c.z + 0.5 }))
      .filter((c) => c.kind === '.' && Math.hypot(c.x - spawn.x, c.z - spawn.z) > SPAWN_CLEARANCE);
    if (this.rules === 'destructible' && def.enemySpawns)
      cells = def.enemySpawns.map((s) => ({ ...s, kind: '.' as const }));
    else
      for (let i = cells.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng.next() * (i + 1));
        [cells[i], cells[j]] = [cells[j], cells[i]];
      }
    const count = Math.min(MAX_PROXIES, Math.max(0, Math.trunc(proxyCount)), cells.length);
    for (let i = 0; i < count; i++) {
      const c = cells[i];
      const tank: Tank = {
        id: i + 1,
        team: 'enemy',
        x: c.x,
        z: c.z,
        dir: Math.floor(this.rng.next() * 4),
        kind: 1 + (i % 3),
        cooldown: 12 + (i % 22),
      };
      this.tanks.push(tank);
      this.controller.spawn(tank, this.rng);
    }
  }
  /** The player-controlled tank. */
  get player(): Tank {
    return this.playerTank;
  }
  get campaignBase() {
    return this.campaign?.base;
  }
  /** Campaign spawns are validated by Campaign before insertion. IDs never repeat. */
  spawnCampaignTank(team: Team, kind: number, position: Position) {
    const tank: Tank = {
      id: this.nextId++,
      team,
      kind,
      x: position.x,
      z: position.z,
      dir: team === 'player' ? 0 : 2,
      cooldown: team === 'player' ? 0 : HZ,
      hp: team === 'player' ? PLAYER_HP : (ENEMY_HP[kind] ?? 1),
      protectedUntil: team === 'player' ? this.tick + 2 * HZ : 0,
    };
    this.tanks.push(tank);
    if (team === 'player') this.playerTank = tank;
    else {
      this.controller.spawn(tank, this.rng);
      this.feedback?.push({ type: 'spawn' });
    }
  }
  private triggerHeld = false;
  private queuedShot: { tank: Tank; dir: number } | null = null;

  move(tank: Tank, dir: number, speed: number) {
    tank.dir = dir;
    const [dx, dz] = DIRS[dir],
      x = tank.x + (dx * speed) / HZ,
      z = tank.z + (dz * speed) / HZ;
    if (!blocked(this.map, x, z)) return this.placeTank(tank, x, z);
    if (!this.campaign || tank !== this.player) return false;

    // Only nudge toward a passable lane. Spend this tick moving sideways,
    // never snap through the corner or add speed to the forward step.
    const lateral = dx ? z : x;
    const offset = Math.floor(lateral) + 0.5 - lateral;
    if (
      Math.abs(offset) > 0.21 ||
      Math.abs(offset) < 1e-8 ||
      blocked(this.map, x + Math.abs(dz) * offset, z + Math.abs(dx) * offset)
    )
      return false;
    const step = Math.sign(offset) * Math.min(Math.abs(offset), speed / HZ);
    const nx = tank.x + Math.abs(dz) * step,
      nz = tank.z + Math.abs(dx) * step;
    return !blocked(this.map, nx, nz) && this.placeTank(tank, nx, nz);
  }
  private placeTank(tank: Tank, x: number, z: number) {
    if (
      this.tanks.some(
        (other) =>
          other !== tank && (x - other.x) ** 2 + (z - other.z) ** 2 < (RADIUS * 2) ** 2 - 1e-10,
      )
    )
      return false;
    tank.x = x;
    tank.z = z;
    return true;
  }
  private impact(h: Hit, team: Team) {
    this.impacts++;
    if (h.kind === 'b') this.brickHits++;
    let outcome: Extract<PresentationEvent, { type: 'contact' }>['outcome'] = 'hit';
    if (this.rules !== 'training' && h.cell) {
      const { x, z, quarter } = h.cell;
      if (h.kind === 'b' && quarter !== undefined && this.map.breakQuarter(x, z, quarter))
        outcome = 'break';
      if (
        h.kind === 'A' &&
        team === 'enemy' &&
        (this.campaign?.pickups.baseShieldUntil ?? 0) > this.tick
      )
        outcome = 'shield';
      if (
        h.kind === 'A' &&
        team === 'enemy' &&
        this.baseHp > 0 &&
        (this.campaign?.pickups.baseShieldUntil ?? 0) <= this.tick
      ) {
        this.baseHp--;
        outcome = this.baseHp === 0 ? 'destroy' : 'damage';
        if (this.baseHp === 0) this.map.set(x, z, '.');
      }
    }
    this.events.push({ type: 'impact', x: h.x, z: h.z, kind: h.kind });
    this.feedback?.push({ type: 'contact', material: h.kind, outcome });
  }
  /** Terrain wins exact ties; opponents are swept in stable entity order. */
  private resolveShot(x: number, z: number, nx: number, nz: number, team: Team) {
    const wall = firstHit(this.map, x, z, nx, nz, this.rules !== 'training');
    let target: Tank | undefined;
    let t = wall?.t ?? Infinity;
    if (this.campaign)
      for (const tank of this.tanks) {
        if (tank.team === team) continue;
        const hit = segmentCircle(x, z, nx, nz, tank.x, tank.z);
        if (hit !== null && hit < t) {
          t = hit;
          target = tank;
        }
      }
    if (target && this.campaign) {
      this.impacts++;
      const shielded = (target.protectedUntil ?? 0) > this.tick;
      this.campaign.hit(this, target, team);
      const destroyed = !this.tanks.includes(target);
      this.events.push({
        type: 'impact',
        kind: 'tank',
        wreck:
          destroyed && target.team === 'enemy'
            ? { kind: target.kind, x: target.x, z: target.z, dir: target.dir }
            : undefined,
        x: x + (nx - x) * t,
        z: z + (nz - z) * t,
      });
      if (destroyed) this.controller.remove?.(target);
      this.feedback?.push({
        type: 'contact',
        material: 'tank',
        outcome: destroyed ? 'destroy' : shielded ? 'shield' : 'damage',
      });
      return true;
    }
    if (wall) {
      this.impact(wall, team);
      return true;
    }
    return false;
  }
  fire(tank: Tank) {
    if (
      (this.campaign && (!this.tanks.includes(tank) || this.campaign.status !== 'playing')) ||
      tank.cooldown > 0 ||
      this.bullets.length >= MAX_BULLETS
    )
      return;
    tank.cooldown =
      this.campaign && tank.team === 'enemy'
        ? [0, 48, 54, 84, 75, 36][tank.kind] * (this.campaign.wave === 1 ? this.gentleCooldown : 1)
        : this.campaign && this.campaign.pickups.rapidUntil > this.tick
          ? 11
          : fireCooldown(tank);
    const [dx, dz] = DIRS[tank.dir],
      x = tank.x + dx * MUZZLE_OFFSET,
      z = tank.z + dz * MUZZLE_OFFSET;
    this.shots++;
    if (tank.team === 'player') this.playerShots++;
    this.events.push({ type: 'fire', x, z, tankId: tank.id, dir: tank.dir });
    this.feedback?.push({ type: 'shot', tankKind: tank.kind });
    if (this.resolveShot(tank.x, tank.z, x, z, tank.team)) return;
    this.bullets.push({ id: this.nextId++, x, z, dir: tank.dir, team: tank.team });
  }
  step(command: Command) {
    this.events.length = 0;
    if (this.feedback) this.feedback.length = 0;
    const wave = this.feedback ? this.campaign?.wave : undefined;
    if (this.campaign && this.campaign.status !== 'playing') return;
    this.tick++;
    for (const t of this.tanks) if (t.cooldown > 0) t.cooldown--;
    const player = this.player;
    if (
      this.tanks.includes(player) &&
      command.direction !== null &&
      Number.isInteger(command.direction) &&
      command.direction >= 0 &&
      command.direction < 4
    )
      this.move(player, command.direction, SPEED);
    // Buffer only fresh taps in the final 67 ms. Never carry a shot across lives.
    if (this.campaign) {
      if (command.cancelFire) this.triggerHeld = false;
      if (
        command.cancelFire ||
        this.queuedShot?.tank !== player ||
        this.queuedShot.dir !== player.dir ||
        !this.tanks.includes(player)
      )
        this.queuedShot = null;
      if (
        command.fire &&
        !this.triggerHeld &&
        player.cooldown > 0 &&
        player.cooldown <= 4 &&
        this.tanks.includes(player)
      )
        this.queuedShot = { tank: player, dir: player.dir };
      this.triggerHeld = command.fire;
    }
    if ((command.fire || this.queuedShot) && this.tanks.includes(player)) {
      if (player.cooldown === 0) {
        this.fire(player);
        this.queuedShot = null;
      }
    }
    const actors = this.campaign ? this.tanks.slice() : this.tanks;
    for (const t of actors)
      if (t.team === 'enemy' && (!this.campaign || this.tanks.includes(t)))
        this.controller.update(t, this);
    let write = 0;
    for (const b of this.bullets) {
      const [dx, dz] = DIRS[b.dir],
        nx = b.x + (dx * SHOT_SPEED) / HZ,
        nz = b.z + (dz * SHOT_SPEED) / HZ;
      if (this.resolveShot(b.x, b.z, nx, nz, b.team)) continue;
      b.x = nx;
      b.z = nz;
      this.bullets[write++] = b;
    }
    this.bullets.length = write;
    this.campaign?.advance(this);
    if (wave !== undefined && this.campaign && this.campaign.wave > wave)
      this.feedback?.push({ type: 'wave' });
  }
}
