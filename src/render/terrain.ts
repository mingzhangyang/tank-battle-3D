// Board terrain built from a TileGrid. Tiles of one kind share an instanced mesh; every
// layer can be re-laid from the grid so single-tile edits (T2 destruction) stay cheap.
import * as T from 'three';
import type { Cell, GroundPaths, TileGrid } from '../maps/grid';
import type { HitKind, TileKind } from '../maps/schema';
import { C, bake, box, colorMat, cylinder, instance, p, part, setAt, type Part } from './kit';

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
    const own = cells.filter((c) => c.kind === kind);
    this.mesh = instance(scene, geometry, colorMat, own.length, shadow);
    this.place(own);
  }
  sync(cells: readonly Cell[]) {
    const own = cells.filter((c) => c.kind === this.kind);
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
function depotParts(cells: readonly Cell[]): Part[] {
  return cells
    .filter((c) => c.kind === 'A')
    .flatMap(({ x, z }) => [
      part(0.9, 0.27, 0.9, x + 0.5, 0.135, z + 0.5, p.cream, 0.06),
      part(0.74, 0.18, 0.74, x + 0.5, 0.36, z + 0.5, p.steelDark, 0.07),
      cylinder(0.2, 0.2, 0.05, x + 0.5, 0.475, z + 0.5, p.gold, 16),
      cylinder(0.09, 0.09, 0.016, x + 0.5, 0.508, z + 0.5, p.cream, 5),
    ]);
}

export class Terrain {
  private ground: T.InstancedMesh;
  private layers: TileLayer[];
  private depot: T.Mesh;
  private map: TileGrid;
  private version: number;
  /** Tile kinds currently drawn, row-major; diffed against the grid on sync. */
  private drawn: TileKind[];
  constructor(scene: T.Scene, map: TileGrid) {
    this.map = map;
    this.version = map.version;
    const slab = new T.Mesh(
      box(map.width + 0.2, 0.42, map.height + 0.2, 0.12),
      new T.MeshStandardMaterial({ color: p.dirt, roughness: 0.95 }),
    );
    slab.position.set(map.width / 2, -0.27, map.height / 2);
    slab.receiveShadow = true;
    scene.add(slab);
    this.ground = instance(
      scene,
      new T.BoxGeometry(0.987, 0.075, 0.987),
      new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96 }),
      map.width * map.height,
    );
    const cells = map.cells();
    this.drawn = cells.map((c) => c.kind);
    for (const c of cells) this.paintGround(c.x, c.z, c.kind);
    this.ground.instanceMatrix.needsUpdate = true;
    if (this.ground.instanceColor) this.ground.instanceColor.needsUpdate = true;
    const brick = bake([
      part(0.44, 0.35, 0.44, -0.24, 0.175, -0.24, p.brick, 0.032),
      part(0.44, 0.35, 0.44, 0.24, 0.175, -0.24, p.brickLight, 0.032),
      part(0.44, 0.35, 0.44, -0.24, 0.175, 0.24, p.brickLight, 0.032),
      part(0.44, 0.35, 0.44, 0.24, 0.175, 0.24, p.brick, 0.032),
    ]);
    const brickLayer = new TileLayer(scene, 'b', brick, true, cells);
    const steel = bake([
      part(0.87, 0.37, 0.87, 0, 0.185, 0, p.steel, 0.06),
      part(0.77, 0.04, 0.77, 0, 0.38, 0, p.steelLight, 0.025),
      cylinder(0.045, 0.045, 0.025, -0.28, 0.411, -0.28, p.steelDark, 8),
      cylinder(0.045, 0.045, 0.025, 0.28, 0.411, 0.28, p.steelDark, 8),
    ]);
    const steelLayer = new TileLayer(scene, 's', steel, true, cells);
    const water = bake([
      part(0.95, 0.021, 0.95, 0, 0.014, 0, p.water, 0.01),
      part(0.47, 0.013, 0.026, -0.09, 0.034, -0.22, p.waterLight, 0.005),
      part(0.38, 0.013, 0.026, 0.13, 0.034, 0.19, p.waterLight, 0.005),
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
    setAt(this.ground, i, x + 0.5, -0.0375, z + 0.5);
    this.ground.setColorAt(
      i,
      C(
        kind === 'w'
          ? p.waterDark
          : paths.columns.includes(x) || paths.rows.includes(z)
            ? p.dirt
            : (x + z) % 3 === 0
              ? p.meadowLight
              : p.meadow,
      ),
    );
  }
}
