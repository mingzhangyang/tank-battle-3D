import type { AudioEngine } from '../audio/engine';

/** Sound controls share the native settings dialog with graphics quality. */
export function bindAudio(engine: AudioEngine, signal: AbortSignal, capture = false) {
  const panel = document.querySelector<HTMLElement>('#audio-settings')!;
  const mute = document.querySelector<HTMLInputElement>('#audio-mute')!;
  const music = document.querySelector<HTMLInputElement>('#music-volume')!;
  const effects = document.querySelector<HTMLInputElement>('#effects-volume')!;
  panel.hidden = !engine.enabled && !capture;
  mute.checked = engine.settings.muted;
  music.value = String(Math.round(engine.settings.music * 100));
  effects.value = String(Math.round(engine.settings.effects * 100));
  if (!engine.enabled) {
    for (const input of [mute, music, effects]) input.disabled = true;
    return;
  }
  const configure = () => {
    engine.configure({
      muted: mute.checked,
      music: Number(music.value) / 100,
      effects: Number(effects.value) / 100,
    });
    engine.ui();
  };
  mute.addEventListener('change', configure, { signal });
  music.addEventListener('input', configure, { signal });
  effects.addEventListener('input', configure, { signal });
  const gesture = (event: Event) => {
    if (!event.isTrusted || document.hidden) return;
    // Touch autoplay permission normally arrives at pointerup, not pointerdown.
    if (event.type === 'pointerdown' && (event as PointerEvent).pointerType !== 'mouse') return;
    if (event.type === 'keydown') {
      const key = event as KeyboardEvent;
      if (key.repeat || key.key === 'Escape') return;
    }
    // Trusted events alone do not guarantee transient user activation.
    if (navigator.userActivation && !navigator.userActivation.isActive) return;
    engine.unlock();
  };
  for (const type of ['pointerdown', 'pointerup', 'keydown', 'click']) {
    window.addEventListener(type, gesture, { signal, capture: true });
  }
  // The change event can unmute after the capture-phase click; retry within the gesture.
  for (const input of [mute, music, effects]) {
    input.addEventListener('change', gesture, { signal });
  }
}
