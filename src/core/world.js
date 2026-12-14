// Deterministic browser-independent T1 simulation. No renderer or wall-clock state.
/** @typedef {{id:number,x:number,z:number,dir:number,kind:number,cooldown:number,turnAt:number}} Tank */
/** @typedef {{id:number,x:number,z:number,dir:number}} Projectile */
/** @typedef {{type:"fire",x:number,z:number,tankId:number,dir:number}|{type:"impact",x:number,z:number,kind:string}} BattleEvent */
/** @typedef {{direction:number|null,fire:boolean}} Command */
/** @typedef {{t:number,kind:string,x:number,z:number}} Hit */
export const rows = [
  '.............',
  '..bb..s..bb..',
  '..b...s...b..',
  '.ww..bbb..ww.',
  '.ww..b.b..ww.',
  '...b.....b...',
  '..bbb...bbb..',
  '.............',
  '..ss.....ss..',
  '...b.b.b.b...',
  '....b...b....',
  '.....b.b.....',
  '.....bAb.....',
];
export const SIZE = 13,
  HZ = 60,
  RADIUS = 0.43,
  SPEED = 3,
  SHOT_SPEED = 9,
  COOLDOWN = 22,
  MAX_BULLETS = 256;
export const DIRS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
const WALLS = rows
  .flatMap((row, z) => Array.from(row, (kind, x) => ({ kind, x, z })))
  .filter((c) => 'bsA'.includes(c.kind));
