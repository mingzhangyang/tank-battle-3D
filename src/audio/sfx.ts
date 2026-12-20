// Original tactile sound recipes: rounded resonators, soft chirps and filtered grain.
type Layer = {
  hz: number;
  end: number;
  duration: number;
  level: number;
  noise?: number;
  delay?: number;
};
const tone = (
  hz: number,
  end: number,
  duration: number,
  level = 1,
  noise = 0,
  delay = 0,
): Layer => ({ hz, end, duration, level, noise, delay });

const recipes = {
  'fire-player': [tone(340, 125, 0.13), tone(980, 510, 0.045, 0.3, 0.25)],
  'fire-pip': [tone(560, 230, 0.09), tone(1350, 830, 0.035, 0.22, 0.15)],
  'fire-bolt': [tone(275, 108, 0.15), tone(650, 310, 0.055, 0.35, 0.3)],
  'fire-bastion': [tone(170, 75, 0.22), tone(410, 170, 0.09, 0.3, 0.4)],
  // Dart chirps upwards on release. Siege follows its low thump with a breech clack.
  'fire-dart': [tone(780, 285, 0.075), tone(930, 1490, 0.045, 0.33, 0.08, 0.025)],
  'fire-siege': [
    tone(135, 58, 0.28),
    tone(325, 125, 0.13, 0.6, 0.4),
    tone(520, 305, 0.06, 0.3, 0.58, 0.105),
  ],
  brick: [tone(470, 220, 0.08, 1, 0.35)],
  'brick-break': [
    tone(380, 160, 0.1, 1, 0.4),
    tone(740, 360, 0.08, 0.42, 0.55, 0.05),
    tone(290, 135, 0.09, 0.3, 0.6, 0.11),
  ],
  steel: [tone(900, 720, 0.17), tone(1470, 1080, 0.07, 0.26)],
  tank: [tone(310, 175, 0.09, 1, 0.2)],
  armor: [tone(240, 115, 0.17), tone(610, 480, 0.12, 0.35, 0.3)],
  shield: [tone(523, 784, 0.2), tone(1047, 1047, 0.13, 0.25, 0, 0.035)],
  defeat: [
    tone(210, 65, 0.3, 1, 0.25),
    tone(420, 150, 0.19, 0.4, 0.5, 0.055),
    tone(170, 95, 0.13, 0.3, 0.4, 0.18),
  ],
  depot: [tone(290, 160, 0.13, 1, 0.25)],
  'depot-damage': [tone(205, 85, 0.25), tone(420, 190, 0.14, 0.45, 0.32)],
  'depot-destroy': [
    tone(150, 48, 0.42, 1, 0.35),
    tone(320, 90, 0.27, 0.45, 0.45, 0.08),
    tone(100, 65, 0.22, 0.35, 0.25, 0.19),
  ],
  pickup: [
    tone(523, 523, 0.15),
    tone(659, 659, 0.15, 0.8, 0, 0.09),
    tone(784, 784, 0.22, 0.8, 0, 0.18),
  ],
  spawn: [tone(330, 390, 0.15), tone(494, 494, 0.16, 0.65, 0, 0.09)],
  wave: [
    tone(392, 392, 0.16),
    tone(523, 523, 0.2, 0.8, 0, 0.12),
    tone(659, 659, 0.25, 0.7, 0, 0.24),
  ],
  victory: [
    tone(523, 523, 0.22),
    tone(659, 659, 0.22, 0.8, 0, 0.13),
    tone(784, 784, 0.23, 0.8, 0, 0.26),
    tone(1047, 1047, 0.42, 0.75, 0, 0.39),
    tone(523, 523, 0.42, 0.35, 0, 0.39),
    tone(659, 659, 0.42, 0.35, 0, 0.39),
  ],
  loss: [
    tone(440, 440, 0.24),
    tone(349, 349, 0.28, 0.85, 0, 0.19),
    tone(294, 294, 0.44, 0.75, 0, 0.39),
    tone(220, 220, 0.44, 0.35, 0, 0.39),
  ],
  ui: [tone(660, 470, 0.065, 1, 0.1)],
} satisfies Record<string, Layer[]>;

export type Cue = keyof typeof recipes;
export const SFX_PEAK = 0.11;
export const SFX_LIMIT = 10;

export function priority(cue: Cue) {
  if (cue === 'victory' || cue === 'loss' || cue === 'depot-destroy') return 3;
  if (cue === 'defeat' || cue === 'depot-damage' || cue === 'pickup' || cue === 'wave') return 2;
  if (cue === 'fire-player' || cue === 'armor' || cue === 'shield') return 1;
  return 0;
}

export function cooldown(cue: Cue) {
  return priority(cue) >= 2 ? 0.1 : cue === 'fire-player' ? 0.045 : 0.075;
}

/** Generates normalized mono PCM; local seeded noise, no Math.random or simulation RNG. */
export function synthesize(cue: Cue, rate: number) {
  const layers: Layer[] = recipes[cue];
  const length = Math.ceil(Math.max(...layers.map((l) => l.duration + (l.delay ?? 0))) * rate);
  const samples = new Float32Array(length);
  let random = 0x517293a1;
  for (const layer of layers) {
    let phase = 0;
    let grain = 0;
    const offset = Math.round((layer.delay ?? 0) * rate);
    const count = Math.min(length - offset, Math.round(layer.duration * rate));
    for (let i = 0; i < count; i++) {
      const t = i / rate;
      const p = t / layer.duration;
      const hz = layer.hz * Math.pow(layer.end / layer.hz, p);
      phase += (2 * Math.PI * hz) / rate;
      random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
      grain += (random / 2147483648 - 1 - grain) * 0.16;
      const envelope = Math.min(1, t / 0.006) * Math.pow(1 - p, 2.5);
      const resonator = Math.sin(phase) + 0.16 * Math.sin(phase * 2.01);
      samples[offset + i] += (resonator + grain * (layer.noise ?? 0)) * envelope * layer.level;
    }
  }
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  if (peak > 0) for (let i = 0; i < samples.length; i++) samples[i] *= SFX_PEAK / peak;
  return samples;
}
