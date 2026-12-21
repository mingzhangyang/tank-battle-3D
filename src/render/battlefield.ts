// Thin composition of the render layers. Reads World state; never mutates gameplay.
import * as T from 'three';
import { HZ } from '../core/rules';
import type { World } from '../core/world';
import type { TileGrid } from '../maps/grid';
import { CampaignMarkers } from './campaign';
import { CameraImpulse } from './camera-impulse';
import { createDesk } from './desk';
import { Effects } from './effects';
import { ProjectileLayer } from './projectiles';
import type { Tier } from './quality';
import { Stage } from './stage';
import { TankLayer } from './tanks';
import { Terrain } from './terrain';
import { TreadLayer } from './treads';
import { View } from './view';

export class Battlefield {
  readonly scene = new T.Scene();
  readonly renderer: T.WebGLRenderer;
  private view: View;
  private terrain: Terrain;
  private tanks: TankLayer;
  private treads: TreadLayer;
  private projectiles: ProjectileLayer;
  private effects: Effects;
  private shake = new CameraImpulse();
  private markers: CampaignMarkers;
  readonly stage: Stage;
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  constructor(canvas: HTMLCanvasElement, map: TileGrid) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    // Creation order is kept stable (materials and objects) so draw ordering is unchanged.
    this.view = new View(this.scene, this.renderer, map.width, map.height);
    this.stage = new Stage(
      this.scene,
      map.width / 2,
      map.height / 2,
      map.width,
      map.height,
      map.id,
    );
    this.terrain = new Terrain(this.scene, map);
    createDesk(this.scene, map.width, map.height);
    this.treads = new TreadLayer(this.scene);
    this.tanks = new TankLayer(this.scene);
    this.projectiles = new ProjectileLayer(this.scene);
    this.effects = new Effects(this.scene);
    this.markers = new CampaignMarkers(this.scene);
    this.setQuality('balanced');
    this.reset();
  }
  get camera() {
    return this.view.camera;
  }
  reset() {
    this.effects.reset();
    this.shake.reset();
    this.view.setShake(0);
    this.tanks.reset();
    this.treads.reset();
    this.projectiles.reset();
  }
  setQuality(tier: Tier) {
    this.view.setQuality(tier);
  }
  resize(width: number, height: number) {
    this.view.resize(width, height);
  }
  beforeTick(world: World) {
    this.tanks.beforeTick(world);
    this.projectiles.beforeTick(world);
    if (!this.reduced.matches) this.effects.beforeTick(world);
  }
  onEvents(world: World) {
    if (this.reduced.matches) return;
    this.tanks.onEvents(world.events);
    this.shake.kick(this.effects.onTick(world, this.view.currentTier));
  }
  render(world: World, alpha: number, dt: number) {
    const reduced = this.reduced.matches;
    this.stage.setTheme(world.map.id);
    this.terrain.sync(world.map, world.baseHp);
    this.terrain.animateWater(world.tick / HZ, !reduced && this.view.currentTier !== 'low');
    this.treads.render(world);
    this.tanks.render(world, alpha, dt, reduced);
    this.projectiles.render(world, alpha);
    this.effects.render(dt, this.view.currentTier, reduced);
    this.markers.render(world, reduced);
    this.view.setShake(this.shake.step(dt, reduced));
    this.renderer.render(this.scene, this.view.camera);
  }
  get particleCount() {
    return this.effects.count;
  }
  metrics() {
    const info = this.renderer.info,
      sun = this.view.sun;
    let bytes = 0;
    const materials = new Set<T.Material>();
    const seen = new Set<T.BufferGeometry>();
    this.scene.traverse((o) => {
      if (o instanceof T.Mesh) {
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m);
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
    if (this.renderer.shadowMap.enabled) bytes += sun.shadow.mapSize.x * sun.shadow.mapSize.y * 4;
    return {
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      materialCount: materials.size,
      programCount: info.programs?.length,
      geometryCount: info.memory.geometries,
      textureCount: info.memory.textures,
      estimatedGeometryShadowBytes: bytes,
      particles: this.effects.count,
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
    this.markers.dispose();
    gs.forEach((g) => g.dispose());
    ms.forEach((m) => {
      if (m instanceof T.MeshLambertMaterial) m.map?.dispose();
      (m.userData.grain as T.Texture | undefined)?.dispose();
      m.dispose();
    });
    this.view.dispose();
    this.renderer.dispose();
  }
}
