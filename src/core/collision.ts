import type { TileGrid } from '../maps/grid';
import { blocksTank, FULL_BRICK, QUARTERS, quarterX, quarterZ } from '../maps/schema';
import { RADIUS } from './rules';
import type { Hit } from './types';

function overlaps(x: number, z: number, r: number, bx: number, bz: number, size: number) {
  const dx = x - Math.max(bx, Math.min(x, bx + size)),
    dz = z - Math.max(bz, Math.min(z, bz + size));
  return dx * dx + dz * dz < r * r - 1e-10;
}

/** True if a hull circle at (x, z) overlaps the board edge or any tank-blocking tile. */
export function blocked(map: TileGrid, x: number, z: number, r = RADIUS) {
  if (x - r < 0 || z - r < 0 || x + r > map.width || z + r > map.height) return true;
  for (
    let j = Math.max(0, Math.floor(z - r));
    j <= Math.min(map.height - 1, Math.floor(z + r));
    j++
  )
    for (
      let i = Math.max(0, Math.floor(x - r));
      i <= Math.min(map.width - 1, Math.floor(x + r));
      i++
    ) {
      const kind = map.get(i, j);
      if (!blocksTank(kind)) continue;
      const mask = map.brickMask(i, j);
      if (kind !== 'b' || mask === FULL_BRICK) {
        if (overlaps(x, z, r, i, j, 1)) return true;
      } else
        for (const q of QUARTERS)
          if (mask & (1 << q) && overlaps(x, z, r, i + quarterX(q), j + quarterZ(q), 0.5))
            return true;
    }
  return false;
}

/** Entry parameter t in [0, 1] of segment (x,z)→(nx,nz) into unit cell (bx,bz), or null. */
export function segmentBox(
  x: number,
  z: number,
  nx: number,
  nz: number,
  bx: number,
  bz: number,
  size = 1,
) {
  let lo = 0,
    hi = 1;
  for (const [p, d, min] of [
    [x, nx - x, bx],
    [z, nz - z, bz],
  ]) {
    if (Math.abs(d) < 1e-12) {
      if (p < min || p > min + size) return null;
      continue;
    }
    const a = (min - p) / d,
      b = (min + size - p) / d;
    lo = Math.max(lo, Math.min(a, b));
    hi = Math.min(hi, Math.max(a, b));
    if (lo > hi) return null;
  }
  return lo;
}

/** Nearest swept hit against shot-blocking tiles or the board edge; ties keep row-major order. */
export function firstHit(
  map: TileGrid,
  x: number,
  z: number,
  nx: number,
  nz: number,
  quarterBricks = true,
) {
  let hit: Hit | null = null;
  for (const wall of map.shotBlockers()) {
    if (wall.kind === 'b' && quarterBricks) {
      for (const q of QUARTERS) {
        if (!(wall.brickMask & (1 << q))) continue;
        const t = segmentBox(x, z, nx, nz, wall.x + quarterX(q), wall.z + quarterZ(q), 0.5);
        if (t !== null && (!hit || t < hit.t))
          hit = {
            t,
            kind: wall.kind,
            x: x + (nx - x) * t,
            z: z + (nz - z) * t,
            cell: { x: wall.x, z: wall.z, quarter: q },
          };
      }
    } else {
      const t = segmentBox(x, z, nx, nz, wall.x, wall.z);
      if (t !== null && (!hit || t < hit.t))
        hit = {
          t,
          kind: wall.kind,
          x: x + (nx - x) * t,
          z: z + (nz - z) * t,
          cell: { x: wall.x, z: wall.z },
        };
    }
  }
  for (const [p, n, size] of [
    [x, nx, map.width],
    [z, nz, map.height],
  ]) {
    if (n < 0 || n > size) {
      const t = ((n < 0 ? 0 : size) - p) / (n - p);
      if (!hit || t < hit.t) hit = { t, kind: '#', x: x + (nx - x) * t, z: z + (nz - z) * t };
    }
  }
  return hit;
}

/** First intersection of a swept segment with a tank's hull circle. */
export function segmentCircle(
  x: number,
  z: number,
  nx: number,
  nz: number,
  cx: number,
  cz: number,
  radius = RADIUS,
): number | null {
  const dx = nx - x,
    dz = nz - z,
    ox = x - cx,
    oz = z - cz;
  const c = ox * ox + oz * oz - radius * radius;
  if (c <= 0) return 0;
  const a = dx * dx + dz * dz;
  if (a === 0) return null;
  const b = ox * dx + oz * dz;
  const discriminant = b * b - a * c;
  if (discriminant < 0) return null;
  const t = (-b - Math.sqrt(discriminant)) / a;
  return t >= 0 && t <= 1 ? t : null;
}
