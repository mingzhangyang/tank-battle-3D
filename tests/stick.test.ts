import { describe, expect, it } from 'vitest';
import { STICK_TUNING, knobOffset, stickDirection } from '../src/input/stick';

const R = 60;
const at = (degrees: number, distance = R) => {
  // 0° is screen-right, angles grow clockwise because screen y points down.
  const a = (degrees * Math.PI) / 180;
  return [Math.cos(a) * distance, Math.sin(a) * distance] as const;
};

describe('virtual stick', () => {
  it('maps the four cardinal pushes to simulation directions', () => {
    expect(stickDirection(0, -R, R, null)).toBe(0);
    expect(stickDirection(R, 0, R, null)).toBe(1);
    expect(stickDirection(0, R, R, null)).toBe(2);
    expect(stickDirection(-R, 0, R, null)).toBe(3);
  });

  it('ignores offsets inside the dead zone', () => {
    const inside = STICK_TUNING.deadZone * R - 0.5;
    for (const deg of [0, 45, 90, 180, 270])
      expect(stickDirection(...at(deg, inside), R, null)).toBe(null);
    expect(stickDirection(0, 0, R, null)).toBe(null);
  });

  it('keeps a held direction until the thumb falls below the smaller release radius', () => {
    const between = ((STICK_TUNING.deadZone + STICK_TUNING.releaseZone) / 2) * R;
    expect(stickDirection(0, -between, R, null)).toBe(null);
    expect(stickDirection(0, -between, R, 0)).toBe(0);
    expect(stickDirection(0, -(STICK_TUNING.releaseZone * R - 0.5), R, 0)).toBe(null);
  });

  it('snaps diagonals to the dominant axis', () => {
    expect(stickDirection(...at(-60), R, null)).toBe(0); // up-right, mostly up
    expect(stickDirection(...at(-30), R, null)).toBe(1); // up-right, mostly right
    expect(stickDirection(...at(120), R, null)).toBe(2);
    expect(stickDirection(...at(200), R, null)).toBe(3);
  });

  it('resists axis flicker across the diagonal', () => {
    // Holding north, a wobble just past the 45° diagonal towards east stays north.
    expect(stickDirection(...at(-40), R, 0)).toBe(0);
    expect(stickDirection(...at(-36), R, 0)).toBe(0);
    // A clear turn beyond the hysteresis band switches.
    expect(stickDirection(...at(-25), R, 0)).toBe(1);
    // And the new axis is equally sticky on the way back.
    expect(stickDirection(...at(-50), R, 1)).toBe(1);
    expect(stickDirection(...at(-65), R, 1)).toBe(0);
  });

  it('reverses immediately when the thumb flips to the opposite side', () => {
    expect(stickDirection(0, R, R, 0)).toBe(2);
    expect(stickDirection(-R, 0, R, 1)).toBe(3);
  });

  it('is robust to degenerate geometry', () => {
    expect(stickDirection(10, 10, 0, null)).toBe(null);
    expect(stickDirection(Number.NaN, 10, R, 0)).toBe(null);
    expect(stickDirection(10, Number.POSITIVE_INFINITY, R, 0)).toBe(null);
  });

  it('clamps knob travel to the rim without changing its direction', () => {
    expect(knobOffset(10, -5, 30)).toEqual({ x: 10, y: -5 });
    const far = knobOffset(90, 120, 30);
    expect(Math.hypot(far.x, far.y)).toBeCloseTo(30);
    expect(far.x / far.y).toBeCloseTo(90 / 120);
    expect(knobOffset(0, 0, 30)).toEqual({ x: 0, y: 0 });
  });
});
