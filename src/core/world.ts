// Deterministic browser-independent simulation. No renderer or wall-clock state.
import type { TankController } from '../ai/controller';
import { ProxyWander } from '../ai/proxy';
import type { TileGrid } from '../maps/grid';
import { loadMap } from '../maps/loader';
import { MEADOW } from '../maps/meadow';
import type { MapDefinition } from '../maps/schema';
import { blocked, firstHit } from './collision';
import { FIXTURE_SEED } from './fixture';
import { Rng } from './rng';
import {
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
import type { BattleEvent, Command, Hit, Projectile, Tank, Team } from './types';

export type BattleRules = 'destructible' | 'training';
export const BASE_MAX_HP = 3;

export type WorldOptions = {
  /** Map to load; a fresh mutable grid is built for this World. Defaults to Meadow Depot. */
  map?: MapDefinition;
  /** Behaviour for enemy tanks. Defaults to the T1 scripted proxy. */
  controller?: TankController;
  /** Training preserves the original T1 performance fixture. */
  rules?: BattleRules;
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
  shots = 0;
  playerShots = 0;
  impacts = 0;
  brickHits = 0;
  baseHp = BASE_MAX_HP;
  readonly rules: BattleRules;
  readonly rng: Rng;
  readonly map: TileGrid;
  readonly controller: TankController;
  constructor(seed = FIXTURE_SEED, proxyCount = 6, options: WorldOptions = {}) {
    const def = options.map ?? MEADOW;
    this.rules = options.rules ?? 'training';
    this.rng = new Rng(seed);
    this.map = loadMap(def);
    this.controller = options.controller ?? new ProxyWander();
    const spawn = def.playerSpawn;
    this.tanks.push({
      id: 0,
      team: 'player',
      x: spawn.x,
      z: spawn.z,
      dir: 0,
      kind: 0,
      cooldown: 0,
    });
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
    const tank = this.tanks.find((t) => t.team === 'player');
    if (!tank) throw new Error('World has no player tank');
    return tank;
  }
  move(tank: Tank, dir: number, speed: number) {
    tank.dir = dir;
    const [dx, dz] = DIRS[dir],
      x = tank.x + (dx * speed) / HZ,
      z = tank.z + (dz * speed) / HZ;
    if (
      blocked(this.map, x, z) ||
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
    if (this.rules === 'destructible' && h.cell) {
      const { x, z, quarter } = h.cell;
      if (h.kind === 'b' && quarter !== undefined) this.map.breakQuarter(x, z, quarter);
      if (h.kind === 'A' && team === 'enemy' && this.baseHp > 0) {
        this.baseHp--;
        if (this.baseHp === 0) this.map.set(x, z, '.');
      }
    }
    this.events.push({ type: 'impact', x: h.x, z: h.z, kind: h.kind });
  }
  fire(tank: Tank) {
    if (tank.cooldown > 0 || this.bullets.length >= MAX_BULLETS) return;
    tank.cooldown = fireCooldown(tank);
    const [dx, dz] = DIRS[tank.dir],
      x = tank.x + dx * MUZZLE_OFFSET,
      z = tank.z + dz * MUZZLE_OFFSET;
    this.shots++;
    if (tank.team === 'player') this.playerShots++;
    this.events.push({ type: 'fire', x, z, tankId: tank.id, dir: tank.dir });
    const hit = firstHit(this.map, tank.x, tank.z, x, z, this.rules === 'destructible');
    if (hit) {
      this.impact(hit, tank.team);
      return;
    }
    this.bullets.push({ id: this.nextId++, x, z, dir: tank.dir, team: tank.team });
  }
  step(command: Command) {
    this.tick++;
    this.events.length = 0;
    for (const t of this.tanks) if (t.cooldown > 0) t.cooldown--;
    const player = this.player;
    if (
      command.direction !== null &&
      Number.isInteger(command.direction) &&
      command.direction >= 0 &&
      command.direction < 4
    )
      this.move(player, command.direction, SPEED);
    if (command.fire) this.fire(player);
    for (const t of this.tanks) if (t.team === 'enemy') this.controller.update(t, this);
    let write = 0;
    for (const b of this.bullets) {
      const [dx, dz] = DIRS[b.dir],
        nx = b.x + (dx * SHOT_SPEED) / HZ,
        nz = b.z + (dz * SHOT_SPEED) / HZ;
      const hit = firstHit(this.map, b.x, b.z, nx, nz, this.rules === 'destructible');
      if (hit) {
        this.impact(hit, b.team);
        continue;
      }
      b.x = nx;
      b.z = nz;
      this.bullets[write++] = b;
    }
    this.bullets.length = write;
  }
}
