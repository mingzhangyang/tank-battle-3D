import { describe, expect, it, vi } from 'vitest';
import { AudioEngine } from '../src/audio/engine';
import { cueFor } from '../src/audio/events';
import { type AudioOutput, Mixer, VoicePool } from '../src/audio/mixer';
import { Music, SCORE_STEPS, scoreStep } from '../src/audio/score';
import { normalizeAudio } from '../src/audio/settings';
import { SFX_PEAK, synthesize } from '../src/audio/sfx';
import { World } from '../src/core/world';

function output() {
  return {
    ready: true as boolean,
    now: 1,
    resume: vi.fn(async () => {}),
    levels: vi.fn(),
    effect: vi.fn(() => true),
    note: vi.fn(),
    stop: vi.fn(),
    close: vi.fn(),
  } satisfies AudioOutput;
}

describe('T4.4 original audio', () => {
  it('maps semantic contacts, archetypes and progression to distinct cues', () => {
    expect([0, 1, 2, 3, 4, 5].map((tankKind) => cueFor({ type: 'shot', tankKind }))).toEqual([
      'fire-player',
      'fire-pip',
      'fire-bolt',
      'fire-bastion',
      'fire-dart',
      'fire-siege',
    ]);
    expect(cueFor({ type: 'contact', material: 'b', outcome: 'break' })).toBe('brick-break');
    expect(cueFor({ type: 'contact', material: 's', outcome: 'hit' })).toBe('steel');
    expect(cueFor({ type: 'contact', material: 'tank', outcome: 'damage' })).toBe('armor');
    expect(cueFor({ type: 'contact', material: 'tank', outcome: 'shield' })).toBe('shield');
    expect(cueFor({ type: 'contact', material: 'tank', outcome: 'destroy' })).toBe('defeat');
    expect(cueFor({ type: 'contact', material: 'A', outcome: 'destroy' })).toBe('depot-destroy');
    expect(cueFor({ type: 'contact', material: 'A', outcome: 'damage' })).toBe('depot-damage');
    expect(cueFor({ type: 'pickup' })).toBe('pickup');
    expect(cueFor({ type: 'spawn' })).toBe('spawn');
    expect(cueFor({ type: 'wave' })).toBe('wave');
  });

  it('bounds PCM peaks and creates repeatable, different original sounds', () => {
    const a = synthesize('fire-player', 44100);
    expect(a).toEqual(synthesize('fire-player', 44100));
    expect(a).not.toEqual(synthesize('fire-pip', 44100));
    expect(a[0]).toBe(0);
    expect(
      a.every((sample) => Number.isFinite(sample) && Math.abs(sample) <= SFX_PEAK + 1e-7),
    ).toBe(true);
  });

  it('gives Dart a short chirp and Siege a longer tail than their earlier stand-ins', () => {
    const dart = synthesize('fire-dart', 48000);
    const siege = synthesize('fire-siege', 48000);
    expect(dart.length).toBeLessThan(synthesize('fire-pip', 48000).length);
    expect(siege.length).toBeGreaterThan(synthesize('fire-bastion', 48000).length);
    for (const samples of [dart, siege]) {
      expect(samples.every((s) => Number.isFinite(s) && Math.abs(s) <= SFX_PEAK + 1e-7)).toBe(true);
      expect(samples.some((s) => Math.abs(s) > 0.1)).toBe(true);
    }
  });

  it('uses five coordinated tracks, loops and varies orchestration by stage', () => {
    const tracks = new Set<string>();
    for (let step = 0; step < SCORE_STEPS; step++)
      for (const note of scoreStep(0, step)) tracks.add(note.track);
    expect(tracks.size).toBe(5);
    expect(scoreStep(0, SCORE_STEPS)).toEqual(scoreStep(0, 0));
    expect(scoreStep(0, 0)).not.toEqual(scoreStep(1, 0));
    expect(scoreStep(1, 0)).not.toEqual(scoreStep(2, 0));
    const out = output();
    const music = new Music();
    music.pump(out);
    const before = out.note.mock.calls.length;
    out.now = 100;
    music.pump(out);
    expect(out.note.mock.calls.length - before).toBeLessThan(10);
  });

  it('caps voices, steals only lower priorities and clears them on stop', () => {
    const release = vi.fn();
    const pool = new VoicePool<string>(2, release);
    expect(pool.reserve('a', 0)).toBe(true);
    expect(pool.reserve('b', 1)).toBe(true);
    expect(pool.reserve('c', 0)).toBe(false);
    expect(pool.reserve('d', 3)).toBe(true);
    expect(release).toHaveBeenCalledWith('a');
    expect(pool.size).toBe(2);
    pool.ended('a');
    expect(pool.size).toBe(2);
    pool.clear();
    expect(pool.size).toBe(0);
    expect(release).toHaveBeenCalledTimes(3);
  });

  it('creates no graph until unlock and none in the laboratory', () => {
    const out = output();
    const factory = vi.fn(() => out);
    const lab = new AudioEngine(false, factory);
    lab.unlock();
    lab.frame();
    const audio = new AudioEngine(true, factory);
    audio.setActive(true);
    audio.frame();
    expect(factory).not.toHaveBeenCalled();
    audio.unlock();
    expect(factory).toHaveBeenCalledTimes(1);
    audio.unlock();
    expect(factory).toHaveBeenCalledTimes(1);
    audio.frame();
    expect(out.note).toHaveBeenCalled();
    audio.park();
    expect(out.close).toHaveBeenCalledTimes(1);
  });

  it('retries a pending resume on another gesture without recreating the graph', async () => {
    const out = output();
    out.ready = false;
    out.resume.mockImplementationOnce(() => new Promise<void>(() => {}));
    out.resume.mockImplementationOnce(async () => {
      out.ready = true;
    });
    const factory = vi.fn(() => out);
    const audio = new AudioEngine(true, factory);
    audio.setActive(true);
    audio.unlock();
    audio.frame();
    expect(out.note).not.toHaveBeenCalled();
    audio.unlock();
    await Promise.resolve();
    audio.unlock();
    audio.frame();
    expect(out.resume).toHaveBeenCalledTimes(2);
    expect(factory).toHaveBeenCalledTimes(1);
    expect(out.note).toHaveBeenCalled();
    audio.park();
    expect(out.close).toHaveBeenCalledTimes(1);
  });

  it('preserves the music schedule across both effects zero crossings', () => {
    const out = output();
    const audio = new AudioEngine(true, () => out);
    audio.configure({ muted: false, music: 0.45, effects: 0.8 });
    audio.unlock();
    audio.setActive(true);
    audio.frame();
    audio.events([{ type: 'pickup' }]);
    const count = out.note.mock.calls.length;
    expect(count).toBeGreaterThan(0);
    out.now = 1.2;
    audio.configure({ ...audio.settings, effects: 0 });
    audio.events([{ type: 'wave' }]);
    expect(out.effect).toHaveBeenCalledTimes(1);
    audio.frame();
    expect(out.note).toHaveBeenCalledTimes(count);
    out.now = 1.5;
    audio.configure({ ...audio.settings, effects: 0.8 });
    audio.frame();
    expect(out.note.mock.calls.slice(count).map(([note]) => note)).toEqual(scoreStep(0, 2));
    expect(out.stop.mock.calls).toEqual([['effects'], ['effects']]);
  });

  it('preserves effect throttles and scheduled terminal cues across music zero crossings', () => {
    const out = output();
    const audio = new AudioEngine(true, () => out);
    audio.configure({ muted: false, music: 0.45, effects: 0.8 });
    audio.unlock();
    audio.setActive(true);
    audio.events([{ type: 'pickup' }]);
    audio.configure({ ...audio.settings, music: 0 });
    audio.events([{ type: 'pickup' }]);
    audio.configure({ ...audio.settings, music: 0.45 });
    audio.events([{ type: 'pickup' }]);
    expect(out.effect).toHaveBeenCalledTimes(1);
    expect(out.stop.mock.calls).toEqual([['music'], ['music']]);
    audio.finish(false, 'depot-destroy');
    expect(out.effect).toHaveBeenLastCalledWith('loss', 0.2);
    out.stop.mockClear();
    audio.configure({ ...audio.settings, music: 0 });
    audio.configure({ ...audio.settings, music: 0.45 });
    expect(out.stop.mock.calls).toEqual([['music'], ['music']]);
    expect(out.effect).toHaveBeenCalledTimes(3);
  });

  it('stops only the selected mixer voice pool and cancels ducking only with effects', () => {
    const param = () => ({
      value: 0,
      setTargetAtTime: vi.fn(),
      setValueAtTime: vi.fn(),
      cancelScheduledValues: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
    });
    const node = () => ({ connect: vi.fn().mockReturnThis(), disconnect: vi.fn() });
    const gain = () => ({ ...node(), gain: param() });
    const source = () => ({ ...node(), start: vi.fn(), stop: vi.fn() });
    const effect = source();
    const note = { ...source(), frequency: param() };
    const gains = [gain(), gain(), gain(), gain()];
    let index = 0;
    const context = {
      currentTime: 1,
      createGain: () => gains[index++] ?? gain(),
      createDynamicsCompressor: () => ({
        ...node(),
        threshold: param(),
        knee: param(),
        ratio: param(),
        attack: param(),
        release: param(),
      }),
      createBuffer: (_channels: number, length: number) => ({
        getChannelData: () => new Float32Array(length),
      }),
      createBufferSource: () => effect,
      createOscillator: () => note,
    } as unknown as AudioContext;
    const mixer = new Mixer(context);
    mixer.effect('victory', 0.2);
    mixer.note({ track: 'percussion', midi: 35, beats: 0.13, wave: 'sine', level: 1 }, 1.1, 0.5);
    const duck = gains[2].gain;
    duck.cancelScheduledValues.mockClear();
    note.stop.mockClear(); // Ignore the note's normal scheduled end.
    mixer.stop('music');
    expect(note.stop).toHaveBeenCalledTimes(1);
    expect(effect.stop).not.toHaveBeenCalled();
    expect(duck.cancelScheduledValues).not.toHaveBeenCalled();
    mixer.note({ track: 'percussion', midi: 35, beats: 0.13, wave: 'sine', level: 1 }, 1.1, 0.5);
    note.stop.mockClear();
    mixer.stop('effects');
    expect(effect.stop).toHaveBeenCalledTimes(1);
    expect(note.stop).not.toHaveBeenCalled();
    expect(duck.cancelScheduledValues).toHaveBeenCalledWith(1);
    mixer.stop();
    expect(note.stop).toHaveBeenCalledTimes(1);
  });

  it('throttles repeats, drops paused events, resets and plays a terminal cue once', () => {
    const out = output();
    const audio = new AudioEngine(true, () => out);
    audio.unlock();
    audio.setActive(true);
    const fire = { type: 'shot', tankKind: 0 } as const;
    audio.events([fire, fire]);
    expect(out.effect).toHaveBeenCalledTimes(1);
    audio.setActive(false);
    audio.events([fire]);
    expect(out.effect).toHaveBeenCalledTimes(1);
    expect(out.stop).toHaveBeenCalled();
    audio.setStage(2);
    audio.setActive(true);
    audio.events([fire]);
    expect(out.effect).toHaveBeenCalledTimes(2);
    audio.finish(false, 'depot-destroy');
    expect(out.effect).toHaveBeenLastCalledWith('loss', 0.2);
    const count = out.effect.mock.calls.length;
    audio.finish(false, 'depot-destroy');
    expect(out.effect).toHaveBeenCalledTimes(count);
    audio.frame();
    expect(out.note).not.toHaveBeenCalled();
  });

  it('normalizes settings and fails closed when audio is unavailable', () => {
    expect(normalizeAudio({ muted: true, music: Infinity, effects: -2 })).toEqual({
      muted: true,
      music: 0.45,
      effects: 0,
    });
    const audio = new AudioEngine(true, () => {
      throw new Error('denied');
    });
    expect(() => audio.unlock()).not.toThrow();
    expect(audio.available).toBe(false);
    const out = output();
    const muted = new AudioEngine(true, () => out);
    muted.configure({ muted: true, music: 0.3, effects: 0.5 });
    muted.unlock();
    muted.setActive(true);
    muted.events([{ type: 'pickup' }]);
    expect(out.effect).not.toHaveBeenCalled();
  });

  it('reports actual shield, depot damage and pickup outcomes in campaign ticks', () => {
    const world = new World(1, 0, {
      rules: 'campaign',
      presentation: true,
      controller: { spawn() {}, update() {} },
    });
    const campaign = world.campaign!;
    const command = { direction: null, fire: false };
    // The depot occupies (6, 12); a southbound projectile crosses its north face.
    campaign.pickups.baseShieldUntil = 60;
    const hitDepot = () => {
      world.bullets.push({ id: 999, x: 6.5, z: 11.95, dir: 2, team: 'enemy' });
      world.step(command);
    };
    hitDepot();
    expect(world.baseHp).toBe(3);
    expect(world.feedback).toContainEqual({ type: 'contact', material: 'A', outcome: 'shield' });
    campaign.pickups.baseShieldUntil = 0;
    hitDepot();
    expect(world.baseHp).toBe(2);
    expect(world.feedback).toContainEqual({ type: 'contact', material: 'A', outcome: 'damage' });
    campaign.pickups.active = {
      x: world.player.x,
      z: world.player.z,
      kind: 'repair',
      expires: world.tick + 20,
    };
    world.step(command);
    expect(world.baseHp).toBe(3);
    expect(world.feedback).toContainEqual({ type: 'pickup' });
    campaign.pickups.active = {
      x: world.player.x,
      z: world.player.z,
      kind: 'repair',
      expires: world.tick + 1,
    };
    world.step(command);
    expect(world.feedback).not.toContainEqual({ type: 'pickup' });
  });

  it('opt-in presentation events leave deterministic state and old events unchanged', () => {
    const silent = new World(1, 6, { rules: 'training' });
    const observed = new World(1, 6, { rules: 'training', presentation: true });
    let heard = 0;
    for (let i = 0; i < 240; i++) {
      const command = { direction: null, fire: true };
      silent.step(command);
      observed.step(command);
      expect(observed.events).toEqual(silent.events);
      expect(observed.tanks).toEqual(silent.tanks);
      expect(observed.bullets).toEqual(silent.bullets);
      heard += observed.feedback?.length ?? 0;
    }
    expect(heard).toBeGreaterThan(0);
    expect(silent.feedback).toBeUndefined();
  });
});
