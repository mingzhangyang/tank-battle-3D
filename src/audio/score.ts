// Original 16-bar, five-part miniature march. All parts share one eighth-note grid.
export type Track = 'lead' | 'answer' | 'harmony' | 'bass' | 'percussion';
export type Note = {
  track: Track;
  midi: number;
  beats: number;
  wave: OscillatorType;
  level: number;
};
export const SCORE_STEPS = 128;
export const bpm = (stage: number) => [112, 104, 120][stage] ?? 112;
const chords = [
  [48, 60, 64, 67], // C
  [53, 60, 65, 69], // F
  [50, 62, 65, 69], // Dm
  [55, 62, 65, 71], // G7
  [48, 60, 64, 67],
  [45, 60, 64, 69], // Am
  [53, 60, 65, 69],
  [55, 62, 65, 71],
];
const melody = [
  [72, 0, 76, 79, 76, 0, 74, 0],
  [72, 0, 77, 81, 79, 77, 0, 0],
  [74, 0, 77, 81, 77, 0, 76, 0],
  [74, 0, 71, 74, 79, 0, 0, 0],
  [72, 76, 0, 79, 84, 0, 79, 0],
  [81, 0, 76, 72, 76, 0, 0, 0],
  [77, 0, 81, 79, 77, 0, 74, 0],
  [71, 0, 74, 79, 74, 0, 71, 0],
];

/** The river uses lighter offbeats; the citadel uses lower, sturdier voicings. */
export function scoreStep(stage: number, position: number): Note[] {
  const step = ((position % SCORE_STEPS) + SCORE_STEPS) % SCORE_STEPS;
  const bar = Math.floor(step / 8);
  const slot = step % 8;
  const chord = chords[bar % 8];
  const river = stage === 1;
  const citadel = stage === 2;
  const notes: Note[] = [];
  const add = (track: Track, midi: number, beats: number, wave: OscillatorType, level: number) =>
    notes.push({ track, midi, beats, wave, level });
  const variation = bar >= 8;
  const phrase = melody[bar % 8];
  const lead = variation && slot === 6 && bar % 2 === 0 ? chord[2] + 12 : phrase[slot];
  if (lead) {
    add(
      'lead',
      lead - (citadel ? 12 : 0),
      slot % 2 ? 0.38 : 0.8,
      river ? 'sine' : 'triangle',
      1,
    );
  }
  if (slot === (river ? 3 : 5) || (bar >= 8 && slot === 7))
    add('answer', chord[slot === 7 ? 2 : 3] + 12, 0.42, 'sine', 0.55);
  if (slot === (river ? 1 : 0) || slot === (river ? 5 : 4))
    for (const pitch of chord.slice(1))
      add('harmony', pitch - (citadel ? 12 : 0), river ? 1.25 : 1.65, 'sine', 0.42);
  if (slot === 0 || slot === 4 || (citadel && slot === 6))
    add('bass', chord[0] - 12 + (slot === 4 ? 7 : 0), 0.75, 'triangle', 0.78);
  if (slot % 2 === 0 || (river && slot === 7))
    add('percussion', slot % 4 === 0 ? 35 : 79, 0.13, 'sine', citadel ? 0.65 : 0.4);
  return notes;
}

export interface MusicOutput {
  readonly now: number;
  note(note: Note, start: number, beat: number): void;
}

/** Audio-clock lookahead. No timers, no catch-up bursts after suspension or long frames. */
export class Music {
  private next = 0;
  private step = 0;
  private stage = 0;
  reset(stage = this.stage) {
    this.next = 0;
    this.step = 0;
    this.stage = stage;
  }
  pump(output: MusicOutput) {
    const beat = 60 / bpm(this.stage);
    const now = output.now;
    if (this.next < now) this.next = now + 0.025;
    for (let i = 0; i < 4 && this.next < now + 0.14; i++) {
      for (const note of scoreStep(this.stage, this.step)) output.note(note, this.next, beat);
      this.next += beat / 2;
      this.step = (this.step + 1) % SCORE_STEPS;
    }
  }
}
