import type { PresentationEvent } from '../core/types';
import type { Cue } from './sfx';

const shots: readonly Cue[] = [
  'fire-player',
  'fire-pip',
  'fire-bolt',
  'fire-bastion',
  'fire-pip',
  'fire-bastion',
];

/** Exhaustive translation from semantic presentation events; no simulation writes. */
export function cueFor(event: PresentationEvent): Cue {
  switch (event.type) {
    case 'shot':
      return shots[event.tankKind] ?? 'fire-player';
    case 'pickup':
    case 'spawn':
    case 'wave':
      return event.type;
    case 'contact':
      if (event.outcome === 'shield') return 'shield';
      if (event.material === 'tank') {
        if (event.outcome === 'destroy') return 'defeat';
        return event.outcome === 'damage' ? 'armor' : 'tank';
      }
      if (event.material === 'A') {
        if (event.outcome === 'destroy') return 'depot-destroy';
        return event.outcome === 'damage' ? 'depot-damage' : 'depot';
      }
      if (event.material === 'b') return event.outcome === 'break' ? 'brick-break' : 'brick';
      return 'steel';
  }
}
