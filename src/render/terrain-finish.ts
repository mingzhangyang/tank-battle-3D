// Pure deterministic cosmetic variation; independent of the simulation RNG and instance order.
export const BRICK_TINTS = [0.94, 0.97, 1, 1.03] as const;

/** x/z are the integer half-tile coordinates of an authored quarter. */
export function brickFinish(x: number, z: number) {
  const key = (Math.imul(x, 0x9e3779b1) ^ Math.imul(z, 0x85ebca6b)) >>> 0;
  const variant = (key ^ (key >>> 16)) & 3;
  return { turns: variant, tint: BRICK_TINTS[variant] };
}
