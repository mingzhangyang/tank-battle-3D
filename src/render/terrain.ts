// Board terrain built from a TileGrid. Tiles of one kind share an instanced mesh; every
// layer can be re-laid from the grid so single-tile edits (T2 destruction) stay cheap.
import * as T from 'three';
import { BASE_MAX_HP } from '../core/world';
import type { Cell, GroundPaths, TileGrid } from '../maps/grid';
import { QUARTERS, quarterX, quarterZ, type HitKind, type TileKind } from '../maps/schema';
import {
  BACKDROP,
  C,
  contactPatch,
  contactMaterial,
  bake,
  block,
  colorMat,
  cylinder,
  instance,
  mix,
  p,
  part,
  setAt,
  type Part,
} from './kit';
import { sceneryGeometry } from './scenery';
import { trayGeometry } from './tray';
import { brickFinish } from './terrain-finish';
import { flockTexture, worldGrain } from './studio';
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
    private material: T.Material = colorMat,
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
/** A swallow-tailed flag with a baked wave, extruded so it reads from both sides. */
function pennant(x: number, y: number, z: number): Part {
  const shape = new T.Shape();
  const top = [0, 0.09, 0.18, 0.27, 0.34];
  const wave = (u: number) => Math.sin(u * 17) * 0.014;
  shape.moveTo(0, -0.08);
  for (const u of top.slice(1)) shape.lineTo(u, -0.08 + wave(u));
  shape.lineTo(0.26, 0.004);
  for (const u of [...top].reverse()) shape.lineTo(u, 0.08 + wave(u));
  const g = new T.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: false });
  return { g, x, y, z, c: p.gold, ao: 0.2 };
}
function depotParts(cells: readonly Cell[], hp: number): Part[] {
  // Cream bunker plinth, friendly-blue roof, gold star medallion and a small pennant: the one
  // object on the board that belongs to the player and must read as "defend me" at a glance.
  return cells
    .filter((c) => c.kind === 'A')
    .flatMap(({ x, z }) => {
      const cx = x + 0.5,
        cz = z + 0.5;
      const roof = hp === 1 ? p.friendlyDark : p.friendly;
      const stone = mix(p.cream, p.steelLight, 0.35);
      const parts: Part[] = [
        block(0.98, 0.07, 0.98, cx, 0.035, cz, p.steel, 0.02),
        block(0.9, 0.06, 0.9, cx, 0.095, cz, p.steelLight, 0.02),
        { ...block(0.72, 0.36, 0.72, cx, 0.3, cz, p.cream, 0.02), ao: 0.3 },
        // Stepped roof: overhanging eave, drum and medallion.
        part(0.88, 0.085, 0.88, cx, 0.5, cz, p.friendlyDark, 0.035),
        part(0.72, 0.09, 0.72, cx, 0.575, cz, roof, 0.035),
        cylinder(0.255, 0.285, 0.06, cx, 0.645, cz, p.friendlyDark, 16),
        cylinder(0.215, 0.215, 0.025, cx, 0.683, cz, p.gold, 20),
        star(0.17, cx, 0.695, cz, p.cream),
        // South door with a lintel lamp and two steps.
        block(0.24, 0.27, 0.05, cx, 0.255, cz + 0.365, p.friendlyDark, 0.02),
        block(0.17, 0.22, 0.03, cx, 0.235, cz + 0.39, p.woodDark, 0.01),
        block(0.3, 0.05, 0.14, cx, 0.15, cz + 0.42, stone, 0.012),
        block(0.07, 0.05, 0.05, cx, 0.415, cz + 0.385, p.gold, 0.012),
        // Tall mast and a swallow-tailed pennant.
        cylinder(0.014, 0.022, 0.52, cx + 0.33, 0.79, cz - 0.33, p.track, 6),
        cylinder(0.032, 0.032, 0.04, cx + 0.33, 1.06, cz - 0.33, p.gold, 8),
        pennant(cx + 0.34, 0.93, cz - 0.33),
      ];
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1])
          // Four battered corner buttresses carry the eave.
          parts.push(cylinder(0.075, 0.115, 0.38, cx + sx * 0.35, 0.29, cz + sz * 0.35, stone, 8));
        // Lit firing slits on both flanks and beside the door.
        parts.push(
          block(0.03, 0.07, 0.24, cx + sx * 0.36, 0.33, cz, p.ink, 0.005),
          block(0.09, 0.09, 0.03, cx + sx * 0.2, 0.33, cz + 0.36, p.gold, 0.008),
        );
      }
      // Broad, dark roof scars are visible at board scale; the star remains intact.
      if (hp < BASE_MAX_HP)
        parts.push(
          { ...block(0.24, 0.014, 0.07, cx + 0.23, 0.625, cz + 0.25, p.ink, 0.005), ry: 0.4 },
          { ...block(0.13, 0.08, 0.1, cx + 0.4, 0.16, cz + 0.42, p.friendlyDark, 0.02), ry: 0.7 },
          { ...block(0.09, 0.06, 0.08, cx + 0.28, 0.15, cz + 0.44, stone, 0.015), ry: 0.2 },
        );
      if (hp === 1)
        parts.push(
          { ...block(0.24, 0.014, 0.09, cx - 0.24, 0.625, cz - 0.24, p.ink, 0.005), ry: -0.5 },
          { ...block(0.07, 0.014, 0.26, cx - 0.27, 0.626, cz + 0.12, p.ink, 0.005), ry: 0.3 },
          { ...block(0.16, 0.09, 0.12, cx - 0.4, 0.165, cz + 0.42, p.friendlyDark, 0.02), ry: 0.5 },
        );
      return parts;
    });
}

