// Pure virtual-stick math: no DOM, no timing, so it is unit-tested directly.
// Directions follow the simulation: 0 north (screen up), 1 east, 2 south, 3 west.

export interface StickTuning {
  /** Engage radius as a fraction of the stick radius; smaller offsets mean "no input". */
  deadZone: number;
  /** Release radius as a fraction of the stick radius (below deadZone, avoids edge flicker). */
  releaseZone: number;
  /** Extra angle in radians, past the 45° diagonal, needed to leave the held axis. */
  hysteresis: number;
}

export const STICK_TUNING: StickTuning = {
  deadZone: 0.26,
  releaseZone: 0.18,
  hysteresis: (12 * Math.PI) / 180,
};

const AXES: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

/**
 * Snaps a screen-space offset (dx right, dy down, in CSS pixels) to one of the four
 * classic tank directions. `previous` gives the stick memory: the held direction survives
 * small wobble across the diagonal and near the dead-zone edge.
 */
export function stickDirection(
  dx: number,
  dy: number,
  radius: number,
  previous: number | null,
  tuning: StickTuning = STICK_TUNING,
): number | null {
  if (!(radius > 0) || !Number.isFinite(dx) || !Number.isFinite(dy)) return null;
  const distance = Math.hypot(dx, dy);
  const threshold = (previous === null ? tuning.deadZone : tuning.releaseZone) * radius;
  if (distance < threshold || distance === 0) return null;
  const candidate = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy < 0 ? 0 : 2;
  if (previous === null || candidate === previous) return candidate;
  const [ax, ay] = AXES[previous];
  const angle = Math.acos(Math.max(-1, Math.min(1, (dx * ax + dy * ay) / distance)));
  return angle < Math.PI / 4 + tuning.hysteresis ? previous : candidate;
}

/** Knob travel in CSS pixels: follows the thumb, clamped to the stick rim. */
export function knobOffset(dx: number, dy: number, travel: number) {
  const distance = Math.hypot(dx, dy);
  if (!(distance > travel) || distance === 0) return { x: dx || 0, y: dy || 0 };
  const scale = travel / distance;
  return { x: dx * scale, y: dy * scale };
}
