import type { MapDefinition } from './schema';

/** T1 "Meadow Depot" training ground (13 × 13). */
export const MEADOW: MapDefinition = {
  id: 'meadow',
  name: 'Meadow Depot',
  width: 13,
  height: 13,
  rows: [
    '.............',
    '..bb..s..bb..',
    '..b...s...b..',
    '.ww..bbb..ww.',
    '.ww..b.b..ww.',
    '...b.....b...',
    '..bbb...bbb..',
    '.............',
    '..ss.....ss..',
    '...b.b.b.b...',
    '....b...b....',
    '.....b.b.....',
    '.....bAb.....',
  ],
  playerSpawn: { x: 6.5, z: 11.5 },
  paths: { columns: [6], rows: [7] },
};
