// A miniature landscape behind the north rail. All coordinates below are local to
// the display shelf, with +z facing the player. No simulation cells or per-frame work.
import * as T from 'three';
import { bake, cylinder, part, p, type Part } from './kit';
import type { TerrainTheme } from './terrain-theme';
import { TRAY_RIM_X, TRAY_RIM_Z, SHELF_DEPTH } from './framing';

export function sceneryGeometry(width: number, depth: number, theme: TerrainTheme) {
  // Landmarks are composed on a thirteen-tile strip. Fit narrower custom layouts
  // by scaling only the models, leaving the plinth flush with its tray.
  const parts: Part[] = [];
  const block = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: string,
    rz = 0,
  ) => parts.push({ g: new T.BoxGeometry(w, h, d), x, y, z, c, rz, ao: 0.24 });
  const drum = (x: number, y: number, z: number, r: number, h: number, c: string, top = r) =>
    parts.push(cylinder(top, r, h, x, y, z, c, 10));
  const mound = (x: number, z: number, r: number, h: number, c: string) =>
    parts.push({
      g: new T.IcosahedronGeometry(1, 0).scale(r, h, r * 0.72),
      x,
      y: 0,
      z,
      c,
      ao: 0.5,
    });
  const forest = '#387460',
    lime = '#87AC52',
    rust = '#B65538',
    brass = '#E2AA51';
  const mill = theme.finish === 'pasture',
    dock = theme.finish === 'marsh';
  const surface = mill ? '#86A65E' : dock ? '#478F9F' : '#667780';
  parts.push(
    part(
      width + TRAY_RIM_X * 2,
      0.49,
      SHELF_DEPTH,
      0,
      -0.365,
      0,
      dock || mill ? p.woodDark : p.ink,
      0.1,
    ),
    part(width + 0.22, 0.14, SHELF_DEPTH - 0.06, 0, -0.07, 0, surface, 0.06),
  );

  function gable(x: number, y: number, w: number, h: number, d: number, c: string, peak = 0) {
    const shape = new T.Shape();
    shape.moveTo(-w / 2, 0);
    shape.lineTo(peak, h);
    shape.lineTo(w / 2, 0);
    shape.closePath();
    parts.push({
      g: new T.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false }),
      x,
      y,
      z: -d / 2,
      c,
    });
  }
  function pine(x: number, z: number, h: number) {
    drum(x, h * 0.15, z, 0.061, h * 0.3, p.woodDark);
    drum(x, h * 0.43, z, 0.28 * h, 0.52 * h, forest, 0.044);
    drum(x, h * 0.72, z, 0.215 * h, 0.56 * h, '#57945D', 0.012);
  }
  if (mill) {
    for (const [x, z, h] of [
      [-6, -0.1, 0.97],
      [-5.5, 0.1, 0.69],
      [-3.1, -0.08, 0.86],
      [-2.64, 0.07, 0.6],
      [0.85, 0, 0.7],
      [1.4, -0.14, 1.06],
      [1.85, 0.12, 0.71],
      [5.42, 0.06, 1.01],
      [5.93, -0.07, 0.75],
    ])
      pine(x, z, h);
    for (const x of [-5.9, -5.07, -2.25, -1.87, 0.29, 2.37, 4.86, 6.24])
      mound(x, 0.21, 0.27, 0.29, lime);
    // Whitewashed mill with a terracotta cap and four offset wooden sails.
    const x = -4.25;
    drum(x, 0.46, -0.07, 0.41, 0.92, p.cream, 0.265);
    drum(x, 1.05, -0.07, 0.38, 0.34, rust, 0.035);
    block(x, 0.15, 0.31, 0.17, 0.3, 0.055, p.woodDark);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI * (0.17 + i / 2);
      for (const [radius, length, height, color] of [
        [0.35, 0.7, 0.049, p.woodDark],
        [0.48, 0.45, 0.13, brass],
      ] as const)
        block(
          x + radius * Math.cos(a),
          0.81 + radius * Math.sin(a),
          color === brass ? 0.458 : 0.41,
          length,
          height,
          0.045,
          color,
          a,
        );
    }
    parts.push(cylinder(0.11, 0.11, 0.095, x, 0.81, 0.48, p.ink, 10, Math.PI / 2));
    // Low barn and two bound straw bales.
    gable(3.65, 0.525, 1.14, 0.27, 0.73, p.cream);
    block(3.65, 0.27, 0, 1.14, 0.54, 0.73, p.cream);
    for (const s of [-1, 1]) {
      block(3.65 + s * 0.31, 0.66, 0, 0.74, 0.085, 0.86, rust, -s * 0.5);
      block(3.65 + s * 0.39, 0.29, 0.37, 0.15, 0.18, 0.022, forest);
    }
    block(3.65, 0.19, 0.37, 0.32, 0.38, 0.025, p.woodDark);
    for (const bx of [-1.24, -0.67]) {
      block(bx, 0.155, 0, 0.49, 0.31, 0.38, brass);
      for (const s of [-1, 1]) block(bx + s * 0.14, 0.16, 0, 0.042, 0.322, 0.39, p.woodDark);
    }
  } else if (dock) {
    // Breakwater, striped lighthouse and glazed lantern.
    for (const x of [-6, -5.52, -5.12, -4.67, -4.19, -3.7, 5.6, 6.1])
      mound(x, 0.08, 0.42, 0.29, p.steelDark);
    const x = -4.85;
    drum(x, 0.13, 0, 0.49, 0.26, p.steel);
    for (let i = 0; i < 3; i++)
      drum(
        x,
        0.385 + i * 0.25,
        0,
        0.33 - i * 0.04,
        0.25,
        i === 1 ? rust : p.cream,
        0.29 - i * 0.04,
      );
    drum(x, 1.04, 0, 0.325, 0.08, p.ink);
    drum(x, 1.2, 0, 0.2, 0.24, '#FFE37E');
    drum(x, 1.395, 0, 0.265, 0.15, rust, 0.03);
    for (let i = 0; i < 13; i++)
      block(-5.7 + i * 0.93, 0.012, ((i % 3) - 1) * 0.31, 0.47, 0.013, 0.052, p.waterLight);
    for (const bx of [-3.04, 2.35, 5]) {
      drum(bx, 0.075, -0.06, 0.105, 0.15, rust, 0.072);
      drum(bx, 0.18, -0.06, 0.065, 0.07, p.cream);
    }
    for (const bx of [-1.9, 3.63]) {
      // A tapered hull with gunwales, cabin, windscreen and a small funnel.
      const hull = cylinder(0.78, 0.58, 0.235, bx, 0.13, 0, p.ink, 10);
      hull.g.scale(1, 1, 0.42);
      parts.push(hull);
      block(bx, 0.26, 0, 1.22, 0.051, 0.48, p.cream);
      block(bx + 0.1, 0.42, 0, 0.53, 0.29, 0.37, p.cream);
      block(bx + 0.1, 0.455, 0.19, 0.4, 0.115, 0.02, p.steelDark);
      block(bx + 0.1, 0.6, 0, 0.64, 0.073, 0.47, rust);
      drum(bx + 0.49, 0.4, 0, 0.076, 0.28, brass);
    }
    for (let i = 0; i < 9; i++) block(0.09 + i * 0.205, 0.12, 0, 0.185, 0.11, 0.71, p.wood);
    for (const px of [0.1, 1.71])
      for (const s of [-1, 1]) drum(px, 0.18, s * 0.3, 0.08, 0.36, p.woodDark);
  } else {
    // Boiler house, paired banded stacks and a row of lit clerestory windows.
    for (const x of [-5.83, -5.18, 3.8]) {
      drum(x, 0.58, 0, 0.265, 1.16, rust, 0.19);
      for (const y of [0.82, 1.05]) drum(x, y, 0, 0.23, 0.092, p.cream);
      drum(x, 1.2, 0, 0.251, 0.1, p.ink);
      drum(x, 1.255, 0, 0.16, 0.02, p.track);
    }
    for (const x of [-4.24, -3.15, -2.06, 4.81, 5.9]) {
      block(x, 0.315, 0, 1.06, 0.63, 0.76, '#9D5B43');
      gable(x, 0.62, 1.06, 0.19, 0.76, '#9D5B43', 0.53);
      block(x, 0.725, 0, 1.12, 0.1, 0.87, p.steelDark, 0.22);
      for (const u of [-0.32, 0, 0.32]) block(x + u, 0.35, 0.39, 0.19, 0.21, 0.03, brass);
    }
    for (const x of [1.61, 2.66]) {
      drum(x, 0.398, 0, 0.415, 0.796, p.steel);
      for (const y of [0.12, 0.64]) drum(x, y, 0, 0.44, 0.077, p.ink);
      drum(x, 0.85, 0, 0.415, 0.11, p.steelLight, 0.18);
    }
    for (const z of [-0.21, 0.21]) {
      parts.push(cylinder(0.125, 0.125, 2.64, -0.18, 0.2, z, '#C77943', 10, 0, Math.PI / 2));
      for (const x of [-1.15, 0, 0.81]) block(x, 0.17, z, 0.12, 0.34, 0.3, p.track);
    }
  }
  const fit = Math.min(1, width / 13);
  if (fit < 1)
    for (const model of parts.slice(2)) {
      model.x *= fit;
      model.g.scale(fit, fit, fit);
      model.y *= fit;
    }
  return bake(parts).translate(0, 0, -depth / 2 - TRAY_RIM_Z - SHELF_DEPTH / 2 + 0.045);
}