/** Every normal points up, so subpixel cracks between tiles shade like the turf around them. */
function groundTile() {
  const g = new T.BoxGeometry(1, 0.075, 1);
  const normal = g.attributes.normal;
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, 0, 1, 0);
  return g;
}

/**
 * One breakable quarter: three bonded courses around a mortar core. Alternate courses run
 * across each other, so the quarter turns in brickFinish give four different wall faces.
 */
function brickGeometry() {
  const clay = mix(p.brickLight, '#C98A5E', 0.16),
    warm = mix(p.brick, '#C98A5E', 0.34),
    pale = mix(p.brickLight, p.cream, 0.2);
  const lower = mix(p.brickDark, '#A86F4A', 0.22);
  const course = (y: number, h: number, across: boolean, a: string, b: string, dip = 0) =>
    [-1, 1].map((side) => {
      const offset = side * 0.1115;
      const lift = side > 0 ? -dip : 0;
      const [w, d] = across ? [0.445, 0.212] : [0.212, 0.445];
      const c = side > 0 ? a : b;
      const [x, z] = across ? [0, offset] : [offset, 0];
      return { ...block(w, h + lift, d, x, y + lift / 2, z, c, 0.02), ao: 0.2 };
    });
  return bake([
    { g: new T.BoxGeometry(0.405, 0.37, 0.405), x: 0, y: 0.185, z: 0, c: p.brickDark, ao: 0.4 },
    ...course(0.065, 0.122, false, lower, p.brickDark),
    ...course(0.2, 0.122, true, warm, clay),
    ...course(0.338, 0.13, false, pale, clay, 0.022),
  ]);
}

