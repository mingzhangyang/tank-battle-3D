# T1 — Prototype validation and handoff

**Status: implementation candidate, acceptance pending.** Not a completed T1 exit gate.

On 2026-12-14 the owner explicitly authorized starting T2 after reviewing the pending mobile
gate. This exception is not a performance or visual acceptance pass. The physical-device
runs and final visual sign-off remain pending. The original T1 training rules and golden
digests are retained for comparison. Do not start T2 without the mobile evidence required by DEVELOPMENT.md or explicit documented owner approval to proceed despite a pending/failed gate.

## Run locally

Node 24 recommended (minimum 20.19). In a network-enabled environment:

```sh
npm install
npm run dev
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

The initial authoring environment had no DNS access to npm or GitHub via git; source was delivered through the repository API. Dependencies are now locked by a registry-generated package-lock.json; CI installs with npm ci and checks formatting with Prettier (npm run format:check). The lint command currently provides compiler-level checks, not a separate ESLint rule set.

## What is implemented

- Original procedural 3D models (Sky — the player archetype, called Mint at T1 — Pip, Bolt and Bastion), vertex-colored rounded geometry, chunky tracks and distinct badge silhouettes. Merged model parts, instanced hulls/turrets and terrain, pooled projectile and particle meshes; no CDN assets.
- 13 × 13 Meadow Depot, brick/steel/water/base geometry on a wooden tray and tabletop, warm light with neutral tone mapping, tier-dependent real/contact shadows, fixed orthographic screen-aligned camera (azimuth 0 rather than 45° for unambiguous cardinal input; elevation ~57°). Compare to T0 art plates; final visual sign-off pending.
- Move with WASD/arrow keys or touch buttons; fire with Space or touch FIRE. One player and six scripted moving/firing proxies. No enemy damage, destructible terrain, scoring, game-over or campaign yet; those are T2/T3.
- Deterministic fixed-step core with cardinal hull collisions, tank separation, swept first-hit projectiles, capped catch-up, deterministic seed and separate renderer. Water blocks hulls and permits shots. Impact effects are decorative only.
- Quality selector, adaptive auto tier, pause/reset, context-loss reload (T5.9 adds automatic restoration into pause), reduced-motion particles/turning, safe-area-responsive layout and two-pointer controls.
- Performance lab at `/?benchmark=1&quality=balanced`. This does not require separate gameplay code or mocked renderer.

## Evidence at authoring

Independent execution of the authored simulation in a JavaScript isolate: **8 checks passed** — board, movement/wall, adjacent brick shot, water rules, nearest swept hit, deterministic normal fixture, 30/144 Hz replay + bounded catch-up, and 51-tank stress collision/projectile cap. 5,400 ticks in the normal fixture (seed 20261214): 7 tanks, 1,112 shots, 1,110 impacts, 248 brick impacts, 2 active projectiles at end. These are simulation counts, not FPS, browser or build tests.

The equivalent Vitest tests and Playwright smoke tests are committed. Full npm install/typecheck/build/Vitest/Playwright, actual rendered screenshot review and physical GPU timings are **not verified at authoring**. CI is configured to attempt build and desktop software-rendered browser smoke; this is not the physical device gate.

## Physical-device procedure

1. Build production with npm run build, serve dist on an HTTPS or local-network test origin, open the laboratory at `/?benchmark=1&quality=balanced` on a physical device. Record model, OS, browser/version, build commit and orientation. Disable reduced motion for the standard effect workload, use consistent power state and close unrelated tabs. Use a fresh navigation and record compressed build output separately; timing API cache values are not proof of cold load.
2. Select Normal (7 tanks) and Balanced quality. The lab uses seed 20261214, a repeating cardinal movement/fire command and scripted proxy movement/fire. It runs three repetitions with 30 s warm-up and 60 s frame samples, resetting the world for each repetition. Keep the page foreground and viewport unchanged; hiding, blur, resize or graphics loss invalidates the series. Do not operate controls during sampling.
3. Export JSON. It includes individual median/p95 frame time, frame count, sampled duration, simulation ticks, peak draw calls/triangles/tank/projectile/particle counts, shot and brick-hit counts, renderer dimensions, DPR, estimated geometry/shadow memory (not total GPU allocation), transfer-size timing and browser UA. Record the actual hardware/OS/browser version separately.
4. Repeat on physical iOS Safari and Android Chrome in both portrait and landscape. All 3 normal Balanced p95 values per combination must be <= 33.3 ms. Check the tier budgets and visual readability. Desktop Chromium/Firefox/Safari and High tier where available; stress 20/50 tanks separately and label diagnostic.
5. Capture screenshots at 390×844 and 844×390 and a desktop viewport: look for clear badge/hull silhouette, shadows, projectile visibility, edges, controls and no overlap/clipping. Review against T0 SVGs, not pixel equality.

| Required device/orientation | Physical device/browser | 3-run p95 ms | Status |
|---|---|---|---|
| iOS Safari portrait | not measured | — | Pending |
| iOS Safari landscape | not measured | — | Pending |
| Android Chrome portrait | not measured | — | Pending |
| Android Chrome landscape | not measured | — | Pending |

T1 normal-load mobile exit gate: **PENDING**. No physical device evidence or FPS claim. The software-rendered desktop CI smoke tests, if successful, are not a substitute. T2 is tracked separately in T2_VALIDATION.md. The laboratory retains the original fixed T1 simulation, but the quarter-instanced renderer requires fresh physical measurements (current revision `t1-meadow-v5-combat-feel`; T4.2 used `t1-meadow-v4-environment-art`).

## Known prototype limitations

Procedural meshes are a first visual pass, not final GLB assets. Geometry budget and rendering quality require measurements; the low tier reduces DPR, shadows and particles but currently shares tank geometry. Effects, audio, full map schema, quarter-brick destruction, tank damage, AI, campaign and PWA remain later milestones. The initial camera is deliberately aligned to screen axes instead of T0's 45° angle. Current tank aim is cardinal and instant; hull turning is visual only. Benchmark memory is an approximation of geometry/instance/shadow allocations, not total device memory.

The pre-T2 art review ([ART_REVIEW.md](ART_REVIEW.md)) revised palette, lighting, terrain kit and HUD after T1. Gameplay, fixture and seed are unchanged; benchmark scene cost rose by 3 main-pass draw calls and about 3k triangles. Earlier T1 timings should be re-measured before they are compared with new runs.
