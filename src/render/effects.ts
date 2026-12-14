// Decorative muzzle and impact particles. Seeded locally; never feeds back into gameplay.
import * as T from 'three';
import type { BattleEvent } from '../core/types';
import { C, instance, p, setAt } from './kit';
import { TIERS, type Tier } from './quality';

type Particle = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  color: T.Color;
};
const POOL_SIZE = TIERS.high.particles;
const SEED = 149;

export class Effects {
  private chips: T.InstancedMesh;
  private particles: Particle[] = [];
  private randomState = SEED;
  constructor(scene: T.Scene) {
    this.chips = instance(
      scene,
      new T.BoxGeometry(0.09, 0.09, 0.09),
      new T.MeshBasicMaterial({ color: 0xffffff }),
      POOL_SIZE,
    );
  }
  get count() {
    return this.chips.count;
  }
  reset() {
    this.particles.length = 0;
    this.randomState = SEED;
    this.chips.count = 0;
  }
  private rand() {
    let n = this.randomState;
    n ^= n << 13;
    n ^= n >>> 17;
    n ^= n << 5;
    this.randomState = n >>> 0;
    return this.randomState / 4294967296;
  }
  onEvents(events: readonly BattleEvent[], tier: Tier) {
    for (const e of events) {
      const n = e.type === 'fire' ? 3 : e.kind === 'b' ? 7 : 3;
      for (let j = 0; j < n && this.particles.length < TIERS[tier].particles; j++) {
        const a = this.rand() * Math.PI * 2;
        const speed = 0.35 + this.rand() * 1.8;
        const life = e.type === 'fire' ? 0.1 : 0.22 + this.rand() * 0.25;
        this.particles.push({
          x: e.x,
          z: e.z,
          y: 0.39,
          vx: Math.cos(a) * speed,
          vy: 0.4 + this.rand() * 1.7,
          vz: Math.sin(a) * speed,
          life,
          max: life,
          color: C(
            e.type === 'fire'
              ? p.gold
              : e.kind === 'b'
                ? j % 2
                  ? p.brick
                  : p.brickLight
                : p.steelLight,
          ),
        });
      }
    }
  }
  render(dt: number, tier: Tier, reducedMotion: boolean) {
    if (reducedMotion) this.particles.length = 0;
    let j = 0;
    for (const a of this.particles) {
      a.life -= dt;
      if (a.life <= 0) continue;
      a.x += a.vx * dt;
      a.z += a.vz * dt;
      a.y = Math.max(0.06, a.y + a.vy * dt);
      a.vy -= 5 * dt;
      if (j >= TIERS[tier].particles) break;
      setAt(this.chips, j, a.x, a.y, a.z, a.life * 7, Math.min(1, (a.life / a.max) * 2));
      this.chips.setColorAt(j, a.color);
      this.particles[j++] = a;
    }
    this.particles.length = j;
    this.chips.count = j;
    this.chips.instanceMatrix.needsUpdate = true;
    if (this.chips.instanceColor) this.chips.instanceColor.needsUpdate = true;
  }
}
