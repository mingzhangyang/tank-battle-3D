import type { AudioSettings } from './settings';
import type { MusicOutput, Note } from './score';
import { type Cue, priority, SFX_LIMIT, synthesize } from './sfx';

export const MUSIC_LIMIT = 24;
const NOTE_PEAK = 0.025;
const MASTER_PEAK = 0.48;

export interface AudioOutput extends MusicOutput {
  readonly ready: boolean;
  resume(): Promise<void>;
  levels(settings: AudioSettings): void;
  effect(cue: Cue, delay?: number): boolean;
  stop(bus?: 'music' | 'effects'): void;
  close(): void;
}

type Voice = { source: AudioScheduledSourceNode; gain?: GainNode; priority: number };

/** Strict voice caps, with priority stealing for important effects. */
export class VoicePool<T> {
  private entries: { voice: T; priority: number }[] = [];
  constructor(
    readonly limit: number,
    private readonly release: (voice: T) => void,
  ) {}
  get size() {
    return this.entries.length;
  }
  reserve(voice: T, priority: number) {
    if (this.entries.length >= this.limit) {
      const victim = this.entries.findIndex((entry) => entry.priority < priority);
      if (victim < 0) return false;
      const [entry] = this.entries.splice(victim, 1);
      this.release(entry.voice);
    }
    this.entries.push({ voice, priority });
    return true;
  }
  ended(voice: T) {
    const i = this.entries.findIndex((entry) => entry.voice === voice);
    if (i >= 0) this.entries.splice(i, 1);
  }
  clear() {
    for (const entry of this.entries.splice(0)) this.release(entry.voice);
  }
}

function disconnect(voice: Voice) {
  voice.source.onended = null;
  try {
    voice.source.stop();
  } catch {
    // Already ended or never started.
  }
  voice.source.disconnect();
  voice.gain?.disconnect();
}

/** Separate buses, gentle ducking, bounded source amplitudes and final compressor. */
export class Mixer implements AudioOutput {
  private effects: GainNode;
  private music: GainNode;
  private duck: GainNode;
  private master: GainNode;
  private compressor: DynamicsCompressorNode;
  private cache = new Map<Cue, AudioBuffer>();
  private timbres = new Map<string, PeriodicWave>();
  private sfx = new VoicePool<Voice>(SFX_LIMIT, disconnect);
  private notes = new VoicePool<Voice>(MUSIC_LIMIT, disconnect);
  constructor(private context: AudioContext) {
    this.effects = context.createGain();
    this.music = context.createGain();
    this.duck = context.createGain();
    this.master = context.createGain();
    this.compressor = context.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 12;
    this.compressor.ratio.value = 6;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.18;
    this.master.gain.value = 0;
    this.effects.connect(this.master);
    this.music.connect(this.duck).connect(this.master);
    this.master.connect(this.compressor).connect(context.destination);
  }
  get ready() {
    return this.context.state === 'running';
  }
  get now() {
    return this.context.currentTime;
  }
  resume() {
    return this.context.resume();
  }
  levels(settings: AudioSettings) {
    this.effects.gain.setTargetAtTime(settings.effects, this.now, 0.015);
    this.music.gain.setTargetAtTime(settings.music, this.now, 0.015);
    this.master.gain.setTargetAtTime(settings.muted ? 0 : MASTER_PEAK, this.now, 0.015);
  }
  private start(pool: VoicePool<Voice>, voice: Voice, at: number) {
    if (!pool.reserve(voice, voice.priority)) {
      disconnect(voice);
      return false;
    }
    voice.source.onended = () => {
      pool.ended(voice);
      disconnect(voice);
    };
    voice.source.start(at);
    return true;
  }
  effect(cue: Cue, delay = 0) {
    let buffer = this.cache.get(cue);
    if (!buffer) {
      // The warm, low-bandwidth effects need no high-rate synthesis on a gameplay frame.
      const rate = 22050;
      const data = synthesize(cue, rate);
      buffer = this.context.createBuffer(1, data.length, rate);
      buffer.getChannelData(0).set(data);
      this.cache.set(cue, buffer);
    }
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.effects);
    const accepted = this.start(this.sfx, { source, priority: priority(cue) }, this.now + delay);
    if (accepted && priority(cue) >= 2) {
      const at = this.now + delay;
      this.duck.gain.cancelScheduledValues(at);
      this.duck.gain.setTargetAtTime(0.55, at, 0.025);
      this.duck.gain.setTargetAtTime(1, at + 0.22, 0.16);
    }
    return accepted;
  }
  private timbre(note: Note) {
    const key = note.track + ':' + note.wave;
    let wave = this.timbres.get(key);
    if (!wave) {
      // Hand-authored resonator partials: mellow wood, bell and plucked bass.
      const partials =
        note.track === 'lead'
          ? note.wave === 'triangle'
            ? [0, 1, 0.07, 0.24, 0.03, 0.08]
            : [0, 1, 0.19, 0.04, 0.11]
          : note.track === 'answer'
            ? [0, 1, 0.12, 0.08, 0.17]
            : note.track === 'bass'
              ? [0, 1, 0.16, 0.08]
              : [0, 1, 0.05, 0.03];
      wave = this.context.createPeriodicWave(
        new Float32Array(partials.length),
        Float32Array.from(partials),
      );
      this.timbres.set(key, wave);
    }
    return wave;
  }
  note(note: Note, start: number, beat: number) {
    const source = this.context.createOscillator();
    const gain = this.context.createGain();
    const duration = note.beats * beat;
    const frequency = 440 * Math.pow(2, (note.midi - 69) / 12);
    if (note.track === 'percussion') {
      source.type = 'sine';
      source.frequency.setValueAtTime(frequency, start);
      source.frequency.exponentialRampToValueAtTime(frequency * 0.42, start + 0.045);
    } else {
      source.setPeriodicWave(this.timbre(note));
      source.frequency.value = frequency;
    }
    source.connect(gain).connect(this.music);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(NOTE_PEAK * note.level, start + 0.009);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + Math.max(0.02, duration));
    gain.gain.linearRampToValueAtTime(0, start + Math.max(0.02, duration) + 0.008);
    if (this.start(this.notes, { source, gain, priority: 0 }, start))
      source.stop(start + Math.max(0.02, duration) + 0.01);
  }
  stop(bus?: 'music' | 'effects') {
    if (bus !== 'effects') this.notes.clear();
    if (bus !== 'music') {
      this.sfx.clear();
      this.duck.gain.cancelScheduledValues(this.now);
      this.duck.gain.setValueAtTime(1, this.now);
    }
  }
  close() {
    this.stop();
    this.cache.clear();
    this.timbres.clear();
    this.effects.disconnect();
    this.music.disconnect();
    this.duck.disconnect();
    this.master.disconnect();
    this.compressor.disconnect();
    if (this.context.state !== 'closed') void this.context.close().catch(() => {});
  }
}

export function createMixer(): AudioOutput {
  const Audio =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Audio) throw new Error('Web Audio unavailable');
  const context = new Audio();
  try {
    return new Mixer(context);
  } catch (error) {
    void context.close().catch(() => {});
    throw error;
  }
}
