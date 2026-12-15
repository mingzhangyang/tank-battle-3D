# T5.4 — Comprehensive visual acceptance and final polish (candidate)

Review date: 2026-12-15. Reviewed main: `deb4292837cc699c21b048d695c40933d3d08783` (PR #16 merge).
The normal main [CI run](https://github.com/mingzhangyang/tank-battle-3D/actions/runs/49615416685) passed format, typecheck,
97 Vitest tests (11 files), production build, 2 gallery checks and 57 Playwright tests.
PR #16 head CI also passed. No historical captures are overwritten. This records the
reviewed baseline separately from the proposed T5.4 changes, which have not run in CI.

## Source evidence

Four original Actions archives were downloaded and their ZIP CRCs, original PNG
signatures/dimensions and per-frame JSON records checked. The comparisons use names
and exact tick, seed, stage, scenario, viewport, DPR, requested quality, reduced-motion,
audio and evidence-type fields. Historical T4 is the cited capture revision, not the
T4 review merge. Browser/host identity is not established; no pixel-exact claim.

| Revision | CI run | Artifact | Frames |
| --- | ---: | ---: | ---: |
| t4 `6fdde05` | [49442841668](https://github.com/mingzhangyang/tank-battle-3D/actions/runs/49442841668) | [16835101854](https://github.com/mingzhangyang/tank-battle-3D/actions/runs/49442841668/artifacts/16835101854) | 22 |
| t51 `993238a` | [49588490401](https://github.com/mingzhangyang/tank-battle-3D/actions/runs/49588490401) | [16903409220](https://github.com/mingzhangyang/tank-battle-3D/actions/runs/49588490401/artifacts/16903409220) | 28 |
| t52 `0b3b38e` | [49596636442](https://github.com/mingzhangyang/tank-battle-3D/actions/runs/49596636442) | [16909045622](https://github.com/mingzhangyang/tank-battle-3D/actions/runs/49596636442/artifacts/16909045622) | 28 |
| main `deb4292` | [49615416685](https://github.com/mingzhangyang/tank-battle-3D/actions/runs/49615416685) | [16917321074](https://github.com/mingzhangyang/tank-battle-3D/actions/runs/49615416685/artifacts/16917321074) | 32 |

SHA-256 of downloaded ZIP bytes (before extraction):

- t4: `0661fa9dd3df5ddfec503f83c43e03e1f8f4af9b086a9ea0b41528a266678a23`
- t51: `ede6c6ba4f7607a01191b14b96ea28c78f69222b7672c0c556dd84e01276df4d`
- t52: `7acb6a0cab942fe83248acaf83abc89f0f118f50a49582f52786d229b10d9082`
- main: `e220c1121740c9fc79aa8ff9489500eeece772108abfbf3323011a066989a8dd`

The latest archive contains 32 distinct original PNG/JSON pairs: 12 board replays,
9 vehicle/combat/reduced-motion stills, 6 title/guide/settings/pause captures and
5 result stills.
Attachment copies are excluded. All 32 frame pairs were inspected as contact sheets;
selected board and combat frames were inspected at CSS resolution. Representative combat,
Citadel and reduced-motion captures were downsampled and transformed with the Machado
full-severity matrices in linear sRGB. These illustrative CVD images are derived evidence,
not a substitute for accessibility testing or original PNGs.

## Visual dispositions (reviewed baseline)

| T4 finding | T5.3 evidence | Disposition |
| --- | --- | --- |
| Flat battlefield, pronounced grid, missing scenery | Deeper shadows and tray, four small rim clusters; checker still prominent | Improved; quiet alternating felt tones in T5.4 |
| Small board and empty tabletop | Larger desktop board; centered landscape with separated controls; portrait uses width | Improved; small-screen tank scale remains constrained by full board and input clearance |
| Brick competes with enemies | Neutral clay and distinct silhouettes; actual CVD examples retain team cues | Improved; road and clay top are too close on River/Citadel |
| Menu over battlefield | Opaque title/guide on all three orientations | Static visual pass |
| Diagnostic clutter | No visible DC label in ordinary frames; replay JSON retains counters | Static visual pass |
| Muddy victory | Warm, lighter win versus distinct dark loss; actions visible in selected stills | Static visual pass; staged win HUD incorrectly shows 12 enemies and Wave 1/3 |
| Flat water and steel | Continuous water, tapered ripples, rivets and contrasting steel inset | Improved; motion and material appearance on physical screens pending |

No screenshot shows a clipped tray in the inspected matrix. North-row vehicles can
project over the far rim; the tank silhouettes remain visible in these stills. The
board is not a full-bleed landscape image: side space is deliberately used for controls.
No new zoom/camera or scenery expansion is justified by the fixed-frame evidence.

## Raw GL counts (actual reviewed captures)

22 T4, 28 T5.1 and 28 T5.2 pairs match the latest metadata. Every matched pair has
zero draw-call delta. T5.2 and main have identical raw call and triangle counts on all
28 matches. T5.1 to main changes triangles by -984 to +528 on matched frames. Raw counts
include shadow passes; they are not the renderer's visible-triangle metric or a device
frame-time measurement. Requested-tier maxima (calls / triangles) in this 32-frame
sample: High 34 / 53294, Balanced 32 / 53022, Low 13 / 23662. They are numerically
below the respective tier ceilings, without certifying the fixed-load/mobile gate.

| Frame | Tier | Calls | Triangles | Δ vs T4 | Δ vs T5.1 | Δ vs T5.2 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| brick | high | 31 | 52186 | +0 | +0 | +0 |
| campaign-complete | high | 16 | 39374 | +528 | +528 | +0 |
| citadel-balanced-landscape | balanced | 20 | 43754 | — | +528 | +0 |
| citadel-balanced-portrait | balanced | 20 | 43754 | — | +528 | +0 |
| citadel-high | high | 20 | 43754 | +528 | +528 | +0 |
| citadel-low | low | 13 | 23334 | +336 | +336 | +0 |
| combat | high | 34 | 53294 | +0 | +0 | +0 |
| damage | high | 30 | 52858 | +0 | +0 | +0 |
| defeat | high | 26 | 49618 | +0 | +0 | +0 |
| guide | high | 17 | 41470 | +0 | +0 | +0 |
| home-landscape | balanced | 17 | 41470 | — | — | — |
| home-portrait | balanced | 17 | 41470 | — | — | — |
| home | high | 17 | 41470 | +0 | +0 | +0 |
| loss-landscape | balanced | 16 | 41406 | — | — | — |
| loss | high | 16 | 41406 | +0 | +0 | +0 |
| meadow-balanced-landscape | balanced | 20 | 44314 | — | +0 | +0 |
| meadow-balanced-portrait | balanced | 20 | 44314 | +0 | +0 | +0 |
| meadow-high | high | 20 | 44314 | +0 | +0 | +0 |
| meadow-low | low | 13 | 23662 | — | -144 | +0 |
| pause | high | 17 | 41470 | +0 | +0 | +0 |
| reduced-motion | balanced | 32 | 53022 | +0 | +0 | +0 |
| river-balanced-landscape | balanced | 20 | 35586 | -816 | -816 | +0 |
| river-balanced-portrait | balanced | 20 | 35586 | — | -816 | +0 |
| river-high | high | 20 | 35586 | -816 | -816 | +0 |
| river-low | low | 13 | 19394 | — | -984 | +0 |
| settings | balanced | 17 | 41470 | +0 | +0 | +0 |
| shield | high | 31 | 52494 | +0 | +0 | +0 |
| vehicles-front | high | 28 | 52290 | +0 | +0 | +0 |
| vehicles-rear | high | 28 | 52290 | +0 | +0 | +0 |
| vehicles-side | high | 28 | 52290 | +0 | +0 | +0 |
| victory-portrait | balanced | 16 | 41406 | — | — | — |
| victory | high | 16 | 41406 | +0 | +0 | +0 |

`—` means no matched capture. Delta columns compare triangle counts, not timing.
The latest replay metadata separately reports effective tier and renderer draw calls;
legacy manifests do not contain those fields. The production build reported gzip
30.30 kB app JS, 132.94 kB Three.js, 4.21 kB CSS and 3.07 kB HTML (Vite units).

## Focused T5.4 candidate

Measured medians from 11 × 11 CSS-pixel regions of the original DPR-2 High PNGs:
checker samples at (882,265) and (823,265); road at (529,259), except Citadel
(350,259); clay top at (752,282). CIELAB ΔE76 in the sampled rendered colors:

| Stage | Checker | Road vs sampled upper clay |
| --- | ---: | ---: |
| Meadow | 4.54 | 11.03 |
| River | 6.27 | 5.60 |
| Citadel | 5.50 | 6.29 |

These are localized pixel samples, not minimum contrast across the rendered scene.
Reduce only the three theme checker differences, preserving approximately the mean
felt tone. Roads become warm muted ochre, light blue stone and muted slate-taupe respectively;
this differentiates routes from upper clay and steel without changing obstacle or tank tokens.
The field guide consumes the same theme tokens. No new assets, geometry, batches,
shadow settings, gameplay rules or camera changes. Update the benchmark presentation
revision to `t5.4-palette`; keep the deterministic fixture revision unchanged.

Independent nominal linear-sRGB / CIELAB calculation with identity and the three
full-severity Machado matrices; all four T5.2 brick tint scales included:

| Stage | Checker ΔE normal (old → new) | Min road/ground (old → new) | Min road/upper clay (old → new) |
| --- | --- | --- | --- |
| Meadow | 4.47 → 1.50 | 4.39 → 12.20 | 7.15 → 15.39 |
| River | 5.79 → 2.22 | 6.61 → 23.77 | 5.43 → 33.05 |
| Citadel | 5.42 → 1.95 | 7.87 → 11.73 | 4.38 → 19.03 |

PR #17 review identified a road/steel contrast regression. Compare minimum ΔE76
across all four vision matrices and steelDark, steel, steelLight and steelHighlight:

| Stage | Pinned main | Initial T5.4 | Revised T5.4 |
| --- | --- | --- | --- |
| Meadow | 25.41 | 32.93 | 32.93 |
| River | 12.75 | 3.72 | 14.88 |
| Citadel | 12.98 | 6.78 | 13.95 |

Guard nominal checker ΔE in [1, 3], road/ground ≥ 10, road/upper clay ≥ 12,
road/steel ≥ 12, and retain enemy/upper clay ≥ 28. These are project art targets,
not WCAG thresholds or proof of rendered obstacle contrast. The revised River
and Citadel roads still require matched visual acceptance.
Correct the capture-only win/complete fixture's spawned and defeated counts so the
HUD agrees with its staged result. It remains a staged still, not a replay; sample
score remains illustrative. Add browser assertions for zero remaining and Wave 3/3.

## Remaining gates

- [x] Read latest main CI logs and original artifacts; matched static review and raw GL comparison.
- [x] Independent candidate palette calculations; verify the new token guards are feasible.
- [ ] Run locked install, format, typecheck, unit and browser suites on the candidate.
- [ ] Re-capture all 32 scenes; check three stage palettes and CVD images against the pinned baseline,
      including steel on roads, water/road separation and field-guide thumbnails.
- [ ] Run fixed silent lab on physical iOS Safari and Android Chrome in both orientations,
      Balanced tier, three runs each; every p95 must be ≤ 33.3 ms. Compare real geometry/shadow
      bytes, render resolution and frame time. Test actual touch, safe areas, audio, screen reader,
      reduced motion and full campaign; record device and browser versions.

Do not declare the final art/device gate passed solely from software-GPU stills or
CI. No new CI, PR or main change was made during this review.
