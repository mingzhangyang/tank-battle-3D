import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import tokens from '../../art/design-tokens.json';
import { DIRS, MAX_BULLETS } from '../core/rules';
import type { BattleEvent } from '../core/types';
import type { World } from '../core/world';
import { MEADOW } from '../maps/meadow';
const rows = MEADOW.rows,
  SIZE = MEADOW.width;

export type Tier = keyof typeof tokens.quality;
export const TIERS = tokens.quality;
const p = tokens.palette;
const C = (hex: string) => new T.Color(hex);
const O = new T.Object3D();
const colorMat = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.78,
  metalness: 0.04,
});
const tankColors = [p.friendly, p.scout, p.gunner, p.heavy];
const tankWidths = [0.86, 0.7, 0.82, 0.92],
  tankDepths = [0.91, 0.77, 0.87, 0.94],
  tankHeights = [0.25, 0.2, 0.24, 0.3];
const poolSize = TIERS.high.particles;
type Part = {
  g: T.BufferGeometry;
  x: number;
  y: number;
  z: number;
  c: string;
  rx?: number;
  ry?: number;
  rz?: number;
};
function box(w: number, h: number, d: number, r = 0.035) {
  return new RoundedBoxGeometry(w, h, d, 1, r);
}
function part(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  c: string,
  r = 0.035,
): Part {
  return { g: box(w, h, d, r), x, y, z, c };
}
function cylinder(
  r1: number,
  r2: number,
  h: number,
  x: number,
  y: number,
  z: number,
  c: string,
  segments = 12,
  rx = 0,
  rz = 0,
): Part {
  return { g: new T.CylinderGeometry(r1, r2, h, segments, 1), x, y, z, c, rx, rz };
}
function bake(parts: Part[]): T.BufferGeometry {
  const gs = parts.map((a) => {
    const g = a.g.index ? a.g.toNonIndexed() : a.g.clone();
    a.g.dispose();
    g.rotateX(a.rx ?? 0);
    g.rotateY(a.ry ?? 0);
    g.rotateZ(a.rz ?? 0);
    g.translate(a.x, a.y, a.z);
    const n = g.attributes.position.count;
    const colors = new Float32Array(n * 3);
    const c = C(a.c);
    for (let i = 0; i < n; i++) {
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    return g;
  });
  const out = mergeGeometries(gs, false);
  gs.forEach((g) => g.dispose());
  if (!out) throw new Error('Could not merge procedural art');
  out.computeBoundingSphere();
  return out;
}
function createHull(kind: number) {
  const w = tankWidths[kind],
    d = tankDepths[kind],
    h = tankHeights[kind],
    c = tankColors[kind];
  const parts: Part[] = [];
  for (const side of [-1, 1]) {
    const x = side * (w / 2 - 0.1);
    parts.push(
      part(0.2, 0.21, d, x, 0.125, 0, p.track, 0.075),
      part(0.12, 0.14, d * 0.71, x + side * 0.058, 0.125, 0, p.steelDark, 0.035),
    );
    for (const z of [-d * 0.25, 0, d * 0.25])
      parts.push(
        cylinder(0.066, 0.066, 0.028, x + side * 0.13, 0.125, z, p.steel, 8, 0, Math.PI / 2),
      );
    for (const z of [-0.3, -0.15, 0, 0.15, 0.3])
      parts.push(part(0.17, 0.025, 0.042, x, 0.236, z, p.steelDark, 0.008));
  }
  parts.push(
    part(w * 0.79, h, d * 0.84, 0, 0.2 + h / 2, 0, c, 0.065),
    part(w * 0.65, 0.048, d * 0.66, 0, 0.225 + h, 0, c, 0.023),
  );
  parts.push(
    part(w * 0.45, 0.036, 0.066, 0, 0.251 + h, d * 0.22, kind === 0 ? p.gold : p.enemy, 0.012),
  );
  if (kind === 3)
    for (const side of [-1, 1])
      parts.push(part(0.16, 0.1, 0.34, side * 0.31, 0.35, 0.03, p.brickDark, 0.035));
  return bake(parts);
}
function createTurret(kind: number) {
  const c = tankColors[kind],
    w = tankWidths[kind];
  const y = 0.24 + tankHeights[kind],
    r = kind === 3 ? 0.29 : kind === 1 ? 0.2 : 0.25,
    len = kind === 2 ? 0.36 : kind === 1 ? 0.23 : 0.27;
  const parts: Part[] = [
    cylinder(r * 0.9, r, 0.065, 0, y + 0.012, 0, p.track, 14),
    part(w * 0.59, 0.16, 0.43, 0, y + 0.1, -0.015, c, 0.075),
    cylinder(0.061, 0.068, len, 0, y + 0.105, -0.2 - len / 2, c, 10, Math.PI / 2),
    cylinder(0.083, 0.083, 0.085, 0, y + 0.105, -0.2 - len, p.track, 12, Math.PI / 2),
    cylinder(0.055, 0.055, 0.005, 0, y + 0.105, -0.245 - len, p.ink, 12, Math.PI / 2),
  ];
  parts.push(
    cylinder(
      0.095,
      0.095,
      0.018,
      0,
      y + 0.19,
      0.025,
      p.cream,
      kind === 1 ? 3 : kind === 3 ? 6 : 16,
    ),
  );
  if (kind === 2) {
    parts.push(
      part(0.065, 0.018, 0.027, -0.02, y + 0.204, 0.02, p.brickDark, 0.006),
      part(0.027, 0.018, 0.065, 0.023, y + 0.204, 0.001, p.brickDark, 0.006),
    );
  } else
    parts.push(
      cylinder(
        0.045,
        0.045,
        0.02,
        0,
        y + 0.204,
        0.025,
        kind === 0 ? p.friendlyDark : p.brickDark,
        kind === 1 ? 3 : kind === 3 ? 6 : 12,
      ),
    );
  return bake(parts);
}
function setAt(mesh: T.InstancedMesh, i: number, x: number, y: number, z: number, ry = 0, s = 1) {
  O.position.set(x, y, z);
  O.rotation.set(0, ry, 0);
  O.scale.setScalar(s);
  O.updateMatrix();
  mesh.setMatrixAt(i, O.matrix);
}
function instance(
  scene: T.Scene,
  g: T.BufferGeometry,
  m: T.Material,
  count: number,
  shadow = false,
) {
  const mesh = new T.InstancedMesh(g, m, count);
  mesh.count = count;
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
}
function staticKit(scene: T.Scene) {
  const slab = new T.Mesh(
    box(13.2, 0.42, 13.2, 0.12),
    new T.MeshStandardMaterial({ color: p.dirt, roughness: 0.95 }),
  );
  slab.position.set(6.5, -0.27, 6.5);
  slab.receiveShadow = true;
  scene.add(slab);
  const ground = instance(
    scene,
    new T.BoxGeometry(0.987, 0.075, 0.987),
    new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96 }),
    169,
  );
  const walls: Part[] = [];
  const brickCoords: { x: number; z: number }[] = [],
    steelCoords: { x: number; z: number }[] = [],
    waterCoords: { x: number; z: number }[] = [];
  for (let z = 0; z < SIZE; z++)
    for (let x = 0; x < SIZE; x++) {
      const kind = rows[z][x];
      const i = z * SIZE + x;
      setAt(ground, i, x + 0.5, -0.0375, z + 0.5);
      ground.setColorAt(
        i,
        C(
          kind === 'w'
            ? p.waterDark
            : x === 6 || z === 7
              ? p.dirt
              : (x + z) % 3 === 0
                ? p.meadowLight
                : p.meadow,
        ),
      );
      if (kind === 'b') brickCoords.push({ x, z });
      if (kind === 's') steelCoords.push({ x, z });
      if (kind === 'w') waterCoords.push({ x, z });
      if (kind === 'A') {
        walls.push(
          part(0.9, 0.27, 0.9, x + 0.5, 0.135, z + 0.5, p.cream, 0.06),
          part(0.74, 0.18, 0.74, x + 0.5, 0.36, z + 0.5, p.steelDark, 0.07),
          cylinder(0.2, 0.2, 0.05, x + 0.5, 0.475, z + 0.5, p.gold, 16),
          cylinder(0.09, 0.09, 0.016, x + 0.5, 0.508, z + 0.5, p.cream, 5),
        );
      }
    }
  ground.instanceMatrix.needsUpdate = true;
  if (ground.instanceColor) ground.instanceColor.needsUpdate = true;
  const brick = instance(
    scene,
    bake([
      part(0.44, 0.35, 0.44, -0.24, 0.175, -0.24, p.brick, 0.032),
      part(0.44, 0.35, 0.44, 0.24, 0.175, -0.24, p.brickLight, 0.032),
      part(0.44, 0.35, 0.44, -0.24, 0.175, 0.24, p.brickLight, 0.032),
      part(0.44, 0.35, 0.44, 0.24, 0.175, 0.24, p.brick, 0.032),
    ]),
    colorMat,
    brickCoords.length,
    true,
  );
  brickCoords.forEach((v, i) => setAt(brick, i, v.x + 0.5, 0, v.z + 0.5));
  const steel = instance(
    scene,
    bake([
      part(0.87, 0.37, 0.87, 0, 0.185, 0, p.steel, 0.06),
      part(0.77, 0.04, 0.77, 0, 0.38, 0, p.steelLight, 0.025),
      cylinder(0.045, 0.045, 0.025, -0.28, 0.411, -0.28, p.steelDark, 8),
      cylinder(0.045, 0.045, 0.025, 0.28, 0.411, 0.28, p.steelDark, 8),
    ]),
    colorMat,
    steelCoords.length,
    true,
  );
  steelCoords.forEach((v, i) => setAt(steel, i, v.x + 0.5, 0, v.z + 0.5));
  const water = instance(
    scene,
    bake([
      part(0.95, 0.021, 0.95, 0, 0.014, 0, p.water, 0.01),
      part(0.47, 0.013, 0.026, -0.09, 0.034, -0.22, p.waterLight, 0.005),
      part(0.38, 0.013, 0.026, 0.13, 0.034, 0.19, p.waterLight, 0.005),
    ]),
    colorMat,
    waterCoords.length,
  );
  waterCoords.forEach((v, i) => setAt(water, i, v.x + 0.5, 0, v.z + 0.5));
  const depot = new T.Mesh(bake(walls), colorMat);
  depot.castShadow = depot.receiveShadow = true;
  scene.add(depot);
}
type Particle = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  color: T.Color;
};
type Pose = { x: number; z: number; angle: number };
export class Battlefield {
  readonly renderer: T.WebGLRenderer;
  readonly scene = new T.Scene();
  readonly camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 80);
  private sun = new T.DirectionalLight(0xffe7bf, 2.15);
  private tankMeshes: { hull: T.InstancedMesh; turret: T.InstancedMesh }[] = [];
  private shadows: T.InstancedMesh;
  private bullets: T.InstancedMesh;
  private trails: T.InstancedMesh;
  private chips: T.InstancedMesh;
  private particles: Particle[] = [];
  private poses = new Map<number, Pose>();
  private previous = new Map<number, { x: number; z: number }>();
  private previousBullets = new Map<number, { x: number; z: number }>();
  private recoil = new Map<number, number>();
  private randomState = 149;
  private tier: Tier = 'balanced';
  private width = 1;
  private height = 1;
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.scene.background = C('#e7ddc5');
    this.scene.add(new T.HemisphereLight(0xfff6e3, 0x849b94, 2.05));
    this.sun.position.set(-4, 15, -2);
    this.sun.target.position.set(6.5, 0, 6.5);
    this.sun.castShadow = true;
    Object.assign(this.sun.shadow.camera, {
      left: -12,
      right: 12,
      top: 12,
      bottom: -12,
      near: 0.5,
      far: 40,
    });
    this.sun.shadow.bias = -0.0002;
    this.sun.shadow.normalBias = 0.035;
    this.sun.shadow.radius = 2;
    this.scene.add(this.sun, this.sun.target);
    // Screen-aligned board axes; the steep elevation preserves the toy diorama feel.
    this.camera.position.set(6.5, 19.5, 19.16);
    this.camera.lookAt(6.5, 0, 6.5);
    staticKit(this.scene);
    for (let i = 0; i < 4; i++) {
      this.tankMeshes.push({
        hull: instance(this.scene, createHull(i), colorMat, 51, true),
        turret: instance(this.scene, createTurret(i), colorMat, 51, true),
      });
    }
    const shadowGeom = new T.CircleGeometry(0.48, 20);
    shadowGeom.rotateX(-Math.PI / 2);
    this.shadows = instance(
      this.scene,
      shadowGeom,
      new T.MeshBasicMaterial({
        color: p.shadow,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      }),
      51,
    );
    this.shadows.receiveShadow = false;
    this.bullets = instance(
      this.scene,
      new T.SphereGeometry(0.064, 8, 6),
      new T.MeshBasicMaterial({ color: p.cream }),
      MAX_BULLETS,
    );
    this.trails = instance(
      this.scene,
      new T.SphereGeometry(1, 6, 4),
      new T.MeshBasicMaterial({ color: p.gold }),
      MAX_BULLETS,
    );
    this.chips = instance(
      this.scene,
      new T.BoxGeometry(0.09, 0.09, 0.09),
      new T.MeshBasicMaterial({ color: 0xffffff }),
      poolSize,
    );
    this.setQuality('balanced');
    this.reset();
  }
  reset() {
    this.particles.length = 0;
    this.poses.clear();
    this.previous.clear();
    this.previousBullets.clear();
    this.recoil.clear();
    this.randomState = 149;
    this.chips.count = 0;
  }
  setQuality(tier: Tier) {
    this.tier = tier;
    this.renderer.shadowMap.enabled = tier !== 'low';
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    const size = tier === 'high' ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.needsUpdate = true;
    }
    this.sun.castShadow = tier !== 'low';
    this.resize(this.width, this.height);
  }
  resize(width: number, height: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    const aspect = this.width / this.height;
    const halfH = Math.max(6.7, 7.1 / aspect);
    this.camera.left = -halfH * aspect;
    this.camera.right = halfH * aspect;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, TIERS[this.tier].pixelRatioCap),
    );
    this.renderer.setSize(this.width, this.height, false);
  }
  beforeTick(world: World) {
    this.previous.clear();
    for (const t of world.tanks) this.previous.set(t.id, { x: t.x, z: t.z });
    this.previousBullets.clear();
    for (const b of world.bullets) this.previousBullets.set(b.id, { x: b.x, z: b.z });
  }
  private rand() {
    let n = this.randomState;
    n ^= n << 13;
    n ^= n >>> 17;
    n ^= n << 5;
    this.randomState = n >>> 0;
    return this.randomState / 4294967296;
  }
  onEvents(events: BattleEvent[]) {
    for (const e of events) {
      if (e.type === 'fire') this.recoil.set(e.tankId, 0.11);
      if (this.reduced.matches) continue;
      const n = e.type === 'fire' ? 3 : e.kind === 'b' ? 7 : 3;
      for (let j = 0; j < n && this.particles.length < TIERS[this.tier].particles; j++) {
        const a = this.rand() * Math.PI * 2;
        const speed = 0.35 + this.rand() * 1.8;
        const life = e.type === 'fire' ? 0.1 : 0.22 + this.rand() * 0.25;
        this.particles.push({
          x: e.x,
          z: e.z,
          y: 0.39,
          vx: Math.cos(a) * speed,
          vy: 0.4 + this.rand() * 1.7,
          vz: Math.sin(a) * speed,
          life,
          max: life,
          color: C(
            e.type === 'fire'
              ? p.gold
              : e.kind === 'b'
                ? j % 2
                  ? p.brick
                  : p.brickLight
                : p.steelLight,
          ),
        });
      }
    }
  }
  render(world: World, alpha: number, dt: number) {
    const slots = [0, 0, 0, 0];
    const angleFactor = this.reduced.matches ? 1 : 1 - Math.exp(-dt * 24);
    for (let i = 0; i < world.tanks.length; i++) {
      const tank = world.tanks[i],
        prev = this.previous.get(tank.id) ?? tank,
        x = T.MathUtils.lerp(prev.x, tank.x, alpha),
        z = T.MathUtils.lerp(prev.z, tank.z, alpha),
        target = (-tank.dir * Math.PI) / 2;
      const pose = this.poses.get(tank.id) ?? { x, z, angle: target };
      const delta = Math.atan2(Math.sin(target - pose.angle), Math.cos(target - pose.angle));
      pose.angle += delta * angleFactor;
      pose.x = x;
      pose.z = z;
      this.poses.set(tank.id, pose);
      const k = tank.kind,
        slot = slots[k]++,
        m = this.tankMeshes[k],
        r = this.recoil.get(tank.id) ?? 0;
      const [dx, dz] = DIRS[tank.dir];
      setAt(m.hull, slot, x, 0, z, pose.angle);
      setAt(
        m.turret,
        slot,
        x - dx * Math.max(0, r) * 0.38,
        0,
        z - dz * Math.max(0, r) * 0.38,
        target,
      );
      this.recoil.set(tank.id, Math.max(0, r - dt));
      setAt(this.shadows, i, x, 0.008, z, 0, k === 3 ? 1.1 : 0.96);
    }
    this.tankMeshes.forEach((m, i) => {
      m.hull.count = m.turret.count = slots[i];
      m.hull.instanceMatrix.needsUpdate = m.turret.instanceMatrix.needsUpdate = true;
    });
    this.shadows.count = world.tanks.length;
    this.shadows.instanceMatrix.needsUpdate = true;
    this.bullets.count = this.trails.count = world.bullets.length;
    world.bullets.forEach((b, i) => {
      const prev = this.previousBullets.get(b.id) ?? b,
        x = T.MathUtils.lerp(prev.x, b.x, alpha),
        z = T.MathUtils.lerp(prev.z, b.z, alpha),
        [dx, dz] = DIRS[b.dir];
      setAt(this.bullets, i, x, 0.39, z);
      O.position.set(x - dx * 0.14, 0.39, z - dz * 0.14);
      O.rotation.set(0, (-b.dir * Math.PI) / 2, 0);
      O.scale.set(0.035, 0.035, 0.14);
      O.updateMatrix();
      this.trails.setMatrixAt(i, O.matrix);
    });
    this.bullets.instanceMatrix.needsUpdate = this.trails.instanceMatrix.needsUpdate = true;
    if (this.reduced.matches) this.particles.length = 0;
    let j = 0;
    for (const a of this.particles) {
      a.life -= dt;
      if (a.life <= 0) continue;
      a.x += a.vx * dt;
      a.z += a.vz * dt;
      a.y = Math.max(0.06, a.y + a.vy * dt);
      a.vy -= 5 * dt;
      if (j >= TIERS[this.tier].particles) break;
      setAt(this.chips, j, a.x, a.y, a.z, a.life * 7, Math.min(1, (a.life / a.max) * 2));
      this.chips.setColorAt(j, a.color);
      this.particles[j++] = a;
    }
    this.particles.length = j;
    this.chips.count = j;
    this.chips.instanceMatrix.needsUpdate = true;
    if (this.chips.instanceColor) this.chips.instanceColor.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
  }
  get particleCount() {
    return this.chips.count;
  }
  metrics() {
    const info = this.renderer.info;
    let bytes = 0;
    const seen = new Set<T.BufferGeometry>();
    this.scene.traverse((o) => {
      if (o instanceof T.Mesh) {
        const g = o.geometry as T.BufferGeometry;
        if (!seen.has(g)) {
          seen.add(g);
          for (const a of Object.values(g.attributes)) {
            if ('array' in a) bytes += a.array.byteLength;
          }
          if (g.index) bytes += g.index.array.byteLength;
        }
        if (o instanceof T.InstancedMesh)
          bytes += o.instanceMatrix.array.byteLength + (o.instanceColor?.array.byteLength ?? 0);
      }
    });
    if (this.renderer.shadowMap.enabled)
      bytes += this.sun.shadow.mapSize.x * this.sun.shadow.mapSize.y * 4;
    return {
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      geometryCount: info.memory.geometries,
      textureCount: info.memory.textures,
      estimatedGeometryShadowBytes: bytes,
      particles: this.chips.count,
      renderWidth: this.renderer.domElement.width,
      renderHeight: this.renderer.domElement.height,
      pixelRatio: this.renderer.getPixelRatio(),
    };
  }
  dispose() {
    const gs = new Set<T.BufferGeometry>(),
      ms = new Set<T.Material>();
    this.scene.traverse((o) => {
      if (o instanceof T.Mesh) {
        gs.add(o.geometry);
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) ms.add(m);
        if (o instanceof T.InstancedMesh) o.dispose();
      }
    });
    gs.forEach((g) => g.dispose());
    ms.forEach((m) => m.dispose());
    this.sun.shadow.dispose();
    this.renderer.dispose();
  }
}
