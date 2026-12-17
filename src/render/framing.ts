// Screen-space bounds for the screen-aligned perspective field. World units are tiles.
import { MAX_SHAKE } from './camera-impulse';

export const TRAY_RIM_X = 0.15;
export const TRAY_RIM_Z = 0.45;
export const SHELF_DEPTH = 1.12;
export const SHELF_TOP = 1.55;
export const TRAY_BOTTOM = -0.62;
// Includes the overhang of edge tank silhouettes and campaign rings, not just ground cells.
export const FIELD_OVERHANG = 0.4;
export const FIELD_TOP = 1.1;
const GUTTER = 0.12;

/** Tight, aspect-preserving fit of the projected field, including lateral camera feedback. */
export function frameField(
  width: number,
  depth: number,
  aspect: number,
  elevation: number,
  distance: number,
) {
  const halfX = width / 2 + Math.max(TRAY_RIM_X, FIELD_OVERHANG) + MAX_SHAKE + GUTTER;
  const halfZ = depth / 2 + Math.max(TRAY_RIM_Z, FIELD_OVERHANG);
  const sin = Math.sin(elevation),
    cos = Math.cos(elevation);
  // Project all four height/depth corners onto the plane through the board
  // centre. The nearest corner sets the horizontal limit, including shake.
  let top = -Infinity,
    bottom = Infinity,
    widest = 0;
  for (const y of [TRAY_BOTTOM, FIELD_TOP]) {
    for (const z of [-halfZ, halfZ]) {
      const scale = distance / (distance - y * sin - z * cos);
      const projected = (y * cos - z * sin) * scale;
      top = Math.max(top, projected);
      bottom = Math.min(bottom, projected);
      widest = Math.max(widest, halfX * scale);
    }
  }
  // Only the far side needs space for the skyline. Keep the near edge close to the HUD.
  const rear = halfZ + SHELF_DEPTH;
  const skyline =
    ((SHELF_TOP * cos + rear * sin) * distance) / (distance - SHELF_TOP * sin + rear * cos);
  top = Math.max(top, skyline);
  const halfH = Math.max((top - bottom) / 2 + GUTTER, widest / aspect);
  return { halfH, centerY: (top + bottom) / 2 };
}
