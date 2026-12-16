import * as T from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import tokens from '../art/design-tokens.json';
import { MAX_SHAKE } from '../src/render/camera-impulse';
import { FIELD_OVERHANG, FIELD_TOP, TRAY_BOTTOM, TRAY_RIM_Z } from '../src/render/framing';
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
});
