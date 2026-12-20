// Cardinal, deterministic enemy AI. Pathfinding is separate from the simulation.
import { blocked, firstHit } from '../core/collision';
import { DIRS, HZ, RADIUS } from '../core/rules';
import type { Tank } from '../core/types';
import type { TileGrid } from '../maps/grid';
import type { ControlContext, TankController } from './controller';

type Point = { x: number; z: number };
type Brain = { waypoint: Point | null; replanAt: number; windup: number };
const SPEEDS = [0, 2.05, 1.65, 1.15, 2.85, 1.45];
const center = (n: number) => Math.floor(n) + 0.5;

/** Tank clearance along a cardinal segment, not just at its destination. */
function clearLeg(from: Point, to: Point, occupied: readonly Point[]) {
  return !occupied.some((p) => {
    const x = Math.max(Math.min(from.x, to.x), Math.min(p.x, Math.max(from.x, to.x)));
    const z = Math.max(Math.min(from.z, to.z), Math.min(p.z, Math.max(from.z, to.z)));
    return (p.x - x) ** 2 + (p.z - z) ** 2 < (2 * RADIUS) ** 2 - 1e-10;
  });
}

/** Check the same x-then-z cardinal movement used by the controller. */
function reachable(map: TileGrid, from: Point, to: Point, tanks: readonly Point[], speed: number) {
  const corner = { x: to.x, z: from.z };
  for (const [a, b] of [
    [from, corner],
    [corner, to],
  ]) {
    if (!clearLeg(a, b, tanks)) return false;
    const distance = Math.hypot(b.x - a.x, b.z - a.z);
    const step = speed / HZ;
    for (let d = Math.min(step, distance); ; d = Math.min(d + step, distance)) {
      const t = distance === 0 ? 1 : d / distance;
      if (blocked(map, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return false;
      if (d >= distance) break;
    }
  }
  return true;
}

/** A four-neighbour route to a preferred reachable cell, or the closest cell to the target. */
export function route(
  map: TileGrid,
  from: Point,
  target: Point,
  occupied: readonly Point[] = [],
  preferred?: (point: Point) => boolean,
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
    const here = point(n);
    if (preferred ? preferred(here) : distance(best) === 0) {
      if (preferred) best = n;
      break;
    }
    for (const [dx, dz] of DIRS) {
      const x = here.x + dx,
        z = here.z + dz,
        next = Math.floor(z) * map.width + Math.floor(x);
      if (blocked(map, x, z) || parent[next] !== -1 || !clearLeg(here, { x, z }, occupied)) {
        continue;
      }
      parent[next] = n;
      queue.push(next);
    }
  }
  const path: Point[] = [];
  for (let n = best; n !== start; n = parent[n]) path.unshift(point(n));
  return path;
}

function aim(tank: Point, target: Point, map: TileGrid, base: boolean) {
  const dx = target.x - tank.x,
    dz = target.z - tank.z,
    ax = Math.abs(dx),
    az = Math.abs(dz);
  if (Math.max(ax, az) > 7 || Math.min(ax, az) > 0.32 || Math.max(ax, az) < 0.4) return null;
  const dir = ax > az ? (dx > 0 ? 1 : 3) : dz > 0 ? 2 : 0;
  const [vx, vz] = DIRS[dir];
  const d = Math.max(ax, az);
  const hit = firstHit(map, tank.x, tank.z, tank.x + vx * d, tank.z + vz * d);
  // Shoot visible enemies/base or deliberately clear an intervening brick. Never fire at steel.
  if (!hit || (base && hit.kind === 'A') || hit.kind === 'b') return dir;
  return null;
}

/** Find a cardinal firing position even when a target is between grid centers. */
function firingPoint(
  here: Point,
  target: Point,
  map: TileGrid,
  base: boolean,
  occupied: readonly Point[],
  speed: number,
): Point | null {
  const candidates = [here];
  if (Math.abs(target.z - here.z) <= 0.5) candidates.push({ x: here.x, z: target.z });
  if (Math.abs(target.x - here.x) <= 0.5) candidates.push({ x: target.x, z: here.z });
  const candidate = candidates.find((p) => {
    return aim(p, target, map, base) !== null && reachable(map, here, p, occupied, speed);
  });
  return candidate ?? null;
}

export class CombatAI implements TankController {
  private brains = new Map<number, Brain>();
  spawn(tank: Tank) {
    this.brains.set(tank.id, { waypoint: null, replanAt: 0, windup: 0 });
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
    const target =
      player && (tank.kind === 1 || tank.kind === 4 || (tank.kind === 2 && playerNear))
        ? player
        : base;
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
    if (shot !== null) {
      tank.dir = shot;
      // Hold a firing lane instead of driving into the target during cooldown.
      brain.waypoint = null;
      if (tank.cooldown > 0) return;
      if (tank.kind === 3 || tank.kind === 5) {
        brain.windup = ctx.tick + (tank.kind === 5 ? HZ : HZ / 2);
        tank.telegraphUntil = brain.windup;
      } else ctx.fire(tank);
      return;
    }
    // Destruction opens paths. Finish the current leg before reconsidering
    // the route, or a distant impact can pull us back to the previous center.
    if (!brain.waypoint) {
      const here = { x: center(tank.x), z: center(tank.z) };
      const offCenter = Math.hypot(tank.x - here.x, tank.z - here.z) > 1e-7;
      if (ctx.tick < brain.replanAt) return;
      const occupied = ctx.tanks.filter((t) => t !== tank);
      const speed = SPEEDS[tank.kind];
      const firing = (p: Point) => {
        return firingPoint(p, target, ctx.map, target === base, occupied, speed);
      };
      if (offCenter) {
        // A failed move may leave us in a cell whose center is occupied. Recover
        // to a reachable center instead of repeatedly attempting the same blocked move.
        const candidates = [here, ...DIRS.map(([x, z]) => ({ x: here.x + x, z: here.z + z }))];
        const recovery = candidates.find((p) => reachable(ctx.map, tank, p, occupied, speed));
        brain.waypoint = recovery ?? null;
        if (!brain.waypoint) {
          // If x-first is blocked, try the z leg first and replan from there.
          for (const p of candidates) {
            const corner = { x: tank.x, z: p.z };
            if (
              Math.abs(corner.z - tank.z) > 1e-7 &&
              reachable(ctx.map, tank, corner, occupied, speed) &&
              reachable(ctx.map, corner, p, occupied, speed)
            ) {
              brain.waypoint = corner;
              break;
            }
          }
        }
      } else {
        const path = route(ctx.map, here, target, occupied, (p) => firing(p) !== null);
        brain.waypoint = path[0] ?? firing(here);
      }
      brain.replanAt = ctx.tick + 12 + (tank.id % 8);
      if (!brain.waypoint) {
        // A brick corridor may be the only route; aim at an adjacent destructible cell.
        for (let i = 0; i < 4; i++) {
          const [dx, dz] = DIRS[i];
          if (ctx.map.get(Math.floor(here.x + dx), Math.floor(here.z + dz)) === 'b') {
            tank.dir = i;
            if (tank.cooldown === 0) {
              if (tank.kind === 3 || tank.kind === 5) {
                brain.windup = ctx.tick + (tank.kind === 5 ? HZ : HZ / 2);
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
      brain.replanAt = ctx.tick + 4 + (tank.id % 5);
    }
  }
}
