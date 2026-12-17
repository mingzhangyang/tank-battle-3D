// Pointer-driven controls: one movement stick and one fire button, each owning its own
// pointer identities so two thumbs never interfere. Every exit path (up, cancel, lost
// capture, a pointer released elsewhere, explicit clear) forgets the pointer, so nothing
// can keep the tank moving or firing after the finger is gone.
import { knobOffset, stickDirection } from './stick';

function capture(element: Element, pointerId: number) {
  try {
    element.setPointerCapture(pointerId);
  } catch {
    // Synthetic or already-ended pointers cannot be captured; window listeners still release them.
  }
}

function release(element: Element, pointerId: number) {
  try {
    if (element.hasPointerCapture(pointerId)) element.releasePointerCapture(pointerId);
  } catch {
    // The pointer is already gone.
  }
}

export class TouchStick {
  direction: number | null = null;
  private pointer: number | null = null;
  private readonly base: HTMLElement;
  private readonly knob: HTMLElement;
  constructor(
    private readonly root: HTMLElement,
    signal: AbortSignal,
    private readonly changed: () => void,
  ) {
    this.base = root.querySelector<HTMLElement>('.stick-base') ?? root;
    this.knob = root.querySelector<HTMLElement>('.stick-knob') ?? root;
    root.addEventListener(
      'pointerdown',
      (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        // A second finger on the stick is ignored; the first thumb keeps ownership.
        if (this.pointer !== null) return;
        this.pointer = e.pointerId;
        capture(root, e.pointerId);
        root.dataset.active = 'true';
        this.track(e);
      },
      { signal },
    );
    root.addEventListener(
      'pointermove',
      (e) => {
        if (e.pointerId === this.pointer) this.track(e);
      },
      { signal },
    );
    const end = (e: PointerEvent) => {
      if (e.pointerId === this.pointer) this.reset();
    };
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      root.addEventListener(type, end, { signal });
    // If capture was refused, the release still reaches the window.
    for (const type of ['pointerup', 'pointercancel'] as const)
      window.addEventListener(type, end, { signal });
  }
  get active() {
    return this.pointer !== null;
  }
  reset() {
    const id = this.pointer;
    this.pointer = null;
    if (id !== null) release(this.root, id);
    delete this.root.dataset.active;
    this.knob.style.removeProperty('--kx');
    this.knob.style.removeProperty('--ky');
    if (this.direction !== null) {
      this.direction = null;
      this.changed();
    }
  }
  private track(e: PointerEvent) {
    // Measured per event: rotation, safe-area and layout changes never leave a stale centre.
    const rect = this.base.getBoundingClientRect();
    const radius = rect.width / 2;
    const dx = e.clientX - (rect.left + radius);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const travel = radius - this.knob.offsetWidth / 2;
    const knob = knobOffset(dx, dy, Math.max(0, travel));
    this.knob.style.setProperty('--kx', knob.x.toFixed(1) + 'px');
    this.knob.style.setProperty('--ky', knob.y.toFixed(1) + 'px');
    const next = stickDirection(dx, dy, radius, this.direction);
    if (next !== this.direction) {
      this.direction = next;
      this.changed();
    }
  }
}

export class FireButton {
  private pointers = new Set<number>();
  constructor(
    private readonly button: HTMLElement,
    signal: AbortSignal,
    private readonly changed: (cancelled?: boolean) => void,
  ) {
    button.addEventListener(
      'pointerdown',
      (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        capture(button, e.pointerId);
        this.pointers.add(e.pointerId);
        this.changed();
      },
      { signal },
    );
    const end = (e: PointerEvent) => {
      if (this.pointers.delete(e.pointerId)) this.changed(e.type !== 'pointerup');
    };
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      button.addEventListener(type, end, { signal });
    for (const type of ['pointerup', 'pointercancel'] as const)
      window.addEventListener(type, end, { signal });
  }
  get held() {
    return this.pointers.size > 0;
  }
  reset() {
    const ids = [...this.pointers];
    this.pointers.clear();
    for (const id of ids) release(this.button, id);
    if (ids.length) this.changed();
  }
}