/** @param {number} x @param {number} z */
export function cellAt(x, z) {
  return rows[z]?.[x] ?? '#';
}
/** @param {number} x @param {number} z @param {number} r */
export function blocked(x, z, r = RADIUS) {
  if (x - r < 0 || z - r < 0 || x + r > SIZE || z + r > SIZE) return true;
  for (let j = Math.max(0, Math.floor(z - r)); j <= Math.min(SIZE - 1, Math.floor(z + r)); j++)
    for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(SIZE - 1, Math.floor(x + r)); i++) {
      if (!'bswA'.includes(cellAt(i, j))) continue;
      const dx = x - Math.max(i, Math.min(x, i + 1)),
        dz = z - Math.max(j, Math.min(z, j + 1));
      if (dx * dx + dz * dz < r * r - 1e-10) return true;
    }
  return false;
}
/** @param {number} x @param {number} z @param {number} nx @param {number} nz @param {number} bx @param {number} bz */
export function segmentBox(x, z, nx, nz, bx, bz) {
  let lo = 0,
    hi = 1;
  for (const [p, d, min] of [
    [x, nx - x, bx],
    [z, nz - z, bz],
  ]) {
    if (Math.abs(d) < 1e-12) {
      if (p < min || p > min + 1) return null;
      continue;
    }
    const a = (min - p) / d,
      b = (min + 1 - p) / d;
    lo = Math.max(lo, Math.min(a, b));
    hi = Math.min(hi, Math.max(a, b));
    if (lo > hi) return null;
  }
  return lo;
}
/** @param {number} x @param {number} z @param {number} nx @param {number} nz */
export function firstHit(x, z, nx, nz) {
  /** @type {Hit|null} */
  let hit = null;
  for (const wall of WALLS) {
    const t = segmentBox(x, z, nx, nz, wall.x, wall.z);
    if (t !== null && (!hit || t < hit.t))
      hit = { t, kind: wall.kind, x: x + (nx - x) * t, z: z + (nz - z) * t };
  }
  for (const [p, n] of [
    [x, nx],
    [z, nz],
  ]) {
    if (n < 0 || n > SIZE) {
      const t = ((n < 0 ? 0 : SIZE) - p) / (n - p);
      if (!hit || t < hit.t) hit = { t, kind: '#', x: x + (nx - x) * t, z: z + (nz - z) * t };
    }
  }
  return hit;
}
export class World {
  tick = 0;
  nextId = 1;
  /** @type {Tank[]} */ tanks = [];
  /** @type {Projectile[]} */ bullets = [];
  /** @type {BattleEvent[]} */ events = [];
  shots = 0;
  playerShots = 0;
  impacts = 0;
  brickHits = 0;
  rng = 1;
  /** @param {number} seed @param {number} proxyCount */
  constructor(seed = 20261214, proxyCount = 6) {
    this.rng = seed >>> 0 || 1;
    this.tanks.push({ id: 0, x: 6.5, z: 11.5, dir: 0, kind: 0, cooldown: 0, turnAt: 0 });
    const cells = rows
      .flatMap((row, z) => Array.from(row, (kind, x) => ({ kind, x: x + 0.5, z: z + 0.5 })))
      .filter((c) => c.kind === '.' && Math.hypot(c.x - 6.5, c.z - 11.5) > 1.5);
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    for (let i = 0; i < Math.min(50, Math.max(0, Math.trunc(proxyCount)), cells.length); i++) {
      const c = cells[i];
      this.tanks.push({
        id: i + 1,
        x: c.x,
        z: c.z,
        dir: Math.floor(this.random() * 4),
        kind: 1 + (i % 3),
        cooldown: 12 + (i % 22),
        turnAt: 20 + Math.floor(this.random() * 80),
      });
    }
  }
  random() {
    let n = this.rng;
    n ^= n << 13;
    n ^= n >>> 17;
    n ^= n << 5;
    this.rng = n >>> 0;
    return this.rng / 4294967296;
  }
  /** @param {Tank} tank @param {number} dir @param {number} speed */
  move(tank, dir, speed) {
    tank.dir = dir;
    const [dx, dz] = DIRS[dir],
      x = tank.x + (dx * speed) / HZ,
      z = tank.z + (dz * speed) / HZ;
    if (
      blocked(x, z) ||
      this.tanks.some(
        (other) =>
          other !== tank && (x - other.x) ** 2 + (z - other.z) ** 2 < (RADIUS * 2) ** 2 - 1e-10,
      )
    )
      return false;
    tank.x = x;
    tank.z = z;
    return true;
  }
  /** @param {Hit} h */
  impact(h) {
    this.impacts++;
    if (h.kind === 'b') this.brickHits++;
    this.events.push({ type: 'impact', x: h.x, z: h.z, kind: h.kind });
  }
  /** @param {Tank} tank */
  fire(tank) {
    if (tank.cooldown > 0 || this.bullets.length >= MAX_BULLETS) return;
    tank.cooldown = COOLDOWN + (tank.id === 0 ? 0 : 12 + (tank.id % 9));
    const [dx, dz] = DIRS[tank.dir],
      x = tank.x + dx * 0.6,
      z = tank.z + dz * 0.6;
    this.shots++;
    if (tank.id === 0) this.playerShots++;
    this.events.push({ type: 'fire', x, z, tankId: tank.id, dir: tank.dir });
    const hit = firstHit(tank.x, tank.z, x, z);
    if (hit) {
      this.impact(hit);
      return;
    }
    this.bullets.push({ id: this.nextId++, x, z, dir: tank.dir });
  }
  /** @param {Command} command */
  step(command) {
    this.tick++;
    this.events.length = 0;
    for (const t of this.tanks) if (t.cooldown > 0) t.cooldown--;
    const player = this.tanks[0];
    if (
      command.direction !== null &&
      Number.isInteger(command.direction) &&
      command.direction >= 0 &&
      command.direction < 4
    )
      this.move(player, command.direction, SPEED);
    if (command.fire) this.fire(player);
    for (let i = 1; i < this.tanks.length; i++) {
      const t = this.tanks[i];
      if (this.tick >= t.turnAt) {
        t.dir = Math.floor(this.random() * 4);
        t.turnAt = this.tick + 35 + Math.floor(this.random() * 85);
      }
      if (!this.move(t, t.dir, 1.25 + t.kind * 0.21)) t.turnAt = Math.min(t.turnAt, this.tick + 1);
      this.fire(t);
    }
    let write = 0;
    for (const b of this.bullets) {
      const [dx, dz] = DIRS[b.dir],
        nx = b.x + (dx * SHOT_SPEED) / HZ,
        nz = b.z + (dz * SHOT_SPEED) / HZ;
      const hit = firstHit(b.x, b.z, nx, nz);
      if (hit) {
        this.impact(hit);
        continue;
      }
      b.x = nx;
      b.z = nz;
      this.bullets[write++] = b;
    }
    this.bullets.length = write;
  }
}
export class FixedClock {
  remainder = 0;
  reset() {
    this.remainder = 0;
  }
  /** @param {number} seconds @param {()=>void} step */
  advance(seconds, step) {
    const dt = 1 / HZ;
    this.remainder += Math.max(0, Math.min(seconds, 5 * dt));
    let n = 0;
    while (this.remainder + 1e-10 >= dt && n < 5) {
      this.remainder = Math.max(0, this.remainder - dt);
      step();
      n++;
    }
    if (n === 5 && this.remainder >= dt) this.remainder %= dt;
    return this.remainder / dt;
  }
}
/** @param {number} tick @param {number} seed */
export function scriptedCommand(tick, seed = 20261214) {
  return { direction: Math.floor(tick / 96 + (seed % 4)) % 4, fire: true };
}
