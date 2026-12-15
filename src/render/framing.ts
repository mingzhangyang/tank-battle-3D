// Screen-space bounds for the screen-aligned orthographic field. World units are tiles.
import { MAX_SHAKE } from './camera-impulse';

export const TRAY_RIM_X = 0.15;
export const TRAY_RIM_Z = 0.45;
export const TRAY_BOTTOM = -0.62;
// Includes the overhang of edge tank silhouettes and campaign rings, not just ground cells.
export const FIELD_OVERHANG = 0.4;
export const FIELD_TOP = 1.1;
const GUTTER = 0.12;

/** Tight, aspect-preserving fit of the projected field, including lateral camera feedback. */
export function frameField(width: number, depth: number, aspect: number, elevation: number) {
  const halfX = width / 2 + Math.max(TRAY_RIM_X, FIELD_OVERHANG) + MAX_SHAKE + GUTTER;
  const halfZ = depth / 2 + Math.max(TRAY_RIM_Z, FIELD_OVERHANG);
  const sin = Math.sin(elevation),
    cos = Math.cos(elevation);
  // Camera-up is (0, cos(elevation), -sin(elevation)).
  const top = halfZ * sin + FIELD_TOP * cos;
  const bottom = -halfZ * sin + TRAY_BOTTOM * cos;
  const halfH = Math.max((top - bottom) / 2 + GUTTER, halfX / aspect);
  return { halfW: halfH * aspect, halfH, centerY: (top + bottom) / 2 };
}
