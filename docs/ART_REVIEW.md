# Art direction review — pre-T2

Status: review of the T0 art bible and the shipped T1 render, with the highest-impact fixes landed in the same change. Date 2026-12-14. Reviewed: `docs/ART_DIRECTION.md`, `art/design-tokens.json`, the four T0 concept plates, `index.html`, `src/style.css` and every module in `src/render/`, against real captures of the production build (not code alone).

Scope guard: gameplay and simulation are untouched (`src/core`, `src/maps`, `src/ai`, tuning, fixture and seed unchanged; `tests/golden.test.ts` passes unmodified). The renderer still only reads World state, and the decorative particle RNG is still separate from gameplay.

## How the frames were captured

`scripts/art-frames.mjs` drives the production build (`npm run build`, then `vite preview`) in Chromium with SwiftShader (`--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`). The historical PNGs below used 150 RAF callbacks (expected simulation tick 149 because the first callback advances zero ticks; the exact tick was not recorded). The corrected script targets a verified simulation tick (default 150, seed 20261214, no player input) with a fixed 1000/60 ms clock, screenshots at deviceScaleFactor 2, and rejects missing frames, paused/failed rendering, unexpected ticks or zero draw statistics. Its opt-in `capture=1` mode disables HUD throttling so the recorded tick and main-pass draw count are exact. Recapture both builds with the same verified target tick before making a new comparison.

### Recapture both builds at the same tick

The unmodified pre-art-review baseline (`a864c84b74ed2bb1b003ce2abc34058852f840f9`) does not support `capture=1`: its 180 ms HUD throttle leaves `data-tick` stale, so the strict capture clock correctly rejects it. Backport **only** the capture instrumentation in `src/ui/hud.ts` to a disposable detached worktree. At `88ade00c0b5c0bf33284c41d6d9e167f83c142d1`, that file differs from the baseline only by the opt-in HUD throttle bypass; no art, render, layout, simulation or fixture changes are needed.

From a clean checkout of this PR (with both commits available locally), using Node 22:

```sh
git worktree add --detach ../tank-art-baseline a864c84b74ed2bb1b003ce2abc34058852f840f9
git -C ../tank-art-baseline restore --source=88ade00c0b5c0bf33284c41d6d9e167f83c142d1 -- src/ui/hud.ts
git -C ../tank-art-baseline diff --name-only
git -C ../tank-art-baseline diff -- src/ui/hud.ts
```

Verify that the only changed path is `src/ui/hud.ts` and the diff adds the `capture=1` flag and gates the existing throttle on it. Do not commit this temporary change or copy newer renderer assets into the baseline.

In two separate terminals, build and serve both checkouts; wait for each preview to report its listening address before capturing. In the PR checkout (after):

```sh
npm ci
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

In the detached baseline worktree (before):

```sh
cd ../tank-art-baseline
npm ci
npm run build
npm run preview -- --host 127.0.0.1 --port 4174 --strictPort
```

In a third terminal at the PR checkout, run the **same** corrected capture script against both servers. Use the same Chromium executable for both (run `npx playwright install chromium` in the PR checkout if needed, or set `CHROMIUM_PATH` to a preinstalled Chromium). Use a fresh output directory so historical PNGs remain untouched:

```sh
out=$(mktemp -d)
BASE_URL=http://127.0.0.1:4174 node scripts/art-frames.mjs "$out/before" 150 > "$out/before.json" &&
  BASE_URL=http://127.0.0.1:4173 node scripts/art-frames.mjs "$out/after" 150 > "$out/after.json"
