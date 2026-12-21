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
  const gold = C(p.gold),
    cream = C(p.cream),
    iron = C(p.steelDark),
    leaf = C('#5A914D'),
    pebble = C(p.steelLight).lerp(C(p.dirt), 0.35);
  const { finish } = theme;
  // Tiny folded facets share the terrain detail buffer, including their normals.
  function fan(
    x: number,
    y: number,
    z: number,
    r: number,
    color: T.Color,
    sides: number,
    rise: number,
    gap = 0,
  ) {
    const rim = (i: number) => {
      const a = (i * Math.PI * 2) / sides;
      vertex(x + Math.cos(a) * r, y, z + Math.sin(a) * r, color, 0.86);
    };
    for (let i = gap; i < sides; i++) {
      vertex(x, y + rise, z, color, 1.2);
      rim(i + 1);
      rim(i);
    }
  }
  // Local u runs across a path and v runs along it. A skew gives diagonal paint marks.
  function strip(
    x: number,
    z: number,
    vertical: boolean,
    u: number,
    v: number,
    w: number,
    h: number,
    color: T.Color,
    value: number,
    skew = 0,
  ) {
    const point = (a: number, b: number) =>
      vertex(x + (vertical ? a : b), 0.002, z + (vertical ? b : a), color, value);
    point(u, v);
    point(u + w, v);
    point(u + skew, v + h);
    point(u + skew, v + h);
    point(u + w, v);
    point(u + w + skew, v + h);
  }
  /** A squat faceted pebble whose crown always clears the water line. */
  function stone(x: number, z: number, r: number) {
    const rim = (i: number, k: number, y: number, value: number) => {
      const a = (i * Math.PI * 2) / 6 + 0.4;
      vertex(x + Math.cos(a) * r * k, y, z + Math.sin(a) * r * k, pebble, value);
    };
    const crown = r * 0.75;
    for (let i = 0; i < 6; i++) {
      rim(i, 1, -0.03, 0.62);
      rim(i, 0.62, crown, 1);
      rim(i + 1, 1, -0.03, 0.62);
      rim(i + 1, 1, -0.03, 0.62);
      rim(i, 0.62, crown, 1);
      rim(i + 1, 0.62, crown, 1);
      vertex(x, crown + 0.006, z, pebble, 1.1);
      rim(i + 1, 0.62, crown, 1);
      rim(i, 0.62, crown, 1);
    }
  }
  /** A tuft of curved blades, lit from root to tip. */
  function tuft(x: number, z: number, blades: number, height: number, random: () => number) {
    for (let i = 0; i < blades; i++) {
      const a = (i / blades) * Math.PI * 2 + random();
      const lean = 0.025 + random() * 0.045,
        h = height * (0.65 + random() * 0.35);
      const w = 0.016;
      vertex(x - w, 0.002, z, grass, 0.5);
      vertex(x + w, 0.002, z, grass, 0.62);
      vertex(x + Math.cos(a) * lean, h, z - 0.03 + Math.sin(a) * lean, grass, 1.2 + random() * 0.5);
    }
  }
  /** Turf creeps over the straight edge of a dirt road in uneven scallops. */
  function verge(x: number, z: number, dx: number, dz: number, random: () => number) {
    const turf = (x + dx + z + dz) % 2 ? grass : C(theme.groundLight);
    const point = (along: number, inset: number, value: number) =>
      vertex(
        x + 0.5 + dx * (0.5 - inset) - dz * along,
        0.0035,
        z + 0.5 + dz * (0.5 - inset) + dx * along,
        turf,
        value,
      );
    for (let i = 0; i < 6; i++) {
      const a = -0.5 + i / 6,
        b = a + 1 / 6;
      const depth = 0.03 + random() * 0.07;
      point(a, 0, 0.98);
      point(b, 0, 0.98);
      point(a + 0.045, depth, 0.88);
      point(a + 0.045, depth, 0.88);
      point(b, 0, 0.98);
      point(b - 0.045, depth * 0.85, 0.88);
      if (random() < 0.42) {
        const along = a + 0.08;
        tuft(
          x + 0.5 + dx * 0.455 - dz * along,
          z + 0.5 + dz * 0.455 + dx * along,
          3,
          0.075,
          random,
        );
      }
    }
  }
  for (const { x, z, kind } of map.cells()) {
    // Cell-local seed keeps the finish stable across destruction and map resets.
    let seed = Math.imul(x + 1, 73856093) ^ Math.imul(z + 1, 19349663);
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    if (kind === 'w') {
      if (finish !== 'foundry')
        for (const [dx, dz] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          if (map.get(x + dx, z + dz) === 'w') continue;
          // Rounded stones break up the bank and give the recessed water a visible depth.
          for (const slot of [-0.34, 0.02, 0.33]) {
            if (random() < 0.3) continue;
            const r = 0.05 + random() * 0.045,
              along = slot + (random() - 0.5) * 0.12;
            const inset = 0.5 - r - 0.004;
            stone(x + 0.5 + dx * inset - dz * along, z + 0.5 + dz * inset + dx * along, r);
          }
        }
      if (finish === 'marsh' && (x + z) % 2 === 0) {
        const u = x + 0.27 + random() * 0.46,
          v = z + 0.51;
        fan(u, -0.021, v, 0.16, leaf, 9, 0.014, 1);
        fan(u + 0.14, -0.021, v - 0.18, 0.09, reed, 8, 0.012, 1);
        if (x % 3 === 0) fan(u, 0.002, v, 0.065, cream, 6, 0.058);
      }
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
        if (finish !== 'foundry' && random() < (finish === 'marsh' ? 0.86 : 0.6)) {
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
    if (finish === 'foundry') {
      if (vertical || horizontal) {
        // Painted safety bands and expansion joints on the loading lanes.
        if (vertical !== horizontal) {
          for (const u of [0.055, 0.89]) {
            strip(x, z, vertical, u, 0, 0.055, 1, gold, 0.96);
          }
          strip(x, z, vertical, 0.15, 0.01, 0.7, 0.022, iron, 0.8);
        } else {
          for (let i = 0; i < 4; i++)
            strip(x, z, true, 0.07 + i * 0.19, 0.31, 0.1, 0.38, gold, 1, 0.18);
        }
      } else {
        // Scored clay slabs and recessed cooling grilles replace vegetation.
        strip(x, z, true, 0, 0, 0.98, 0.019, grass, 0.56);
        strip(x, z, true, 0, 0.02, 0.019, 0.98, grass, 0.56);
        if ((x * 3 + z * 5) % 7 === 0) {
          for (let i = 0; i < 4; i++)
            strip(x, z, true, 0.29, 0.32 + 0.1 * i, 0.42, 0.055, iron, 0.74);
        } else {
          for (const u of [0.11, 0.89]) fan(x + u, 0.002, z + u, 0.038, road, 5, 0.013);
        }
      }
      continue;
    }
    if (finish === 'marsh' && (vertical || horizontal)) {
      // Sun-bleached planks across the route, with a darker seam and paired nail heads.
      for (let i = 0; i < 4; i++) {
        const v = i * 0.25;
        strip(x, z, vertical, 0, v, 1, 0.024, road, 0.47);
        strip(x, z, vertical, 0, v + 0.024, 1, 0.226, road, 0.84 + random() * 0.28);
        for (const u of [0.1, 0.9])
          fan(
            x + (vertical ? u : v + 0.13),
            0.004,
            z + (vertical ? v + 0.13 : u),
            0.026,
            iron,
            4,
            0.006,
          );
      }
      continue;
    }
    if (vertical || horizontal) {
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const u = x + dx,
          v = z + dz;
        if (u < 0 || v < 0 || u >= map.width || v >= map.height) continue;
        if (map.paths.columns.includes(u) || map.paths.rows.includes(v)) continue;
        if (map.get(u, v) !== 'w') verge(x, z, dx, dz, random);
      }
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
        if (finish === 'pasture' && random() < 0.21) {
          fan(u, 0.042, v, 0.072, cream, 6, 0.018);
          fan(u, 0.06, v, 0.035, gold, 5, 0.027);
          fan(u + 0.085, 0.025, v + 0.064, 0.045, gold, 5, 0.03);
        }
        tuft(u, v, 5, 0.085 + random() * 0.05, random);
      }
      if (random() < 0.3) {
        const r = 0.028 + random() * 0.025;
        fan(x + 0.12 + random() * 0.76, 0.002, z + 0.12 + random() * 0.76, r, pebble, 5, r * 0.8);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}
