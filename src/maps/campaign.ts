import { MEADOW } from './meadow';
import type { MapDefinition } from './schema';

/** Three same-size boards; keep stage changes within the existing renderer's size contract. */
export const STAGES: readonly MapDefinition[] = [
  MEADOW,
  {
    ...MEADOW,
    id: 'river',
    name: 'River Crossing',
    rows: [
      '.............',
      '..b..s.s..b..',
      '..b.......b..',
      '...b..b..b...',
      '....b...b....',
      'wwww..s..wwww',
      'wwww.....wwww',
      '.............',
      '..ss..b..ss..',
      '...b.....b...',
      '....b...b....',
      '.....b.b.....',
      '.....bAb.....',
    ],
  },
  {
    ...MEADOW,
    id: 'citadel',
    name: 'Clay Citadel',
    rows: [
      '.............',
      '.bb...s...bb.',
      '......s......',
      '..ss.....ss..',
      '...b.b.b.b...',
      '...b.....b...',
      '.w...bbb...w.',
      '.w.........w.',
      '..bb.....bb..',
      '...s.b.b.s...',
      '....b...b....',
      '.....b.b.....',
      '.....bAb.....',
    ],
  },
];
