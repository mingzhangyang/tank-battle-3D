import { describe, it, expect } from 'vitest';
import { World } from '../src/core/world';
import { FixedClock } from '../src/core/clock';
import { blocked, firstHit } from '../src/core/collision';
import { scriptedCommand } from '../src/core/fixture';
import { RADIUS, MAX_BULLETS } from '../src/core/rules';
import { MEADOW } from '../src/maps/meadow';
import { loadMap } from '../src/maps/loader';
const map = loadMap(MEADOW);
const rows = MEADOW.rows;
describe('T1 deterministic battle simulation', () => {
  it('has a valid 13 x 13 fixture', () => {
    expect(rows).toHaveLength(13);
    expect(rows.every((r) => r.length === 13)).toBe(true);
  });
  it('stops the tank against a wall', () => {
    const w = new World(1, 0);
    for (let i = 0; i < 240; i++) w.step({ direction: 0, fire: false });
    expect(w.tanks[0].z).toBeGreaterThanOrEqual(4.43 - 1e-8);
    expect(w.tanks[0].z).toBeLessThan(4.49);
  });
  it('does not shoot through adjacent brick', () => {
    const w = new World(1, 0);
    Object.assign(w.tanks[0], { x: 2.5, z: 0.55, dir: 2 });
    w.step({ direction: null, fire: true });
    expect(w.brickHits).toBe(1);
    expect(w.bullets).toHaveLength(0);
  });
  it('allows shots over water, not hulls', () => {
    expect(blocked(map, 1.5, 3.5)).toBe(true);
    expect(firstHit(map, 1.5, 2.5, 1.5, 4.9)).toBeNull();
  });
  it('finds nearest swept hit', () => {
    const h = firstHit(map, 2.5, 0.5, 2.5, 7);
    expect(h?.kind).toBe('b');
    expect(h?.z).toBeCloseTo(1);
  });
  it('replays a busy 90 second fixture deterministically', () => {
    const a = new World(),
      b = new World();
    for (let i = 0; i < 5400; i++) {
      a.step(scriptedCommand(i));
      b.step(scriptedCommand(i));
    }
    expect(a).toEqual(b);
    expect(a.tanks).toHaveLength(7);
    expect(a.brickHits).toBeGreaterThan(100);
  });
  it('is independent of refresh rate and bounds catch-up', () => {
    const a = new World(),
      b = new World(),
      ac = new FixedClock(),
      bc = new FixedClock();
    for (let i = 0; i < 300; i++) ac.advance(1 / 30, () => a.step(scriptedCommand(a.tick)));
    for (let i = 0; i < 1440; i++) bc.advance(1 / 144, () => b.step(scriptedCommand(b.tick)));
    expect(a.tick).toBe(600);
    expect(a).toEqual(b);
    let n = 0;
    ac.reset();
    ac.advance(30, () => n++);
    expect(n).toBe(5);
  });
  it('bounds stress projectiles and prevents tank overlap', () => {
    const w = new World(5, 50);
    for (let i = 0; i < 600; i++) w.step(scriptedCommand(i));
    expect(w.tanks).toHaveLength(51);
    expect(w.bullets.length).toBeLessThanOrEqual(MAX_BULLETS);
    for (const t of w.tanks) expect(blocked(w.map, t.x, t.z)).toBe(false);
    for (let i = 0; i < w.tanks.length; i++)
      for (let j = i + 1; j < w.tanks.length; j++) {
        const a = w.tanks[i],
          b = w.tanks[j];
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(2 * RADIUS - 1e-8);
      }
  });
});
