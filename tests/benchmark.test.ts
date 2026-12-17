import { afterEach, describe, expect, it, vi } from 'vitest';
import { Benchmark } from '../src/app/benchmark';
import type { World } from '../src/core/world';
import type { Battlefield } from '../src/render/battlefield';

vi.mock('../src/render/quality', () => ({
  TIERS: { balanced: { drawCalls: 200, visibleTriangles: 100000, particles: 100 } },
}));
afterEach(() => vi.unstubAllGlobals());

function setup() {
  vi.stubGlobal('document', { hidden: false });
  vi.stubGlobal('innerWidth', 800);
  vi.stubGlobal('innerHeight', 600);
  vi.stubGlobal('devicePixelRatio', 1);
  vi.stubGlobal('navigator', { userAgent: 'test', platform: 'test', hardwareConcurrency: 1 });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  const world = { tick: 0, shots: 0, brickHits: 0, bullets: [], tanks: [] } as unknown as World;
  const scene = {
    renderer: {
      domElement: { width: 800, height: 600 },
      info: { render: { calls: 1, triangles: 2 } },
    },
    particleCount: 0,
    metrics: () => ({}),
  } as unknown as Battlefield;
  const status = vi.fn(),
    done = vi.fn();
  const bench = new Benchmark('balanced', 6, status, () => {}, done);
  bench.start(scene);
  let last = 0;
  const frame = (now: number) => {
    const dt = last ? now - last : 0;
    last = now;
    world.tick++;
    world.shots++;
    world.brickHits++;
    bench.frame(now, dt, world, scene);
  };
  return { bench, frame, status, done };
}

describe('benchmark sample timing', () => {
  it('distinguishes the T5.4 presentation from the unchanged fixture', () => {
    const { bench } = setup();
    expect(bench.report()).toMatchObject({
      fixtureRevision: 't1-meadow-v5-combat-feel',
      presentationRevision: 't5.9-diorama',
    });
  });
  it('does not falsely pass when a long stall crosses warm-up', () => {
    const { bench, frame, status } = setup();
    for (const now of [100, 30099, 90200, 90216]) frame(now);
    expect(bench.results).toHaveLength(0);
    expect(bench.run).toBe(1);
    expect(status).toHaveBeenLastCalledWith('Run 1/3 · sampling 0/60 s');
    for (let now = 90232; now <= 150200; now += 16) frame(now);
    expect(bench.results).toHaveLength(1);
    expect(bench.results[0]).toMatchObject({
      frameCount: 3750,
      sampleSeconds: 60,
      p95Ms: 16,
      p99Ms: 16,
      averageFps: 62.5,
      withinFrameBudget: true,
      simTicks: 3750,
      shots: 3750,
      brickHits: 3750,
    });
  });
  it('starts a fresh 60-second sample for each run and counts a sampling stall', () => {
    const { bench, frame, done } = setup();
    for (let run = 0; run < 3; run++) {
      const start = 100 + run * 100000;
      frame(start);
      frame(start + 30000);
      frame(start + 89999);
      expect(bench.results).toHaveLength(run);
      frame(start + 90000);
      expect(bench.results[run]).toMatchObject({
        frameCount: 2,
        sampleSeconds: 60,
        p95Ms: 59999,
        withinFrameBudget: false,
      });
    }
    expect(bench.active).toBe(false);
    expect(done).toHaveBeenCalledTimes(1);
    expect(bench.report().allFrameBudgetsMet).toBe(false);
  });
});
