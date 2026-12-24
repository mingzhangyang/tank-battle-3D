import { describe, expect, it } from 'vitest';
import { AdaptiveQuality } from '../src/app/adaptive-quality';
import type { Tier } from '../src/render/quality';

describe('adaptive quality hysteresis', () => {
  it('ignores single spikes and steps down after sustained slow frames', () => {
    const q = new AdaptiveQuality('high');
    expect(q.sample(200, 'high')).toBeNull();
    let next = null;
    for (let i = 0; i < 200 && !next; i++) next = q.sample(25, 'high');
    expect(next).toBe('balanced');
  });
  it('steps up only after sustained fast frames and never above the initial tier', () => {
    const q = new AdaptiveQuality('balanced');
    let next = null;
    for (let i = 0; i < 2000 && !next; i++) next = q.sample(10, 'low');
    expect(next).toBe('balanced');
    q.reset();
    for (let i = 0; i < 2000; i++) expect(q.sample(10, 'balanced')).toBeNull();
  });
});

it('does not downgrade on one suspension or promote to high at a sustained 45 fps', () => {
  const q = new AdaptiveQuality('high');
  expect(q.sample(3500, 'high')).toBeNull();
  q.reset();
  for (let i = 0; i < 800; i++) expect(q.sample(22, 'balanced')).toBeNull();
  let next = null;
  for (let i = 0; i < 800 && !next; i++) next = q.sample(16.7, 'balanced');
  expect(next).toBe('high');
});

describe('adaptive quality on a device between two tiers', () => {
  /** Plays five minutes at a fixed frame time per tier; returns every tier switch. */
  const play = (q: AdaptiveQuality, cost: Record<Tier, number>, tier: Tier) => {
    const switches: Tier[] = [];
    for (let t = 0; t < 300_000; t += cost[tier]) {
      const next = q.sample(cost[tier], tier);
      if (!next) continue;
      switches.push((tier = next));
      q.reset();
    }
    return switches;
  };
  const midRange = { high: 25, balanced: 16.7, low: 16.7 };

  it('retries a failed tier once, then settles', () => {
    const q = new AdaptiveQuality('high');
    expect(play(q, midRange, 'high')).toEqual(['balanced', 'high', 'balanced']);
    expect(play(q, midRange, 'balanced')).toEqual([]);
    const phone = new AdaptiveQuality('balanced');
    expect(play(phone, { high: 90, balanced: 45, low: 22 }, 'balanced')).toEqual([
      'low',
      'balanced',
      'low',
    ]);
  });
  it('recovers from one slow spell and forgets failures when the player picks again', () => {
    const q = new AdaptiveQuality('high');
    for (let i = 0; i < 200; i++) q.sample(25, 'high');
    q.reset();
    expect(play(q, { high: 16.7, balanced: 16.7, low: 16.7 }, 'balanced')).toEqual(['high']);
    play(q, midRange, 'high');
    q.restart();
    expect(play(q, midRange, 'high')).toEqual(['balanced', 'high', 'balanced']);
  });
});
