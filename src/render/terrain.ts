// Board terrain built from a TileGrid. Tiles of one kind share an instanced mesh; every
// layer can be re-laid from the grid so single-tile edits (T2 destruction) stay cheap.
import * as T from 'three';
import type { Cell, GroundPaths, TileGrid } from '../maps/grid';
import { QUARTERS, type HitKind, type TileKind } from '../maps/schema';
import { C, bake, colorMat, cylinder, instance, p, part, setAt, type Part } from './kit';

/** One instanced mesh holding every tile of a single kind. Grows when tiles are added. */
class TileLayer {
  private mesh: T.InstancedMesh;
  constructor(
    private scene: T.Scene,
    readonly kind: TileKind,
    geometry: T.BufferGeometry,
    private shadow: boolean,
    cells: readonly Cell[],
  ) {
    const own = this.instances(cells);
    this.mesh = instance(scene, geometry, colorMat, own.length, shadow);
    this.place(own);
  }
  sync(cells: readonly Cell[]) {
    const own = this.instances(cells);
    if (own.length > this.mesh.instanceMatrix.count) {
      const old = this.mesh;
      this.mesh = instance(this.scene, old.geometry, colorMat, own.length, this.shadow);
      this.scene.remove(old);
      old.dispose();
    }
    this.mesh.count = own.length;
    this.place(own);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  private instances(cells: readonly Cell[]) {
    const own = cells.filter((c) => c.kind === this.kind);
    if (this.kind !== 'b') return own;
    return own.flatMap((c) =>
      QUARTERS.filter((q) => c.brickMask & (1 << q)).map((q) => ({
        ...c,
        x: c.x + (q % 2 ? 0.24 : -0.24),
        z: c.z + (q >= 2 ? 0.24 : -0.24),
      })),
    );
  }
  private place(cells: readonly Cell[]) {
    cells.forEach((v, i) => setAt(this.mesh, i, v.x + 0.5, 0, v.z + 0.5));
  }
}

const sameList = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((v, i) => v === b[i]);
const samePaths = (a: GroundPaths, b: GroundPaths) =>
  sameList(a.columns, b.columns) && sameList(a.rows, b.rows);

function depotGeometry(cells: readonly Cell[]) {
  const parts = depotParts(cells);
  return parts.length ? bake(parts) : new T.BufferGeometry();
}
/** Five-point star lying flat (for the depot medallion), as a thin extruded prism. */
function star(r: number, x: number, y: number, z: number, c: string): Part {
  const shape = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2,
      k = i % 2 ? r * 0.45 : r;
    if (i) shape.lineTo(Math.cos(a) * k, Math.sin(a) * k);
    else shape.moveTo(Math.cos(a) * k, Math.sin(a) * k);
  }
  const g = new T.ExtrudeGeometry(shape, { depth: 0.018, bevelEnabled: false });
  return { g, x, y, z, c, rx: -Math.PI / 2, ao: 0 };
}
function depotParts(cells: readonly Cell[]): Part[] {
  // Cream bunker plinth, friendly-blue roof, gold star medallion and a small pennant: the one
  // object on the board that belongs to the player and must read as "defend me" at a glance.
  return cells
    .filter((c) => c.kind === 'A')
    .flatMap(({ x, z }) => {
      const cx = x + 0.5,
        cz = z + 0.5;
      return [
        part(0.92, 0.1, 0.92, cx, 0.05, cz, p.steelLight, 0.04),
        part(0.8, 0.26, 0.8, cx, 0.22, cz, p.cream, 0.07),
        part(0.86, 0.09, 0.86, cx, 0.385, cz, p.friendlyDark, 0.04),
        part(0.66, 0.07, 0.66, cx, 0.45, cz, p.friendly, 0.035),
        cylinder(0.17, 0.17, 0.03, cx, 0.495, cz, p.gold, 20),
        star(0.12, cx, 0.51, cz, p.cream),
        cylinder(0.018, 0.018, 0.5, cx + 0.33, 0.68, cz - 0.33, p.track, 6),
        part(0.2, 0.11, 0.025, cx + 0.44, 0.86, cz - 0.33, p.gold, 0.012),
      ];
    });
}

