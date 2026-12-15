import * as T from 'three';
import tokens from '../../art/design-tokens.json';
import { frameField } from './framing';
import { C } from './kit';
import { TIERS, shadowMapSize, shadowsEnabled, type Tier } from './quality';

const light = tokens.world.lighting;
const ELEVATION = (tokens.world.camera.elevationDeg * Math.PI) / 180;
const DISTANCE = 24;

/** Camera, lights and tier-dependent renderer settings for a board centred at (cx, cz). */
export class View {
  readonly camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 80);
  readonly sun = new T.DirectionalLight(light.sun.color, light.sun.intensity);
  private tier: Tier = 'balanced';
  private width = 1;
  private height = 1;
  private readonly homeX: number;
  constructor(
    scene: T.Scene,
    private renderer: T.WebGLRenderer,
    private readonly boardWidth: number,
    private readonly boardDepth: number,
  ) {
    const cx = boardWidth / 2,
      cz = boardDepth / 2;
    // Neutral tone mapping keeps the token palette's hue and chroma on screen (ACES pushed the
    // terracotta towards yellow and greyed the meadow); a lower sky fill lets the key light
    // model forms and cast readable shadows.
    renderer.toneMapping = T.NeutralToneMapping;
    renderer.toneMappingExposure = light.exposure;
    scene.add(new T.HemisphereLight(light.sky.color, light.sky.ground, light.sky.intensity));
    const [ox, oy, oz] = light.sun.offset;
    this.sun.position.set(cx + ox, oy, cz + oz);
    this.sun.target.position.set(cx, 0, cz);
    this.sun.castShadow = true;
    const r = light.shadowRadiusTiles;
    Object.assign(this.sun.shadow.camera, {
      left: -r,
      right: r,
      top: r,
      bottom: -r,
      near: 0.5,
      far: 40,
    });
    this.sun.shadow.bias = -0.0003;
    this.sun.shadow.normalBias = 0.03;
    scene.add(this.sun, this.sun.target);
    scene.background = C(tokens.palette.tableEdge);
    // More visible toy silhouettes and tray depth without rotating the cardinal input axes.
    this.homeX = cx;
    this.camera.position.set(
      cx,
      DISTANCE * Math.sin(ELEVATION),
      cz + DISTANCE * Math.cos(ELEVATION),
    );
    this.camera.lookAt(cx, 0, cz);
  }
  setShake(offset: number) {
    this.camera.position.x = this.homeX + offset;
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
    const { halfW, halfH, centerY } = frameField(
      this.boardWidth,
      this.boardDepth,
      aspect,
      ELEVATION,
    );
    this.camera.left = -halfW;
    this.camera.right = halfW;
    this.camera.top = centerY + halfH;
    this.camera.bottom = centerY - halfH;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, TIERS[this.tier].pixelRatioCap),
    );
    this.renderer.setSize(this.width, this.height, false);
  }
}
