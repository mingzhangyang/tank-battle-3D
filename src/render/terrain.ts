// Board terrain built from a TileGrid. Tiles of one kind share an instanced mesh; every
// layer can be re-laid from the grid so single-tile edits (T2 destruction) stay cheap.
import * as T from 'three';
import { BASE_MAX_HP } from '../core/world';
import type { Cell, GroundPaths, TileGrid } from '../maps/grid';
import { QUARTERS, quarterX, quarterZ, type HitKind, type TileKind } from '../maps/schema';
import {
  C,
  contactPatch,
  contactMaterial,
  bake,
  colorMat,
  cylinder,
  instance,
  p,
  part,
  setAt,
  type Part,
} from './kit';
import { TRAY_RIM_X, TRAY_RIM_Z } from './framing';
import { brickFinish } from './terrain-finish';
import { themeFor, type TerrainTheme } from './terrain-theme';
import { surfaceDetails } from './surface-details';
import { WaterMotion } from './water-motion';

/** One instanced mesh holding every tile of a single kind. Grows when tiles are added. */
class TileLayer {
  private mesh: T.InstancedMesh;
  constructor(
    private scene: T.Scene,
    readonly kind: TileKind,
    geometry: T.BufferGeometry,
    private shadow: boolean,
    cells: readonly Cell[],
    private tint?: string,
    private material = colorMat,
  ) {
    const own = this.instances(cells);
    this.mesh = instance(scene, geometry, material, own.length, shadow);
    this.mesh.name = `terrain-${this.kind}`;
    this.place(own);
  }
  sync(cells: readonly Cell[], tint = this.tint) {
    this.tint = tint;
    const own = this.instances(cells);
    if (own.length > this.mesh.instanceMatrix.count) {
      const old = this.mesh;
      this.mesh = instance(this.scene, old.geometry, this.material, own.length, this.shadow);
      this.mesh.name = old.name;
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
    const tint = this.tint ? C(this.tint) : undefined;
    const color = new T.Color();
    cells.forEach((v, i) => {
      // Stable quarter coordinates, never the mutable index in the instance buffer.
      const finish =
        this.kind === 'b'
          ? brickFinish(Math.floor((v.x + 0.5) * 2), Math.floor((v.z + 0.5) * 2))
          : null;
      const angle = finish
        ? finish.turns * (Math.PI / 2)
        : this.kind === 'w' && (v.x + v.z) % 2
          ? Math.PI
          : 0;
      setAt(this.mesh, i, v.x + 0.5, 0, v.z + 0.5, angle);
      if (finish) this.mesh.setColorAt(i, color.setRGB(finish.tint, finish.tint, finish.tint));
      else if (tint) this.mesh.setColorAt(i, tint);
    });
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

const sameList = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((v, i) => v === b[i]);
const samePaths = (a: GroundPaths, b: GroundPaths) =>
  sameList(a.columns, b.columns) && sameList(a.rows, b.rows);

function depotGeometry(cells: readonly Cell[], hp: number) {
  const parts = hp > 0 ? depotParts(cells, hp) : [];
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
function depotParts(cells: readonly Cell[], hp: number): Part[] {
  // Cream bunker plinth, friendly-blue roof, gold star medallion and a small pennant: the one
  // object on the board that belongs to the player and must read as "defend me" at a glance.
  return cells
    .filter((c) => c.kind === 'A')
    .flatMap(({ x, z }) => {
      const cx = x + 0.5,
        cz = z + 0.5;
      const parts: Part[] = [
        part(0.92, 0.1, 0.92, cx, 0.05, cz, p.steelLight, 0.04),
        part(0.8, 0.26, 0.8, cx, 0.22, cz, p.cream, 0.07),
        part(0.86, 0.09, 0.86, cx, 0.385, cz, p.friendlyDark, 0.04),
        part(0.66, 0.07, 0.66, cx, 0.45, cz, hp === 1 ? p.friendlyDark : p.friendly, 0.035),
        cylinder(0.17, 0.17, 0.03, cx, 0.495, cz, p.gold, 20),
        star(0.12, cx, 0.51, cz, p.cream),
        cylinder(0.018, 0.018, 0.5, cx + 0.33, 0.68, cz - 0.33, p.track, 6),
        part(0.2, 0.11, 0.025, cx + 0.44, 0.86, cz - 0.33, p.gold, 0.012),
      ];
      // Broad, dark roof scars are visible at board scale; the star remains intact.
      if (hp < BASE_MAX_HP)
        parts.push({
          ...part(0.2, 0.012, 0.045, cx + 0.2, 0.491, cz + 0.18, p.ink, 0.005),
          ry: 0.4,
        });
      if (hp === 1)
        parts.push({
          ...part(0.18, 0.012, 0.06, cx - 0.22, 0.491, cz - 0.17, p.ink, 0.005),
          ry: -0.5,
        });
      return parts;
    });
}

/** Two squat clay chips (24 triangles), wholly inside a missing quarter and below tracks. */
function rubbleGeometry() {
  return bake([
    {
      g: new T.BoxGeometry(0.15, 0.025, 0.095),
      x: -0.07,
      y: 0.013,
      z: 0.025,
      c: p.brickDark,
      ry: 0.35,
    },
    {
      g: new T.BoxGeometry(0.085, 0.032, 0.13),
      x: 0.085,
      y: 0.016,
      z: -0.045,
      c: p.brickLight,
      ry: -0.45,
    },
  ]);
}

/** Low-profile planted trim on the wooden rim, never on playable cells. */
function rimPlants(width: number, depth: number): Part[] {
  const parts: Part[] = [];
  for (const side of [-1, 1])
    for (const end of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const g = new T.SphereGeometry(1, 8, 4).scale(0.095, i === 1 ? 0.045 : 0.035, 0.065);
        parts.push({
          g,
          x: end * (width / 2 - 0.75) + (i - 1) * 0.11,
          y: -0.025,
          z: side * (depth / 2 + 0.21 + (i === 1 ? 0.02 : 0)),
          c: i === 1 ? p.meadow : p.meadowDark,
        });
      }
  return parts;
}

/** A tapered, painted water inlay; all vertices stay above the stationary water plane. */
function ripple(length: number, width: number, x: number, z: number, c: string): Part {
  const s = new T.Shape();
  s.moveTo(-length / 2, 0);
  s.lineTo(-length * 0.23, -width / 2);
  s.lineTo(length * 0.2, -width * 0.4);
  s.lineTo(length / 2, 0);
  s.lineTo(length * 0.18, width / 2);
  s.lineTo(-length * 0.19, width * 0.38);
  s.closePath();
  return { g: new T.ShapeGeometry(s), x, y: -0.026, z, c, rx: -Math.PI / 2, ao: 0 };
}

export class Terrain {
  private details: T.Mesh;
  private contacts: T.InstancedMesh;
  private ground: T.InstancedMesh;
  private layers: TileLayer[];
  private depot: T.Mesh;
  private depotHp = BASE_MAX_HP;
  private readonly rubble: T.InstancedMesh;
  private readonly waterMotion: WaterMotion;
  private rubbleKeys: number[] = [];
  private theme: TerrainTheme;
  private readonly trayMaterial = colorMat.clone();
  private map: TileGrid;
  private version: number;
  /** Tile kinds currently drawn, row-major; diffed against the grid on sync. */
  private drawn: TileKind[];
  private drawnMasks: number[];
  constructor(scene: T.Scene, map: TileGrid) {
    this.map = map;
    this.version = map.version;
    this.theme = themeFor(map.id);
    this.trayMaterial.color.set(this.theme.trayTint);
    // Painted wooden tray: a thick bevelled slab, lighter at the top edge, so the board reads as
    // one handmade object sitting on the table (see Stage for the table itself).
    const slab = new T.Mesh(
      bake([
        {
          ...part(
            map.width + TRAY_RIM_X * 2,
            0.56,
            map.height + TRAY_RIM_Z * 2,
            0,
            -0.34,
            0,
            p.wood,
            0.12,
          ),
          ao: 0.42,
        },
        ...rimPlants(map.width, map.height),
      ]),
      this.trayMaterial,
    );
    slab.name = 'tray';
    slab.position.set(map.width / 2, 0, map.height / 2);
    slab.receiveShadow = true;
    scene.add(slab);
    this.ground = instance(
      scene,
      // Abutting tiles keep the soft checker rhythm without a dark spreadsheet-like grid.
      new T.BoxGeometry(1, 0.075, 1),
      new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }),
      map.width * map.height,
    );
    const cells = map.cells();
    this.details = new T.Mesh(
      surfaceDetails(map),
      new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 1 }),
    );
    this.details.name = 'surface-details';
    this.details.receiveShadow = true;
    scene.add(this.details);
    this.contacts = instance(
      scene,
      contactPatch(0.41, 6, 0.31),
      contactMaterial(),
      cells.length * 4,
    );
    this.contacts.name = 'wall-contacts';
    this.contacts.receiveShadow = false;
    this.syncContacts(cells);
    this.drawn = cells.map((c) => c.kind);
    this.drawnMasks = cells.map((c) => c.brickMask);
    for (const c of cells) this.paintGround(c.x, c.z, c.kind);
    this.ground.instanceMatrix.needsUpdate = true;
    if (this.ground.instanceColor) this.ground.instanceColor.needsUpdate = true;
    // Four breakable quarters. Warm sand-clay, a darker lower course and a slightly asymmetric
    // beveled top produce hand-made variety without new geometry batches or collision changes.
    const brick = bake([
      {
        g: new T.BoxGeometry(0.42, 0.17, 0.42),
        x: 0,
        y: 0.085,
        z: 0,
        c: p.brickDark,
        ao: 0.25,
      },
      { ...part(0.44, 0.17, 0.4, 0.007, 0.258, -0.004, p.brickLight, 0.035), ao: 0.18 },
    ]);
    const brickLayer = new TileLayer(scene, 'b', brick, true, cells);
    // Heavy slate block: dark plinth, raised lighter plate and four rivets. Darker and cooler
    // than the meadow so it reads as indestructible metal, not as a pale paper tile.
    const steelParts: Part[] = [
      { ...part(0.9, 0.3, 0.9, 0, 0.15, 0, p.steelDark, 0.05), ao: 0.25 },
      part(0.84, 0.08, 0.84, 0, 0.33, 0, p.steel, 0.035),
      part(0.6, 0.035, 0.6, 0, 0.383, 0, p.steelLight, 0.015),
      { g: new T.BoxGeometry(0.44, 0.004, 0.045), x: 0, y: 0.402, z: -0.11, c: p.steelHighlight },
      { g: new T.BoxGeometry(0.44, 0.004, 0.035), x: 0, y: 0.402, z: 0.11, c: p.steel, ao: 0 },
    ];
    for (const [rx, rz] of [
      [-0.36, -0.36],
      [0.36, -0.36],
      [-0.36, 0.36],
      [0.36, 0.36],
    ])
      steelParts.push(cylinder(0.035, 0.035, 0.03, rx, 0.389, rz, p.steelDark, 8));
    const steel = bake(steelParts);
    const steelMaterial = new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.42,
      metalness: 0.22,
    });
    const steelLayer = new TileLayer(scene, 's', steel, true, cells, undefined, steelMaterial);
    // Recessed pond: the ground tile under water is sunk (see paintGround) and the surface spans
    // the full tile so neighbouring water tiles join without seams; grass edges form the bank.
    const water = bake([
      { g: new T.BoxGeometry(1, 0.02, 1), x: 0, y: -0.04, z: 0, c: p.water, ao: 0 },
      ripple(0.7, 0.07, -0.02, -0.13, p.waterDark),
      ripple(0.55, 0.045, -0.06, -0.23, p.waterLight),
      ripple(0.42, 0.045, 0.08, 0.18, p.waterLight),
      ripple(0.16, 0.032, 0.28, -0.32, p.cream),
      ripple(0.21, 0.035, -0.22, 0.29, p.waterLight),
    ]);
    this.waterMotion = new WaterMotion(water);
    const waterMaterial = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.32 });
    const waterLayer = new TileLayer(
      scene,
      'w',
      water,
      false,
      cells,
      this.theme.waterTint,
      waterMaterial,
    );
    this.layers = [brickLayer, steelLayer, waterLayer];
    this.rubble = instance(scene, rubbleGeometry(), colorMat, map.width * map.height * 4);
    this.rubble.name = 'brick-rubble';
    this.rubble.count = 0;
    this.rubble.visible = false;
    this.syncRubble(cells);
    this.depot = new T.Mesh(depotGeometry(cells, this.depotHp), colorMat);
    this.depot.name = 'depot';
    this.depot.visible = cells.some((c) => c.kind === 'A');
    this.depot.castShadow = this.depot.receiveShadow = true;
    scene.add(this.depot);
  }
  /**
   * Brings terrain in line with the World's grid. Only tiles whose kind changed are repainted
   * and only the affected layers are re-laid, so a reset onto an identical map is free.
   */
  sync(map: TileGrid, hp = BASE_MAX_HP) {
    const sameMap = map === this.map;
    const hpChanged = hp !== this.depotHp;
    if (sameMap && map.version === this.version) {
      if (hpChanged) {
        this.depotHp = hp;
        this.rebuildDepot(map.cells());
      }
      return;
    }
    const sameSize = map.width === this.map.width && map.height === this.map.height;
    if (!sameSize) throw new Error('Terrain cannot change board size; rebuild the Battlefield');
    const nextTheme = themeFor(map.id);
    const themeChanged = nextTheme !== this.theme;
    const repaintAll = themeChanged || !samePaths(map.paths, this.map.paths);
    if (themeChanged) {
      this.theme = nextTheme;
      this.trayMaterial.color.set(nextTheme.trayTint);
    }
    this.map = map;
    this.version = map.version;
    this.depotHp = hp;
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
    if (repaintAll || touched.has('w')) {
      this.details.geometry.dispose();
      this.details.geometry = surfaceDetails(map);
    }
    if (painted) {
      this.ground.instanceMatrix.needsUpdate = true;
      if (this.ground.instanceColor) this.ground.instanceColor.needsUpdate = true;
    }
    for (const layer of this.layers) {
      if (touched.has(layer.kind) || (themeChanged && layer.kind === 'w'))
        layer.sync(cells, layer.kind === 'w' ? this.theme.waterTint : undefined);
    }
    if (touched.has('b') || touched.has('s')) this.syncContacts(cells);
    if (touched.size || !sameMap) this.syncRubble(cells);
    if (touched.has('A') || hpChanged) this.rebuildDepot(cells);
  }
  animateWater(seconds: number, enabled: boolean) {
    this.waterMotion.update(seconds, enabled);
  }
  private syncContacts(cells: readonly Cell[]) {
    let count = 0;
    for (const { x, z, kind, brickMask } of cells) {
      if (kind === 's') setAt(this.contacts, count++, x + 0.5, 0.003, z + 0.5);
      if (kind === 'b')
        for (const q of QUARTERS) {
          if (brickMask & (1 << q))
            setAt(
              this.contacts,
              count++,
              x + 0.26 + quarterX(q) * 0.96,
              0.003,
              z + 0.26 + quarterZ(q) * 0.96,
              0,
              0.52,
            );
        }
    }
    this.contacts.count = count;
    this.contacts.instanceMatrix.needsUpdate = true;
  }
  private syncRubble(cells: readonly Cell[]) {
    const keys: number[] = [];
    for (const c of cells) {
      if (c.kind !== '.' && c.kind !== 'b') continue;
      const lost = this.map.initialBrickMask(c.x, c.z) & ~c.brickMask;
      for (const q of QUARTERS) {
        if (lost & (1 << q)) keys.push((c.z * this.map.width + c.x) * 4 + q);
      }
    }
    if (sameList(keys, this.rubbleKeys)) return;
    this.rubbleKeys = keys;
    keys.forEach((key, i) => {
      const cell = Math.floor(key / 4);
      const q = QUARTERS[key % 4];
      const x = cell % this.map.width;
      const z = Math.floor(cell / this.map.width);
      const angle = ((x + z + q) % 4) * (Math.PI / 2);
      setAt(this.rubble, i, x + quarterX(q) + 0.25, 0.003, z + quarterZ(q) + 0.25, angle);
    });
    this.rubble.count = keys.length;
    this.rubble.visible = keys.length > 0;
    this.rubble.instanceMatrix.needsUpdate = true;
  }
  private rebuildDepot(cells: readonly Cell[]) {
    const old = this.depot.geometry;
    this.depot.geometry = depotGeometry(cells, this.depotHp);
    this.depot.visible = this.depotHp > 0 && cells.some((c) => c.kind === 'A');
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
          ? this.theme.waterBed
          : paths.columns.includes(x) || paths.rows.includes(z)
            ? this.theme.path
            : (x + z) % 2 === 0
              ? this.theme.groundLight
              : this.theme.ground,
      ),
    );
  }
}
