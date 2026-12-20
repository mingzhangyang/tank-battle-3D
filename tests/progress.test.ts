import { describe, it, expect, vi } from 'vitest';
import { CampaignProgress, PROGRESS_KEY } from '../src/app/progress';
import { STAGES } from '../src/maps/campaign';

const clear = { stage: 0, status: 'cleared', practice: false, score: 2150, lives: 2 } as const;
function fixture(initial: string | null = null) {
  let raw = initial;
  const store = {
    getItem: () => raw,
    setItem: vi.fn((key: string, value: string) => {
      expect(key).toBe(PROGRESS_KEY);
      raw = value;
    }),
  };
  return { load: () => new CampaignProgress(() => store), writes: store.setItem };
}
describe('campaign progress', () => {
  it('records only the next field start and updates best independently', () => {
    const { load, writes } = fixture();
    const run = load();
    run.record(clear);
    const resumed = load();
    expect(resumed.checkpoint).toEqual({ stage: 1, lives: 2, score: 2150 });
    resumed.record({ ...clear, status: 'playing', stage: 1, lives: 1, score: 2500 });
    resumed.record({ ...clear, status: 'playing', stage: 1, lives: 1, score: 2500 });
    expect(writes).toHaveBeenCalledTimes(2);
    expect(load().best).toBe(2500);
    expect(load().checkpoint).toEqual(resumed.checkpoint);
    resumed.record({ ...clear, status: 'lost', stage: 1, lives: 0 });
    expect(load().checkpoint).toBeUndefined();
    expect(load().best).toBe(2500);
  });
  it('protects progress in practice, clears on victory and restart', () => {
    const { load } = fixture();
    const run = load();
    run.record(clear);
    run.record({ ...clear, practice: true, stage: STAGES.length - 1, score: 9999 });
    expect(load().checkpoint?.stage).toBe(1);
    expect(load().best).toBe(2150);
    run.record({ ...clear, stage: STAGES.length - 1, score: 9000 });
    expect(load().checkpoint).toBeUndefined();
    run.record(clear);
    run.restart();
    expect(load().checkpoint).toBeUndefined();
    expect(load().best).toBe(9000);
  });
  it('rejects corrupt state and impossible checkpoints', () => {
    expect(fixture('{').load().checkpoint).toBeUndefined();
    for (const override of [
      { stage: 0 },
      { stage: 1.5 },
      { stage: STAGES.length },
      { lives: 4 },
      { lives: 0 },
      { score: -1 },
      { score: 999999 },
      { score: '100' },
    ]) {
      const run = fixture(
        JSON.stringify({ best: -1, checkpoint: { stage: 1, lives: 2, score: 2150, ...override } }),
      ).load();
      expect(run.checkpoint).toBeUndefined();
      expect(run.best).toBe(0);
    }
  });
  it('preserves a session checkpoint without storage access', () => {
    const run = new CampaignProgress(() => {
      throw Error('denied');
    });
    run.record(clear);
    expect(run.sessionOnly).toBe(true);
    expect(run.checkpoint?.stage).toBe(1);
  });
});