```

Require both commands to exit successfully and each shot in both JSON reports to show `tick: 150`, `completedFrames: 151`, and positive draw/triangle counts. Compare matching viewport/quality pairs only. Keep the historical figures and budgets below labeled unverified until both sets are recaptured and inspected; these instructions do not retroactively validate the historical PNGs. Stop the previews and discard the temporary HUD edit in the detached worktree when finished.

| Viewport | Before | After |
|---|---|---|
| Desktop 1280×900, High | ![before desktop](screenshots/before-desktop-high.png) | ![after desktop](screenshots/after-desktop-high.png) |
| Portrait 390×844, Balanced | ![before portrait](screenshots/before-portrait-balanced.png) | ![after portrait](screenshots/after-portrait-balanced.png) |
| Landscape 844×390, Balanced | ![before landscape](screenshots/before-landscape-balanced.png) | ![after landscape](screenshots/after-landscape-balanced.png) |
| Lab page, Low | — | ![after lab low](screenshots/after-lab-low.png) |

## Verdict

The T0 concept is strong and worth keeping: a warm, handmade tabletop diorama with chunky collectible tanks, a fixed orthographic camera and a paper-and-ink interface. It is original, readable in principle and cheap to render. The shipped T1 frame did not yet reach that bar. It looked like a flat, washed-out grid floating in beige, and two palette decisions worked against readability. Both were baked into the bible and the concept plates, so they had to be fixed at the source rather than tuned in code.

## Findings, ranked by impact

| # | Finding | Impact | Resolution |
|---|---|---|---|
| 1 | **Enemies camouflaged against walls.** Pip `#E78965` was almost the same colour as `brickLight` `#E59B79` (ΔE 11, and 7 under deuteranopia), and Bastion `#B95A4E` matched `brick` `#C87559` (ΔE 12). In play, an enemy beside a wall dissolved into it. | Core arcade readability | **Fixed.** Enemy hulls are more saturated (Pip `#E8673F`, Bolt `#E3A23A`, Bastion `#B8424E`) and the walls are dustier and lighter on top. Enemy-to-wall ΔE is now 29–36. Enemy badge marks are ink, not brown. |
| 2 | **Friend vs enemy sat on the red–green confusion axis.** Mint against coral collapses under protanopia (ΔE 72 → 18 against Pip). Mint against the meadow was only ΔE 14–20, so the player's own tank was the least visible unit on the board. | Accessibility, and the player's own tank | **Fixed.** The friendly hull is now toy cobalt `#4A86C8`, which is ΔE ≥ 50 from every enemy under protan, deutan and tritan simulation and ΔE 65+ from the meadow. A cream **ground ring** under player tanks adds a shape cue that does not rely on colour. The archetype is renamed Sky in the art docs and concept plates. |
| 3 | **Flat, washed-out lighting.** ACES at exposure 1.12 plus a 2.05 hemisphere fill flattened every form, faded cast shadows to near-invisible and shifted terracotta towards yellow and the meadow towards grey. The screen did not match the tokens. | Overall polish, materials | **Fixed.** Switched to `NeutralToneMapping` at exposure 1.0, which keeps token hue and chroma. Fill drops to 1.35 and the NW key rises to 2.9. The shadow frustum is fitted to the board (±10 instead of ±12). Every baked kit part gets a soft bottom-to-top occlusion ramp in its vertex colours, so stacked toy pieces separate without textures or outlines. |
| 4 | **No figure–ground.** The board was a 4 cm dirt-coloured slab on a background of nearly the same value. It read as a floating texture, not an object on a table, which loses the main idea of the concept plate. | Concept fidelity | **Fixed.** A thick bevelled wooden tray (light top edge, dark underside) sits on a new procedural **tabletop** with a vignette and a soft baked drop shadow, offset away from the key light. It is one quad with a 256² generated texture: 1 draw call and 2 triangles, so it works on Low, which has no shadow map. |
| 5 | **Noisy terrain.** The `(x+z)%3` grass pattern made diagonal stripes. Brick quarters alternated light and dark in a checkerboard. Steel was the brightest object on the board, so the eye went to indestructible scenery. Water was a flat, raised teal plate with visible seams between tiles. | Calm, premium feel; value hierarchy | **Fixed.** A gentle two-tone felt checker with near-closed seams. Each brick quarter is a stack of two bricks: a darker lower course and a bevelled top whose rounded edge reads as mortar, in one top tone. Steel is a dark slate plinth with a raised plate and four rivets. Water is recessed below the grass with seamless full-tile surfaces and shorter ripple marks. |
| 6 | **Base did not read as "defend me".** It was a small cream-and-grey block with a gold disc. | Game goal clarity | **Fixed.** A cream bunker on a pale plinth, a friendly-blue roof that ties it to the player's team, a gold medallion with an extruded cream star, and a small gold pennant. This matches the bible's "cream bunker, gold star, blue roof". |
| 7 | **Projectiles hard to see.** A 0.064-radius cream pellet on cream and light-green ground, with no edge, despite the bible asking for "a clear dark edge". | Combat readability | **Fixed.** The pellet is larger (0.078) with an ink back-face shell (the "dark edge") and a longer tracer. Cost is +1 draw call. |
| 8 | **HUD contrast and tactility.** The accent green `#397A69` on paper was 4.2:1 (the eyebrow and lab link are small text, so this fails AA). Coral `#B95036` on paper was 4.1:1. The corner label on the board was 2.6–3.3:1. Controls used 1 px grey borders, unlike the bible's "2 px outline, soft offset shadow". The title tracking (−0.065em) made letters collide. | Accessibility, brand finish | **Fixed.** `uiGreen` `#2F6A5A` (5.2:1) and `uiCoral` `#A3432C` (5.1:1, and 5.85:1 for cream text on the Fire button) are new tokens. The corner label sits on a paper pill. Buttons and selects have a 2 px ink outline and a 3 px offset shadow that collapses when pressed. The Fire button has an ink rim. The graphics/draw-call readout is de-emphasised. Title tracking is −0.04em. |
| 9 | **Mobile framing.** In portrait the board sat in a 530 px-tall viewport with about 40% empty bands, which pushed the controls away from the thumbs. In landscape the corner label overlapped the board and the footer was clipped at 390 px. | Mobile first impression | **Fixed.** The portrait viewport is square, so it hugs the width-limited board, and the controls move up by about 170 CSS px. In landscape the label is hidden and the viewport height accounts for the footer. Camera framing is fitted from board extents (6.95 × 6.25 half-extents), not a looser constant. |
| 10 | **Tokens, plates and render had drifted.** Lighting values were hard-coded in `view.ts`. The background `#E7DDC5` was not a token. The plates showed mint. | Single source of truth | **Fixed.** `world.lighting` (tone mapping, exposure, sun, sky, shadow radius) and the `table`, `tableEdge`, `wood`, `woodDark`, `uiGreen` and `uiCoral` palette tokens now drive the renderer. The CSS custom properties mirror the tokens. The concept plates were recoloured: player shades hue-shifted with lightness kept, and palette swatches updated. |

