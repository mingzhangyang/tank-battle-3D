import type { PresentationEvent } from '../core/types';
import { cueFor } from './events';
import { createMixer, type AudioOutput } from './mixer';
import { Music } from './score';
import { type AudioSettings, normalizeAudio, readAudio, saveAudio } from './settings';
import { type Cue, cooldown } from './sfx';

/** Presentation-only coordinator. Every Web Audio failure is contained here. */
export class AudioEngine {
  private output: AudioOutput | undefined;
  private failed = false;
  private active = false;
  private finished = false;
  private music = new Music();
  private last = new Map<Cue, number>();
  settings = readAudio();
  constructor(
    readonly enabled: boolean,
    private readonly factory: () => AudioOutput = createMixer,
  ) {}
  get available() {
    return this.enabled && !this.failed;
  }
  /** Diagnostic only: graph is ready and at least one unmuted bus is enabled. */
  get audible() {
    return Boolean(
      this.output?.ready && !this.settings.muted && (this.settings.music || this.settings.effects),
    );
  }
  private safely(fn: () => void) {
    try {
      fn();
    } catch {
      this.failed = true;
      this.park();
    }
  }
  /** Call synchronously from a trusted gesture, not from a timer or promise. */
  unlock() {
    const { muted, music, effects } = this.settings;
    if (!this.available || muted || (!music && !effects)) return;
    this.safely(() => {
      if (!this.output) {
        this.output = this.factory();
        this.output.levels(this.settings);
      }
      const output = this.output;
      if (output.ready) return;
      // Autoplay can leave resume pending until activation; retry on each eligible gesture.
      void output.resume().catch(() => {});
    });
  }
  configure(settings: AudioSettings) {
    const previous = this.settings;
    this.settings = normalizeAudio(settings);
    saveAudio(this.settings);
    this.safely(() => {
      this.output?.levels(this.settings);
      if (previous.muted !== this.settings.muted) {
        this.stop();
        return;
      }
      if (Boolean(previous.music) !== Boolean(this.settings.music)) {
        this.output?.stop('music');
        this.music.reset();
      }
      if (Boolean(previous.effects) !== Boolean(this.settings.effects)) {
        this.output?.stop('effects');
        this.last.clear();
      }
    });
  }
  setStage(stage: number) {
    this.safely(() => {
      this.stop();
      this.music.reset(stage);
      this.finished = false;
    });
  }
  setActive(active: boolean) {
    this.active = active;
    if (active) this.finished = false;
    if (!active) this.safely(() => this.stop());
  }
  private stop() {
    this.output?.stop();
    this.music.reset();
    this.last.clear();
  }
  /** Hidden tabs/BFCache/lab release the graph entirely; next gesture may recreate it. */
  park() {
    this.active = false;
    const output = this.output;
    this.output = undefined;
    this.music.reset();
    this.last.clear();
    try {
      output?.close();
    } catch {
      // A broken audio implementation cannot break the game.
    }
  }
  private play(cue: Cue, delay = 0) {
    const out = this.output;
    if (!out?.ready || this.settings.muted || !this.settings.effects) return;
    const now = out.now;
    if (now - (this.last.get(cue) ?? -Infinity) < cooldown(cue)) return;
    if (out.effect(cue, delay)) this.last.set(cue, now);
  }
  events(events: readonly PresentationEvent[]) {
    if (!this.active || this.settings.muted) return;
    this.safely(() => {
      if (!this.output?.ready) return;
      for (const event of events) this.play(cueFor(event));
    });
  }
  frame() {
    if (!this.active || this.settings.muted || !this.settings.music) return;
    this.safely(() => {
      if (this.output?.ready) this.music.pump(this.output);
    });
  }
  ui() {
    if (this.active) this.safely(() => this.play('ui'));
  }
  finish(won: boolean, critical?: 'depot-destroy' | 'defeat') {
    if (this.finished) return;
    this.finished = true;
    this.active = false;
    this.safely(() => {
      this.stop();
      if (critical) this.play(critical);
      this.play(won ? 'victory' : 'loss', critical ? 0.2 : 0);
    });
  }
}
