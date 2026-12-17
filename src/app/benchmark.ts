import type { Battlefield } from '../render/battlefield';
import { TIERS, type Tier } from '../render/quality';
import { FIXTURE_REVISION, FIXTURE_SEED } from '../core/fixture';
import type { World } from '../core/world';
const WARMUP = 30000,
  SAMPLE = 60000;
type Peak = {
  drawCalls: number;
  triangles: number;
  particles: number;
  projectiles: number;
  tanks: number;
};
type Result = {
  run: number;
  medianMs: number;
  p95Ms: number;
  p99Ms: number;
  averageFps: number;
  frameCount: number;
  sampleSeconds: number;
  simTicks: number;
  peaks: Peak;
  shots: number;
  brickHits: number;
  metrics: ReturnType<Battlefield['metrics']>;
  withinFrameBudget: boolean;
  withinGeometryBudget: boolean;
};
const quantile = (sorted: number[], q: number) =>
  sorted[Math.max(0, Math.ceil(sorted.length * q) - 1)] ?? 0;
function blankPeak(): Peak {
  return { drawCalls: 0, triangles: 0, particles: 0, projectiles: 0, tanks: 0 };
}
export class Benchmark {
  active = false;
  results: Result[] = [];
  run = 0;
  private startAt: number | null = null;
  private frames: number[] = [];
  private peaks = blankPeak();
  private sampleStartTick = 0;
  private initialShots = 0;
  private initialBrickHits = 0;
  private sampleStartedAt: number | null = null;
  private startSize = '';
  private environment: Record<string, unknown> = {};
  constructor(
    readonly tier: Tier,
    readonly proxies: number,
    readonly status: (s: string) => void,
    readonly reset: () => void,
    readonly done: () => void,
  ) {}
  start(scene: Battlefield) {
    this.active = true;
    this.run = 1;
    this.results = [];
    // Update the lab layout before reset() synchronously measures the training viewport.
    this.status('Run 1/3 · warming up (30 s)');
    this.resetRun();
    this.startSize = this.size(scene);
    const nav = performance.getEntriesByType('navigation')[0] as
      PerformanceNavigationTiming | undefined;
    const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    this.environment = {
      userAgent: navigator.userAgent,
      platform: navigator.platform,
      hardwareConcurrency: navigator.hardwareConcurrency,
      devicePixelRatio: devicePixelRatio,
      viewport: {
        width: innerWidth,
        height: innerHeight,
        orientation: innerWidth > innerHeight ? 'landscape' : 'portrait',
      },
      canvas: { width: scene.renderer.domElement.width, height: scene.renderer.domElement.height },
      navigationAndResourceTransferBytes:
        (nav?.transferSize ?? 0) + resources.reduce((n, r) => n + r.transferSize, 0),
      navigationAndResourceEncodedBytes:
        (nav?.encodedBodySize ?? 0) + resources.reduce((n, r) => n + r.encodedBodySize, 0),
      resourceNote:
        'Navigation/resource timing: may include dev-server or cached requests; not proof of cold production payload.',
      reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      audio: 'disabled: no AudioContext, presentation events or music scheduling',
    };
  }
  private size(scene: Battlefield) {
    return [
      scene.renderer.domElement.width,
      scene.renderer.domElement.height,
      innerWidth,
      innerHeight,
      devicePixelRatio,
    ].join(':');
  }
  private resetRun() {
    this.startAt = null;
    this.frames = [];
    this.peaks = blankPeak();
    this.sampleStartedAt = null;
    this.reset();
  }
  abort(reason: string) {
    if (!this.active) return;
    this.active = false;
    this.status('Invalidated: ' + reason + ' — restart all three runs.');
    this.results = [];
    this.done();
  }
  frame(now: number, dt: number, world: World, scene: Battlefield) {
    if (!this.active) return;
    if (document.hidden || this.size(scene) !== this.startSize) {
      this.abort('visibility or viewport changed');
      return;
    }
    if (this.startAt === null) {
      this.startAt = now;
      return;
    }
    const elapsed = now - this.startAt;
    if (elapsed < WARMUP) {
      this.status('Run ' + this.run + '/3 · warm-up ' + Math.floor(elapsed / 1000) + '/30 s');
      return;
    }
    if (this.sampleStartedAt === null) {
      this.sampleStartedAt = now;
      this.sampleStartTick = world.tick;
      this.initialShots = world.shots;
      this.initialBrickHits = world.brickHits;
      this.status('Run ' + this.run + '/3 · sampling 0/60 s');
      return;
    }
    const sampleElapsed = now - this.sampleStartedAt;
    if (dt > 0) {
      this.frames.push(dt);
      const info = scene.renderer.info.render;
      this.peaks.drawCalls = Math.max(this.peaks.drawCalls, info.calls);
      this.peaks.triangles = Math.max(this.peaks.triangles, info.triangles);
      this.peaks.particles = Math.max(this.peaks.particles, scene.particleCount);
      this.peaks.projectiles = Math.max(this.peaks.projectiles, world.bullets.length);
      this.peaks.tanks = Math.max(this.peaks.tanks, world.tanks.length);
    }
    this.status(
      'Run ' +
        this.run +
        '/3 · sampling ' +
        Math.min(60, Math.floor(sampleElapsed / 1000)) +
        '/60 s',
    );
    if (sampleElapsed < SAMPLE) return;
    const sorted = this.frames.slice().sort((a, b) => a - b),
      budget = TIERS[this.tier],
      p95 = quantile(sorted, 0.95);
    this.results.push({
      run: this.run,
      medianMs: quantile(sorted, 0.5),
      p99Ms: quantile(sorted, 0.99),
      averageFps: (sorted.length * 1000) / sampleElapsed,
      p95Ms: p95,
      frameCount: sorted.length,
      sampleSeconds: sampleElapsed / 1000,
      simTicks: world.tick - this.sampleStartTick,
      peaks: { ...this.peaks },
      shots: world.shots - this.initialShots,
      brickHits: world.brickHits - this.initialBrickHits,
      metrics: scene.metrics(),
      withinFrameBudget: sorted.length > 0 && p95 <= (this.tier === 'high' ? 16.7 : 33.3),
      withinGeometryBudget:
        this.peaks.drawCalls <= budget.drawCalls &&
        this.peaks.triangles <= budget.visibleTriangles &&
        this.peaks.particles <= budget.particles,
    });
    if (this.run < 3) {
      this.run++;
      this.resetRun();
      return;
    }
    this.active = false;
    this.status(
      'Three runs complete. Export JSON; physical-device gate remains subject to review.',
    );
    this.done();
  }
  report() {
    return {
      fixtureRevision: FIXTURE_REVISION,
      presentationRevision: 't5.9-diorama',
      seed: FIXTURE_SEED,
      fixture: this.proxies === 6 ? 'normal' : 'stress',
      tankCount: 1 + this.proxies,
      tier: this.tier,
      warmupSeconds: 30,
      targetSampleSeconds: 60,
      environment: this.environment,
      results: this.results,
      allFrameBudgetsMet:
        this.results.length === 3 && this.results.every((r) => r.withinFrameBudget),
      allGeometryBudgetsMet:
        this.results.length === 3 && this.results.every((r) => r.withinGeometryBudget),
      gateNote:
        'A report is one device/orientation only. Confirm physical iOS Safari and Android Chrome, both orientations, Balanced normal-load, all three runs per combination. No automated device attestation.',
    };
  }
}
