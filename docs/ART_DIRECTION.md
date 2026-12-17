# Art Bible — Pocket Battlefield (T0, revised pre-T2)

> Revision v0.2 (pre-T2 art review, see [ART_REVIEW.md](ART_REVIEW.md)): the friendly team moved from mint to toy cobalt for colour-blind-safe friend/enemy separation, enemy hulls were separated from the brick walls, and lighting, tray/table presentation, terrain kit and HUD contrast were brought up to the concept's bar. The original concept plates and pre-T2 captures are historical references; the live palette follows the current tokens.

**Creative direction:** a handmade miniature battlefield assembled on a tabletop, photographed in soft afternoon light. A collectible toy rather than photorealistic machinery. The world is playful, warm, non-graphic, and designed for instant arcade readability.

![Battlefield design target](../art/concepts/battlefield.svg)

## 1. Signature visual language

- **Silhouette first:** broad pill-shaped hull, large chunky treads, oversized low turret, short blunt barrel. No realistic military insignia, copied franchises, photoreal textures or gritty camouflage. The friendly tank (Sky) is toy cobalt with a cream round badge, one gold stripe and a cream ground ring that only player tanks carry. Enemies are warm (coral-orange, mustard, crimson) with ink triangle/chevron/hex marks; friend vs enemy must read by ring, badge and silhouette, not colour alone. Team colours are the most saturated things on the board; terrain stays dustier so units never camouflage against walls.
- **Materials:** painted matte molded wood/polymer, smooth broad bevels, subtle roughness (0.72, non-metallic); tiny metallic details on bolts and tracks only. Every kit part carries a soft baked bottom-to-top occlusion ramp in its vertex colours instead of outlines or texture maps. Terrain resembles painted wood, clay and felt. No high-frequency noise at gameplay scale.
- **Board presentation:** the 13 × 13 board is a felt-tiled wooden tray (light top edge, dark underside) resting on a warm linen tabletop with a vignette and a soft drop shadow toward the south-east. The table is one procedurally textured quad, so the figure–ground holds on Low without a shadow map.
- **Light:** warm neutral key from northwest, cool sky fill, small contact shadow beneath each unit, soft cast shadow. Highlight on upper-left edges; don't bake directional lighting into reusable albedo. Use neutral tone mapping (Khronos PBR Neutral, exposure 1.0) so on-screen hue and chroma match the tokens, sRGB output and linear material workflow. Key:fill ≈ 2.95 : 1.2, plus a cool 0.56 rim light from the east; values live in `world.lighting` in the tokens. Avoid heavy bloom, harsh outlines, exaggerated contrast or permanently moving camera.
- **Camera:** mild perspective, screen-aligned (azimuth 0°) at 47° elevation in the T5.6 candidate (55 tiles from the board centre), with an aspect-preserving fit of the projected tray, model and marker envelope. The deeper front/back rim separates tall edge silhouettes from the tray outline. Original T0 target: orthographic, 45° azimuth, 55–60° elevation starting target (higher elevation if occlusion hurts play), fixed board framing with safe margins; orient input consistently to board axes with a small compass/tutorial. If perspective changes compromise clarity, use an aligned top-down orthographic variant. Keep full board readable. Hide/fade tall decorative foliage when it occludes units. Never hide enemy or projectile indicators.
- **Mood:** first environment Meadow Depot — dusty sage felt in a soft two-tone checker, muted warm sand-clay stacked-brick walls, warm sand paths, recessed teal ponds, dark slate steel, cream bunker with a friendly-blue roof, gold star medallion and pennant. Later Snowbound Outpost, Canyon Workshop and Moonlit Dockyard share silhouettes and change palettes only after gameplay is proven.

## 2. Palette and semantic color

