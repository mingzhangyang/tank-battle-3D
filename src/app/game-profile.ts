// Opt-in, real-time gameplay diagnostics. Never used by the silent fixed fixture.
import type { World } from '../core/world';
import type { Battlefield } from '../render/battlefield';
import { TIERS, type Tier } from '../render/quality';

const quantile = (values: number[], q: number) =>
  values[Math.max(0, Math.ceil(values.length * q) - 1)] ?? 0;

export class GameplayProfile {
  private frames: number[] = [];
  private audibleFrames = 0;
  private totalFrames = 0;
  private milliseconds = 0;
  private peaks = { drawCalls: 0, triangles: 0, particles: 0 };
  private size = '';
  private invalid = '';
  constructor(private readonly tier: Tier) {
    document.getElementById('game-profile')!.hidden = false;
  }
  reset() {
    this.frames = [];
    this.audibleFrames = this.totalFrames = this.milliseconds = 0;
    this.peaks = { drawCalls: 0, triangles: 0, particles: 0 };
    this.size = this.invalid = '';
    document.getElementById('game-report')!.textContent = '';
  }
  invalidate(reason: string) {
    this.invalid = reason;
  }
  sample(ms: number, _world: World, scene: Battlefield, audible: boolean, actualTier: Tier) {
    if (actualTier !== this.tier) this.invalidate('quality differs from requested fixed tier');
    const canvas = scene.renderer.domElement;
    const size = [innerWidth, innerHeight, canvas.width, canvas.height, devicePixelRatio].join(':');
    if (this.size && this.size !== size) this.invalidate('viewport or render size changed');
    this.size = size;
    if (ms <= 0 || !Number.isFinite(ms) || this.frames.length >= 18000) return;
    this.frames.push(ms);
    this.totalFrames++;
    this.milliseconds += ms;
    if (audible) this.audibleFrames++;
    const info = scene.renderer.info.render;
    this.peaks.drawCalls = Math.max(this.peaks.drawCalls, info.calls);
    this.peaks.triangles = Math.max(this.peaks.triangles, info.triangles);
    this.peaks.particles = Math.max(this.peaks.particles, scene.particleCount);
  }
  finish(world: World, scene: Battlefield) {
    const sorted = this.frames.slice().sort((a, b) => a - b);
    const limits = TIERS[this.tier];
    document.getElementById('game-report')!.textContent = JSON.stringify(
      {
        kind: 'live gameplay; not comparable to the scripted silent lab',
        tier: this.tier,
        stage: world.campaign?.stage,
        tick: world.tick,
        viewportAndCanvas: this.size,
        userAgent: navigator.userAgent,
        reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
        invalidated: this.invalid || null,
        frameCount: this.totalFrames,
        graphReadyUnmutedFrames: this.audibleFrames,
        seconds: this.milliseconds / 1000,
        medianMs: quantile(sorted, 0.5),
        p99Ms: quantile(sorted, 0.99),
        averageFps: this.milliseconds ? (this.totalFrames * 1000) / this.milliseconds : 0,
        p95Ms: quantile(sorted, 0.95),
        peaks: this.peaks,
        geometryBudgetMet:
          this.totalFrames > 0 &&
          this.peaks.drawCalls <= limits.drawCalls &&
          this.peaks.triangles <= limits.visibleTriangles &&
          this.peaks.particles <= limits.particles,
        metrics: scene.metrics(),
        note: 'Graph readiness does not prove sound output or listening quality; manual play varies.',
      },
      null,
      2,
    );
    this.resetSample();
  }
  private resetSample() {
    this.frames = [];
    this.audibleFrames = this.totalFrames = this.milliseconds = 0;
    this.peaks = { drawCalls: 0, triangles: 0, particles: 0 };
    this.size = this.invalid = '';
  }
}
