// Input aggregation: keyboard, the pointer stick/fire controls and focused-button keys all
// feed one Command. The simulation only ever sees read(); nothing here knows about Three.js.
import type { Command } from '../core/types';
import { FireButton, TouchStick } from './touch';

const DIRECTIONS: Record<string, number> = {
  ArrowUp: 0,
  KeyW: 0,
  ArrowRight: 1,
  KeyD: 1,
  ArrowDown: 2,
  KeyS: 2,
  ArrowLeft: 3,
  KeyA: 3,
};
const STICK = 'touch:stick';
const TRIGGER = 'touch:fire';

export class Input {
  /** Insertion-ordered: the most recently pressed direction wins. */
  private held = new Map<string, number>();
  private firing = new Set<string>();
  /** A trigger press survives until the simulation has read it once, so quick taps count. */
  private cancelFire = false;
  private firePending = false;
  private listeners = new AbortController();
  private stick: TouchStick | undefined;
  private fire: FireButton | undefined;
  constructor() {
    const signal = this.listeners.signal;
    window.addEventListener(
      'keydown',
      (e) => {
        // macOS sends no keyup for a letter released while Command is down.
        if (e.key === 'Meta') this.clear();
        // Browser and system shortcuts are not game input.
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        // Preserve native keyboard navigation and scrolling in modal menus.
        if (document.querySelector('dialog[open]')) return;
        if (
          e.target instanceof HTMLElement &&
          e.target.closest('input,select,button,textarea,a,[contenteditable]')
        )
          return;
        if (e.code in DIRECTIONS || e.code === 'Space') {
          e.preventDefault();
          if (e.repeat) return;
          if (e.code === 'Space') this.press(e.code);
          else this.held.set(e.code, DIRECTIONS[e.code]);
          this.sync();
        }
      },
      { signal },
    );
    window.addEventListener(
      'keyup',
      (e) => {
        this.held.delete(e.code);
        this.firing.delete(e.code);
        this.sync();
      },
      { signal },
    );
    const stick = document.getElementById('stick');
    if (stick)
      this.stick = new TouchStick(stick, signal, () => {
        this.held.delete(STICK);
        if (this.stick?.direction != null) this.held.set(STICK, this.stick.direction);
        this.sync();
      });
    const fire = document.getElementById('fire');
    if (fire)
      this.fire = new FireButton(fire, signal, (cancelled) => {
        if (cancelled && !this.fire?.held) {
          this.cancelFire = true;
          this.firePending = false;
        }
        if (this.fire?.held) this.press(TRIGGER);
        else this.firing.delete(TRIGGER);
        this.sync();
      });
    // Field controls are game surfaces: no long-press menus, callouts or text selection.
    const controls = document.querySelector('.controls');
    for (const type of ['contextmenu', 'selectstart', 'dragstart'] as const)
      controls?.addEventListener(type, (e) => e.preventDefault(), { signal });
    // Keyboard activation remains usable when a stick arrow or fire receives focus.
    for (const button of document.querySelectorAll<HTMLButtonElement>('[data-dir],#fire')) {
      const direction = button.dataset.dir === undefined ? null : Number(button.dataset.dir);
      const key = 'button:' + button.id + ':' + direction;
      const up = () => {
        this.held.delete(key);
        this.firing.delete(key);
        this.sync();
      };
      button.addEventListener(
        'keydown',
        (e) => {
          if (e.code !== 'Space' && e.code !== 'Enter') return;
          e.preventDefault();
          if (e.repeat) return;
          if (direction === null) this.press(key);
          else this.held.set(key, direction);
          this.sync();
        },
        { signal },
      );
      button.addEventListener(
        'keyup',
        (e) => {
          if (e.code !== 'Space' && e.code !== 'Enter') return;
          e.preventDefault();
          up();
        },
        { signal },
      );
      button.addEventListener('blur', up, { signal });
    }
    // Interruptions: app switch, tab hide, bfcache and rotation all drop every held input.
    const clear = () => this.clear();
    window.addEventListener('blur', clear, { signal });
    window.addEventListener('pagehide', clear, { signal });
    document.addEventListener('visibilitychange', clear, { signal });
    matchMedia('(orientation: portrait)').addEventListener('change', clear, { signal });
  }
  read(): Command {
    let direction: number | null = null;
    for (const d of this.held.values()) direction = d;
    const fire = this.firing.size > 0 || this.firePending;
    this.firePending = false;
    const cancelFire = this.cancelFire;
    this.cancelFire = false;
    return { direction, fire, cancelFire };
  }
  /** True while any source is holding a direction or the trigger. */
  get engaged() {
    return this.held.size > 0 || this.firing.size > 0;
  }
  clear() {
    // Forget captured pointers too: a finger that stays down must lift before it steers again.
    this.cancelFire = true;
    this.stick?.reset();
    this.fire?.reset();
    this.held.clear();
    this.firing.clear();
    this.firePending = false;
    this.sync();
  }
  dispose() {
    this.clear();
    this.listeners.abort();
  }
  private press(key: string) {
    if (!this.firing.has(key)) this.firePending = true;
    this.firing.add(key);
  }
  private sync() {
    const values = [...this.held.values()];
    const current = values.length ? values[values.length - 1] : null;
    for (const button of document.querySelectorAll<HTMLButtonElement>('[data-dir],#fire'))
      button.classList.toggle(
        'held',
        button.id === 'fire' ? this.firing.size > 0 : current === Number(button.dataset.dir),
      );
    const stick = document.getElementById('stick');
    if (stick) {
      const label = current === null ? 'idle' : String(current);
      if (stick.dataset.direction !== label) stick.dataset.direction = label;
    }
  }
}
