// DOM/HUD bindings. The only module that writes game status into the page.
import { firstHit } from '../core/collision';
import { DIRS, SHOT_SPEED } from '../core/rules';
import { BASE_MAX_HP, type World } from '../core/world';
import { PLAYER_HP, type Campaign } from '../core/campaign';
import { PICKUP_LABELS } from '../core/pickups';
import { STAGES } from '../maps/campaign';
import type { Tier } from '../render/quality';

export function depotThreatened(world: World) {
  const campaign = world.campaign;
  if (!campaign || campaign.pickups.baseShieldUntil > world.tick) return false;
  return world.bullets.some((b) => {
    if (b.team !== 'enemy') return false;
    const [dx, dz] = DIRS[b.dir];
    const x = campaign.base.x - b.x,
      z = campaign.base.z - b.z;
    const distance = x * dx + z * dz;
    return (
      distance > 0 &&
      distance <= SHOT_SPEED &&
      Math.abs(x * dz - z * dx) <= 0.5 &&
      firstHit(world.map, b.x, b.z, b.x + distance * dx, b.z + distance * dz)?.kind === 'A'
    );
  });
}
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
  readonly returnMenu = el<HTMLButtonElement>('return-menu');
  readonly settings = el<HTMLButtonElement>('settings-button');
  readonly loading = el('loading');
  readonly quality = el<HTMLSelectElement>('quality');
  readonly lab = el('lab');
  readonly fixture = el<HTMLSelectElement>('fixture');
  readonly labQuality = el<HTMLSelectElement>('lab-quality');
  readonly startBench = el<HTMLButtonElement>('start-bench');
  readonly saveBench = el<HTMLButtonElement>('save-bench');
  private overlay = el('overlay');
  private overlayTitle = el('overlay-title');
  private overlayKicker = el('overlay-kicker');
  private overlayText = el('overlay-text');
  private resultSeal = el('result-seal');
  private resultSummary = el('overlay-summary');
  private shots = el('shots');
  private hits = el('hits');
  private base = el('base-health');
  private hud = el('hud');
  private health = el('tank-health');
  private lives = el('lives');
  private score = el('score');
  private enemies = el('enemies');
  private stageName = el('stage-name');
  private stageLabel = el('stage-label');
  private stageNumber = el('stage-number');
  private note = el('campaign-note');
  private stats = el('stats');
  private labStatus = el('lab-status');
  private report = el('report');
  // Art capture needs the exact simulation tick; its GL counters are recorded separately.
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
    const campaign = world.campaign;
    this.hud.dataset.mode = campaign ? 'campaign' : 'training';
    const stage = campaign?.def ?? STAGES[0];
    if (this.stageName.textContent !== stage.name) this.stageName.textContent = stage.name;
    const number =
      stage.id === 'custom'
        ? '· CUSTOM'
        : campaign
          ? '· ' + String(campaign.stage + 1).padStart(2, '0')
          : '· LAB';
    if (this.stageNumber.textContent !== number) this.stageNumber.textContent = number;
    if (document.documentElement.dataset.stage !== stage.id)
      document.documentElement.dataset.stage = stage.id;
    this.base.dataset.critical = String(world.rules !== 'training' && world.baseHp <= 1);
    this.stageLabel.textContent = campaign
      ? campaign.practice
        ? 'PRACTICE'
        : 'STAGE ' + (campaign.stage + 1) + ' / ' + STAGES.length
      : 'T1 FIXED FIXTURE';
    if (campaign) {
      const hp = world.player.hp ?? 0;
      this.health.textContent = hp + '/' + PLAYER_HP;
      this.health.dataset.critical = String(hp <= 1);
      this.lives.textContent = String(campaign.lives);
      this.score.textContent = String(campaign.score).padStart(4, '0');
      this.enemies.textContent = String(campaign.remaining);
      const active = campaign.pickups.active;
      const notes = [depotThreatened(world) ? 'Depot under fire!' : 'Wave ' + campaign.wave + '/3'];
      if (stage.objective)
        notes.unshift(
          (stage.objective.type === 'hold' ? 'Hold ' : 'Clear in ') +
            campaign.secondsLeft(world.tick) +
            's',
        );
      if (campaign.respawnAt !== null) notes.push('Respawning');
      else if (campaign.warning)
        notes.push(
          campaign.warning.kind === 4
            ? 'Dart · fast'
            : campaign.warning.kind === 5
              ? 'Siege · 2 HP'
              : 'Enemy arriving',
        );
      if (active) notes.push('Pickup: ' + PICKUP_LABELS[active.kind]);
      if (campaign.pickups.rapidUntil > world.tick) notes.push('Rapid fire');
      if (campaign.pickups.baseShieldUntil > world.tick) notes.push('Depot shield');
      const message = notes.join(' · ');
      if (this.note.textContent !== message) this.note.textContent = message;
    }
    this.canvas.dataset.playerShots = String(world.playerShots);
    this.canvas.dataset.tick = String(world.tick);
    this.canvas.dataset.playerX = player.x.toFixed(3);
    this.canvas.dataset.playerZ = player.z.toFixed(3);
    if (drawCalls !== undefined) {
      if (this.capture) {
        this.canvas.dataset.effectiveTier = tier;
        this.canvas.dataset.rendererDrawCalls = String(drawCalls);
      }
      if (document.documentElement.dataset.diagnostic === 'true')
        this.stats.textContent = tier.toUpperCase() + ' · ' + drawCalls + ' DC';
    }
  }
  /** Returns the keyboard to play: the live field, or the open overlay's main action. */
  focusPlay() {
    if (this.overlay.hidden) this.canvas.focus({ preventScroll: true });
    else this.resume.focus();
  }
  showPaused(value: boolean) {
    this.pause.textContent = value ? 'Resume' : 'Pause';
    this.pause.setAttribute('aria-pressed', String(value));
    this.overlay.hidden = !value;
    this.setOverlayKind('pause');
    this.overlayKicker.textContent = 'FIELD NOTES';
    this.returnMenu.hidden = !this.lab.hidden;
    this.returnMenu.textContent = 'End run / main menu';
    this.setFieldInert(value);
    this.overlayTitle.textContent = 'Paused';
    this.overlayText.textContent = 'The battlefield is resting.';
    this.resume.textContent = 'Resume';
    this.focusPlay();
  }
  showResult(campaign: Campaign) {
    const cleared = campaign.status === 'cleared';
    const final = campaign.practice || campaign.stage + 1 === STAGES.length;
    this.pause.textContent = 'Pause';
    this.pause.setAttribute('aria-pressed', 'true');
    this.overlay.hidden = false;
    const retry = campaign.practice
      ? 'Retry this field.'
      : 'Regroup at Meadow Depot and start a fresh run.';
    const summary = cleared
      ? campaign.practice
        ? 'Practice field secured.'
        : final
          ? 'Five fields secured. A little adventure to remember.'
          : 'One field secured. Your campaign continues.'
      : campaign.timedOut
        ? 'Time expired. ' + retry
        : retry;
    this.setOverlayKind(cleared ? 'win' : 'loss', summary, cleared && final && !campaign.practice);
    this.overlayKicker.textContent = cleared
      ? 'MISSION REPORT / SUCCESS'
      : 'MISSION REPORT / RETRY';
    this.returnMenu.hidden = !this.lab.hidden;
    this.returnMenu.textContent = 'Main menu';
    this.setFieldInert(true);
    this.overlayTitle.textContent = cleared
      ? final
        ? campaign.practice
          ? 'Practice complete'
          : 'Campaign complete'
        : 'Stage cleared'
      : 'Mission lost';
    this.overlayText.textContent = 'Score ' + campaign.score + ' · Lives ' + campaign.lives;
    this.resume.textContent = cleared && !final ? 'Next stage' : 'Play again';
    this.resume.focus();
  }
  showFailure(title: string, message: string) {
    this.loading.hidden = true;
    this.overlay.hidden = false;
    this.setOverlayKind('failure');
    this.overlayKicker.textContent = 'FIELD KIT / RECOVERY';
    this.returnMenu.hidden = true;
    this.setFieldInert(true);
    this.overlayTitle.textContent = title;
    this.overlayText.textContent = message;
    this.resume.textContent = 'Reload';
    this.resume.focus();
  }
  private setOverlayKind(kind: 'pause' | 'win' | 'loss' | 'failure', summary = '', finale = false) {
    if (this.overlay.dataset.kind !== kind) this.overlay.scrollTop = 0;
    this.overlay.dataset.kind = kind;
    this.overlay.dataset.finale = String(finale);
    this.resultSeal.hidden = !summary;
    this.resultSummary.hidden = !summary;
    this.resultSummary.textContent = summary;
  }
  private setFieldInert(value: boolean) {
    this.canvas.tabIndex = value ? -1 : 0;
    this.canvas.inert = value;
    document.querySelector<HTMLElement>('.controls')!.inert = value;
  }
  setControlsDisabled(value: boolean) {
    for (const c of [
      this.pause,
      this.restart,
      this.settings,
      this.quality,
      this.fixture,
      this.labQuality,
      this.startBench,
      ...document.querySelectorAll<HTMLButtonElement>('[data-dir],#fire'),
    ])
      c.disabled = value;
    // The stick surface itself is not a form control; inert removes its pointer input too.
    const stick = document.getElementById('stick');
    if (stick) {
      stick.inert = value;
      stick.classList.toggle('disabled', value);
    }
  }
  armReset(armed: boolean, prompt = 'Tap again') {
    this.restart.textContent = armed ? prompt : 'Reset';
    if (armed) this.restart.dataset.armed = 'true';
    else delete this.restart.dataset.armed;
    if (armed) this.restart.setAttribute('aria-label', prompt + ' to reset the run');
    else this.restart.removeAttribute('aria-label');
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
