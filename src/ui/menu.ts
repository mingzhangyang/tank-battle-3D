import type { CampaignProgress, Checkpoint } from '../app/progress';
// Original field-guide art uses authored map rows and the same palette as the 3D world.
import { bindEditor } from './editor';
import tokens from '../../art/design-tokens.json';
import { STAGES } from '../maps/campaign';
import type { MapDefinition } from '../maps/schema';
import { themeFor } from '../render/terrain-theme';

const NS = 'http://www.w3.org/2000/svg';

function node(id: string) {
  return document.getElementById(id)!;
}

function cover(stage: MapDefinition) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 164 145');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const rect = (x: number, y: number, w: number, h: number, fill: string, r = 0) => {
    const shape = document.createElementNS(NS, 'rect');
    for (const [key, value] of Object.entries({ x, y, width: w, height: h, fill, rx: r }))
      shape.setAttribute(key, String(value));
    svg.append(shape);
  };
  const p = tokens.palette,
    theme = themeFor(stage.id);
  const foundry = theme.finish === 'foundry';
  rect(11, 19, 142, 119, foundry ? p.ink : p.woodDark, 7);
  rect(9, 12, 142, 119, foundry ? p.steelDark : p.wood, 7);
  for (let z = 0; z < stage.height; z++) {
    for (let x = 0; x < stage.width; x++) {
      const left = 15 + x * 10,
        top = 17 + z * 8;
      const vertical = stage.paths?.columns?.includes(x);
      const path = vertical || stage.paths?.rows?.includes(z);
      rect(left, top, 10, 8, path ? theme.path : (x + z) % 2 ? theme.ground : theme.groundLight);
      const kind = stage.rows[z][x];
      if (path && kind === '.' && theme.finish !== 'pasture') {
        const stripe = foundry ? p.gold : p.wood;
        const alongX = foundry ? !vertical : vertical;
        rect(left, top, alongX ? 10 : 0.7, alongX ? 0.7 : 8, stripe);
      }
      if (kind === 'w') rect(left, top, 10, 8, p.water);
      if (kind === 'b' || kind === 's' || kind === 'A') {
        const dark = kind === 'b' ? p.brickDark : kind === 's' ? p.steelDark : p.friendlyDark;
        const light = kind === 'b' ? p.brickLight : kind === 's' ? p.steelLight : p.friendly;
        rect(left + 1, top, 8, 7, dark, 1.5);
        rect(left + 1, top - 1, 8, 5, light, 1.5);
      }
    }
  }
  const x = 15 + stage.playerSpawn.x * 10,
    y = 17 + stage.playerSpawn.z * 8;
  rect(x - 4, y - 3, 8, 7, p.track, 2);
  rect(x - 3, y - 4, 6, 6, p.friendly, 2);
  rect(x - 1, y - 6, 2, 5, p.cream, 1);
  return svg;
}

const descriptions = [
  'Wildflowers and dirt tracks around the depot.',
  'Timber walkways across a lily pond.',
  'Copper pipes and striped foundry lanes.',
  'Intercept cyan Darts before they close in.',
  'Hit purple Siege tanks twice during their windup.',
];

