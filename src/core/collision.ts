import type { TileGrid } from '../maps/grid';
import { blocksTank } from '../maps/schema';
import { RADIUS } from './rules';
import type { Hit } from './types';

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
      if (!blocksTank(map.get(i, j))) continue;
      const dx = x - Math.max(i, Math.min(x, i + 1)),
        dz = z - Math.max(j, Math.min(z, j + 1));
      if (dx * dx + dz * dz < r * r - 1e-10) return true;
    }
  return false;
}

/** Entry parameter t in [0, 1] of segment (x,z)→(nx,nz) into unit cell (bx,bz), or null. */
export function segmentBox(x: number, z: number, nx: number, nz: number, bx: number, bz: number) {
  let lo = 0,
    hi = 1;
  for (const [p, d, min] of [
    [x, nx - x, bx],
    [z, nz - z, bz],
  ]) {
    if (Math.abs(d) < 1e-12) {
      if (p < min || p > min + 1) return null;
      continue;
    }
    const a = (min - p) / d,
      b = (min + 1 - p) / d;
    lo = Math.max(lo, Math.min(a, b));
    hi = Math.min(hi, Math.max(a, b));
    if (lo > hi) return null;
  }
  return lo;
}

/** Nearest swept hit against shot-blocking tiles or the board edge; ties keep row-major order. */
export function firstHit(map: TileGrid, x: number, z: number, nx: number, nz: number) {
  let hit: Hit | null = null;
  for (const wall of map.shotBlockers()) {
    const t = segmentBox(x, z, nx, nz, wall.x, wall.z);
    if (t !== null && (!hit || t < hit.t))
      hit = { t, kind: wall.kind, x: x + (nx - x) * t, z: z + (nz - z) * t };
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
