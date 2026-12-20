// Isolated art fixtures, reachable only with the explicit audio-disabled capture route.
// These staged snapshots are not campaign replays or simulation acceptance tests.
import { ENEMIES_PER_STAGE } from '../core/campaign';
import type { World } from '../core/world';
import { STAGES } from '../maps/campaign';

export function captureStage(value: string | null) {
  const stage = Number(value);
  return Number.isInteger(stage) && stage >= 0 && stage < STAGES.length ? stage : 0;
}

export function prepareCapture(world: World, scenario: string, before: () => void) {
  const campaign = world.campaign!;
  world.tick = 120;
  if (scenario === 'win' || scenario === 'complete' || scenario === 'loss') {
    campaign.score = 1200;
    campaign.status = scenario === 'loss' ? 'lost' : 'cleared';
    if (scenario === 'loss') campaign.lives = 0;
    else {
      campaign.spawned = ENEMIES_PER_STAGE;
      campaign.defeated = ENEMIES_PER_STAGE;
    }
    before();
    return 'result';
  }
  // All campaign maps have a clear northern row and a clear cross-field row at z=7.5.
  world.player.x = 2.5;
  world.player.z = 7.5;
  world.player.protectedUntil = 0;
  // The camera looks from +Z, so south faces the camera.
  const direction = scenario === 'side' ? 1 : scenario === 'front' ? 2 : 0;
  world.player.dir = direction;
  // Compare the variants with their original counterparts in the same open lane.
  if (scenario === 'variants') {
    world.player.dir = 2;
    for (const [i, kind] of [1, 4, 3, 5].entries()) {
      world.spawnCampaignTank('enemy', kind, { x: 4.5 + i * 2, z: 7.5 });
      world.tanks.at(-1)!.dir = 2;
    }
    before();
    return 'still';
  }
  for (let kind = 1; kind <= 3; kind++) {
    world.spawnCampaignTank('enemy', kind, { x: 3 * kind + 2.5, z: 0.5 });
    const enemy = world.tanks.at(-1)!;
    enemy.dir = scenario === 'combat' ? 2 : direction;
    enemy.cooldown = 0;
  }
  before();
  if (scenario === 'combat') {
    for (const tank of world.tanks) world.fire(tank);
  } else if (scenario === 'brick') {
    const brick = world.map.cells().find((cell) => cell.kind === 'b')!;
    world.map.breakQuarter(brick.x, brick.z, 0);
    world.events.push({ type: 'impact', kind: 'b', x: brick.x + 0.25, z: brick.z + 0.25 });
  } else if (scenario === 'damage') {
    world.baseHp = 1;
    world.events.push({ type: 'impact', kind: 'A', ...campaign.base });
  } else if (scenario === 'shield') {
    world.player.protectedUntil = world.tick + 120;
    campaign.pickups.baseShieldUntil = world.tick + 120;
    world.events.push({ type: 'impact', kind: 'tank', x: world.player.x, z: world.player.z });
  } else if (scenario === 'defeat') {
    const tank = world.tanks[1];
    world.events.push({ type: 'impact', kind: 'tank', x: tank.x, z: tank.z });
    world.tanks.splice(1, 1);
  }
  return 'still';
}
