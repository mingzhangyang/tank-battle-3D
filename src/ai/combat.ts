// Cardinal, deterministic enemy AI. Pathfinding is separate from the simulation.
import { blocked, firstHit } from '../core/collision';
import { DIRS, HZ, RADIUS } from '../core/rules';
import type { Tank } from '../core/types';
import type { TileGrid } from '../maps/grid';
import type { ControlContext, TankController } from './controller';

type Point = { x: number; z: number };
type Brain = { waypoint: Point | null; replanAt: number; version: number; windup: number };
const SPEEDS = [0, 2.05, 1.65, 1.15];
const center = (n: number) => Math.floor(n) + 0.5;

/** A four-neighbour route toward a target, stopping at the closest reachable cell. */
export function route(
  map: TileGrid,
  from: Point,
  target: Point,
  occupied: readonly Point[] = [],
): Point[] {
  const start = Math.floor(from.z) * map.width + Math.floor(from.x);
  const queue = [start];
  const parent = new Int32Array(map.width * map.height).fill(-1);
  parent[start] = start;
  const point = (n: number) => ({ x: (n % map.width) + 0.5, z: Math.floor(n / map.width) + 0.5 });
  const distance = (n: number) => {
    const p = point(n);
    return Math.abs(p.x - target.x) + Math.abs(p.z - target.z);
  };
  let best = start;
  for (let i = 0; i < queue.length; i++) {
    const n = queue[i];
    if (distance(n) < distance(best)) best = n;
    if (distance(best) === 0) break;
    const here = point(n);
    for (const [dx, dz] of DIRS) {
      const x = here.x + dx,
        z = here.z + dz,
        next = Math.floor(z) * map.width + Math.floor(x);
      if (
        blocked(map, x, z) ||
        parent[next] !== -1 ||
        occupied.some((p) => Math.hypot(p.x - x, p.z - z) < 2 * RADIUS)
      )
        continue;
      parent[next] = n;
      queue.push(next);
    }
  }
  const path: Point[] = [];
  for (let n = best; n !== start; n = parent[n]) path.unshift(point(n));
  return path;
}

function aim(tank: Tank, target: Point, map: TileGrid, base: boolean) {
  const dx = target.x - tank.x,
    dz = target.z - tank.z,
    ax = Math.abs(dx),
    az = Math.abs(dz);
  if (Math.max(ax, az) > 7 || Math.min(ax, az) > 0.32 || Math.max(ax, az) < 0.4)
    return null;
  const dir = ax > az ? (dx > 0 ? 1 : 3) : dz > 0 ? 2 : 0;
  const [vx, vz] = DIRS[dir];
  const d = Math.max(ax, az);
  const hit = firstHit(map, tank.x, tank.z, tank.x + vx * d, tank.z + vz * d);
  // Shoot visible enemies/base or deliberately clear an intervening brick. Never fire at steel.
  if (!hit || (base && hit.kind === 'A') || hit.kind === 'b') return dir;
  return null;
}

export class CombatAI implements TankController {
  private brains = new Map<number, Brain>();
  spawn(tank: Tank) {
    this.brains.set(tank.id, { waypoint: null, replanAt: 0, version: -1, windup: 0 });
  }
  remove(tank: Tank) {
    this.brains.delete(tank.id);
  }
  update(tank: Tank, ctx: ControlContext) {
    const brain = this.brains.get(tank.id);
    if (!brain || !ctx.campaignBase) return;
    const player = ctx.tanks.find((t) => t.team === 'player');
    const base = ctx.campaignBase;
    const playerNear = player && Math.hypot(player.x - tank.x, player.z - tank.z) < 5;
    // Pip pursues, Bolt prioritizes nearby targets, Bastion advances on the depot.
    const target = player && (tank.kind === 1 || (tank.kind === 2 && playerNear)) ? player : base;
    const shot = aim(tank, target, ctx.map, target === base);
    if (brain.windup > 0) {
      if (ctx.tick < brain.windup) return;
      brain.windup = 0;
      tank.telegraphUntil = 0;
      const [dx, dz] = DIRS[tank.dir];
      if (
        shot === tank.dir ||
        ctx.map.get(Math.floor(tank.x + dx), Math.floor(tank.z + dz)) === 'b'
      )
        ctx.fire(tank);
      return;
    }
    if (shot !== null && tank.cooldown === 0) {
      tank.dir = shot;
      if (tank.kind === 3) {
        brain.windup = ctx.tick + HZ / 2;
        tank.telegraphUntil = brain.windup;
      } else ctx.fire(tank);
      return;
    }
    if (
      !brain.waypoint ||
      (brain.version !== ctx.map.version && ctx.tick >= brain.replanAt)
    ) {
      const here = { x: center(tank.x), z: center(tank.z) };
      const offCenter = Math.hypot(tank.x - here.x, tank.z - here.z) > 1e-7;
      if (ctx.tick < brain.replanAt) return;
      const occupied = ctx.tanks.filter((t) => t !== tank && t !== player);
      brain.waypoint = offCenter
        ? here
        : (route(ctx.map, here, target, occupied)[0] ?? null);
      brain.replanAt = ctx.tick + 12 + (tank.id % 8);
      brain.version = ctx.map.version;
      if (!brain.waypoint) {
        // A brick corridor may be the only route; aim at an adjacent destructible cell.
        for (let i = 0; i < 4; i++) {
          const [dx, dz] = DIRS[i];
          if (ctx.map.get(Math.floor(here.x + dx), Math.floor(here.z + dz)) === 'b') {
            tank.dir = i;
            if (tank.cooldown === 0) {
              if (tank.kind === 3) {
                brain.windup = ctx.tick + HZ / 2;
                tank.telegraphUntil = brain.windup;
              } else ctx.fire(tank);
            }
            break;
          }
        }
        return;
      }
    }
    const waypoint = brain.waypoint;
    if (!waypoint) return;
    const dx = waypoint.x - tank.x,
      dz = waypoint.z - tank.z;
    if (Math.hypot(dx, dz) < 1e-7) {
      brain.waypoint = null;
      return;
    }
    const dir = Math.abs(dx) > 1e-7 ? (dx > 0 ? 1 : 3) : dz > 0 ? 2 : 0;
    const delta = dir % 2 ? Math.abs(dx) : Math.abs(dz);
    if (!ctx.move(tank, dir, Math.min(SPEEDS[tank.kind], delta * HZ))) {
      brain.waypoint = null;
      brain.replanAt = ctx.tick + 12 + (tank.id % 8);
    }
  }
}
