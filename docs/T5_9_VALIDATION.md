# T5.9 — Performance, stability and mobile acceptance

**Physical iOS Safari and Android Chrome remain Pending.** No Android emulator or physical handset was used. The lab target remains P95 ≤33.3 ms for each of three normal Balanced runs, in each device/orientation combination.

## Intake and priorities

Baseline main `52b9738`, squash of [#21](https://github.com/mingzhangyang/tank-battle-3D/pull/21) head `017415b`. PR run 49983958689 and push 49987278918 passed. No open issues or PRs at intake. Local baseline 123/123 unit tests. The environment restarted during the baseline browser suite, so 82/82 is historical evidence only.

- P0 — no reproducible blocker in the merged baseline.
- P1 — paused fields submitted full frames indefinitely. Repaint on pause, viewport or quality change and restoration. Keep capture renders and the animated final result path. RAF still schedules callbacks. WebGL loss had a reload-only path. Preserve the world, clear input, park audio, invalidate sampling and wait for Three to restore the renderer. Restore the title or a paused field with explicit resume. Keep Reload reachable if recovery fails.
- P2 — one 2.3 s stall could lower Auto. At 22 ms per frame Balanced could promote to High then immediately exceed its slow threshold. Cap each contribution at 250 ms and require under 18.37 ms for sustained promotion to High. Retain 2.2 s down and 12 s up windows, device ceiling, fixed lab and manual selection. Avoid duplicate canvas resets and release the shadow target when entering Low.
- P2 — allocate particle instance colors early and prepare empty batches once per shadow mode. Expose material/program counts, FPS and P99 only in diagnostics. Give the focused canvas keyboard instructions and make wave/depot announcements atomic. Preserve movement, recoil and shake preferences, audio controls and distinct widths for enemy and player trails.

## Measured changes

Linux x86-64 cloud, 4 CPU quota, Node 24.22.3, Playwright 1.56.1 Chromium 141 headless with ANGLE SwiftShader. Software rendering shares CPU with the browser. No hardware GPU time or GC attribution is available.

| Measurement | Before | After |
|---|---:|---:|
| Production gzip bytes, total | 177665 | 178110 |
| Code / shell gzip bytes | 174469 / 41707 | 174823 / 42061 |
| Paused WebGL draw submissions over 3 s, three trials | 308 / 216 / 200 | 0 / 0 / 0 |
| Additional programs on first staged Low combat frame | 1 | 0 |
| Additional programs on first staged Balanced combat frame after Low | 3 | 3 |

Pause probe used 390×844 touch emulation, DPR 1, Balanced live profile, first stage, Space held for 2.6 s, Escape, 800 ms settle. Count drawArrays, drawElements and both instanced variants via Playwright init script for the next 3 s. Before and after had different concurrent CPU loads. This measures redundant submissions only. The pause probe preceded the particle change. The program comparison isolates the particle change on the instrumented build. Neither metric proves higher FPS or cold-start latency. Vite still warns about a minified chunk over 500 kB. Compressed budgets pass.

### Repeatable render cycle

Run `node scripts/render-cycle.mjs` with Playwright Chromium installed. One renderer, four cycles of Low → Balanced → High, each with all three campaign boards in order. Each combination resets the world and draws initial, staged simultaneous fire and defeat states. Seed 20261214 + zero-based stage. CSS field 380×380, DPR 3 capped at 1, 1.25 and 1.75. The renderer counters below cover the main pass at the combat snapshot. They do not capture shadow-pass cost.

| Stage | Low calls / triangles | Balanced | High |
|---|---:|---:|---:|
| Meadow Depot | 26 / 34840 | 26 / 34840 | 26 / 34840 |
| River Crossing | 25 / 30669 | 25 / 30669 | 25 / 30669 |
| Clay Citadel | 26 / 33800 | 26 / 33800 | 26 / 33800 |

36 combinations completed. Across matching samples on cycles 2 and 4 the script found equal geometry, material, texture and program counts. Combat used 27 geometries, 18 distinct scene materials and 1/2/2 textures. Programs reached 25 after warming both shadow modes. Subsequent staged defeat added no program in this order. Staged combat includes enemies and effects, so it cannot isolate a single shader or prove the absence of first-shot or first-explosion stalls. Driver allocations, JS heap retention and extended thermal runs remain open.

### Fixed laboratory

Seed 20261214, 390×844, DPR 1, Balanced, foreground, sound off, three separate 30 s warm-ups and 60 s samples per fixture. Use `/?benchmark=1&quality=balanced`, select the fixture and start three runs. Live play uses `/?profile=1&quality=balanced` and produces a separate report on pause.

## Regression and historical review

[Live portrait screenshot](screenshots/t59-profile.png) from the Balanced profile. Full browser and isolated lab runs in progress.


- Run `npm ci`, `npx playwright install chromium`, `npm run format:check`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `python3 -B -m unittest discover -s tests -p test_gallery_contrast.py` and `npm run test:browser`. Format, compiler, build, 125 unit tests and two gallery checks passed locally. Gallery contrast tests only cover gallery assets.
- Parallel SwiftShader jobs caused timing failures including the texture alpha check, 49-proxy golden test and viewport sweep. Run suites separately. The alpha assertion now scans every alpha byte in one pass. Golden inputs, expected digests, timeout values and performance limits are unchanged. Auto restoration now injects 2.3 s across ten frames. A unit test covers an isolated long stall.
- #19 — Low retains the second directional fill without its own shadow map. Thin opaque marks use physical height separation (e.g. 0.002 above ground), with no blanket polygon offset on the shared DoubleSide grass/paint batch. Watch for flicker on low precision mobile depth buffers before changing the bias.
- #20 — scenery remains batched and only rebuilt on theme change. Its isolated cost and far-row legibility need handset review. PR 49937092118 passed, main 49940676163 failed. The reported firing-count timeout remains under observation. The historical failed-step log was unavailable locally. Keep the original shot assertions.
- #21 — retain preallocated trail colors and BASE_MAX_HP. Keep the four-tick new-press buffer. A press 5–8 ticks early released before readiness can still miss. Measure taps and hold/release separately. See [stationary play evidence](T5_8_VALIDATION.md) before revisiting stage three. Compare moving-player completion and depot damage first.
- The title and settings use native dialogs. Escape, resume, reset and guide return have focus checks. Friendly rings, enemy silhouettes, trail widths, pickup text and base warnings supplement color. Screen reader playability, live contrast on varied backgrounds, zoom and color-vision review remain partial. No WCAG conformance claim.

## Physical acceptance checklist — Pending

1. Serve the production build on HTTPS. Record commit, model, OS, browser version, battery/thermal state, refresh rate, DPR, orientation, viewport, render size and cold transfer/loading timings. Use a fresh profile, standard motion and stable power. Capture cold launch, first shot and explosion on video.
2. On iPhone Safari and Android Chrome, portrait and landscape, export all three Normal Balanced results per combination. Restart invalidated series after blur, resize or interruption. Check every P95 against 33.3 ms and every [geometry budget](DEVELOPMENT.md#4-visual-and-performance-budgets). Repeat stress 20/50 separately. Compare Low, Balanced, High and Auto on each stage. Record downshift/recovery, frame spikes and heat over 30 minutes.
3. Use both thumbs while moving, tapping early, holding, releasing, leaving targets, rotating, locking, switching apps and showing/hiding browser chrome. Verify pause, input release, explicit resume, no accidental zoom or scroll, notch and home-indicator clearance. Repeat 10 resets and menu returns. Complete the campaign, check first/last rows, warnings, pickups and incoming fire.
4. Repeat with reduced motion, muted and adjusted audio, 200% browser zoom, keyboard, VoiceOver/TalkBack and color filters. Inspect focus, contrast, flash and shake, HUD clipping, spoken warnings and target size. Attach screenshots, reports and failures per device. Record emulator evidence separately.
