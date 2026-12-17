// Fixed simulation rules and tuning constants. Values are T1 starting hypotheses (T3 tunes).
export const BASE_MAX_HP = 3;
export const HZ = 60,
  RADIUS = 0.43,
  SPEED = 3,
  SHOT_SPEED = 9,
  COOLDOWN = 22,
  MAX_BULLETS = 256,
  MAX_PROXIES = 50,
  /** Enemy proxies never spawn within this distance of the player spawn. */
  SPAWN_CLEARANCE = 1.5,
  /** Distance from the hull centre at which a projectile is created. */
  MUZZLE_OFFSET = 0.6;
/** Cardinal unit vectors indexed by direction: 0 north (−z), 1 east, 2 south, 3 west. */
export const DIRS: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