export class Terrain {
  private ground: T.InstancedMesh;
  private layers: TileLayer[];
  private depot: T.Mesh;
  private map: TileGrid;
  private version: number;
  /** Tile kinds currently drawn, row-major; diffed against the grid on sync. */
  private drawn: TileKind[];
  private drawnMasks: number[];
  constructor(scene: T.Scene, map: TileGrid) {
    this.map = map;
    this.version = map.version;
    // Painted wooden tray: a thick bevelled slab, lighter at the top edge, so the board reads as
    // one handmade object sitting on the table (see Stage for the table itself).
    const slab = new T.Mesh(
      bake([
        { ...part(map.width + 0.3, 0.56, map.height + 0.3, 0, -0.34, 0, p.wood, 0.12), ao: 0.42 },
      ]),
      colorMat,
    );
    slab.position.set(map.width / 2, 0, map.height / 2);
    slab.receiveShadow = true;
    scene.add(slab);
    this.ground = instance(
      scene,
      new T.BoxGeometry(0.99, 0.075, 0.99),
      new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }),
      map.width * map.height,
    );
    const cells = map.cells();
    this.drawn = cells.map((c) => c.kind);
    this.drawnMasks = cells.map((c) => c.brickMask);
    for (const c of cells) this.paintGround(c.x, c.z, c.kind);
    this.ground.instanceMatrix.needsUpdate = true;
    if (this.ground.instanceColor) this.ground.instanceColor.needsUpdate = true;
    // Four breakable quarters, each a stack of two chunky clay bricks. The seam between the
    // bevelled bricks reads as mortar; a single top tone over a darker lower course keeps the wall calm at play scale (no light/dark checkerboard).
    const brick = bake([
      {
        g: new T.BoxGeometry(0.42, 0.17, 0.42),
        x: 0,
        y: 0.085,
        z: 0,
        c: p.brickDark,
        ao: 0.25,
      },
      { ...part(0.44, 0.17, 0.44, 0, 0.258, 0, p.brickLight, 0.035), ao: 0.18 },
    ]);
    const brickLayer = new TileLayer(scene, 'b', brick, true, cells);
    // Heavy slate block: dark plinth, raised lighter plate and four rivets. Darker and cooler
    // than the meadow so it reads as indestructible metal, not as a pale paper tile.
    const steelParts: Part[] = [
      { ...part(0.9, 0.3, 0.9, 0, 0.15, 0, p.steelDark, 0.05), ao: 0.25 },
      part(0.84, 0.08, 0.84, 0, 0.33, 0, p.steel, 0.035),
      part(0.66, 0.035, 0.66, 0, 0.383, 0, p.steelLight, 0.015),
    ];
    for (const [rx, rz] of [
      [-0.33, -0.33],
      [0.33, -0.33],
      [-0.33, 0.33],
      [0.33, 0.33],
    ])
      steelParts.push(cylinder(0.035, 0.035, 0.03, rx, 0.38, rz, p.steelDark, 8));
    const steel = bake(steelParts);
    const steelLayer = new TileLayer(scene, 's', steel, true, cells);
    // Recessed pond: the ground tile under water is sunk (see paintGround) and the surface spans
    // the full tile so neighbouring water tiles join without seams; grass edges form the bank.
    const water = bake([
      { ...part(1, 0.02, 1, 0, -0.04, 0, p.water, 0.004), ao: 0 },
      { ...part(0.34, 0.006, 0.03, -0.12, -0.027, -0.2, p.waterLight, 0.003), ao: 0 },
      { ...part(0.22, 0.006, 0.03, 0.16, -0.027, 0.17, p.waterLight, 0.003), ao: 0 },
    ]);
    const waterLayer = new TileLayer(scene, 'w', water, false, cells);
    this.layers = [brickLayer, steelLayer, waterLayer];
    this.depot = new T.Mesh(depotGeometry(cells), colorMat);
    this.depot.castShadow = this.depot.receiveShadow = true;
    scene.add(this.depot);
  }
  /**
   * Brings terrain in line with the World's grid. Only tiles whose kind changed are repainted
   * and only the affected layers are re-laid, so a reset onto an identical map is free.
   */
  sync(map: TileGrid) {
    if (map === this.map && map.version === this.version) return;
    const sameSize = map.width === this.map.width && map.height === this.map.height;
    if (!sameSize) throw new Error('Terrain cannot change board size; rebuild the Battlefield');
    const repaintAll = !samePaths(map.paths, this.map.paths);
    this.map = map;
    this.version = map.version;
    const cells = map.cells(),
      touched = new Set<TileKind>();
    let painted = false;
    for (const c of cells) {
      const i = c.z * map.width + c.x,
        before = this.drawn[i];
      if (this.drawnMasks[i] !== c.brickMask) {
        touched.add('b');
        this.drawnMasks[i] = c.brickMask;
      }
      if (before !== c.kind) {
        touched.add(before).add(c.kind);
        this.drawn[i] = c.kind;
      } else if (!repaintAll) continue;
      this.paintGround(c.x, c.z, c.kind);
      painted = true;
    }
    if (painted) {
      this.ground.instanceMatrix.needsUpdate = true;
      if (this.ground.instanceColor) this.ground.instanceColor.needsUpdate = true;
    }
    for (const layer of this.layers) if (touched.has(layer.kind)) layer.sync(cells);
    if (touched.has('A')) this.rebuildDepot(cells);
  }
  private rebuildDepot(cells: readonly Cell[]) {
    const old = this.depot.geometry;
    this.depot.geometry = depotGeometry(cells);
    old.dispose();
  }
  private paintGround(x: number, z: number, kind: HitKind) {
    const i = z * this.map.width + x,
      paths = this.map.paths;
    // Water beds sit lower so the pond reads as recessed; everything else is a felt tile.
    setAt(this.ground, i, x + 0.5, kind === 'w' ? -0.1 : -0.0375, z + 0.5);
    this.ground.setColorAt(
      i,
      C(
        kind === 'w'
          ? p.waterDark
          : paths.columns.includes(x) || paths.rows.includes(z)
            ? p.dirt
            : (x + z) % 2 === 0
              ? p.meadowLight
              : p.meadow,
      ),
    );
  }
}
