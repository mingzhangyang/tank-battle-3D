// App orchestration: fixed-step loop, pause and page lifecycle, adaptive quality and lab runs.
import { AudioEngine } from '../audio/engine';
import { bindAudio } from '../ui/audio';
import { FixedClock } from '../core/clock';
import { FIXTURE_SEED, scriptedCommand } from '../core/fixture';
import { World } from '../core/world';
import { STAGES } from '../maps/campaign';
import { Input } from '../input/actions';
import { Battlefield } from '../render/battlefield';
import { isTier, type Tier } from '../render/quality';
import type { Hud } from '../ui/hud';
import { AdaptiveQuality } from './adaptive-quality';
import { Benchmark } from './benchmark';
import { downloadReport, parseFixture } from './lab';

/** Enemy proxies in the normal-load fixture (matches the campaign enemy cap). */
const NORMAL_PROXIES = 6;

export class Game {
  private audio = new AudioEngine(
    !new URLSearchParams(location.search).has('benchmark') &&
      !new URLSearchParams(location.search).has('capture'),
  );
  private world = new World(FIXTURE_SEED, NORMAL_PROXIES, {
    rules: 'campaign',
    map: STAGES[0],
    presentation: this.audio.enabled,
  });
  private preLabWorld: World | undefined;
  private clock = new FixedClock();
  private input: Input | undefined;
  private scene: Battlefield | undefined;
  private benchmark: Benchmark | undefined;
  private adaptive: AdaptiveQuality;
  private tier: Tier;
  private preLabTier: Tier | undefined;
  private paused = false;
  private lost = false;
  private disposed = false;
  private raf = 0;
  private last = 0;
  constructor(
    private hud: Hud,
    initialTier: Tier,
    requestedTier: Tier | null,
  ) {
    this.adaptive = new AdaptiveQuality(initialTier);
    this.tier = requestedTier ?? initialTier;
  }
  start() {
    const hud = this.hud,
      canvas = hud.canvas;
    try {
      canvas.tabIndex = 0;
      this.scene = new Battlefield(canvas, this.world.map);
      this.input = new Input();
      this.setTier(this.tier);
      this.resize();
      this.resetCampaign();
      const observer = new ResizeObserver(this.resize);
      observer.observe(hud.viewport);
      const lifecycle = new AbortController(),
        signal = lifecycle.signal;
      bindAudio(this.audio, signal);
      this.audio.setActive(true);
      window.addEventListener('resize', this.resize, { signal });
      window.addEventListener(
        'blur',
        () => {
          if (this.benchmark?.active) this.benchmark.abort('window lost focus');
          else if (!this.lost) this.setPaused(true);
        },
        { signal },
      );
      document.addEventListener(
        'visibilitychange',
        () => {
          if (document.hidden) {
            this.audio.park();
            if (this.benchmark?.active) this.benchmark.abort('tab hidden');
            else if (!this.lost) this.setPaused(true);
          } else this.last = 0;
        },
        { signal },
      );
      canvas.addEventListener(
        'webglcontextlost',
        (e) => {
          e.preventDefault();
          this.fail(
            'Graphics context lost',
            'Reload to recreate the battlefield and GPU resources.',
          );
        },
        { signal },
      );
      hud.pause.addEventListener('click', () => this.setPaused(!this.paused), { signal });
      hud.resume.addEventListener(
        'click',
        () => {
          if (this.lost) location.reload();
          else if (this.world.campaign?.status === 'cleared') {
            const campaign = this.world.campaign;
            if (campaign.stage + 1 < STAGES.length) {
              const stage = campaign.stage + 1;
              this.replaceWorld(
                new World(FIXTURE_SEED + stage, NORMAL_PROXIES, {
                  rules: 'campaign',
                  stage,
                  map: STAGES[stage],
                  carry: { lives: campaign.lives, score: campaign.score },
                  presentation: this.audio.enabled,
                }),
              );
            } else this.resetCampaign();
            this.setPaused(false);
          } else if (this.world.campaign?.status === 'lost') {
            this.resetCampaign();
            this.setPaused(false);
          } else this.setPaused(false);
          this.audio.ui();
        },
        { signal },
      );
      hud.restart.addEventListener(
        'click',
        () => {
          this.resetCampaign();
          this.setPaused(false);
          this.audio.ui();
        },
        { signal },
      );
      hud.quality.addEventListener(
        'change',
        () =>
          this.setTier(isTier(hud.quality.value) ? hud.quality.value : this.adaptive.initialTier),
        { signal },
      );
      hud.startBench.addEventListener('click', () => this.startLab(), { signal });
      hud.saveBench.addEventListener(
        'click',
        () => {
          if (this.benchmark && this.benchmark.results.length === 3) downloadReport(this.benchmark);
        },
        { signal },
      );
      window.addEventListener(
        'pagehide',
        (e) => {
          this.audio.park();
          if (e.persisted) {
            if (this.benchmark?.active) this.benchmark.abort('page cached');
            else if (!this.lost) this.setPaused(true);
            return;
          }
          this.disposed = true;
          cancelAnimationFrame(this.raf);
          observer.disconnect();
          lifecycle.abort();
          this.input?.dispose();
          this.scene?.dispose();
        },
        { signal },
      );
      canvas.dataset.ready = 'true';
      this.raf = requestAnimationFrame(this.frame);
    } catch (error) {
      console.error(error);
      this.fail(
        'WebGL 2 unavailable',
        'This prototype needs WebGL 2. Enable hardware acceleration or try another current browser.',
      );
      hud.resume.onclick = () => location.reload();
    }
  }
  private syncHud(now?: number) {
    this.hud.sync(this.world, this.tier, this.scene?.renderer.info.render.calls, now);
  }
  private resetCampaign() {
    this.replaceWorld(
      new World(FIXTURE_SEED, NORMAL_PROXIES, {
        rules: 'campaign',
        map: STAGES[0],
        presentation: this.audio.enabled,
      }),
    );
  }
  private replaceWorld(world: World) {
    this.world = world;
    this.audio.setStage(world.campaign?.stage ?? 0);
    this.clock.reset();
    this.scene?.reset();
    this.input?.clear();
    this.last = 0;
    this.hud.invalidate();
    this.adaptive.reset();
    this.syncHud();
  }
  private setTier(tier: Tier) {
    this.tier = tier;
    this.adaptive.reset();
    this.scene?.setQuality(tier);
  }
  private setPaused(value: boolean) {
    const terminal = this.world.campaign && this.world.campaign.status !== 'playing';
    this.paused = terminal ? true : value;
    this.audio.setActive(!this.paused && !document.hidden && !this.benchmark?.active);
    this.clock.reset();
    this.last = 0;
    this.input?.clear();
    if (terminal) this.hud.showResult(this.world.campaign!);
    else this.hud.showPaused(value);
  }
  private startLab() {
    const hud = this.hud;
    if (!this.scene || this.lost || this.benchmark?.active) return;
    const tier = isTier(hud.labQuality.value) ? hud.labQuality.value : 'balanced';
    const proxies = parseFixture(hud.fixture.value);
    this.audio.park();
    this.preLabTier = this.tier;
    this.preLabWorld = this.world;
    hud.setControlsDisabled(true);
    hud.saveBench.disabled = true;
    hud.setReport('');
    this.setTier(tier);
    this.benchmark = new Benchmark(
      tier,
      proxies,
      (s) => hud.setLabStatus(s),
      () => this.replaceWorld(new World(FIXTURE_SEED, proxies, { rules: 'training' })),
      () => this.stopLab(),
    );
    this.benchmark.start(this.scene);
    this.setPaused(false);
  }
  private stopLab() {
    const previous = this.preLabTier,
      hud = this.hud;
    this.preLabTier = undefined;
    const previousWorld = this.preLabWorld;
    this.preLabWorld = undefined;
    hud.setControlsDisabled(false);
    hud.saveBench.disabled = !(this.benchmark?.results.length === 3);
    hud.setReport(
      this.benchmark?.results.length ? JSON.stringify(this.benchmark.report(), null, 2) : '',
    );
    if (!this.lost) {
      if (previous !== undefined) this.setTier(previous);
      if (previousWorld) this.replaceWorld(previousWorld);
      else this.resetCampaign();
      this.setPaused(true);
    }
  }
  private fail(title: string, message: string) {
    this.lost = true;
    this.audio.park();
    cancelAnimationFrame(this.raf);
    this.benchmark?.abort(message);
    this.input?.clear();
    this.hud.setControlsDisabled(true);
    this.hud.showFailure(title, message);
  }
  private resize = () => {
    if (!this.scene || this.disposed || this.lost) return;
    const b = this.hud.viewport.getBoundingClientRect();
    this.scene.resize(Math.round(b.width), Math.round(b.height));
  };
  private adapt(ms: number) {
    if (this.hud.quality.value !== 'auto' || this.benchmark?.active) return;
    const next = this.adaptive.sample(ms, this.tier);
    if (next) this.setTier(next);
  }
  private frame = (now: number) => {
    const scene = this.scene,
      input = this.input;
    if (this.disposed || this.lost || !scene || !input) return;
    try {
      const elapsed = this.last ? now - this.last : 0;
      this.last = now;
      if (!this.paused && !document.hidden) {
        const alpha = this.clock.advance(elapsed / 1000, () => {
          scene.beforeTick(this.world);
          this.world.step(
            this.benchmark?.active ? scriptedCommand(this.world.tick, FIXTURE_SEED) : input.read(),
          );
          scene.onEvents(this.world);
          if (this.world.feedback && this.world.campaign?.status === 'playing')
            this.audio.events(this.world.feedback);
        });
        scene.render(this.world, alpha, Math.min(elapsed / 1000, 0.08));
        this.benchmark?.frame(now, elapsed, this.world, scene);
        if (!this.paused && this.world.campaign && this.world.campaign.status !== 'playing') {
          this.hud.invalidate();
          this.syncHud();
          this.setPaused(true);
          const won = this.world.campaign.status === 'cleared';
          const critical = this.world.baseHp === 0 ? 'depot-destroy' : !won ? 'defeat' : undefined;
          this.audio.finish(won, critical);
        }
        if (!this.paused) {
          this.adapt(elapsed);
          if (!this.benchmark?.active) this.audio.frame();
        }
        this.syncHud(now);
      } else if (!document.hidden) {
        // Let the final defeat settle under the result overlay without advancing gameplay.
        const terminal = this.world.campaign && this.world.campaign.status !== 'playing';
        scene.render(this.world, 1, terminal ? Math.min(elapsed / 1000, 0.08) : 0);
      }
      this.raf = requestAnimationFrame(this.frame);
    } catch (error) {
      console.error(error);
      this.fail('Rendering stopped', 'The 3D renderer could not continue. Reload to try again.');
    }
  };
}
