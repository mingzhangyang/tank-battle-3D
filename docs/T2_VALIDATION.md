# T2 — Destructible battlefield

**Status: development started; verification pending.**

The owner authorized proceeding on 2026-12-14 despite the pending T1 mobile and visual gates.
Neither gate is marked passed.

The first implementation introduces four independently destructible half-unit brick quarters,
swept first-hit order, per-World initial occupancy masks, optional explicit spawn positions,
base uniqueness and enemy-only depot damage. Depot HP is provisionally 3. The T1 benchmark
retains fixed terrain and original golden digests.

Remaining integration: individual quarter rendering, HUD, selecting T2 rules for interactive
play, T1 lab isolation, reset checks and browser/physical-device validation.

T3 owns tank damage, real AI, waves, scoring and game-over.