Residual risks noted but not fixed here:

- Bastion against `brick` is still only ΔE 13 under deuteranopia. Its silhouette (broad hull, dark cheek plates, hex badge, dark tracks) carries identity, but T4 should add a shared dark enemy team band or turret cap so every enemy reads as hostile at a glance.
- Water against friendly cobalt is close under tritanopia (ΔE ~12). Tanks never stand on water, so this does not affect unit identity.

## What changed in this PR

- **Tokens** (`art/design-tokens.json` v0.2.0): friendly/enemy hull family, terrain values, table and wood, UI accents, `world.lighting`.
- **Lighting and materials** (`view.ts`, `kit.ts`, new `stage.ts`): neutral tone mapping, rebalanced key and fill, fitted shadow frustum and camera, baked vertical occlusion, procedural tabletop with drop shadow.
- **Terrain** (`terrain.ts`): wooden tray, stacked-brick quarters (the four breakable quarters are preserved for T2), slate steel, recessed water, depot bunker. The instanced-layer structure, sync path and tests are unchanged.
- **Units** (`tanks.ts`, `projectiles.ts`): player ground ring, ink badge marks and cheek plates, outlined pellets and longer tracers.
- **HUD and page** (`style.css`): AA contrast, tactile controls, mobile framing.
- **Docs and art**: this review, updated art bible, recoloured concept plates, a shipped-render figure in the gallery, and the capture script.

## Budgets: before and after

Historical frame (150 callbacks, expected tick 149; not re-captured), 7 tanks. "Main pass" is `renderer.info.render.calls` (the HUD readout) and the Low-tier frame, which has no shadow pass. "With shadow pass" counts every WebGL draw in the frame. The scene geometry is the same on every tier; only the shadow pass, DPR and particles differ.

| Metric | Before | After | Budget (High / Balanced / Low) |
|---|---:|---:|---:|
| Draw calls, main pass | 18 | 21 | ≤ 120 / 80 / 60 |
| Draw calls incl. shadow pass (High, Balanced) | 29 | 32 | — |
| Triangles, main pass (Low) | 37,324 | 40,394 | ≤ 180k / 100k / 60k |
| Triangles incl. shadow pass (High, Balanced) | 69,376 | 75,250 | — |
| Peak particles | unchanged | unchanged (pool and tier caps untouched) | ≤ 180 / 90 / 40 |
| Shadows | 2048 / 1024 / none | 2048 / 1024 / none (Low gets the baked table shadow and contact blobs) | as §4 |
| Pixel-ratio cap | 1.75 / 1.25 / 1.0 | unchanged | as §4 |
| Gzip total / code / shell (`scripts/size.mjs`) | 137,809 / 136,302 / 14,429 B | 148,750 / 147,242 / 15,643 B | ≤ 5 MB / 1.5 MB / 500 KB |

The new draw calls are the tabletop, the player ring and the pellet edge shell. The extra triangles come mostly from the two-course bricks. To keep Low cheap, the ground tiles went back to 12-triangle plain boxes and the lower brick course is a plain box; a fully rounded version measured 67.7k on Low, over budget, and was rejected. The gzip growth is mostly Three.js tone-mapping and extrude code pulled into the engine chunk.

## Deliberately deferred to T4 art production

- Final tank models (GLB or refined procedural), proportions per archetype, track scrolling and suspension bob, turret ring detail, and a low-tier LOD.
- A shared enemy team band or turret cap (see residual risks). Shield, spawn and pickup visuals.
- Brick damage stages and rubble for T2 quarter destruction, base damage stages, shrubs with occlusion fading.
- VFX: muzzle flash sprite, layered impact puffs and defeat sequence (the particle system is untouched here), and camera impulse with reduced-motion handling.
- Water shading (subtle animated ripples; must stay static under reduced motion).
- Menu and logo lockup, typography scale for title and menu screens, pause overlay art.
- Golden-frame set across tiers on physical devices (§6 of the art bible) and a contrast audit of the final HUD in T5.

## T4.5 follow-up (candidate, not a completed visual review)

The historical desktop image above was inspected as a reference: the board is dominant,
but surrounding controls have an application-like toolbar and lack a recognizable opening
identity. T4.5 introduces a compact front cover, original field mark, map-layout illustrations,
one settings dialog, and shared mission report plates. Existing T4.1–T4.4 models, themes,
effects and audio are retained rather than arbitrarily redesigned without new screenshots.
The tabletop fibre detail is a hypothesis to inspect, not a measured visual improvement.
See the T4.5 matrix in [T4 validation](T4_VALIDATION.md) for actual evidence requirements.