/** Riveted steel strongpoint: corner posts, ribbed flanks and a braced lid. */
function steelGeometry() {
  const parts: Part[] = [
    { ...block(0.94, 0.12, 0.94, 0, 0.06, 0, p.steelDark, 0.03), ao: 0.3 },
    { ...block(0.82, 0.34, 0.82, 0, 0.25, 0, mix(p.steelDark, p.steel, 0.3), 0.02), ao: 0.4 },
    block(0.7, 0.035, 0.7, 0, 0.435, 0, p.steel, 0.012),
    cylinder(0.12, 0.13, 0.045, 0, 0.47, 0, p.steelLight, 8),
    cylinder(0.05, 0.05, 0.02, 0, 0.5, 0, p.steelDark, 6),
  ];
  for (const a of [-1, 1]) {
    // Diagonal bracing, then three ribs on each flank.
    parts.push({
      ...block(0.86, 0.03, 0.085, 0, 0.459, 0, p.steelLight, 0.01),
      ry: (a * Math.PI) / 4,
    });
    for (const u of [-0.2, 0, 0.2])
      parts.push(
        block(0.055, 0.25, 0.04, u, 0.25, a * 0.42, p.steel, 0.01),
        block(0.04, 0.25, 0.055, a * 0.42, 0.25, u, p.steel, 0.01),
      );
    for (const b of [-1, 1])
      parts.push(
        block(0.17, 0.4, 0.17, a * 0.365, 0.29, b * 0.365, p.steelLight, 0.03),
        cylinder(0.034, 0.04, 0.025, a * 0.365, 0.5, b * 0.365, p.steelHighlight, 8),
      );
  }
  return bake(parts);
}

/** Broken clay scattered inside a missing quarter, below track height. */
function rubbleGeometry() {
  return bake([
    ...(
      [
        [0.09, 0.05, 0.07, 0.13, -0.12, p.brick, 0.8],
        [0.06, 0.035, 0.08, -0.13, -0.09, p.brickLight, 0.2],
        [0.05, 0.03, 0.045, 0.02, 0.13, p.brickDark, -0.5],
      ] as const
    ).map(([w, h, d, x, z, c, ry]) => ({ ...block(w, h, d, x, h / 2, z, c, 0.012), ry })),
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
  private readonly scenery: T.Mesh;
  private readonly tray: T.Mesh<T.BufferGeometry, T.MeshLambertMaterial>;
  private map: TileGrid;
  private version: number;
  /** Tile kinds currently drawn, row-major; diffed against the grid on sync. */
  private drawn: TileKind[];
  private drawnMasks: number[];
  constructor(scene: T.Scene, map: TileGrid) {
    this.map = map;
    this.version = map.version;
    this.theme = themeFor(map.id);
    this.tray = new T.Mesh(trayGeometry(map.width, map.height, this.theme), colorMat.clone());
    this.tray.material.color.set(this.theme.trayTint);
    this.tray.name = 'tray';
    this.tray.renderOrder = BACKDROP.tray;
    this.tray.position.set(map.width / 2, 0, map.height / 2);
    this.tray.receiveShadow = true;
    scene.add(this.tray);
    this.scenery = new T.Mesh(sceneryGeometry(map.width, map.height, this.theme), colorMat);
    this.scenery.name = 'scenery';
    this.scenery.position.copy(this.tray.position);
    this.scenery.castShadow = this.scenery.receiveShadow = true;
    scene.add(this.scenery);
    this.ground = instance(
      scene,
      // Abutting tiles keep the soft checker rhythm without a dark spreadsheet-like grid.
      groundTile(),
      worldGrain(new T.MeshLambertMaterial({ color: 0xffffff }), flockTexture(), 6.5, 0.42),
      map.width * map.height,
    );
    this.ground.renderOrder = BACKDROP.ground;
    const cells = map.cells();
    this.details = new T.Mesh(
      surfaceDetails(map),
      new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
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
    const brick = brickGeometry();
    const brickLayer = new TileLayer(scene, 'b', brick, true, cells);
    const steel = steelGeometry();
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
      this.tray.material.color.set(nextTheme.trayTint);
      this.scenery.geometry.dispose();
      this.scenery.geometry = sceneryGeometry(map.width, map.height, nextTheme);
      this.tray.geometry.dispose();
      this.tray.geometry = trayGeometry(map.width, map.height, nextTheme);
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
