import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { FIXTURE_SEED } from '../src/core/fixture';
import { PICKUP_KINDS } from '../src/core/pickups';
import { World } from '../src/core/world';
import { CampaignMarkers, pickupGeometry } from '../src/render/campaign';
import { loadMap } from '../src/maps/loader';
import { MEADOW } from '../src/maps/meadow';
import { createDesk, deskGeometry } from '../src/render/desk';
import { ProjectileLayer } from '../src/render/projectiles';
import { Stage } from '../src/render/stage';
import { TankLayer } from '../src/render/tanks';
import { Terrain } from '../src/render/terrain';
import { TRAY_RIM_X, TRAY_RIM_Z, SHELF_DEPTH } from '../src/render/framing';
import { flockTexture, plankTexture, studioTexture } from '../src/render/studio';
import { TreadLayer } from '../src/render/treads';
import { View } from '../src/render/view';

const battle = () => new World(FIXTURE_SEED, 0, { rules: 'campaign' });
const treads = (scene: T.Scene) => scene.getObjectByName('treads') as T.InstancedMesh;

describe('studio light and surface grain', () => {
  it('generates finite, deterministic textures', () => {
    for (const make of [studioTexture, flockTexture, plankTexture]) {
      const a = make(),
        b = make();
      const data = (t: T.DataTexture) => Array.from(t.image.data as unknown as Uint8Array);
      expect(data(a)).toEqual(data(b));
      expect(new Set(data(a)).size).toBeGreaterThan(20);
    }
    // 0x7c00 and above is infinity or NaN in half floats.
    const half = studioTexture().image.data as unknown as Uint16Array;
    expect(half.every((v) => v < 0x7c00)).toBe(true);
  });

  it('drops the reflections on Low and restores the full sky fill', () => {
    const scene = new T.Scene();
    const renderer = { shadowMap: {}, setPixelRatio() {}, setSize() {} };
    Object.assign(globalThis, { window: { devicePixelRatio: 1 } });
    try {
      const view = new View(scene, renderer as unknown as T.WebGLRenderer, 13, 13);
      const sky = scene.children.find((o) => o instanceof T.HemisphereLight) as T.HemisphereLight;
      view.setQuality('high');
      const studio = scene.environment;
      const fill = sky.intensity;
      expect(studio).not.toBeNull();
      view.setQuality('low');
      expect(scene.environment).toBeNull();
      expect(sky.intensity).toBeGreaterThan(fill);
      view.setQuality('balanced');
      expect(scene.environment).toBe(studio);
    } finally {
      Reflect.deleteProperty(globalThis, 'window');
    }
  });
});

it('keeps every desk prop clear of the tray and skyline', () => {
  const position = deskGeometry(13, 13).getAttribute('position');
  expect(position.count / 3).toBeLessThan(3000);
  // Test whole triangles: a long prop could otherwise straddle the board between vertices.
  for (let i = 0; i < position.count; i += 3) {
    const xs = [0, 1, 2].map((k) => position.getX(i + k));
    const zs = [0, 1, 2].map((k) => position.getZ(i + k));
    const outside =
      Math.max(...xs) < -TRAY_RIM_X ||
      Math.min(...xs) > 13 + TRAY_RIM_X ||
      Math.max(...zs) < -TRAY_RIM_Z - SHELF_DEPTH ||
      Math.min(...zs) > 13 + TRAY_RIM_Z;
    if (!outside) throw new Error('Desk prop overlaps the board at ' + xs + ' / ' + zs);
  }
});

describe('track prints', () => {
  it('follow moving tanks only, fade to clear and never touch the simulation', () => {
    const scene = new T.Scene(),
      layer = new TreadLayer(scene),
      world = battle(),
      control = battle();
    layer.render(world);
    expect(treads(scene).visible).toBe(false);
    Object.assign(world.player, { x: 1.5, z: 7.5 });
    Object.assign(control.player, { x: 1.5, z: 7.5 });
    for (let i = 0; i < 40; i++) {
      world.step({ direction: 1, fire: false });
      control.step({ direction: 1, fire: false });
      layer.render(world);
    }
    const count = treads(scene).count;
    expect(count).toBeGreaterThan(5);
    expect(world.player).toEqual(control.player);
    const color = new T.Color();
    treads(scene).getColorAt(1, color);
    expect(color.r).toBeLessThan(0.8);
    world.tick += 10 * 60;
    layer.render(world);
    expect(treads(scene).count).toBe(count);
    treads(scene).getColorAt(1, color);
    expect(color.toArray()).toEqual([1, 1, 1]);
    layer.render(battle());
    expect(treads(scene).visible).toBe(false);
  });

  it('recycles a bounded buffer', () => {
    const scene = new T.Scene(),
      layer = new TreadLayer(scene),
      world = battle();
    for (let i = 0; i < 1000; i++) {
      world.player.x = 1 + (i % 2) * 0.5;
      layer.render(world);
    }
    expect(treads(scene).count).toBe(treads(scene).instanceMatrix.count);
  });
});

describe('pickup tokens', () => {
  it('have a distinct relief per upgrade', () => {
    const shapes = PICKUP_KINDS.map((kind) => {
      const g = pickupGeometry(kind);
      g.computeBoundingBox();
      expect(g.boundingBox!.max.y).toBeLessThan(0.25);
      return Array.from(g.getAttribute('position').array).join();
    });
    expect(new Set(shapes).size).toBe(PICKUP_KINDS.length);
  });

  it('hold still under reduced motion', () => {
    const scene = new T.Scene(),
      markers = new CampaignMarkers(scene),
      world = battle();
    world.campaign!.pickups.active = { x: 3.5, z: 7.5, kind: 'rapid', expires: 9999 };
    const mesh = scene.children[1] as T.InstancedMesh;
    const pose = (tick: number, reduced: boolean) => {
      world.tick = tick;
      markers.render(world, reduced);
      return Array.from(mesh.instanceMatrix.array);
    };
    expect(pose(10, true)).toEqual(pose(50, true));
    expect(pose(10, false)).not.toEqual(pose(50, false));
  });
});

it('draws backdrops after the models and never over ground markers', () => {
  const scene = new T.Scene();
  new Stage(scene, 6.5, 6.5, 13, 13);
  new Terrain(scene, loadMap(MEADOW));
  createDesk(scene, 13, 13);
  new TreadLayer(scene);
  new TankLayer(scene);
  new ProjectileLayer(scene);
  new CampaignMarkers(scene);
  const meshes = scene.children.filter((o): o is T.Mesh => o instanceof T.Mesh);
  expect(meshes.filter((m) => m.renderOrder > 0)).toHaveLength(3);
  for (const mesh of meshes) {
    const material = mesh.material as T.Material;
    // An opaque marker that skips depth would be painted over by the ground.
    if (!material.depthWrite) expect(material.transparent).toBe(true);
    if (mesh.renderOrder > 0) expect(material.transparent).toBe(false);
  }
});
