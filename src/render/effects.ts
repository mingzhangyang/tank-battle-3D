// Render-only combat feedback. Local RNG, two bounded instance batches, no gameplay writes.
import * as T from 'three';
import { DIRS, MUZZLE_OFFSET } from '../core/rules';
import type { Tank } from '../core/types';
import type { World } from '../core/world';
import { C, instance, p, O } from './kit';
import { shadowsEnabled, TIERS, type Tier } from './quality';
import { muzzlePose } from './tank-models';

type Particle = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  size: number;
  gravity: number;
  color: T.Color;
  puff: boolean;
  priority: number;
  smoke?: boolean;
};
type Burst = {
  x: number;
  y: number;
  z: number;
  colors: readonly string[];
  count: number;
  life: number;
  size: number;
  speed: number;
  gravity: number;
  puff: boolean;
  priority: number;
  smoke?: boolean;
};
const POOL_SIZE = TIERS.high.particles;
const SEED = 149;
const smokeColor = C(p.steelDark);
const tint = new T.Color();

export class Effects {
  private lastShadows: boolean | undefined;
  private chips: T.InstancedMesh;
  private puffs: T.InstancedMesh;
  private particles: Particle[] = [];
  private randomState = SEED;
  private before: { tank: Tank; hp: number }[] = [];
  private baseHp = 0;
  constructor(scene: T.Scene) {
    const material = new T.MeshBasicMaterial({ color: 0xffffff });
    this.chips = instance(scene, new T.BoxGeometry(1, 1, 1), material, POOL_SIZE);
    // Baked sky shading separates overlapping smoke lobes even on Low.
    const puff = new T.IcosahedronGeometry(1, 0);
    const positions = puff.getAttribute('position');
    const shades = new T.BufferAttribute(new Float32Array(positions.count * 3), 3);
    for (let i = 0; i < positions.count; i++) {
      const value = 0.84 + 0.64 * positions.getY(i);
      shades.setXYZ(i, value, value, value);
    }
    puff.setAttribute('color', shades);
    this.puffs = instance(scene, puff, new T.MeshBasicMaterial({ vertexColors: true }), POOL_SIZE);
    // Include instance colors in the initial shader variant, even before a burst.
    this.chips.setColorAt(0, tint);
    this.puffs.setColorAt(0, tint);
    this.chips.name = 'fx-chips';
    this.puffs.name = 'fx-puffs';
    this.chips.receiveShadow = this.puffs.receiveShadow = false;
    this.reset();
  }
  get count() {
    return this.chips.count + this.puffs.count;
  }
  reset() {
    this.particles.length = 0;
    this.before.length = 0;
    this.baseHp = 0;
    this.randomState = SEED;
    this.chips.count = this.puffs.count = 0;
    this.chips.visible = this.puffs.visible = false;
  }
  beforeTick(world: World) {
    this.before.length = 0;
    // Keep tank references so even a unit removed in this tick has its final impact position.
    for (const tank of world.tanks) this.before.push({ tank, hp: tank.hp ?? 1 });
    this.baseHp = world.baseHp;
  }
  private rand() {
    let n = this.randomState;
    n ^= n << 13;
    n ^= n >>> 17;
    n ^= n << 5;
    this.randomState = n >>> 0;
    return this.randomState / 4294967296;
  }
  private burst(b: Burst, tier: Tier) {
    const cap = TIERS[tier].particles;
    for (let i = 0; i < b.count; i++) {
      // A defeat or strong impact may replace an older, less important cosmetic particle.
      if (this.particles.length >= cap) {
        const victim = this.particles.findIndex((a) => a.priority < b.priority);
        if (victim === -1) break;
        this.particles.splice(victim, 1);
      }
      const a = this.rand() * Math.PI * 2;
      const speed = b.speed * (0.35 + this.rand() * 0.65);
      const life = b.life * (0.75 + this.rand() * 0.25);
      this.particles.push({
        x: b.x,
        y: b.y,
        z: b.z,
        vx: Math.cos(a) * speed,
        smoke: b.smoke,
        vy: b.smoke ? 0.7 + this.rand() * 0.44 : b.gravity ? 0.35 + this.rand() * 1.35 : 0.16,
        vz: Math.sin(a) * speed,
        life,
        max: life,
        size: b.size * (0.75 + this.rand() * 0.25),
        gravity: b.gravity,
        color: C(b.colors[i % b.colors.length]),
        puff: b.puff,
        priority: b.priority,
      });
    }
  }
  /** Compare one completed tick; returns a bounded camera impulse for real damage only. */
  onTick(world: World, tier: Tier) {
    // A tier may have been lowered since the previous render.
    this.trim(tier);
    for (const e of world.events) {
      if (e.type === 'fire') {
        const shooter =
          this.before.find(({ tank }) => tank.id === e.tankId)?.tank ??
          world.tanks.find((tank) => tank.id === e.tankId);
        const muzzle = muzzlePose(shooter?.kind ?? 0);
        const [dx, dz] = DIRS[e.dir];
        const x = e.x + dx * (muzzle.distance - MUZZLE_OFFSET + 0.025);
        const z = e.z + dz * (muzzle.distance - MUZZLE_OFFSET + 0.025);
        this.burst(
          {
            x,
            y: muzzle.height,
            z,
            colors: [p.cream, p.gold],
            count: 2,
            life: 0.11,
            size: 0.13,
            speed: 0.18,
            gravity: 0,
            puff: true,
            priority: 0,
          },
          tier,
        );
        continue;
      }
      const brick = e.kind === 'b';
      const tank = e.kind === 'tank';
      this.burst(
        {
          x: e.x,
          y: 0.35,
          z: e.z,
          colors: brick ? [p.brick, p.brickLight, p.brickDark] : [p.cream, p.gold, p.steelLight],
          count: brick ? 6 : 3,
          life: brick ? 0.36 : 0.18,
          size: brick ? 0.12 : 0.07,
          speed: brick ? 1.7 : 1.1,
          gravity: 5,
          puff: false,
          priority: 1,
        },
        tier,
      );
      if (brick || tank) {
        this.burst(
          {
            x: e.x,
            y: 0.29,
            z: e.z,
            colors: brick ? [p.dirt, p.brickLight] : [p.gold, p.cream],
            count: 2,
            life: 0.22,
            size: 0.13,
            speed: 0.45,
            gravity: 0,
            puff: true,
            priority: 1,
          },
          tier,
        );
      }
    }
    let impulse = 0;
    if (world.campaign) {
      for (const { tank, hp } of this.before) {
        if (!world.tanks.includes(tank)) {
          this.defeat(tank.x, tank.z, tier);
          impulse = Math.max(impulse, tank.team === 'player' ? 1 : 0.35);
        } else if ((tank.hp ?? 1) < hp) {
          // Armor was actually reduced (not a shielded hit).
          this.burst(
            {
              x: tank.x,
              y: 0.56,
              z: tank.z,
              colors: [p.cream, p.gold],
              count: 2,
              life: 0.16,
              size: 0.16,
              speed: 0.4,
              gravity: 0,
              puff: true,
              priority: 2,
            },
            tier,
          );
          impulse = Math.max(impulse, 0.2);
        }
      }
      if (world.baseHp < this.baseHp) {
        const { x, z } = world.campaign.base;
        if (world.baseHp === 0) this.defeat(x, z, tier);
        else {
          this.burst(
            {
              x,
              y: 0.5,
              z,
              colors: [p.cream, p.gold, p.brickLight],
              count: 5,
              life: 0.26,
              size: 0.14,
              speed: 0.65,
              gravity: 0,
              puff: true,
              priority: 2,
            },
            tier,
          );
        }
        impulse = Math.max(impulse, world.baseHp === 0 ? 1 : 0.65);
      }
    }
    this.before.length = 0;
    return impulse;
  }
  private defeat(x: number, z: number, tier: Tier) {
    this.burst(
      {
        x,
        y: 0.42,
        z,
        colors: [p.cream, p.gold, p.enemy, p.brickLight],
        count: 5,
        smoke: true,
        life: 0.58,
        size: 0.23,
        speed: 0.65,
        gravity: 0,
        puff: true,
        priority: 3,
      },
      tier,
    );
    this.burst(
      {
        x,
        y: 0.26,
        z,
        colors: [p.steelDark, p.dirt, p.woodDark],
        count: 5,
        life: 0.54,
        size: 0.11,
        speed: 1.9,
        gravity: 5,
        puff: false,
        priority: 3,
      },
      tier,
    );
  }
  private trim(tier: Tier) {
    const cap = TIERS[tier].particles;
    if (this.particles.length <= cap) return;
    this.particles.sort((a, b) => b.priority - a.priority);
    this.particles.length = cap;
  }
  render(dt: number, tier: Tier, reducedMotion: boolean) {
    if (reducedMotion) {
      this.reset();
      return;
    }
    this.trim(tier);
    let write = 0;
    let chips = 0;
    let puffs = 0;
    for (const a of this.particles) {
      a.life -= dt;
      if (a.life <= 0) continue;
      a.x += a.vx * dt;
      a.z += a.vz * dt;
      a.y = Math.max(0.055, a.y + a.vy * dt - 0.5 * a.gravity * dt * dt);
      a.vy -= a.gravity * dt;
      const remaining = a.life / a.max;
      const age = 1 - remaining;
      const scale = a.size * (a.puff ? (0.72 + 1.45 * age) * Math.sqrt(remaining) : remaining);
      const mesh = a.puff ? this.puffs : this.chips;
      const slot = a.puff ? puffs++ : chips++;
      O.position.set(a.x, a.y, a.z);
      O.rotation.set(a.puff ? 0 : age * 6, a.life * 7, a.puff ? 0 : age * 9);
      O.scale.set(scale, scale, scale * (a.puff ? 1 : 0.58));
      O.updateMatrix();
      mesh.setMatrixAt(slot, O.matrix);
      // Cool the bright core into smoke within the same five pooled particles.
      mesh.setColorAt(
        slot,
        a.smoke
          ? tint.copy(a.color).lerp(smokeColor, T.MathUtils.smoothstep(age, 0.14, 0.64))
          : a.color,
      );
      this.particles[write++] = a;
    }
    this.particles.length = write;
    // Let Three prepare both programs on the first frame of a shadow mode.
    // Zero instances submit no triangles. Keep idle batches hidden thereafter.
    const warm = this.lastShadows !== shadowsEnabled(tier);
    this.lastShadows = shadowsEnabled(tier);
    this.chips.count = chips;
    this.puffs.count = puffs;
    for (const mesh of [this.chips, this.puffs]) {
      mesh.visible = warm || mesh.count > 0;
      if (mesh.count) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    }
  }
}
