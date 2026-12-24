// App orchestration: fixed-step loop, pause and page lifecycle, adaptive quality and lab runs.
import { AudioEngine } from '../audio/engine';
import { bindAudio } from '../ui/audio';
import { CampaignProgress, type Checkpoint } from './progress';
import { Menu } from '../ui/menu';
import { captureStage, prepareCapture } from './capture-world';
import { GameplayProfile } from './game-profile';
import { FixedClock } from '../core/clock';
import { FIXTURE_SEED, scriptedCommand } from '../core/fixture';
import { GENTLE_START, World } from '../core/world';
import { STAGES } from '../maps/campaign';
import { Input } from '../input/actions';
import { Battlefield } from '../render/battlefield';
import { isTier, type Tier } from '../render/quality';
import type { Hud } from '../ui/hud';
import { AdaptiveQuality } from './adaptive-quality';
import { Benchmark } from './benchmark';
import { downloadReport, parseFixture } from './lab';
import { readQuality, saveQuality } from './quality-preference';

/** Enemy proxies in the normal-load fixture (matches the campaign enemy cap). */
const NORMAL_PROXIES = 6;
/** Window in which a second touch on Reset confirms it. */
const RESET_CONFIRM_MS = 2600;

export class Game {
  private readonly params = new URLSearchParams(location.search);
  private readonly capture = this.params.get('capture') === '1';
  /** Diagnostic routes never read or write the player's saved progress and preferences. */
  private readonly diagnostic = ['benchmark', 'capture', 'profile'].some((key) =>
    this.params.has(key),
  );
  private readonly progress = this.diagnostic ? undefined : new CampaignProgress();
  private practice?: (typeof STAGES)[number];
  private menu: Menu | undefined;
  private profile: GameplayProfile | undefined;
  private audio = new AudioEngine(!this.params.has('benchmark') && !this.params.has('capture'));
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
  /** The current failure can recover (context loss), so a lab run still restores its battle. */
  private recoverable = false;
  private disposed = false;
  private redraw = true;
  private raf = 0;
  private last = 0;
  private resetArmedUntil = 0;
  private resetTimer = 0;
  constructor(
    private hud: Hud,
    initialTier: Tier,
    requestedTier: Tier | null,
  ) {
    this.adaptive = new AdaptiveQuality(initialTier);
    const saved = requestedTier || this.diagnostic ? null : readQuality();
    if (saved) hud.quality.value = saved;
    this.tier = requestedTier ?? saved ?? initialTier;
    if (this.params.has('profile') && requestedTier && this.audio.enabled)
      this.profile = new GameplayProfile(requestedTier);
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
      bindAudio(this.audio, signal, this.capture && !this.params.has('benchmark'));
      this.menu = new Menu(
        signal,
        (practice, checkpoint) => {
          this.practice = practice;
          this.resetCampaign(checkpoint);
          this.setPaused(false);
          this.audio.ui();
        },
        () => {
          if (!this.paused && !this.lost) this.setPaused(true);
        },
        this.progress,
      );
      if (this.capture && !this.params.has('benchmark')) this.setupCapture();
      const front = !this.params.has('benchmark') && (!this.capture || this.params.has('screen'));
      if (front) {
        this.setPaused(true);
        this.menu.showHome();
      }
      this.audio.setActive(!this.paused);
      window.addEventListener('resize', this.resize, { signal });
      // Rotating a phone moves both thumbs off the controls: hold the run until they return.
      matchMedia('(orientation: portrait)').addEventListener(
        'change',
        () => {
          if (!matchMedia('(pointer: coarse)').matches || this.benchmark?.active) return;
          if (!this.paused && !this.lost && this.world.campaign?.status === 'playing')
            this.setPaused(true);
        },
        { signal },
      );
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
          } else {
            this.last = 0;
            // Mobile browsers may drop a hidden canvas backbuffer; repaint the paused field.
            this.redraw = true;
          }
        },
        { signal },
      );
      window.addEventListener(
        'pageshow',
        (e) => {
          if (!e.persisted) return;
          this.last = 0;
          this.redraw = true;
        },
        { signal },
      );
      let recovery: 'home' | 'field' | null = null;
      canvas.addEventListener(
        'webglcontextlost',
        (e) => {
          e.preventDefault();
          if (this.lost) return;
          recovery = this.menu?.open ? 'home' : 'field';
          this.profile?.invalidate('graphics context lost');
          this.setPaused(true);
          this.fail(
            'Graphics context lost',
            'Waiting for graphics to recover. Reload if this persists.',
            true,
          );
        },
        { signal },
      );
      // Three restores its renderer first. Keep the same World and require explicit resume.
      canvas.addEventListener(
        'webglcontextrestored',
        () => {
          if (!recovery) return;
          const destination = recovery;
          recovery = null;
          this.lost = false;
          this.recoverable = false;
          hud.setControlsDisabled(false);
          this.setTier(this.tier);
          this.resize();
          this.setPaused(true);
          if (destination === 'home') this.menu?.showHome();
          this.raf = requestAnimationFrame(this.frame);
        },
        { signal },
      );
      hud.pause.addEventListener('click', () => this.setPaused(!this.paused), { signal });
      hud.returnMenu.addEventListener(
        'click',
        () => {
          this.setPaused(true);
          this.menu?.showHome();
        },
        { signal },
      );
      window.addEventListener(
        'keydown',
        (event) => {
          if (event.key !== 'Escape' || event.repeat || this.lost || this.benchmark?.active) return;
          if (document.querySelector('dialog[open]') || this.menu?.open) return;
          if (this.world.campaign?.status === 'playing') this.setPaused(!this.paused);
        },
        { signal },
      );
      hud.resume.addEventListener(
        'click',
        () => {
          if (this.lost) location.reload();
          else if (this.world.campaign?.status === 'cleared') {
            const campaign = this.world.campaign;
            if (!this.practice && campaign.stage + 1 < STAGES.length) {
              const stage = campaign.stage + 1;
              this.resetCampaign({ stage, lives: campaign.lives, score: campaign.score });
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
        (event) => {
          if (this.armReset(event)) return;
          if (!this.practice) this.progress?.restart();
          this.resetCampaign();
          this.setPaused(false);
          this.audio.ui();
        },
        { signal },
      );
      hud.quality.addEventListener(
        'change',
        () => {
          const tier = isTier(hud.quality.value) ? hud.quality.value : null;
          if (!this.diagnostic) saveQuality(tier);
          this.adaptive.restart();
          this.setTier(tier ?? this.adaptive.initialTier);
        },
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
          this.disarmReset();
          cancelAnimationFrame(this.raf);
          observer.disconnect();
          lifecycle.abort();
          this.input?.dispose();
          this.scene?.dispose();
        },
        { signal },
      );
      hud.loading.hidden = true;
      canvas.dataset.ready = 'true';
      this.raf = requestAnimationFrame(this.frame);
    } catch (error) {
      console.error(error);
      this.fail(
        'WebGL 2 unavailable',
        'Pocket Battlefield needs WebGL 2. Enable hardware acceleration or try another current browser.',
      );
      hud.resume.onclick = () => location.reload();
    }
  }
  private setupCapture() {
    const stage = captureStage(this.params.get('stage'));
    const scenario = this.params.get('scene');
    if (stage || scenario)
      this.replaceWorld(
        new World(FIXTURE_SEED + stage, NORMAL_PROXIES, {
          rules: 'campaign',
          stage,
          map: STAGES[stage],
        }),
      );
    if (!scenario || !this.scene) return;
    const finish = prepareCapture(this.world, scenario, () => this.scene!.beforeTick(this.world));
    this.scene.onEvents(this.world);
    this.scene.render(this.world, 1, 0.06);
    this.hud.invalidate();
    this.syncHud();
    if (finish === 'result') this.setPaused(true);
    else this.paused = true;
  }
  private syncHud(now?: number) {
    this.hud.sync(this.world, this.tier, this.scene?.renderer.info.render.calls, now);
  }
  private resetCampaign(checkpoint?: Checkpoint) {
    const map = this.practice ?? STAGES[checkpoint?.stage ?? 0];
    const stage = Math.max(0, STAGES.indexOf(map));
    this.replaceWorld(
      new World(FIXTURE_SEED + stage, NORMAL_PROXIES, {
        rules: 'campaign',
        map,
        stage,
        practice: !!this.practice,
        carry: checkpoint,
        gentle: map === STAGES[0] ? GENTLE_START : undefined,
        presentation: this.audio.enabled,
      }),
    );
  }
  private replaceWorld(world: World) {
    // A pending Reset confirmation belongs to the run it was armed in.
    this.disarmReset();
    this.world = world;
    this.profile?.reset();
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
    if (this.tier !== tier) this.profile?.invalidate('quality changed');
    this.tier = tier;
    this.adaptive.reset();
    this.redraw = true;
    this.scene?.setQuality(tier);
  }
  private setPaused(value: boolean) {
    const terminal = this.world.campaign && this.world.campaign.status !== 'playing';
    const wasPlaying = !this.paused;
    this.redraw = true;
    this.paused = terminal || this.menu?.open ? true : value;
    if (wasPlaying && this.paused && this.scene) this.profile?.finish(this.world, this.scene);
    this.audio.setActive(!this.paused && !document.hidden && !this.benchmark?.active);
    this.clock.reset();
    this.last = 0;
    this.input?.clear();
    // Pause, resume, rotation, app switch and results all end the confirmation window.
    this.disarmReset();
    if (this.menu?.open) return;
    if (terminal) this.hud.showResult(this.world.campaign!);
    else this.hud.showPaused(this.paused);
  }
  /**
   * A stray tap on Reset must not wipe a live run: touch and pen ask for a second tap within
   * a short window. Every input must confirm when Reset would erase a saved checkpoint.
   * Otherwise mouse clicks and keyboard activation act immediately.
   */
  private armReset(event: Event) {
    const type = event instanceof PointerEvent ? event.pointerType : '';
    const touch = type === 'touch' || type === 'pen';
    const erases = !this.practice && !!this.progress?.checkpoint;
    if (!erases && (!touch || this.world.campaign?.status !== 'playing')) return false;
    if (performance.now() < this.resetArmedUntil) {
      this.disarmReset();
      return false;
    }
    this.resetArmedUntil = performance.now() + RESET_CONFIRM_MS;
    this.hud.armReset(true, touch ? 'Tap again' : 'Click again');
    // A clicked button keeps focus, so the next Space would confirm instead of firing.
    // Keyboard activation (detail 0) stays on the button to allow its second press.
    if ((event as UIEvent).detail > 0) this.hud.focusPlay();
    clearTimeout(this.resetTimer);
    this.resetTimer = window.setTimeout(() => this.disarmReset(), RESET_CONFIRM_MS);
    return true;
  }
  private disarmReset() {
    if (!this.resetArmedUntil) return;
    this.resetArmedUntil = 0;
    clearTimeout(this.resetTimer);
    this.hud.armReset(false);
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
      () => {
        this.replaceWorld(new World(FIXTURE_SEED, proxies, { rules: 'training' }));
        // HUD mode changes the viewport layout. Resize before Benchmark.start samples it.
        this.resize();
      },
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
    // A fatal renderer failure must not touch the scene again; only a recoverable loss restores.
    if (!this.lost || this.recoverable) {
      if (previous !== undefined) this.setTier(previous);
      if (previousWorld) this.replaceWorld(previousWorld);
      else this.resetCampaign();
      this.setPaused(true);
    }
  }
  private fail(title: string, message: string, recoverable = false) {
    this.lost = true;
    this.recoverable = recoverable;
    this.disarmReset();
    this.audio.park();
    cancelAnimationFrame(this.raf);
    this.benchmark?.abort(message);
    this.input?.clear();
    this.menu?.close();
    this.hud.setControlsDisabled(true);
    this.hud.showFailure(title, message);
  }
  private resize = () => {
    if (!this.scene || this.disposed || this.lost) return;
    this.redraw = true;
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
        if (this.world.campaign) this.progress?.record(this.world.campaign);
        scene.render(this.world, alpha, Math.min(elapsed / 1000, 0.08));
        this.benchmark?.frame(now, elapsed, this.world, scene);
        this.profile?.sample(elapsed, this.world, scene, this.audio.audible, this.tier);
        if (!this.paused && this.world.campaign && this.world.campaign.status !== 'playing') {
          this.hud.invalidate();
          this.syncHud();
          this.setPaused(true);
          const won = this.world.campaign.status === 'cleared';
          const critical = this.world.baseHp === 0 ? 'depot-destroy' : 'defeat';
          this.audio.finish(won, critical);
        }
        if (!this.paused) {
          this.adapt(elapsed);
          if (!this.benchmark?.active) this.audio.frame();
        }
        this.syncHud(now);
      } else if (!document.hidden && (!this.menu?.open || this.capture)) {
        // The opaque title needs no live field render; capture stills retain their GL evidence.
        // Let the final defeat settle under the result overlay without advancing gameplay.
        const terminal = this.world.campaign && this.world.campaign.status !== 'playing';
        // A static pause needs only one paint, plus resize/quality changes.
        if (this.redraw || terminal || this.capture) {
          this.redraw = false;
          scene.render(this.world, 1, terminal ? Math.min(elapsed / 1000, 0.08) : 0);
        }
      }
      this.raf = requestAnimationFrame(this.frame);
    } catch (error) {
      console.error(error);
      this.fail('Rendering stopped', 'The 3D renderer could not continue. Reload to try again.');
    }
  };
}
