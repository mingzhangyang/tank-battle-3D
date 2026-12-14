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
  // Six initial positions grouped into three north-side lanes. T1 lab ignores these.
  enemySpawns: [
    { x: 0.5, z: 0.5 },
    { x: 1.5, z: 0.5 },
    { x: 5.5, z: 0.5 },
    { x: 6.5, z: 0.5 },
    { x: 11.5, z: 0.5 },
    { x: 12.5, z: 0.5 },
  ],
  paths: { columns: [6], rows: [7] },
};
