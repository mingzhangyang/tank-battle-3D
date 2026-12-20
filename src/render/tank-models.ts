// T4.1 production candidate: original molded-toy meshes, baked into two batches per tank.
import * as T from 'three';
import { bake, C, cylinder, p, part, type Part } from './kit';

const SPECS = [
  { width: 0.86, depth: 0.91, height: 0.25, paint: p.friendly, wheels: 4, muzzle: 0.56 },
  { width: 0.7, depth: 0.77, height: 0.2, paint: p.scout, wheels: 3, muzzle: 0.49 },
  { width: 0.82, depth: 0.87, height: 0.24, paint: p.gunner, wheels: 4, muzzle: 0.63 },
  { width: 0.92, depth: 0.94, height: 0.3, paint: p.heavy, wheels: 4, muzzle: 0.56 },
  { width: 0.66, depth: 0.87, height: 0.18, paint: p.enemy, wheels: 3, muzzle: 0.59 },
  { width: 0.9, depth: 0.9, height: 0.27, paint: p.heavy, wheels: 4, muzzle: 0.64 },
] as const;

export const MODEL_COUNT = SPECS.length;
// The chassis retains the warm enemy paint. Trim matches the warning rings.
const dartTrim = '#00ced1';
const siegeTrim = '#be65ff';

/** Render-space socket used by the muzzle flash, independent of the logical shot origin. */
export function muzzlePose(kind: number) {
  const spec = SPECS[kind] ?? SPECS[0];
  return { distance: spec.muzzle, height: 0.24 + spec.height + 0.105 };
}

/** Mix existing palette colours in linear space; keep the original team hues. */
function shade(paint: string, accent: string, amount: number) {
  return '#' + C(paint).lerp(C(accent), amount).getHexString();
}

/** Small insets and tread pads use 12 triangles, not another rounded-box shell. */
function inset(w: number, h: number, d: number, x: number, y: number, z: number, c: string): Part {
  return { g: new T.BoxGeometry(w, h, d), x, y, z, c, ao: 0.08 };
}

export function createHull(kind: number) {
  const { width: w, depth: d, height: h, paint: c, wheels } = SPECS[kind];
  const dark = kind === 0 ? p.friendlyDark : shade(c, p.ink, 0.34);
  const light = shade(c, p.cream, 0.12);
  const parts: Part[] = [];
  for (const side of [-1, 1]) {
    const x = side * (w / 2 - 0.1);
    const wheelX = side * (w / 2 + 0.018);
    const hubX = side * (w / 2 + 0.036);
    parts.push(
      part(0.2, 0.21, d, x, 0.125, 0, p.track, 0.075),
      inset(0.036, 0.126, d * 0.76, side * (w / 2 - 0.006), 0.125, 0, p.ink),
    );
    for (let i = 0; i < wheels; i++) {
      const z = d * (i / (wheels - 1) - 0.5) * 0.69;
      parts.push(
        cylinder(0.057, 0.057, 0.028, wheelX, 0.125, z, p.steel, 8, 0, Math.PI / 2),
        cylinder(0.028, 0.028, 0.018, hubX, 0.125, z, dark, 6, 0, Math.PI / 2),
      );
    }
    for (let i = -2; i <= 2; i++) {
      const z = (i * d) / 6;
      parts.push(inset(0.16, 0.024, 0.045, x, 0.234, z, p.steelDark));
    }
    // Painted fender separates the rubber tread from the upper hull.
    parts.push(part(0.11, 0.05, d * 0.78, side * (w / 2 - 0.075), 0.255, 0, dark, 0.02));
    if (kind === 0)
      parts.push(inset(0.054, 0.012, 0.48, side * (w / 2 - 0.075), 0.282, 0, p.cream));
  }
  parts.push(
    part(w * 0.79, h, d * 0.84, 0, 0.2 + h / 2, 0, c, 0.065),
    part(w * 0.65, 0.048, d * 0.66, 0, 0.225 + h, 0, light, 0.023),
    inset(w * 0.47, 0.024, 0.065, 0, 0.26 + h, d * 0.28, kind === 0 ? p.gold : p.ink),
  );
  for (const side of [-1, 1]) {
    // Cream headlamps and dark rear vents remain legible without tiny textures.
    parts.push(
      inset(0.083, 0.033, 0.071, side * w * 0.23, 0.217 + h, -d * 0.37, p.cream),
      inset(0.085, 0.024, 0.058, side * w * 0.24, 0.211 + h, d * 0.36, dark),
    );
  }
  if (kind === 3) {
    for (const side of [-1, 1]) {
      parts.push(part(0.16, 0.11, 0.34, side * 0.31, 0.35, 0.025, p.track, 0.035));
    }
  }
  if (kind === 4) {
    // Swept tail fins extend just past the tread shoulders.
    for (const side of [-1, 1]) {
      const fin = part(0.071, 0.13, 0.34, side * 0.265, 0.345, 0.25, dartTrim, 0.023);
      fin.ry = side * 0.42;
      parts.push(fin);
    }
  } else if (kind === 5) {
    // Armoured skirts and paired corner blocks brace the heavy drum.
    for (const side of [-1, 1]) {
      parts.push(
        part(0.155, 0.16, 0.65, side * 0.365, 0.33, 0, dark, 0.04),
        part(0.158, 0.17, 0.13, side * 0.365, 0.335, -0.265, siegeTrim, 0.024),
      );
    }
  }
  return bake(parts);
}

