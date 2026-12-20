import type { HitKind, Quarter } from '../maps/schema';

/** Which side a tank fights for. Behaviour that differs for the player must key off this. */
export type Team = 'player' | 'enemy';
export type Tank = {
  id: number;
  team: Team;
  x: number;
  z: number;
  /** Cardinal direction index into DIRS. */
  dir: number;
  /** Visual/archetype index: 0 Mint (player), 1 Pip, 2 Bolt, 3 Bastion, 4 Dart, 5 Siege. */
  kind: number;
  cooldown: number;
  /** Campaign-only health and timed protection/attack warning. */
  hp?: number;
  protectedUntil?: number;
  telegraphUntil?: number;
};
export type Projectile = { id: number; x: number; z: number; dir: number; team: Team };
export type BattleEvent =
  | { type: 'fire'; x: number; z: number; tankId: number; dir: number }
  | {
      type: 'impact';
      x: number;
      z: number;
      kind: HitKind | 'tank';
      wreck?: Pick<Tank, 'kind' | 'x' | 'z' | 'dir'>;
    };
/** Optional semantic presentation stream; never part of simulation decisions or old events. */
export type PresentationEvent =
  | { type: 'shot'; tankKind: number }
  | {
      type: 'contact';
      material: HitKind | 'tank';
      outcome: 'hit' | 'break' | 'shield' | 'damage' | 'destroy';
    }
  | { type: 'pickup' | 'spawn' | 'wave' };
export type Command = { direction: number | null; fire: boolean; cancelFire?: boolean };
export type Hit = {
  t: number;
  kind: HitKind;
  x: number;
  z: number;
  cell?: { x: number; z: number; quarter?: Quarter };
};
