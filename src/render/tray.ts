import * as T from 'three';
import { TRAY_RIM_X, TRAY_RIM_Z } from './framing';
import { bake, cylinder, part, p, type Part } from './kit';
import type { TerrainTheme } from './terrain-theme';

/** Trim is part of the slab batch. Keep raised pieces outside the playable rows. */
export function trayGeometry(width: number, depth: number, theme: TerrainTheme) {
  const industrial = theme.finish === 'foundry';
  const parts: Part[] = [
    {
      ...part(
        width + TRAY_RIM_X * 2,
        0.56,
        depth + TRAY_RIM_Z * 2,
        0,
        -0.34,
        0,
        industrial ? p.steelDark : p.wood,
        0.12,
      ),
      ao: 0.42,
    },
  ];
  const block = (x: number, y: number, z: number, w: number, h: number, d: number, c: string) =>
    parts.push({ g: new T.BoxGeometry(w, h, d), x, y, z, c });
  for (const side of [-1, 1]) {
    const z = side * (depth / 2 + 0.21);
    for (const end of [-1, 1]) {
      const anchor = end * (width / 2 - 0.7);
      if (theme.finish === 'pasture') {
        // Low picket rails with clipped hedges at the ends.
        const x = end * width * 0.29;
        block(x, -0.005, z, 1.94, 0.045, 0.06, p.cream);
        for (const offset of [-0.86, 0, 0.86])
          block(x + offset, -0.021, z, 0.092, 0.082, 0.096, p.woodDark);
        for (let i = -1; i <= 1; i++) {
          const g = new T.SphereGeometry(1, 6, 3).scale(0.18, i === 0 ? 0.078 : 0.06, 0.109);
          parts.push({
            g,
            x: anchor + i * 0.19,
            y: -0.058,
            z,
            c: i === 0 ? p.meadow : p.meadowDark,
          });
        }
      } else if (industrial) {
        const x = end * width * 0.27;
        parts.push(cylinder(0.09, 0.09, width * 0.39, x, -0.014, z, '#C68451', 8, 0, Math.PI / 2));
        for (const k of [-1, 0, 1]) block(x + k * width * 0.176, 0, z, 0.15, 0.17, 0.235, p.steel);
      } else {
        // Mooring posts with pale caps and a sun-bleached rail.
        const x = end * width * 0.31;
        block(x, -0.005, z, 2.75, 0.062, 0.1, p.woodDark);
        for (const offset of [-1.32, 0, 1.32]) {
          parts.push(cylinder(0.105, 0.115, 0.19, x + offset, 0.02, z, p.woodDark, 8));
          parts.push(cylinder(0.094, 0.1, 0.025, x + offset, 0.12, z, p.cream, 8));
        }
      }
    }
  }
  return bake(parts);
}
