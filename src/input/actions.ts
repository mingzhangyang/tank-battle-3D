import type { Command } from '../core/types';
export class Input {
  private held = new Map<string, number>();
  private firing = new Set<string>();
  private listeners = new AbortController();
  constructor() {
    const signal = this.listeners.signal;
    const directions: Record<string, number> = {
      ArrowUp: 0,
      KeyW: 0,
      ArrowRight: 1,
      KeyD: 1,
      ArrowDown: 2,
      KeyS: 2,
      ArrowLeft: 3,
      KeyA: 3,
    };
    window.addEventListener(
      'keydown',
      (e) => {
        // Preserve native keyboard navigation and scrolling in modal menus.
        if (document.querySelector('dialog[open]')) return;
        if (
          e.target instanceof HTMLElement &&
          e.target.closest('input,select,button,textarea,a,[contenteditable]')
        )
          return;
        if (e.code in directions || e.code === 'Space') {
          e.preventDefault();
          if (e.repeat) return;
          if (e.code === 'Space') this.firing.add(e.code);
          else this.held.set(e.code, directions[e.code]);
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
    for (const button of document.querySelectorAll<HTMLButtonElement>('[data-dir],#fire')) {
      const direction = button.dataset.dir === undefined ? null : Number(button.dataset.dir);
      const release = (e: PointerEvent) => {
        const key = 'p' + e.pointerId;
        this.held.delete(key);
        this.firing.delete(key);
        this.sync();
      };
      button.addEventListener(
        'pointerdown',
        (e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          button.setPointerCapture(e.pointerId);
          const key = 'p' + e.pointerId;
          if (direction === null) this.firing.add(key);
          else this.held.set(key, direction);
          this.sync();
        },
        { signal },
      );
      for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
        button.addEventListener(name, release, { signal });
      // Keyboard activation remains usable when a control receives focus.
      button.addEventListener(
        'keydown',
        (e) => {
          if (e.code !== 'Space' && e.code !== 'Enter') return;
          e.preventDefault();
          if (e.repeat) return;
          const key = 'button:' + button.id + ':' + direction;
          if (direction === null) this.firing.add(key);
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
          const key = 'button:' + button.id + ':' + direction;
          this.held.delete(key);
          this.firing.delete(key);
          this.sync();
        },
        { signal },
      );
      button.addEventListener(
        'blur',
        () => {
          const key = 'button:' + button.id + ':' + direction;
          this.held.delete(key);
          this.firing.delete(key);
          this.sync();
        },
        { signal },
      );
    }
    window.addEventListener('blur', () => this.clear(), { signal });
    document.addEventListener('visibilitychange', () => this.clear(), { signal });
  }
  read(): Command {
    let direction: number | null = null;
    for (const d of this.held.values()) direction = d;
    return { direction, fire: this.firing.size > 0 };
  }
  clear() {
    this.held.clear();
    this.firing.clear();
    this.sync();
  }
  dispose() {
    this.clear();
    this.listeners.abort();
  }
  private sync() {
    const values = [...this.held.values()];
    for (const button of document.querySelectorAll<HTMLButtonElement>('[data-dir],#fire'))
      button.classList.toggle(
        'held',
        button.id === 'fire' ? this.firing.size > 0 : values.includes(Number(button.dataset.dir)),
      );
  }
}
