# T2 — Destructible battlefield

**Status: accepted (automated scope), 2026-12-15.** See [acceptance review](ACCEPTANCE_T2_T4.md).
The T1 physical-device gate below is still pending.

The owner authorized proceeding on 2026-12-14 despite the pending T1 mobile and visual gates.
Neither gate is marked passed.

The first implementation introduces four independently destructible half-unit brick quarters,
swept first-hit order, per-World initial occupancy masks, optional explicit spawn positions,
base uniqueness and enemy-only depot damage. Depot HP is provisionally 3. The T1 benchmark
retains fixed terrain and original golden digests.

Interactive play selects destructible rules; the lab selects fixed terrain and training rules,
and returns to a fresh interactive world on completion or abort. The renderer now instances
individual brick quarters, updates only the affected layer for partial damage, and removes the
depot when HP reaches zero. The HUD shows base HP (not applicable in training mode). Reset
restores masks, depot and spawn state. The changed geometry has fixture revision
`t1-meadow-v2-quarter-render`.

Before acceptance, verify npm ci, formatting, typecheck, unit tests, build and Playwright.
Visually verify quarter removal, depot removal, HUD and reset across viewports. Repeat T1
physical-device runs and measure T2 separately; no device FPS claim from software CI.

T3 owns tank damage, real AI, waves, scoring and game-over.
