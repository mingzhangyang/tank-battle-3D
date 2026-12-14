# T3 — Single-player campaign

**Implementation candidate; acceptance pending.** T2 merged in PR #5. T1's physical mobile
and visual gates are still outstanding; no device performance claim is made.

## Implemented scope

- Three 13 × 13 boards: Meadow Depot, River Crossing and Clay Citadel.
- Twelve enemies per stage, three groups of four, one-second spawn warning, clearance checks,
  deterministic retry and at most six active enemies. Victory requires all twelve kills.
- Pip pursues the player; Bolt engages nearby targets or the depot; Bastion advances toward
  the depot with three HP and a half-second telegraphed shot. Cardinal BFS routes avoid terrain
  and other enemies, and replan on blockage/terrain changes. Terrain wins swept-hit ties.
- Three player lives, one-second respawn delay, two-second invulnerability, safe nearby fallback
  if home is blocked, no friendly tank/base damage, and loss on zero lives or depot HP.
- Scores 100/150/300. Stage advance carries lives and score, restores depot health and map.
  Reset/retry starts a new campaign. Final victory has a separate result message.
- Four deterministic pickups: depot repair, tank shield, rapid fire, depot shield. Pickups
  appear on reachable open ground after every third enemy defeat when no pickup is active.
  Durations use simulation ticks. They reset between stages.
- Spawn, attack, invulnerability and pickup cues; HUD displays stage, lives, remaining enemies,
  score, base HP, wave and pickup label. The laboratory keeps the original T1 rules and digests;
  returning from the lab restores the prior campaign state.

## Acceptance

Run locked install, formatting, typecheck, unit tests, build, and browser tests. The added
tests cover campaign combat, spawn warning, respawn, pickups, deterministic replay, stage
clear/loss, all twelve scheduled spawns, blocked-lane retry, duplicate damage and board reachability. Independently play through all three stages, check balance
and enemy deadlocks, and test keyboard/touch, pause, reset, retry, next stage and lab transitions.
Review markers, HUD and performance on physical mobile hardware before marking T3 passed.
No T4 art production is claimed. Tuning, final assets, sound and advanced effects remain later work.
