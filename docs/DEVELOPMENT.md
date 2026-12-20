# Tank Battle 3D — Game Design & Development Roadmap

Status: [T5.9](T5_9_VALIDATION.md) merged. [T5 installation, offline support and release](T5_RELEASE.md) implemented with device measurements and production rollout pending. See [Art Direction](ART_DIRECTION.md).

## 1. Product definition

**Working title:** Pocket Battlefield / 微缩战场 (not a final trademark). A friendly, tactile, top-down 3D arcade game with fast battles, a destructible maze and a base to defend. Playable immediately in a browser; no sign-up, downloads, or Unity requirement. Original world, characters and assets. Initial target: desktop and mobile, keyboard/touch, offline-capable after first load.

Core loop: choose stage → defend base → defeat incoming waves → earn score and upgrades → clear stage/unlock next → replay for higher score. A run should initially take 2–4 minutes, subject to playtesting. V1 single-player campaign; local co-op and online multiplayer are explicitly deferred. No monetization or accounts in V1.

## 2. Rules of play (starting balance, to tune in T3)

- 13 × 13 world-unit board; initial map has a protected base near bottom center, 3 enemy spawn lanes at the top, open escape corridors. Each tile is 1 × 1; brick tile may contain four separately destructible quarter blocks. Map data is independent of rendering.
- Player has 3 lives, initial armor 1, speed 3 units/s, cooldown 0.36 s. Respawn after 1.0 s with 2 s invulnerability (visible, non-flashing outline). Default classic four-way motion and aligned fire; engine state separates hull and turret for later independent aiming. Keyboard arrows/WASD plus Space; touch D-pad + large fire button; gamepad later. No auto-aim in competitive modes; consider accessibility assist for campaign after testing.
- A projectile is a swept segment in the plane, initially 9 units/s. First impact resolves in stable order. Brick breaks by quarter cell; steel stops shots, water blocks tanks but allows shots, shrubs obscure decoration only (never hide critical indicators), ice changes acceleration in a later stage. Friendly base takes a hit only from enemy shots in V1; player shots cannot grief the base.
- Enemies: Pip scout (fast, 1 HP, flanking), Bolt gunner (medium, 1 HP, line-of-sight fire), Bastion heavy (slow, 3 HP, telegraphed attack). Spawn with visible warning and protected clearance; no shooting before warning ends. No hidden aim cheating. Enemy waves end when all scheduled enemies have been eliminated. Losing all lives or base HP ends run.
- Provisional balance: 12 enemies/stage, maximum 6 simultaneously for the first campaign; 20–50 tanks only in synthetic stress testing. Scores: scout 100, gunner 150, heavy 300. Powerups: repair, shield, rapid-fire, reinforced base; clear icon + label, fixed duration, no random unfair spawn on hazards.
- Collision resolution: circle/AABB with swept checks at high speed; no passing through narrow diagonal corners; no tank overlap, no projectile tunneling, no spawn inside tanks or walls. Enemy navigation uses a passability grid and per-agent cooldown; update routes on destructible changes rather than every frame.

## 3. Technical decisions

| Decision | Baseline |
|---|---|
| Runtime | TypeScript strict, Vite, Three.js; choose pinned supported versions in T1 |
| Graphics | WebGL 2 baseline; fixed mild-perspective camera, low-poly meshes with bevels, PBR-lite materials; WebGPU only a later measured experiment |
| Simulation | fixed 60 Hz ticks, bounded catch-up (max 5 steps/frame), integer tick counters, seeded RNG, deterministic stable entity IDs; simulation isolated from browser/render objects |
| Rendering | requestAnimationFrame with interpolated transforms; spatial batching for tiles, pooled projectiles/particles, cached materials/geometries, disposal on scene change |
| Input | unified action state; pointer capture and multi-touch; clear on blur/visibilitychange; prevent default only in game controls; pause on hidden tabs |
| HUD | DOM/CSS, semantic buttons, keyboard navigation, reduced motion, safe-area support; no new UI framework initially |
| Storage | localStorage with schema version for settings/progress; safe parse/fallback; no required telemetry |
| Testing | Vitest for core rules, Playwright for browser/viewport smoke and input; visual reference captures; local validation before PR |
| Delivery | Static Assets, hashed bundles, lazy-loaded audio; PWA after base gameplay; no server for V1 |

Recommended module boundaries. Status after the pre-T2 structural refactor: ✅ exists, ◐ partial, ○ planned.

