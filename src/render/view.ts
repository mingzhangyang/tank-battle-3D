import * as T from 'three';
import { C } from './kit';
import { TIERS, shadowMapSize, shadowsEnabled, type Tier } from './quality';

/** Camera, lights and tier-dependent renderer settings for a board centred at (cx, cz). */
export class View {
  readonly camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 80);
  readonly sun = new T.DirectionalLight(0xffe7bf, 2.15);
  private tier: Tier = 'balanced';
  private width = 1;
  private height = 1;
  constructor(
    scene: T.Scene,
    private renderer: T.WebGLRenderer,
    cx: number,
    cz: number,
  ) {
    scene.background = C('#e7ddc5');
    scene.add(new T.HemisphereLight(0xfff6e3, 0x849b94, 2.05));
    this.sun.position.set(-4, 15, -2);
    this.sun.target.position.set(cx, 0, cz);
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
    scene.add(this.sun, this.sun.target);
    // Screen-aligned board axes; the steep elevation preserves the toy diorama feel.
    this.camera.position.set(cx, 19.5, cz + 12.66);
    this.camera.lookAt(cx, 0, cz);
  }
  get currentTier() {
    return this.tier;
  }
  setQuality(tier: Tier) {
    this.tier = tier;
    this.renderer.shadowMap.enabled = shadowsEnabled(tier);
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    const size = shadowMapSize(tier);
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.needsUpdate = true;
    }
    this.sun.castShadow = shadowsEnabled(tier);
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
}