/** Full-page title and native settings retain focus containment and background inertness. */
export class Menu {
  private front = node('front-menu') as HTMLDialogElement;
  private settings = node('settings-dialog') as HTMLDialogElement;
  private home = node('home-screen');
  private editor = node('editor-screen');
  private guide = node('stage-screen');
  private resume = document.createElement('button');
  private leaving = false;
  constructor(
    signal: AbortSignal,
    start: (practice?: MapDefinition, checkpoint?: Checkpoint) => void,
    beforeSettings: () => void,
    private progress?: CampaignProgress,
  ) {
    node('home-art').append(cover(STAGES[0]));
    for (const [i, stage] of STAGES.entries()) {
      const card = document.createElement('article');
      card.className = 'stage-card';
      card.dataset.theme = stage.id;
      const step = document.createElement('span');
      step.className = 'menu-kicker';
      step.textContent = 'FIELD 0' + (i + 1);
      const title = document.createElement('h3');
      title.textContent = stage.name;
      const description = document.createElement('p');
      const goal = stage.objective;
      const order =
        goal?.type === 'hold'
          ? 'Hold for ' + goal.seconds + 's or clear all enemies.'
          : 'Clear 12 enemies' + (goal ? ' in ' + goal.seconds + 's' : '') + '.';
      description.textContent = order + ' ' + descriptions[i];
      const practice = document.createElement('button');
      practice.textContent = 'Practice';
      practice.setAttribute('aria-label', 'Practice ' + stage.name);
      practice.onclick = () => {
        this.leave();
        start(stage);
      };
      card.append(cover(stage), step, title, description, practice);
      node('stage-cards').append(card);
    }
    bindEditor(signal, (map) => {
      this.leave();
      start(map);
    });
    node('show-editor').addEventListener(
      'click',
      () => {
        this.home.hidden = true;
        this.editor.hidden = false;
        this.front.setAttribute('aria-labelledby', 'editor-title');
        this.front.scrollTop = 0;
        node('editor-title').focus({ preventScroll: true });
      },
      { signal },
    );
    node('editor-back').addEventListener('click', () => this.showHome(), { signal });
    this.resume.id = 'continue-campaign';
    this.resume.className = 'primary-button';
    this.resume.type = 'button';
    this.resume.addEventListener(
      'click',
      () => {
        const saved = this.progress?.checkpoint;
        if (!saved) return;
        this.leave();
        start(undefined, saved);
      },
      { signal },
    );
    const launch = () => {
      const saved = this.progress?.checkpoint;
      if (
        saved &&
        !window.confirm(
          'Start over and replace your checkpoint at ' + STAGES[saved.stage].name + '?',
        )
      )
        return;
      this.progress?.restart();
      this.leave();
      start();
    };
    for (const id of ['start-campaign', 'guide-start'])
      node(id).addEventListener('click', launch, { signal });
    node('show-stages').addEventListener('click', () => this.showGuide(), { signal });
    node('guide-back').addEventListener('click', () => this.showHome(), { signal });
    this.front.addEventListener(
      'cancel',
      (event) => {
        event.preventDefault();
        if (!this.guide.hidden || !this.editor.hidden) this.showHome();
      },
      { signal },
    );
    // Chrome closes a dialog on a repeated Escape even when cancel is prevented. Handle the
    // key first, and reopen the title if a close request still gets through (Android Back).
    window.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Escape' || event.isComposing || !this.open || this.settings.open) return;
        event.preventDefault();
        if (!event.repeat && this.home.hidden) this.showHome();
      },
      { signal },
    );
    this.front.addEventListener(
      'close',
      () => {
        if (!this.leaving && !this.front.open) this.showHome();
      },
      { signal },
    );
    const openSettings = () => {
      beforeSettings();
      if (!this.settings.open) this.settings.showModal();
    };
    for (const id of ['home-settings', 'settings-button'])
      node(id).addEventListener('click', openSettings, { signal });
  }
  get open() {
    return this.front.open;
  }
  /** Close the title on purpose, to start a field or show a failure. */
  private leave() {
    this.leaving = true;
    this.front.close();
  }
  showHome() {
    this.leaving = false;
    const start = node('start-campaign');
    const saved = this.progress?.checkpoint;
    start.classList.toggle('primary-button', !saved);
    if (saved) {
      this.resume.textContent = 'Continue · ' + STAGES[saved.stage].name;
      start.before(this.resume);
    } else this.resume.remove();
    if (this.progress && (this.progress.best || this.progress.sessionOnly)) {
      const stats = ['Best ' + this.progress.best];
      if (saved) stats.push('Score ' + saved.score, 'Lives ' + saved.lives);
      if (this.progress.sessionOnly) stats.push('Session only');
      node('campaign-best').textContent = stats.join(' · ');
    }
    this.editor.hidden = true;
    this.home.hidden = false;
    this.guide.hidden = true;
    this.front.setAttribute('aria-labelledby', 'front-title');
    if (!this.front.open) this.front.showModal();
    this.front.scrollTop = 0;
    (saved ? this.resume : start).focus();
  }
  private showGuide() {
    this.home.hidden = true;
    this.guide.hidden = false;
    this.front.setAttribute('aria-labelledby', 'guide-title');
    this.front.scrollTop = 0;
    node('guide-title').focus({ preventScroll: true });
  }
  close() {
    if (this.settings.open) this.settings.close();
    if (this.front.open) this.leave();
  }
}
