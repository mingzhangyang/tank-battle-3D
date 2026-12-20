// Campaign progression is independent of rendering and wall-clock time.
import { blocked } from './collision';
import { Pickups } from './pickups';
import { HZ, RADIUS, SPAWN_CLEARANCE } from './rules';
import type { Tank, Team } from './types';
import type { World } from './world';
import type { MapDefinition } from '../maps/schema';

export const ENEMIES_PER_STAGE = 12;
export const PLAYER_HP = 3;
export const PLAYER_LIVES = 3;
const ACTIVE_CAP = 6;
const SPAWN_WARNING = HZ;
const SPAWN_INTERVAL = [2.5 * HZ, 2 * HZ, 1.75 * HZ];
export const ENEMY_HP = [1, 1, 1, 3, 1, 2] as const;
export const ENEMY_SCORE = [0, 100, 150, 300, 175, 250] as const;
export type CampaignStatus = 'playing' | 'cleared' | 'lost';
export type Position = { x: number; z: number };
export type Warning = Position & { kind: number; due: number };
export type Carry = { lives: number; score: number };

export class Campaign {
  status: CampaignStatus = 'playing';
  lives: number;
  score: number;
  spawned = 0;
  defeated = 0;
  timedOut = false;
  warning: Warning | null = null;
  readonly pickups = new Pickups();
  respawnAt: number | null = null;
  private nextSpawnAt = HZ;
  private lane = 0;
  readonly lanes: readonly Position[];
  readonly home: Position;
  readonly base: Position;
  constructor(
    readonly def: MapDefinition,
    readonly stage: number,
    carry?: Carry,
    readonly practice = false,
  ) {
    this.lives = carry?.lives ?? PLAYER_LIVES;
    this.score = carry?.score ?? 0;
    this.home = { ...def.playerSpawn };
    this.lanes = (def.enemySpawns ?? []).map((s) => ({ ...s }));
    const z = def.rows.findIndex((row) => row.includes('A'));
    this.base = { x: def.rows[z].indexOf('A') + 0.5, z: z + 0.5 };
    if (!this.lanes.length) throw new Error('Campaign requires enemy spawn lanes');
  }
  secondsLeft(tick: number) {
    return Math.max(0, Math.ceil((this.def.objective?.seconds ?? 0) - tick / HZ));
  }
  get wave() {
    return Math.min(3, Math.floor(this.defeated / 4) + 1);
  }
  get remaining() {
    return ENEMIES_PER_STAGE - this.defeated;
  }
  private clear(world: World, position: Position, enemy = false) {
    if (blocked(world.map, position.x, position.z)) return false;
    const distance = (t: Tank) => Math.hypot(t.x - position.x, t.z - position.z);
    const playerNear = (t: Tank) => t.team === 'player' && distance(t) <= SPAWN_CLEARANCE;
    if (enemy && world.tanks.some(playerNear)) return false;
    return !world.tanks.some((t) => distance(t) < 2 * RADIUS);
  }
  hit(world: World, tank: Tank, by: Team) {
    const index = world.tanks.indexOf(tank);
    if (index < 0 || tank.team === by || (tank.protectedUntil ?? 0) > world.tick) return;
    tank.hp = (tank.hp ?? 1) - 1;
    if (tank.hp > 0) return;
    world.tanks.splice(index, 1);
    if (tank.team === 'player') {
      this.lives--;
      if (this.lives > 0) this.respawnAt = world.tick + HZ;
    } else {
      this.defeated++;
      if (by === 'player') {
        this.score += ENEMY_SCORE[tank.kind] ?? 0;
        // Four pickup types must be reachable before the terminal defeat.
        if (this.defeated < ENEMIES_PER_STAGE && this.defeated % 2 === 0)
          this.pickups.drop(world, tank);
      }
    }
  }
  advance(world: World) {
    if (this.status !== 'playing') return;
    // Loss wins ties with a simultaneous final enemy defeat.
    if (world.baseHp <= 0 || this.lives <= 0) {
      this.status = 'lost';
      this.warning = null;
      return;
    }
    const expired = this.def.objective && this.secondsLeft(world.tick) === 0;
    if (this.defeated >= ENEMIES_PER_STAGE || expired) {
      this.timedOut = this.remaining > 0 && this.def.objective?.type === 'blitz';
      this.status = this.timedOut ? 'lost' : 'cleared';
      this.warning = null;
      return;
    }
    this.pickups.advance(world);
    if (this.respawnAt !== null && world.tick >= this.respawnAt) {
      const distance = (p: Position) => Math.hypot(p.x - this.home.x, p.z - this.home.z);
      const spots = [
        this.home,
        ...world.map
          .cells()
          .filter((c) => c.kind === '.')
          .map((c) => ({ x: c.x + 0.5, z: c.z + 0.5 }))
          .filter((c) => distance(c) <= 2)
          .sort((a, b) => distance(a) - distance(b)),
      ];
      const spot = spots.find((s) => this.clear(world, s));
      if (spot) {
        world.spawnCampaignTank('player', 0, spot);
        this.respawnAt = null;
      }
    }
    if (this.warning) {
      if (world.tick < this.warning.due) return;
      const warning = this.warning;
      this.warning = null;
      if (this.clear(world, warning, true)) {
        world.spawnCampaignTank('enemy', warning.kind, warning);
        this.spawned++;
        this.nextSpawnAt = world.tick + (SPAWN_INTERVAL[this.stage] ?? 2 * HZ);
      } else this.nextSpawnAt = world.tick + HZ / 2;
      return;
    }
    if (
      this.spawned >= ENEMIES_PER_STAGE ||
      world.tick < this.nextSpawnAt ||
      world.tanks.filter((t) => t.team === 'enemy').length >= ACTIVE_CAP
    )
      return;
    // Start the next group of four after the previous group is defeated.
    if (this.spawned > 0 && this.spawned % 4 === 0 && this.defeated < this.spawned) return;
    for (let i = 0; i < this.lanes.length; i++) {
      const index = (this.lane + i) % this.lanes.length;
      const lane = this.lanes[index];
      if (!this.clear(world, lane, true)) continue;
      this.lane = (index + 1) % this.lanes.length;
      const special = this.spawned % 4;
      const kind =
        this.def.id === 'locks' && special === 0
          ? 4
          : this.def.id === 'relay' && special === 1
            ? 5
            : 1 + ((this.spawned + this.stage) % 3);
      this.warning = { ...lane, kind, due: world.tick + SPAWN_WARNING };
      break;
    }
    if (!this.warning) this.nextSpawnAt = world.tick + HZ / 2;
  }
}
