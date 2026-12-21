import * as T from 'three';
import tokens from '../../art/design-tokens.json';
import { frameField } from './framing';
import { C } from './kit';
import { studioTexture } from './studio';
import { TIERS, shadowMapSize, shadowsEnabled, type Tier } from './quality';

const light = tokens.world.lighting;
const ELEVATION = (tokens.world.camera.elevationDeg * Math.PI) / 180;
const DISTANCE = tokens.world.camera.distance;

/** Camera, lights and tier-dependent renderer settings for a board centred at (cx, cz). */
export class View {
  readonly camera = new T.PerspectiveCamera(15, 1, 5, 120);
  readonly sun = new T.DirectionalLight(light.sun.color, light.sun.intensity);
  private tier: Tier = 'balanced';
  private ratio = 0;
  private width = 1;
  private height = 1;
  private readonly homeX: number;
  private readonly studio = studioTexture();
  private readonly sky = new T.HemisphereLight(light.sky.color, light.sky.ground);
  constructor(
    private readonly scene: T.Scene,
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
    scene.add(this.sky);
    scene.environmentIntensity = light.studio.intensity;
    // Grazing fill picks out the right-hand bevels without a second shadow pass.
    const rim = new T.DirectionalLight(light.rim.color, light.rim.intensity);
    rim.position.set(cx + 9, 3, cz - 5);
    rim.target = this.sun.target;
    scene.add(rim);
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
    if (!shadowsEnabled(tier) || this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.needsUpdate = true;
    }
    this.sun.castShadow = shadowsEnabled(tier);
    // Reflections come from the studio panorama. It also replaces part of the sky fill;
    // Low keeps the plain hemisphere and skips the extra texture reads.
    const reflective = tier !== 'low';
    this.scene.environment = reflective ? this.studio : null;
    this.sky.intensity = light.sky.intensity * (reflective ? light.studio.skyShare : 1);
    this.resize(this.width, this.height);
  }
  dispose() {
    this.scene.environment = null;
    this.studio.dispose();
    this.sun.shadow.dispose();
  }
  resize(width: number, height: number) {
    const ratio = Math.min(window.devicePixelRatio || 1, TIERS[this.tier].pixelRatioCap);
    if (this.width === width && this.height === height && this.ratio === ratio) return;
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    const aspect = this.width / this.height;
    const { halfH, centerY } = frameField(
      this.boardWidth,
      this.boardDepth,
      aspect,
      ELEVATION,
      DISTANCE,
    );
    this.camera.fov = T.MathUtils.radToDeg(2 * Math.atan(halfH / DISTANCE));
    // Shift the crop without tilting the lens or changing the input axes.
    this.camera.setViewOffset(
      this.width,
      this.height,
      0,
      (-centerY * this.height) / (2 * halfH),
      this.width,
      this.height,
    );
    if (this.ratio !== ratio) {
      this.renderer.setPixelRatio(ratio);
      this.ratio = ratio;
    }
    this.renderer.setSize(this.width, this.height, false);
  }
}
