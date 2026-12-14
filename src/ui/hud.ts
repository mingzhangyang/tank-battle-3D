// DOM/HUD bindings. The only module that writes game status into the page.
import { BASE_MAX_HP, type World } from '../core/world';
import type { Tier } from '../render/quality';

function el<T extends HTMLElement>(id: string) {
  const node = document.getElementById(id);
  if (!node) throw new Error('Missing element ' + id);
  return node as T;
}
/** Minimum interval between HUD text writes, in ms. */
const HUD_INTERVAL = 180;

export class Hud {
  readonly canvas = el<HTMLCanvasElement>('battle');
  readonly viewport = el('viewport');
  readonly resume = el<HTMLButtonElement>('resume');
  readonly pause = el<HTMLButtonElement>('pause');
  readonly restart = el<HTMLButtonElement>('restart');
  readonly quality = el<HTMLSelectElement>('quality');
  readonly lab = el('lab');
  readonly fixture = el<HTMLSelectElement>('fixture');
  readonly labQuality = el<HTMLSelectElement>('lab-quality');
  readonly startBench = el<HTMLButtonElement>('start-bench');
  readonly saveBench = el<HTMLButtonElement>('save-bench');
  private overlay = el('overlay');
  private overlayTitle = el('overlay-title');
  private overlayText = el('overlay-text');
  private shots = el('shots');
  private hits = el('hits');
  private base = el('base-health');
  private stats = el('stats');
  private labStatus = el('lab-status');
  private report = el('report');
  // Opt-in art capture needs the exact tick and draw count on every frame.
  private readonly capture = new URLSearchParams(location.search).get('capture') === '1';
  private lastHud = 0;
  private statusCache = '';
  /** Makes the next sync() write immediately, ignoring the throttle. */
  invalidate() {
    this.lastHud = -1000;
  }
  sync(world: World, tier: Tier, drawCalls: number | undefined, now = performance.now()) {
    if (!this.capture && now - this.lastHud < HUD_INTERVAL) return;
    this.lastHud = now;
    const player = world.player;
    this.shots.textContent = String(world.playerShots).padStart(3, '0');
    this.hits.textContent = String(world.brickHits).padStart(3, '0');
    this.base.textContent = world.rules === 'training' ? '—' : world.baseHp + '/' + BASE_MAX_HP;
    this.canvas.dataset.tick = String(world.tick);
    this.canvas.dataset.playerX = player.x.toFixed(3);
    this.canvas.dataset.playerZ = player.z.toFixed(3);
    if (drawCalls !== undefined)
      this.stats.textContent = tier.toUpperCase() + ' · ' + drawCalls + ' DC';
  }
  showPaused(value: boolean) {
    this.pause.textContent = value ? 'Resume' : 'Pause';
    this.pause.setAttribute('aria-pressed', String(value));
    this.overlay.hidden = !value;
    this.overlayTitle.textContent = 'Paused';
    this.overlayText.textContent = 'The battlefield is resting.';
    this.resume.textContent = 'Resume';
    if (value) this.resume.focus();
    else this.canvas.focus({ preventScroll: true });
  }
  showFailure(title: string, message: string) {
    this.overlay.hidden = false;
    this.overlayTitle.textContent = title;
    this.overlayText.textContent = message;
    this.resume.textContent = 'Reload';
    this.resume.focus();
  }
  setControlsDisabled(value: boolean) {
    for (const c of [
      this.pause,
      this.restart,
      this.quality,
      this.fixture,
      this.labQuality,
      this.startBench,
      ...document.querySelectorAll<HTMLButtonElement>('[data-dir],#fire'),
    ])
      c.disabled = value;
  }
  setLabStatus(message: string) {
    if (message !== this.statusCache) {
      this.statusCache = message;
      this.labStatus.textContent = message;
    }
  }
  setReport(text: string) {
    this.report.textContent = text;
  }
}
