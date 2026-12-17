import * as T from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import tokens from '../art/design-tokens.json';
import { MAX_SHAKE } from '../src/render/camera-impulse';
import {
  SHELF_TOP,
  SHELF_DEPTH,
  FIELD_OVERHANG,
  FIELD_TOP,
  TRAY_BOTTOM,
  TRAY_RIM_Z,
} from '../src/render/framing';
import { TABLE_SIZE } from '../src/render/stage';
import { View } from '../src/render/view';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('T5.1 screen-aligned field framing', () => {
  it.each([
    [1280, 900],
    [390, 844],
    [844, 390],
    [320, 640],
    [600, 340],
    [300, 120],
  ])('fits the full projected field at %i × %i, all tiers and shake extremes', (width, height) => {
    vi.stubGlobal('window', { devicePixelRatio: 2 });
    const renderer = {
      shadowMap: {},
      setPixelRatio: vi.fn(),
      setSize: vi.fn(),
    } as unknown as T.WebGLRenderer;
    const view = new View(new T.Scene(), renderer, 13, 13);
    view.resize(width, height);
    for (const tier of ['high', 'balanced', 'low'] as const) {
      view.setQuality(tier);
      for (const shake of [-MAX_SHAKE, 0, MAX_SHAKE]) {
        view.setShake(shake);
        const camera = view.camera;
        camera.updateMatrixWorld(true);
        for (const x of [-FIELD_OVERHANG, 13 + FIELD_OVERHANG])
          for (const y of [TRAY_BOTTOM, FIELD_TOP])
            for (const z of [-TRAY_RIM_Z, 13 + TRAY_RIM_Z]) {
              const p = new T.Vector3(x, y, z).project(camera);
              expect(Math.abs(p.x)).toBeLessThan(1);
              expect(Math.abs(p.y)).toBeLessThan(1);
              expect(Math.abs(p.z)).toBeLessThan(1);
            }
        expect(
          camera.projectionMatrix.elements[5] / camera.projectionMatrix.elements[0],
        ).toBeCloseTo(width / height);
        for (const x of [-FIELD_OVERHANG, 13 + FIELD_OVERHANG]) {
          const skyline = new T.Vector3(x, SHELF_TOP, -TRAY_RIM_Z - SHELF_DEPTH).project(camera);
          expect(Math.abs(skyline.y)).toBeLessThan(1);
          expect(Math.abs(skyline.x)).toBeLessThan(1);
        }
        const north = new T.Vector3(6.5, 0, 0).project(camera);
        const south = new T.Vector3(6.5, 0, 13).project(camera);
        const east = new T.Vector3(13, 0, 6.5).project(camera);
        const west = new T.Vector3(0, 0, 6.5).project(camera);
        const span = (z: number) =>
          new T.Vector3(13, 0, z).project(camera).x - new T.Vector3(0, 0, z).project(camera).x;
        expect(span(13) / span(0)).toBeGreaterThan(1.1);
        expect(span(13) / span(0)).toBeLessThan(1.2);
        expect(north.y).toBeGreaterThan(south.y);
        expect(east.x).toBeGreaterThan(west.x);
        expect(north.x).toBeCloseTo(south.x);
        expect(east.y).toBeCloseTo(west.y);
      }
    }
    expect(tokens.world.camera.azimuthDeg).toBe(0);
    expect(tokens.world.camera.elevationDeg).toBe(47);
  });

  it.each([
    [1280, 900],
    [2560, 1080],
    [390, 844],
    [360, 800],
    [300, 700],
    [320, 640],
    [844, 390],
    [300, 120],
  ])('keeps the table under every screen corner at %i × %i', (width, height) => {
    vi.stubGlobal('window', { devicePixelRatio: 2 });
    const renderer = {
      shadowMap: {},
      setPixelRatio: vi.fn(),
      setSize: vi.fn(),
    } as unknown as T.WebGLRenderer;
    const view = new View(new T.Scene(), renderer, 13, 13);
    view.resize(width, height);
    view.setShake(MAX_SHAKE);
    const camera = view.camera;
    camera.updateMatrixWorld(true);
    // The table quad sits at y = -0.63; past its edge only the flat backdrop would show.
    const table = new T.Plane(new T.Vector3(0, 1, 0), 0.63);
    for (const [x, y] of [
      [-1, 1],
      [1, 1],
      [-1, -1],
      [1, -1],
    ]) {
      const target = new T.Vector3(x, y, 0.5).unproject(camera);
      const ray = new T.Ray(camera.position, target.sub(camera.position).normalize());
      const hit = ray.intersectPlane(table, new T.Vector3());
      expect(hit).not.toBeNull();
      expect(Math.abs(hit!.x - 6.5)).toBeLessThan(TABLE_SIZE / 2 - 2);
      expect(Math.abs(hit!.z - 6.5)).toBeLessThan(TABLE_SIZE / 2 - 2);
    }
  });
});

it('caps DPR, avoids duplicate canvas resets and releases the shadow target on Low', () => {
  vi.stubGlobal('window', { devicePixelRatio: 3 });
  const renderer = { shadowMap: {}, setPixelRatio: vi.fn(), setSize: vi.fn() };
  const view = new View(new T.Scene(), renderer as unknown as T.WebGLRenderer, 13, 13);
  view.resize(390, 844);
  view.resize(390, 844);
  expect(renderer.setSize).toHaveBeenCalledTimes(1);
  expect(renderer.setPixelRatio).toHaveBeenCalledWith(1.25);
  const target = new T.WebGLRenderTarget();
  const dispose = vi.spyOn(target, 'dispose');
  view.sun.shadow.map = target;
  view.setQuality('low');
  expect(dispose).toHaveBeenCalledOnce();
  expect(view.sun.shadow.map).toBeNull();
  expect(renderer.setPixelRatio).toHaveBeenLastCalledWith(1);
});