See [design-tokens.json](../art/design-tokens.json) for source values. Warm paper (#F4E9D5) backgrounds, dark ink (#283A37) UI text, meadow greens, warm sand-clay bricks (#D3C2A7 / #D8C7A7), slate steel (#8FA2A7) and sea-glass water. Friendly cobalt (#4A86C8, dark #2D5D93); enemy hulls Pip #E8673F, Bolt #E3A23A, Bastion #B8424E with enemy accent #E2553A. Friendly vs every enemy keeps CIELAB ΔE ≥ 50 under protan/deutan/tritan simulation; the nominal upper wall tint target is ΔE ≥ 28 against each enemy hull. UI accents are `uiGreen` #2F6A5A and `uiCoral` #A3432C (both ≥ 4.5:1 on paper); the Fire button is uiCoral with cream text (5.8:1). Important buttons use dark ink with cream text or a 2 px ink outline; never use light yellow on light backgrounds for text. Enemy silhouettes, icons, and labels reinforce color. No critical information conveyed by color alone. Test contrast on actual HUD, not only this concept.

![Vehicle and terrain kit](../art/concepts/asset-sheet.svg)

## 3. Asset kit and modeling standards

World unit = one map tile. X/Z ground, Y up, default tank faces -Z; consistent pivots at ground center. Turret pivots at turret ring; muzzle is a named socket at barrel tip. Use reusable geometry/materials. Final runtime format glTF 2.0 / GLB where custom meshes needed, procedural rounded meshes for simple tiles. Original asset creation only; record provenance and licenses. This package contains editable **2D vector concepts**; T1/T4 produce actual runtime meshes, textures and animations.

| ID | Shape & identity | Geometry target (triangles, high tier) | Scale |
|---|---|---:|---|
| tank.player (Sky) | Broad cobalt hull, cream round badge, gold stripe, cream ground ring; single stubby barrel | 1,600–2,800 | hull 0.86 × 0.91; total height ~0.55 |
| tank.pip | smaller coral-orange scout, narrow chassis, ink triangle badge; quick readable shape | 900–1,600 | 0.68 × 0.76; height 0.43 |
| tank.bolt | mustard gunner, medium turret, ink chevron, longer barrel; enemy accent stripe | 1,400–2,400 | 0.82 × 0.87; height 0.55 |
| tank.bastion | crimson heavy, broad low armor, ink hex badge and twin dark cheek plates | 2,000–3,600 | 0.92 × 0.94; height 0.63 |
| tile.grass | beveled meadow tile, subtle grass specks; low contrast | ≤ 48 | 1 × 1 |
| tile.brick-quarter | two stacked clay bricks (darker lower course, bevelled top); the bevel seam is the mortar; one top tone, no checkerboard | ≤ 96 | 0.48 × 0.48; height 0.38 |
| tile.steel | dark slate plinth, raised lighter plate, four rivets | ≤ 160 | 1 × 1; height 0.40 |
| tile.water | recessed teal pond, seamless across tiles, two short ripple marks | ≤ 32 | 1 × 1 |
| tile.bush | three rounded leaf clusters, decorative and fadeable | ≤ 220 | 0.85 × 0.85; height ≤ 0.55 |
| tile.base | cream bunker with gold star medallion, friendly-blue roof, pennant, damage stages | ≤ 1,500 | 1 × 1; height 0.60 |
| pickup.* | round shield, plus repair, lightning rapid, wall reinforcement | ≤ 200 each | 0.35 × 0.35 |
| fx.* | pooled quads/low-poly chips; stylized silhouettes | budget by tier | see below |

Use 1–3 shared materials per tank archetype, no individual textures for each color variant. Rounded/beveled corners approx 0.03–0.06 world units; reduce bevel segments on low tier. Avoid tiny bolts that shimmer. Texture atlas optional (512–1024 px; compressed KTX2 only after compatibility validation); preserve padding and color space. GLB origin, scale, material count, triangle counts and screenshot must be verified on import. Optional low LOD at ~40–60% triangle count, no silhouette loss. Character rigs are separate turret/hull transforms; no skeletal rig necessary. Tracks may scroll procedural detail rather than articulate each link. Brick instances update only on damage; rubble is temporary decoration, not extra collision.

### T4.1 vehicle-art candidate

The runtime vehicle kit uses the original palette and distinct roof profiles: circular Sky,
faceted Pip, rectangular Bolt and broad cheek-armored Bastion. All enemy roofs and rear
bands carry ink as a non-colour team cue; the cream player ground ring remains unchanged.
Tanks use shared satin paint (roughness 0.64) while terrain remains matte (0.72). Small tread
pads and insets use low-cost box geometry, keeping the original two instanced model batches
per archetype. Final visual sign-off and physical-device performance remain pending; see
[T4 validation](T4_VALIDATION.md).

### T4.2 environment-art candidate

The campaign stages share the tray, tile silhouettes and gameplay colors. Meadow Depot
uses sage felt, River Crossing cool sea-glass felt and broad crossing paths, and Clay
Citadel dusty stone-toned felt with a geometric path pattern. Stage palettes are in
`terrainThemes` in the design tokens. Water has staggered static ripple inlays. Destroyed
quarters leave squat, non-colliding clay chips; the depot gains roof scars as HP falls and
restores its appearance on repair. Theme switching reuses existing tabletop texture and
materials. See [T4 validation](T4_VALIDATION.md) for the pending visual and mobile gates.

### T5.2 material-art candidate

Brick uses restrained deterministic quarter tint and a rotated asymmetric top course;
the enemy/player tokens are unchanged. Steel uses a satin metallic material, a stamped
face and visible rivets. Recessed water uses a continuous, unbeveled surface and tapered
dark/light inlays; the original bounded animation and reduced-motion behavior remain.
Four low planted clusters are baked into the existing wooden rim outside playable cells.
The original concept plates remain historical. See [T5.2 validation](T5_2_VALIDATION.md)
for nominal palette checks and the required lit-frame and physical-device review.

## 4. Animation and effects

![Effects sheet](../art/concepts/effects.svg)

- **Movement:** 80–130 ms visual hull turn interpolation, immediate logical direction, gentle suspension bob, treads visibly move. Avoid camera lag that changes targeting. Turret and muzzle align with logical firing direction.
- **Fire:** 70 ms recoil (0.05 world units), 100 ms warm flash, 120 ms settle; compact cream pellet (r 0.078) with an ink edge shell and short gold tail. Projectiles never obscured by decorative particles.
- **Brick hit:** 4–8 chunky terracotta chips, 180–450 ms, quick fade; never leave long-lived piles obscuring collisions.
- **Tank defeat:** layered cream flash, amber/coral puff, 4–6 silhouette chips and gray dust, 300–650 ms. No gore, no photorealistic fire. Mild 100–150 ms camera impulse, capped at 1% screen width; disabled in reduced-motion mode.
- **Spawn:** soft ring + downward arrow for 700 ms; **shield:** stable friendly-blue ring and shield mark; **pickup:** brief rise with matching icon and label. Avoid rapid flashing; reduced motion removes shake, bob and decorative particles while keeping a static state indicator.
- **Sound:** toy-like rounded clicks, short muted thumps, wooden brick clack, soft brass chime, gentle upbeat original music; control music/effects separately and mute. No copied or scraped sound effects. Audio begins only after user gesture.

### T4.3 combat-feedback candidate

Muzzle flashes originate at the model socket. Clay chips, dust, warm sparks and faceted
defeat puffs share two instanced batches and the existing combined tier particle budgets.
A short lateral camera impulse responds only to actual damage or defeat; reduced motion
removes the impulse, decorative particles, recoil and water motion. The fixed board and
simulation remain unchanged. See [T4 validation](T4_VALIDATION.md) for acceptance.

## 5. UI and responsive behavior

![Interface concepts](../art/concepts/interface.svg)

Desktop: board centered, small HUD bar (stage, score, lives, wave, pause), controls and instructions beside the field on wide screens. Main menu: logo lockup, one primary Play button, stage select and settings secondary. Gameplay UI never competes with the board. Main menu and gameplay share dark ink, cream paper, tactile rounded cards, 2 px ink outline and a 3 px offset shadow that collapses when pressed. Use system sans-serif; display titles tracked no tighter than −0.04em; numeric counters tabular. Text over the 3D view sits on a paper pill. Developer readouts (tier, draw calls) are reserved for the laboratory, gameplay profile or explicit debug route. No generic neon dashboard or excessive badges.

Mobile: portrait board fitted within the safe area using the projected field aspect, HUD compact; left multi-touch D-pad and right fire button below board, minimum 48 CSS px hit target, fire target ~72 px. Landscape board maximizes visible area, controls in side gutters where possible, adapt to visualViewport/safe areas; no forced orientation. Pointer capture; prevent scrolling only over control region. Pause and settings remain keyboard/screen-reader accessible. Focus visible; no critical text smaller than 14 CSS px for runtime. Reduced motion and sound settings accessible before first play. HUD text and button contrast ≥ WCAG AA target, validate real CSS implementation in T5.

## 6. Visual quality acceptance

Golden frames (T1–T5): empty scene, player front/side/rear, all 4 tanks in same scale, first stage fresh, heavy enemy behind brick, mid-wave battle, brick destroyed, low quality tier, mobile 390×844 portrait and 844×390 landscape, pause overlay, reduced motion. Capture at fixed seed/tick and documented viewport with `scripts/art-frames.mjs` (fixed 1000/60 ms clock, frame 150, DPR 2; it also reports per-frame draw calls and triangles). Verify board boundaries, base and bullets visible; no clipping or shadow acne; tank silhouettes identifiable at small screen size; color-blind variants remain identifiable by marks/shape. Compare against these SVG targets for style, not pixel-perfect geometry.

## 7. Art production handoff

- T0: source concept plates and palette (this package).
- T1: one playable player tank + 3 representative tile types, orthographic camera/light and real benchmark; verify silhouettes against these plates.
- T2/T3: complete functional tile kit, enemies and pickups; update specs when collision or scale changes.
- T4: final models, VFX, audio, menu/level art, low-tier variants and golden frames.
- T5: responsive UI and access checks; do not call art final until seen on physical devices.

All concept SVGs in `art/concepts/` are original, self-contained, editable, and not downloaded third-party assets. The static gallery is viewable locally. No runtime model, playable scene, texture atlas, audio or measured performance is claimed at T0. Working art direction is subject to owner approval.

## T4.4 sound candidate

The original Pocket Battlefield theme is a sixteen-bar miniature march with five synchronized
parts: wooden pluck melody, bell-like answer, three-note harmony, soft plucked bass and sparse
toy percussion. Meadow Depot uses a warm 112 BPM arrangement, River Crossing a lighter 104 BPM
offbeat arrangement and Clay Citadel a lower 120 BPM arrangement. All share the original motif,
with a variation in the second eight bars. Keep the music behind gameplay; important cues duck
the music. Tactile impacts are short filtered resonators, not realistic military recordings.
All notes and PCM recipes are generated locally with Web Audio; no external audio assets or
third-party recordings. Listening and physical-device approval remain pending.

## T4.5 field kit

The homepage and field guide extend the tabletop palette with an original toy-tank mark,
an illustrated map cover drawn from each real board layout, and editorial paper plates.
The main action begins the existing three-mission campaign; subsequent maps are previews,
not new unlocks or direct-start modes. In play, the field remains dominant: one settings
dialog combines quality and sound, with quiet diagnostic counters outside normal play.
Menu, settings, pause, results and failure share the ink outline, paper surface and restrained
offset shadow. Stage-specific pale felt colors carry through the HUD and movement controls.
The existing tabletop texture gains only a low-amplitude fibre detail; art sign-off is
pending actual matched captures and listening. No new remote assets are used.

## T5.3 title and mission reports

The title and field guide occupy an opaque full-viewport paper surface, with the same
native modal focus isolation and campaign order. The cover is a larger original field
plate; the primary and secondary actions share a left edge. Normal play and art captures
omit graphics diagnostics; laboratory, profile and explicit debug routes retain them.
Success uses a light warm scrim, a stamped star and a green action; loss uses a restrained
dark scrim, a different mark and a clear retry. The final mission report celebrates the
whole collection. Pause and recovery keep their quiet, distinct treatment. No new
assets, simulation mechanics or camera changes. See [T5.3 validation](T5_3_VALIDATION.md).

## T5.4 comprehensive review

The T5.3 CI frames are reviewed in [T5.4 validation](T5_4_VALIDATION.md). The candidate
palette quiets the alternating ground tones and differentiates roads from clay across all
three themes. The field guide and battlefield share these tokens. Final matched candidate
frames and physical-device acceptance remain pending.

## T5.7 stage finishes

Meadow Depot pairs grass and wildflowers with dirt tracks and short fence rails.
River Crossing uses timber decking, capped mooring posts and lily pads.
Clay Citadel has a steel tray with copper pipes, vented clay slabs and striped intersections.
The field guide shares the stage palettes and shows simplified lane markings.

Keep the raised trim outside the playable rows. The low surface decorations share one
mesh and the trim is baked into the existing tray. Both follow the stage theme and
remain in place during brick damage. Unknown map IDs use the meadow finish.

The rear shelf adds a windmill and farm, a lighthouse and working harbour, or a
factory skyline. All landmarks share one static mesh per stage, behind the north rail.
A vertex-colour gradient warms or cools the table without changing gameplay materials.
The camera reserves the same headroom in all three stages.

![Meadow, river and citadel at the same staged front view](screenshots/t57-scenery.webp)

These are Chromium captures of the front fixture at tick 120. For each stage index
from 0 to 2, open `/?capture=1&quality=high&stage=0&scene=front` with the corresponding
stage value. Inspect the northern row and the frame edges in both orientations.
