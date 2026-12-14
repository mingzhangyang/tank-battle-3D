// Versioned, failure-tolerant local preferences. Never touches gameplay state.
export type AudioSettings = { muted: boolean; music: number; effects: number };
export const AUDIO_KEY = 'pocket-battlefield.audio.v1';
export const DEFAULT_AUDIO: Readonly<AudioSettings> = { muted: false, music: 0.45, effects: 0.8 };

function volume(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(1, Math.max(0, value))
    : fallback;
}

export function normalizeAudio(value: unknown): AudioSettings {
  const v = (value && typeof value === 'object' ? value : {}) as Partial<AudioSettings>;
  return {
    muted: typeof v.muted === 'boolean' ? v.muted : DEFAULT_AUDIO.muted,
    music: volume(v.music, DEFAULT_AUDIO.music),
    effects: volume(v.effects, DEFAULT_AUDIO.effects),
  };
}

export function readAudio(): AudioSettings {
  try {
    return normalizeAudio(JSON.parse(localStorage.getItem(AUDIO_KEY) ?? 'null'));
  } catch {
    return normalizeAudio(null);
  }
}

export function saveAudio(value: AudioSettings) {
  try {
    localStorage.setItem(AUDIO_KEY, JSON.stringify(normalizeAudio(value)));
  } catch {
    // Private browsing, denied storage and quota failures must not prevent play.
  }
}
