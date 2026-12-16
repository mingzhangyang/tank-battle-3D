import * as T from 'three';
import type { TileGrid } from '../maps/grid';
import { C, p } from './kit';
import { themeFor } from './terrain-theme';

/** A single opaque batch for the painted marks and folded paper grass.
 * Only paths, water boundaries and the palette affect it. Wall edits leave it intact. */
export function surfaceDetails(map: TileGrid) {
  const positions: number[] = [],
    colors: number[] = [];
  const theme = themeFor(map.id);
  const grass = C(theme.ground),
    road = C(theme.path);
  const bank = C(p.waterDark).multiply(C(theme.waterTint));
  const reed = C(p.meadowDark).lerp(grass, 0.25);
  const foam = C(p.waterLight).multiply(C(theme.waterTint));
  function vertex(x: number, y: number, z: number, color: T.Color, value = 1) {
    positions.push(x, y, z);
    colors.push(color.r * value, color.g * value, color.b * value);
  }
  for (const { x, z, kind } of map.cells()) {
    // Cell-local seed keeps the finish stable across destruction and map resets.
    let seed = Math.imul(x + 1, 73856093) ^ Math.imul(z + 1, 19349663);
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    if (kind === 'w') {
      // Tapered highlights follow exposed edges only, below the recessed grass lip.
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        if (map.get(x + dx, z + dz) === 'w') continue;
        const edge = (along: number, inset: number, color: T.Color) =>
          vertex(
            x + 0.5 + dx * (0.5 - inset) - dz * along,
            -0.028,
            z + 0.5 + dz * (0.5 - inset) + dx * along,
            color,
          );
        edge(-0.49, 0, bank);
        edge(0.49, 0, bank);
        edge(random() * 0.3 - 0.15, 0.085, foam);
        // Keep each fan inside the water cell and below the height of a wall.
        if (random() < 0.6) {
          const along = (random() - 0.5) * 0.56;
          const u = x + 0.5 + dx * 0.39 - dz * along,
            v = z + 0.5 + dz * 0.39 + dx * along;
          for (const side of [-1, 0, 1]) {
            const root = u + side * 0.031;
            vertex(root - 0.025, -0.032, v, reed, 0.45);
            vertex(root + 0.025, -0.032, v, reed, 0.7);
            vertex(
              u + side * 0.099,
              0.21 - Math.abs(side) * 0.06 + random() * 0.048,
              v - 0.05 + side * 0.035,
              grass,
              1.5,
            );
          }
        }
      }
      continue;
    }
    const vertical = map.paths.columns.includes(x),
      horizontal = map.paths.rows.includes(z);
    if (vertical || horizontal) {
      // Broken pairs of wheel marks, fading before intersections.
      if (vertical !== horizontal)
        for (const side of [-1, 1]) {
          const mark = (u: number, v: number, value: number) => {
            const across = 0.5 + side * 0.29 + u;
            vertex(x + (vertical ? across : v), 0.001, z + (vertical ? v : across), road, value);
          };
          const start = random() * 0.4;
          mark(-0.033, start, 0.89);
          mark(0.032, start + 0.05, 0.78);
          mark(0.018, start + 0.51, 1);
        }
      for (let i = 0; i < 5; i++) {
        const u = x + 0.09 + random() * 0.82,
          v = z + 0.07 + random() * 0.86;
        const value = random() > 0.5 ? 1.23 : 0.73;
        vertex(u - 0.062, 0.0015, v, road, value);
        vertex(u, 0.0015, v - 0.046, road, value);
        vertex(u + 0.038, 0.0015, v + 0.016, road, 1);
      }
    } else {
      for (let i = 0; i < 2; i++) {
        if (random() < 0.28) continue;
        const u = x + 0.14 + random() * 0.72,
          v = z + 0.14 + random() * 0.72;
        for (const side of [-1, 1]) {
          vertex(u, 0.002, v, grass, 0.52);
          vertex(u + side * 0.055, 0.002, v + 0.009, grass, 0.71);
          vertex(
            u + side * (0.05 + random() * 0.075),
            0.035 + random() * 0.055,
            v - 0.058,
            grass,
            side === 1 ? 1.55 : 0.95,
          );
        }
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}
