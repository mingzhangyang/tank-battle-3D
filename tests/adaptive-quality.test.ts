import { describe, expect, it } from 'vitest';
import { AdaptiveQuality } from '../src/app/adaptive-quality';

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
