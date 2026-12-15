# T4 visual review — interface and battlefield

Status: reviewer opinion, not art sign-off. Date 2026-12-15. Capture revision [`6fdde05`](https://github.com/mingzhangyang/tank-battle-3D/commit/6fdde05c4f0eecf68f8fbc83f0145832b10f69fe).
This review covers the T4.5 interface and the rendered battlefield. It complements the
historical [pre-T2 art review](ART_REVIEW.md) and the [T2–T4 acceptance review](ACCEPTANCE_T2_T4.md).

## Method and limits

The frames come from the T4.5 golden-frame suite (`tests/browser/t45-frames.spec.mjs`) run on
a production build. It uses Chromium with software WebGL (SwiftShader) at deviceScaleFactor 2,
fixed ticks and stage-specific seeds (`20261214 + stage`, with zero-based stage indices):
Meadow Depot 20261214, River Crossing 20261215 and Citadel 20261216. The seven copies under
`docs/screenshots/t4-*.png` are downscaled to half size.

The [capture manifest](screenshots/t4-frame-manifest.json) maps each illustration to the
corresponding golden-frame name and preserves the actual JSON from the successful
[CI run 49442841668](https://github.com/mingzhangyang/tank-battle-3D/actions/runs/49442841668)
at the cited revision. The [original CI artifact](https://github.com/mingzhangyang/tank-battle-3D/actions/runs/49442841668/artifacts/16835101854)
contains full-size PNGs and JSON for the entire suite (subject to artifact retention).
The preserved JSON is evidence from that CI run, not a recovered local capture log;
exact pixel identity between the CI images and the existing review copies has not been established.

Reproduce the capture configuration in a fresh checkout (Node.js 22, as in CI).
The cited revision is not an ancestor of the review PR; do not use an arbitrary current checkout.

```sh
git clone --no-checkout https://github.com/mingzhangyang/tank-battle-3D.git t4-capture
cd t4-capture
git fetch origin 6fdde05c4f0eecf68f8fbc83f0145832b10f69fe
git checkout --detach FETCH_HEAD
npm ci --no-audit --no-fund
npx playwright install --with-deps chromium
npm run build
CI=1 npx playwright test tests/browser/t45-frames.spec.mjs
```

The suite writes full-size PNGs and per-frame JSON under `test-results/`.
Check the manifest's stage, seed, tick, viewport, quality and evidence type before comparing
frames; the pinned inputs do not guarantee identical pixels across different host/browser environments.

Reviewed: home, field guide, settings, pause, victory, loss, the three boards at High,
Balanced portrait/landscape and Low, the vehicle front/side/rear stills, and the combat,
brick, damage and shield stills.

Not covered: motion, effect timing, camera feel, audio–visual sync, real GPU output and
physical phones. The victory, combat and vehicle frames are staged stills, so their HUD
values (for example `Enemies 12` beside "Stage cleared") show the fixture, not a gameplay state.

## Verdict

The brand and interface layer is mature and consistent. The battlefield itself reads flat
and small. The "tabletop diorama" promise of the art direction is carried by the menus more
than by the game view.

## Strengths

- **One coherent system.** Cream paper, dark teal-ink text and a terracotta accent run
  through the home screen, guide, HUD, dialogs and result cards. No screen breaks the style.
- **Distinctive typography.** The heavy display headline with a red full stop
  ("Pocket Battlefield.", "Meadow Depot.") is memorable. Wide-tracked uppercase eyebrows
  give a clear hierarchy.
- **Consistent controls.** Thick dark outlines with an offset shadow give buttons and cards
  a printed-kit, toy-box quality that suits the theme.
- **The field guide is the strongest screen.** Its three map illustrations redraw the real
  boards in the token palette. The stage palettes (sage, sea-glass, clay) are clearly
  distinct yet read as one series.
- **Readable vehicles.** All four archetypes are distinguishable front, side and rear. The
  blue player tank with its cream ground ring stands out.

![Field guide](screenshots/t4-guide.png)

## Issues, by impact

### 1. The battlefield does not read as 3D

The camera is close to straight top-down and lighting contrast is low, so the board reads
as a 2D tile map. Grid lines on top of the alternating checker tint add a spreadsheet-like
texture. Scenery such as shrubs and props from the concept plates is not present yet.

![Meadow Depot, High](screenshots/t4-meadow-high.png)

### 2. The board is small for the viewport

- **Desktop:** the tabletop around the board takes nearly half the stage width and carries
  no information.
- **Landscape phone:** about a third of the stage area left of the board is empty beige.
- **Portrait phone:** roughly the bottom eighth of the page is unused.

The hull diameter is 0.86 tile, so on phones the tanks are small. Enemies on the top row
also overlap the board rim.

![River Crossing, Balanced landscape](screenshots/t4-river-landscape.png)
![Meadow Depot, Balanced portrait](screenshots/t4-meadow-portrait.png)

### 3. Brick dominates and sits close to the enemy palette

Salmon brick is the most common surface, and every brick looks the same. Orange and red
enemies standing next to brick separate less well than the blue player does. The pre-T2
review raised this risk for Bastion; the frames show it is reduced but not resolved.
Check it with colour-vision simulation during art sign-off.

![Combat still](screenshots/t4-combat.png)

### 4. The main menu does not feel like a title screen

The home dialog sits over a dimmed but visible game page. The `Meadow Depot.` headline,
the HUD and a `Resume` button all show through, so the menu reads as a pop-up over a game
already in progress. Inside the dialog, the `Settings` link is not left-aligned with the
two buttons above it.

![Home](screenshots/t4-home.png)

### 5. Developer data in the player HUD

The HUD's graphics readout shows the draw-call count (for example `HIGH · 13 DC`). This is
diagnostic information and belongs in the laboratory or a debug mode.

### 6. The result overlay mutes the moment

The victory overlay darkens the board to a muddy olive. A success moment looks heavier than
it should. A lighter scrim, or a warmer treatment for success than for loss, would help.

![Victory still](screenshots/t4-victory.png)

### 7. Low-detail materials

Water is a flat tint with short dashes. Steel blocks are plain light-grey slabs with no
metallic cue.

## Recommendations

In order of value for effort:

1. **Camera and light.** Tilt the camera noticeably and strengthen the key light's
   direction and shadows, so the board reads as an object on a table.
2. **Use the space.** Improve the aspect-ratio and layout fit rather than assuming uniform
   zoom can fill the stage. Keep the full board and rim, spawn markers and control clearance
   visible on desktop and both phone orientations.
3. **Quiet the grid.** Remove the grid lines or fade them to near-invisible, and let the
   checker tint carry the cell rhythm.
4. **Brick variety and separation.** Add slight per-brick tint and shape variation. Shift
   brick toward a yellower clay so red and orange enemies separate more clearly. Verify
   with colour-vision simulation.
5. **Real title screen.** Make the home screen a full page rather than a dialog over the
   game. Align the `Settings` link with the buttons.
6. **Hide diagnostics.** Show the draw-call count only in the laboratory or a debug mode.
7. **Result treatment.** Lighten the scrim and give success a warmer colour or motion.
8. **Materials.** Add simple water and steel cues within the existing draw-call budget.

Items 1–3 change the renderer and layout and need matched before/after captures on all
tiers, plus a performance re-check against the T4 budgets. Items 5–7 are interface-only.
