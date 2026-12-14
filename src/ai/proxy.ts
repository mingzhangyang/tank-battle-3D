import type { Rng } from '../core/rng';
import type { Tank } from '../core/types';
import type { ControlContext, TankController } from './controller';

/** Per-archetype proxy speed in units/s. */
export const proxySpeed = (kind: number) => 1.25 + kind * 0.21;

/**
 * T1 scripted proxy: wander in a random cardinal direction, re-roll on a timer or when
 * blocked, and fire whenever the cooldown allows. Not real enemy AI (T3).
 */
export class ProxyWander implements TankController {
  /** Tick at which each tank re-rolls its direction, keyed by tank id. */
  readonly turnAt = new Map<number, number>();
  spawn(tank: Tank, rng: Rng) {
    this.turnAt.set(tank.id, 20 + Math.floor(rng.next() * 80));
  }
  update(tank: Tank, ctx: ControlContext) {
    let turnAt = this.turnAt.get(tank.id) ?? 0;
    if (ctx.tick >= turnAt) {
      tank.dir = Math.floor(ctx.rng.next() * 4);
      turnAt = ctx.tick + 35 + Math.floor(ctx.rng.next() * 85);
    }
    if (!ctx.move(tank, tank.dir, proxySpeed(tank.kind))) turnAt = Math.min(turnAt, ctx.tick + 1);
    this.turnAt.set(tank.id, turnAt);
    ctx.fire(tank);
  }
}