```
src/
  core/          ✅ types (Tank.team), rules, rng, clock, collision, fixture (seed + scripted command), world
  maps/          ◐ schema, meadow map, loader + minimal validator, per-World mutable TileGrid; navigation grid T3
  ai/            ◐ TankController interface + T1 ProxyWander; state machines and path planning T3
  render/        ✅ battlefield (composition), view (camera/lights), quality, terrain (per-tile re-layout), tanks, projectiles, effects, kit
  input/         ◐ keyboard + touch action state; gamepad later
  audio/         ✅ semantic cue adapter, original synthesis/score, mixer, mute and unlock (T4.4)
  ui/            ◐ HUD, front menu, field guide, native settings and lab bindings; T5 device polish
  app/           ◐ game loop, pause and lifecycle, adaptive quality, benchmark lab; saves later
  assets/        ○ optimized original runtime assets (T4)
tests/           deterministic golden fixtures, unit, browser and perf scripts
art/             design source and concepts, not bundled by default
```

The World owns its map: `new World(seed, proxies, { map, controller })` loads a fresh `TileGrid` from a `MapDefinition`, so edits (e.g. quarter-brick destruction) never leak between worlds; `TileGrid.version` lets the renderer and future navigation react to changes. Enemy behaviour is a replaceable `TankController` invoked in stable tank order from `World.step`. `FIXTURE_SEED` in `src/core/fixture.ts` is the only copy of the fixture seed. `tests/golden.test.ts` holds bit-exact digests of the 6/19/49-proxy fixtures recorded before the refactor; a structural change must never regenerate them.

Data flow: input → command queue → fixed-tick simulation → immutable render snapshot / events → 3D render + sound + HUD. Rendering must not mutate gameplay state. A render-disabled simulation can replay a seeded command log. Pausing freezes simulation; returning to foreground must not simulate a long hidden interval. Own the event/asset lifecycle; dispose GPU resources and listeners, and handle WebGL context loss with recovery or a restart message.

## 4. Visual and performance budgets

These are engineering targets, not measured claims. Measure on real devices; publish tested hardware, OS, browser version, DPR and quality tier. Use a fixed deterministic seed and scripted input, 30 s warm-up + 60 s sample, three repetitions per device/orientation/tier. Report each run’s median and p95 frame time plus draw calls, triangles, memory estimate and cold-load bytes.

- **T1 normal-load fixture (acceptance):** fixed 13 × 13 board with representative grass, brick walls, steel, water and base geometry; one playable tank plus six moving/firing enemy proxies (matching the campaign enemy cap). Use representative tank mesh/material complexity, shadows, pooled projectiles and recurring muzzle/brick-hit effect bursts, not empty geometry or static counters. Commit the fixture map, seed and repeatable command/event script; record active tank, projectile and particle counts. Scripted proxies and placeholder terrain/effects are sufficient; full enemy AI and terrain rules remain T2/T3.
- **Synthetic stress fixture (diagnostic):** separately benchmark 20–50 tanks with the same sampling protocol; report separately, never substitute it or a single-tank demo for the normal-load gate.

| Target | High (desktop) | Balanced (mobile) | Low (fallback) |
|---|---:|---:|---:|
| Frame time p95 (normal scene) | ≤ 16.7 ms | ≤ 33.3 ms | ≤ 33.3 ms |
| Pixel ratio cap | 1.75 | 1.25 | 1.0 |
| Scene draw calls | ≤ 120 | ≤ 80 | ≤ 60 |
| Visible triangles | ≤ 180k | ≤ 100k | ≤ 60k |
| Active effect particles | ≤ 180 | ≤ 90 | ≤ 40 |
| Shadows | single 1024/2048 map | single 512/1024 map | blob/contact shadows |
| First playable payload | ≤ 5 MB compressed total | same | same |

First playable shell target ≤ 500 KB compressed JS/CSS excluding engine chunk, ≤ 1.5 MB compressed code total, with total first-stage assets ≤ 5 MB compressed; adjust after measuring. No full-screen postprocess on mobile by default. No per-frame DOM layout reads or repeated mesh/material creation; limit particle lifetime, batch static tiles by type and material, spatially cull decoration. Quality downshift after sustained slow frame time (hysteresis), not single spikes; preserve gameplay timing and readability. WebGL unavailable: explain requirements and offer retry; no fake playable fallback.

