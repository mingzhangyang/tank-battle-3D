// The modeller's desk around the board: paint pots, brush, pencil, dice and spare parts.
// One baked batch, always outside the tray so nothing here can be mistaken for terrain.
import * as T from 'three';
import { TRAY_RIM_X } from './framing';
import { bake, block, colorMat, cylinder, mix, p, part, type Part } from './kit';

const TABLE_Y = -0.63;

export function deskGeometry(width: number, depth: number) {
  const parts: Part[] = [];
  const west = -TRAY_RIM_X,
    east = width + TRAY_RIM_X;
  const pot = (x: number, z: number, paint: string, open: boolean) => {
    parts.push(
      cylinder(0.43, 0.41, 0.62, x, 0.31, z, p.cream, 20),
      cylinder(0.437, 0.437, 0.27, x, 0.3, z, paint, 20),
      cylinder(0.46, 0.46, 0.07, x, 0.64, z, p.steelLight, 20),
      open
        ? cylinder(0.385, 0.385, 0.012, x, 0.68, z, mix(paint, p.cream, 0.12), 20)
        : cylinder(0.4, 0.44, 0.09, x, 0.71, z, mix(paint, p.ink, 0.25), 20),
    );
  };
  const rod = (
    r1: number,
    r2: number,
    length: number,
    x: number,
    y: number,
    z: number,
    c: string,
    sides: number,
  ): Part => ({ ...cylinder(r1, r2, length, x, y, z, c, sides, -Math.PI / 2), ao: 0.2 });

  pot(west - 1.2, 0.35, p.friendly, true);
  pot(west - 1.02, 1.62, p.gold, false);
  pot(east + 1.25, 1.1, p.enemy, true);
  // A lid resting beside its open pot.
  parts.push(cylinder(0.4, 0.44, 0.1, east + 1, 0.05, 2.35, mix(p.enemy, p.ink, 0.25), 20));

  // Brush on the west side, bristles north and tipped with the friendly blue.
  const bx = west - 0.68;
  parts.push(
    rod(0.045, 0.085, 2.6, bx, 0.09, 6.1, p.wood, 10),
    rod(0.075, 0.06, 0.5, bx, 0.09, 4.55, p.steelLight, 10),
    rod(0.02, 0.082, 0.42, bx, 0.09, 4.09, p.friendlyDark, 10),
  );
  // Hexagonal pencil on the east side, point north.
  const px = east + 0.62;
  parts.push(
    rod(0.1, 0.1, 3.2, px, 0.1, 6.1, p.gold, 6),
    rod(0.03, 0.1, 0.3, px, 0.1, 4.35, p.cream, 6),
    rod(0.001, 0.032, 0.1, px, 0.1, 4.15, p.ink, 6),
    rod(0.105, 0.105, 0.2, px, 0.1, 7.8, p.steelLight, 10),
    rod(0.095, 0.095, 0.2, px, 0.1, 8, p.enemy, 10),
  );

  const die = (x: number, z: number, ry: number, top: readonly (readonly [number, number])[]) => {
    parts.push({ ...part(0.46, 0.46, 0.46, x, 0.23, z, p.cream, 0.07), ry });
    for (const [u, v] of top) {
      const px = x + u * Math.cos(ry) + v * Math.sin(ry),
        pz = z - u * Math.sin(ry) + v * Math.cos(ry);
      parts.push(cylinder(0.04, 0.04, 0.008, px, 0.462, pz, p.ink, 8));
    }
  };
  const q = 0.115;
  // The two near edges of the table are only seen on tall screens.
  const front = depth + 2.35;
  die(2.1, front, 0.35, [
    [-q, -q],
    [q, q],
    [0, 0],
    [q, -q],
    [-q, q],
  ]);
  die(2.85, front + 0.42, -0.5, [
    [-q, -q],
    [q, q],
  ]);
  // Steel ruler with alternating long and short graduations.
  parts.push(block(5.6, 0.035, 0.62, 8.1, 0.018, front + 0.25, p.steelLight, 0.01));
  for (let i = 0; i <= 26; i++)
    parts.push({
      g: new T.PlaneGeometry(0.025, i % 5 ? 0.12 : 0.24),
      x: 5.5 + i * 0.2,
      y: 0.038,
      z: front + (i % 5 ? 0.02 : 0.08),
      c: p.ink,
      rx: -Math.PI / 2,
      ao: 0,
    });
  // Loose clay bricks left over from building the walls.
  for (const [x, y, z, ry] of [
    [west - 0.75, 0.08, 8.9, 0.3],
    [west - 0.62, 0.08, 9.5, 1.2],
    [east + 0.62, 0.08, 9.7, -0.4],
  ])
    parts.push({ ...block(0.42, 0.16, 0.21, x, y, z, p.brickLight, 0.02), ry });

  // Folded briefing sheet behind the skyline.
  const back = -5.9;
  for (const [i, tone] of [p.paperLight, p.paper, p.paperLight].entries())
    parts.push({
      ...block(1.5, 0.02, 2.1, 3.1 + i * 1.5, 0.05, back, tone, 0.004),
      rz: i % 2 ? -0.045 : 0.045,
      ao: 0,
    });
  for (const [x, z, w, d, c] of [
    [2.95, back - 0.35, 0.9, 0.09, p.uiGreen],
    [3, back + 0.05, 0.7, 0.05, p.muted],
    [3, back + 0.3, 0.9, 0.05, p.muted],
    [4.6, back, 0.9, 0.9, p.meadowDark],
    [6.1, back - 0.4, 0.5, 0.5, p.uiCoral],
    [6.1, back + 0.25, 0.9, 0.05, p.muted],
  ] as const)
    parts.push({ g: new T.BoxGeometry(w, 0.012, d), x, y: 0.105, z, c, ao: 0 });
  return bake(parts).translate(0, TABLE_Y, 0);
}

export function createDesk(scene: T.Scene, width: number, depth: number) {
  const mesh = new T.Mesh(deskGeometry(width, depth), colorMat);
  mesh.name = 'desk';
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}