export function createTurret(kind: number) {
  const { width: w, height: h, paint: c, muzzle } = SPECS[kind];
  const y = 0.24 + h;
  const dark = kind === 0 ? p.friendlyDark : p.ink;
  const light = shade(c, p.cream, 0.12);
  const parts: Part[] = [cylinder(w * 0.27, w * 0.3, 0.054, 0, y + 0.012, 0, p.track, 12)];
  // Different roof profiles survive small-screen viewing even without team colour.
  if (kind === 0) {
    parts.push(
      part(w * 0.59, 0.15, 0.43, 0, y + 0.1, -0.015, c, 0.073),
      cylinder(0.17, 0.2, 0.042, 0, y + 0.174, 0.025, light, 12),
    );
  } else if (kind === 1) {
    parts.push(
      cylinder(0.163, 0.217, 0.15, 0, y + 0.102, -0.012, c, 6),
      cylinder(0.151, 0.171, 0.03, 0, y + 0.184, 0.015, dark, 6),
    );
  } else if (kind === 2) {
    parts.push(
      part(w * 0.57, 0.16, 0.46, 0, y + 0.105, -0.04, c, 0.048),
      part(0.34, 0.032, 0.31, 0, y + 0.194, 0.018, dark, 0.015),
    );
  } else if (kind === 4) {
    // An arrowhead with a long central ridge pointing down the gun.
    const arrow = cylinder(0.24, 0.305, 0.13, 0, y + 0.09, 0.04, c, 3);
    arrow.ry = Math.PI;
    parts.push(
      arrow,
      part(0.19, 0.035, 0.265, 0, y + 0.16, 0.025, dark, 0.015),
      inset(0.06, 0.025, 0.21, 0, y + 0.16, -0.186, dartTrim),
    );
  } else if (kind === 5) {
    parts.push(
      cylinder(0.29, 0.32, 0.18, 0, y + 0.12, 0, c, 10),
      cylinder(0.205, 0.245, 0.06, 0, y + 0.23, 0, dark, 10),
    );
    for (const side of [-1, 1]) {
      parts.push(
        part(0.135, 0.18, 0.38, side * 0.27, y + 0.135, -0.035, p.track, 0.04),
        part(0.1, 0.046, 0.29, side * 0.27, y + 0.227, -0.035, siegeTrim, 0.02),
      );
    }
  } else {
    parts.push(
      part(w * 0.65, 0.17, 0.43, 0, y + 0.11, -0.015, c, 0.055),
      part(0.41, 0.034, 0.31, 0, y + 0.205, 0.012, dark, 0.015),
    );
    for (const side of [-1, 1]) {
      parts.push(part(0.115, 0.105, 0.28, side * 0.237, y + 0.1, -0.04, p.track, 0.03));
    }
  }
  const root = kind === 1 ? 0.13 : 0.18;
  const length = muzzle - root;
  const barrelY = muzzlePose(kind).height;
  const radius = [0.061, 0.049, 0.061, 0.078, 0.045, 0.091][kind];
  if (kind === 5) {
    parts.push(
      cylinder(0.125, 0.118, 0.165, 0, barrelY, -0.337, p.track, 8, Math.PI / 2),
      cylinder(0.122, 0.122, 0.04, 0, barrelY, -0.429, p.gold, 8, Math.PI / 2),
    );
  }
  const rim = radius * 1.33;
  const bore = radius * 0.72;
  parts.push(
    cylinder(radius * 0.94, radius, length, 0, barrelY, -root - length / 2, c, 10, Math.PI / 2),
    cylinder(rim, rim, 0.075, 0, barrelY, -muzzle + 0.0375, p.track, 12, Math.PI / 2),
    cylinder(bore, bore, 0.006, 0, barrelY, -muzzle - 0.001, p.ink, 12, Math.PI / 2),
  );
  // Ink enemy caps are a common hostile-team cue; cream badges identify archetypes.
  const badgeY = y + [0.203, 0.207, 0.218, 0.23, 0.185, 0.267][kind];
  if (kind === 0) {
    // Raised gold bezel on the player toy.
    parts.push(cylinder(0.132, 0.145, 0.015, 0, badgeY - 0.007, 0.025, p.gold, 16));
  }
  const sides = [16, 3, 16, 6, 4, 8][kind];
  parts.push(cylinder(0.095, 0.095, 0.018, 0, badgeY, 0.025, p.cream, sides));
  if (kind === 5) {
    parts.push(
      inset(0.123, 0.015, 0.04, 0, badgeY + 0.015, 0.025, dark),
      inset(0.04, 0.014, 0.123, 0, badgeY + 0.015, 0.025, dark),
    );
  } else if (kind === 2) {
    for (const side of [-1, 1]) {
      const mark = inset(0.027, 0.014, 0.067, side * 0.022, badgeY + 0.014, 0.025, p.ink);
      mark.ry = side * (Math.PI / 4);
      parts.push(mark);
    }
  } else {
    parts.push(
      cylinder(0.045, 0.045, 0.012, 0, badgeY + 0.012, 0.025, dark, kind === 0 ? 12 : sides),
    );
  }
  return bake(parts);
}