Test matrix: current desktop Chrome/Firefox/Safari when available; actual iOS Safari and Android Chrome, portrait and landscape, DPR 2+ devices, reduced motion, keyboard only, context lost, offline after cache. **T1 mobile exit gate:** measure the normal-load fixture on at least one physical iOS Safari device and one physical Android Chrome device, both portrait and landscape, at the fixed Balanced tier (no adaptive downshift during samples). Each of the three runs per device/orientation must meet p95 ≤ 33.3 ms. Report the fixture revision, actual devices, browser versions and per-run results. Desktop emulation is not device evidence. If a required measurement is missing, mark the gate pending; if a budget is missed, mark it failed. Do not declare T1 passed or start T2 unless the gate passes; any decision to proceed despite a pending/failed gate requires explicit documented owner approval, and does not turn an unverified/failed result into a pass. Full mobile interaction, accessibility and PWA acceptance remain T5.

Owner decision, 2026-12-14: proceed to T2 with the T1 physical-device and visual gates pending.
This does not mark either gate passed. Preserve the fixed T1 training workload and original
golden digests; repeat physical measurements with the revised renderer.

## 5. Delivery milestones (one independently reviewable PR per milestone)

| Milestone | Scope | Acceptance gates |
|---|---|---|
| T0 | Roadmap, art bible, original vector artboards, palette and gallery | All design files self-contained, palette/asset IDs consistent; no playable claims |
| T1 | Three.js scene + player tank, single brick tile, input, collision, camera, quality and representative normal-load benchmark | Real model matches concept silhouette; move/fire in one arena; deterministic simulation tests; normal-load mobile exit gate in §4 passes (or owner explicitly approves proceeding with a recorded pending/failed gate); no external asset CDN |
| T2 | Board schema, terrain, quarter-bricks, steel, water, base, projectiles | map validator rejects malformed maps; collision tests for walls, corners, fast shots, spawn and base damage; repeatable destruction/reset |
| T3 | AI and complete single-player loop; 3 enemy archetypes, scoring, 3 stages, pickups | seeded runs, waves/spawn caps, no overlapping spawns, win/lose/retry, no unreachable required routes; initial balance playtest |
| T4 | Art production and feel: final tank GLB/procedural meshes, scenery, debris, VFX, sound, music, camera feel | golden frames across tiers; silhouettes readable, no external assets; reduced-motion options, audio mute; performance holds |
| T5–5.7 | Adaptive quality, settings, mobile controls, perspective and miniature landscapes | Shipped in source. Physical verification remains open |
| T5.8 | Campaign handling, feedback, targeting and pacing | Replay guards, clearance, multi-touch, pressure checks and playtest evidence |
| T5.9 | Performance, stability, accessibility and mobile acceptance | §4 device runs, safe areas, context recovery, keyboard, contrast and reduced motion |
| T5.10 | Installable standalone app | Manifest, icons, touch launch and install guidance |
| T5.11 | Offline play and updates | Verified precache, offline restart and safe activation |
| T5.12 | Mobile acceptance | Physical device matrix in §4 and installed app checks |
| T5.13 | Cloudflare release | HTTPS smoke test, update and rollback |
| T6.0 | Campaign maps and objectives | Original boards, route validation, replayable progression |
| T6.1 | Enemy variants and special stages | Distinct warnings, counterplay and difficulty playtests |
| T6.2 | Editor and import/export | Versioned schema, input validation, safe local persistence |
| Later (optional) | Local co-op and online architecture exploration | Validate controls and replay before networking |

Before scaling up T6.0, collect §4 mobile evidence and compare moving and stationary play across the three existing boards. Repeat the render cycle and deterministic route checks for new boards. Keep the editor after campaign expansion. The original T1 physical gate remains open under the documented T2 exception. Do not add multiplayer, full physics engine, ECS dependency, accounts or complex procedural generation before proven need.

## 6. Local-only regression checklist for each implementation PR

- `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` (commands to establish in T1), browser smoke and local benchmark script.
- Fixed seed replay: identical end state for same input across render rates; pause/visibility edge cases.
- 320–430 px portrait and landscape: no clipped HUD, no body scrolling in active play, touch actions release on cancellation.
- No missing assets, external network dependency in first-stage play, console errors, leaked RAF/listeners or stale textures after repeated restarts.
- Update art screenshots and measured budgets when affected; separate intended visual changes from regressions. For static gallery changes, run `python3 -m unittest discover -s tests -p test_gallery_contrast.py`; keep the gallery text color synchronized with `palette.mutedText` and paper background with `palette.paper`.
- No workflow dispatch merely to produce a report; standard public-repo CI may run once configured. At T0 no workflow or package scripts exist.

## 7. Open design decisions

Art target and architecture are chosen for T0, pending owner review. Confirm final name, degree of independent turret aiming, campaign difficulty, portrait/landscape priority, distribution URL, sound style and any future co-op model. Initial tuning numbers are starting hypotheses, not final balance. T1 is the first implementation/performance gate.
