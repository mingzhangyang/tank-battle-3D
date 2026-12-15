// Opt-in acceptance diagnostics: npx vitest run tests/acceptance-probes.test.ts
import { expect, it } from 'vitest';
import { blocked } from '../src/core/collision';
import { ENEMIES_PER_STAGE } from '../src/core/campaign';
import { Rng } from '../src/core/rng';
import { HZ, RADIUS } from '../src/core/rules';
import type { Command, Tank } from '../src/core/types';
import { World } from '../src/core/world';
import { STAGES } from '../src/maps/campaign';

const MAX_TICKS = 15 * 60 * HZ;
const strategies = ['idle', 'random', 'fire', 'charge'] as const;
type Strategy = (typeof strategies)[number];

function inputFor(strategy: Strategy, seed: number): (world: World) => Command {
  // Independent RNG: player input never consumes the world's random stream.
  const rng = new Rng(seed ^ 0x9e3779b9);
  let command: Command = { direction: null, fire: false };
  return (world) => {
    if (strategy === 'idle' || strategy === 'fire')
      return { direction: null, fire: strategy === 'fire' };
    if (strategy === 'random') {
      // Hold a uniformly sampled cardinal direction (or idle) for 30 ticks.
      if (world.tick % 30 === 0) {
        const direction = Math.floor(rng.next() * 5);
        command = { direction: direction === 4 ? null : direction, fire: rng.next() < 0.5 };
      }
      return command;
    }
    const player = world.player;
    const distanceSquared = (tank: Tank) => (tank.x - player.x) ** 2 + (tank.z - player.z) ** 2;
    const enemies = world.tanks
      .filter((tank) => tank.team === 'enemy')
      .sort((a, b) => distanceSquared(a) - distanceSquared(b) || a.id - b.id);
    const target = enemies[0];
    if (!target) return { direction: null, fire: false };
    const dx = target.x - player.x,
      dz = target.z - player.z;
    // Prefer an aligned axis; otherwise chase the larger delta (vertical on ties).
    const vertical =
      Math.abs(dx) <= RADIUS || (Math.abs(dz) > RADIUS && Math.abs(dz) >= Math.abs(dx));
    let direction = dx < 0 ? 3 : 1;
    if (vertical) direction = dz < 0 ? 0 : 2;
    return { direction, fire: Math.abs(vertical ? dx : dz) <= RADIUS };
  };
}

function probe(stage: number, seed: number, strategy: Strategy) {
  const world = new World(seed, 0, { rules: 'campaign', stage, map: STAGES[stage] });
  const campaign = world.campaign!;
  const command = inputFor(strategy, seed);
  const respawnDeathTicks: number[] = [];
  let respawnTick: number | undefined;
  let longestStall = 0,
    progressTick = 0,
    maxActive = 0;
  const check = (ok: boolean, invariant: string) => {
    if (!ok)
      throw new Error(
        `${strategy}, stage ${stage + 1}, seed ${seed}, tick ${world.tick}: ${invariant}`,
      );
  };
  while (world.tick < MAX_TICKS && campaign.status === 'playing') {
    const { lives, defeated } = campaign;
    const baseHp = world.baseHp;
    const playerId = world.player.id;
    world.step(command(world));
    const active = world.tanks.filter((tank) => tank.team === 'enemy').length;
    maxActive = Math.max(maxActive, active);
    check(campaign.spawned <= ENEMIES_PER_STAGE, 'spawn limit');
    check(active === campaign.spawned - campaign.defeated, 'enemy accounting');
    check(active <= 6, 'configured active enemy cap');
    for (const [i, tank] of world.tanks.entries()) {
      check(!blocked(world.map, tank.x, tank.z), 'tank in blocking terrain');
      for (let j = i + 1; j < world.tanks.length; j++) {
        const other = world.tanks[j];
        check(Math.hypot(tank.x - other.x, tank.z - other.z) >= 2 * RADIUS - 1e-8, 'tank overlap');
      }
    }
    if (campaign.lives < lives && respawnTick !== undefined) {
      respawnDeathTicks.push(world.tick - respawnTick);
      respawnTick = undefined;
    }
    // The initial life is not a respawn; a new player ID marks an actual respawn.
    if (world.player.id !== playerId) respawnTick = world.tick;
    longestStall = Math.max(longestStall, world.tick - progressTick);
    if (campaign.lives !== lives || campaign.defeated !== defeated || world.baseHp !== baseHp)
      progressTick = world.tick;
  }
  return {
    stage: stage + 1,
    seed,
    status: campaign.status === 'playing' ? 'timeout' : campaign.status,
    ticks: world.tick,
    defeated: campaign.defeated,
    lives: campaign.lives,
    baseHp: world.baseHp,
    maxActive,
    longestStall,
    respawnDeathTicks,
  };
}

for (const strategy of strategies) {
  it(
    `acceptance probe: ${strategy}`,
    () => {
      const seeds = strategy === 'charge' ? 30 : 20;
      const runs = STAGES.flatMap((_, stage) =>
        Array.from({ length: seeds }, (_, i) => probe(stage, i + 1, strategy)),
      );
      // Tick counts are exact and machine-readable; divide by HZ for seconds.
      console.log(JSON.stringify({ strategy, hz: HZ, maxTicks: MAX_TICKS, runs }));
      // Termination is an explicit soak requirement, not a balance claim about bots.
      if (strategy === 'idle' || strategy === 'random')
        expect(runs.filter((run) => run.status === 'timeout')).toEqual([]);
    },
    300_000,
  );
}
