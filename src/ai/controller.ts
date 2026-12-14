import type { Rng } from '../core/rng';
import type { Tank } from '../core/types';
import type { TileGrid } from '../maps/grid';

/** The narrow surface of World an AI controller may act through. */
export interface ControlContext {
  readonly tick: number;
  readonly rng: Rng;
  readonly map: TileGrid;
  readonly tanks: readonly Tank[];
  readonly campaignBase: { x: number; z: number } | undefined;
  /** Attempts a one-tick move; returns false when blocked by terrain or another tank. */
  move(tank: Tank, dir: number, speed: number): boolean;
  fire(tank: Tank): void;
}

/** Replaceable behaviour for non-player tanks. Called in stable tank order every tick. */
export interface TankController {
  /** Called once per spawned tank, after its spawn fields were drawn from the shared RNG. */
  spawn(tank: Tank, rng: Rng): void;
  update(tank: Tank, ctx: ControlContext): void;
  remove?(tank: Tank): void;
}
