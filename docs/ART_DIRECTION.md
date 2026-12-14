# Art Bible — Pocket Battlefield (T0)

**Creative direction:** a handmade miniature battlefield assembled on a tabletop, photographed in soft afternoon light. A collectible toy rather than photorealistic machinery. The world is playful, warm, non-graphic, and designed for instant arcade readability.

![Battlefield design target](../art/concepts/battlefield.svg)

## 1. Signature visual language

- **Silhouette first:** broad pill-shaped hull, large chunky treads, oversized low turret, short blunt barrel. No realistic military insignia, copied franchises, photoreal textures or gritty camouflage. The friendly tank is mint-green with a white round badge and one gold stripe. Enemies use coral accents and distinct triangular/chevron/hex marks, not color alone.
- **Materials:** painted matte molded wood/polymer, smooth broad bevels, subtle roughness; tiny metallic details on bolts and tracks only. Terrain resembles painted wood, clay and felt. No high-frequency noise at gameplay scale.
- **Light:** warm neutral key from northwest, cool sky fill, small contact shadow beneath each unit, soft cast shadow. Highlight on upper-left edges; don't bake directional lighting into reusable albedo. Use gentle tone mapping, sRGB output and linear material workflow. Avoid heavy bloom, harsh outlines, exaggerated contrast or permanently moving camera.
- **Camera:** orthographic, 45° azimuth, 55–60° elevation starting target (higher elevation if occlusion hurts play), fixed board framing with safe margins; orient input consistently to board axes with a small compass/tutorial. If perspective changes compromise clarity, use an aligned top-down orthographic variant. Keep full board readable. Hide/fade tall decorative foliage when it occludes units. Never hide enemy or projectile indicators.
- **Mood:** first environment Meadow Depot — dusty sage grass, terracotta fort walls, cream dirt paths, teal water, ivory steel, compact cream base with gold emblem. Later Snowbound Outpost, Canyon Workshop and Moonlit Dockyard share silhouettes and change palettes only after gameplay is proven.

## 2. Palette and semantic color

See [design-tokens.json](../art/design-tokens.json) for source values. Warm paper (#F4E9D5) backgrounds, dark ink (#283A37) UI text, meadow greens, terracotta bricks, slate steel and sea-glass water. Friendly mint (#68AD91), enemy coral (#DF7658) as consistent accent. Important buttons use dark ink with cream text; never use light yellow on light backgrounds for text. Enemy silhouettes, icons, and labels reinforce color. No critical information conveyed by color alone. Test contrast on actual HUD, not only this concept.

![Vehicle and terrain kit](../art/concepts/asset-sheet.svg)

## 3. Asset kit and modeling standards

World unit = one map tile. X/Z ground, Y up, default tank faces -Z; consistent pivots at ground center. Turret pivots at turret ring; muzzle is a named socket at barrel tip. Use reusable geometry/materials. Final runtime format glTF 2.0 / GLB where custom meshes needed, procedural rounded meshes for simple tiles. Original asset creation only; record provenance and licenses. This package contains editable **2D vector concepts**; T1/T4 produce actual runtime meshes, textures and animations.

| ID | Shape & identity | Geometry target (triangles, high tier) | Scale |
|---|---|---:|---|
| tank.player | Scout-like broad mint hull, cream round badge, gold stripe; single stubby barrel | 1,600–2,800 | hull 0.86 × 0.91; total height ~0.55 |
| tank.pip | smaller coral scout, narrow chassis, triangular pennant; quick readable shape | 900–1,600 | 0.68 × 0.76; height 0.43 |
| tank.bolt | ochre gunner, medium turret, chevron, longer barrel; coral enemy marker | 1,400–2,400 | 0.82 × 0.87; height 0.55 |
| tank.bastion | brick-red heavy, broad low armor, hex badge and twin cheek plates | 2,000–3,600 | 0.92 × 0.94; height 0.63 |
| tile.grass | beveled meadow tile, subtle grass specks; low contrast | ≤ 48 | 1 × 1 |
| tile.brick-quarter | terracotta rounded block, visible mortar gaps; no decal clutter | ≤ 96 | 0.48 × 0.48; height 0.38 |
| tile.steel | ivory-gray rounded steel, two bolts and seam | ≤ 160 | 1 × 1; height 0.40 |
| tile.water | shallow teal inset with restrained white ripples | ≤ 32 | 1 × 1 |
| tile.bush | three rounded leaf clusters, decorative and fadeable | ≤ 220 | 0.85 × 0.85; height ≤ 0.55 |
| tile.base | cream bunker with gold star medallion, blue roof, damage stages | ≤ 1,500 | 1 × 1; height 0.60 |
| pickup.* | round shield, plus repair, lightning rapid, wall reinforcement | ≤ 200 each | 0.35 × 0.35 |
| fx.* | pooled quads/low-poly chips; stylized silhouettes | budget by tier | see below |

Use 1–3 shared materials per tank archetype, no individual textures for each color variant. Rounded/beveled corners approx 0.03–0.06 world units; reduce bevel segments on low tier. Avoid tiny bolts that shimmer. Texture atlas optional (512–1024 px; compressed KTX2 only after compatibility validation); preserve padding and color space. GLB origin, scale, material count, triangle counts and screenshot must be verified on import. Optional low LOD at ~40–60% triangle count, no silhouette loss. Character rigs are separate turret/hull transforms; no skeletal rig necessary. Tracks may scroll procedural detail rather than articulate each link. Brick instances update only on damage; rubble is temporary decoration, not extra collision.

## 4. Animation and effects

![Effects sheet](../art/concepts/effects.svg)

- **Movement:** 80–130 ms visual hull turn interpolation, immediate logical direction, gentle suspension bob, treads visibly move. Avoid camera lag that changes targeting. Turret and muzzle align with logical firing direction.
- **Fire:** 70 ms recoil (0.05 world units), 100 ms warm flash, 120 ms settle; compact glowing cream pellet with clear dark edge and short tail. Projectiles never obscured by decorative particles.
- **Brick hit:** 4–8 chunky terracotta chips, 180–450 ms, quick fade; never leave long-lived piles obscuring collisions.
- **Tank defeat:** layered cream flash, amber/coral puff, 4–6 silhouette chips and gray dust, 300–650 ms. No gore, no photorealistic fire. Mild 100–150 ms camera impulse, capped at 1% screen width; disabled in reduced-motion mode.
- **Spawn:** soft ring + downward arrow for 700 ms; **shield:** stable mint ring and shield mark; **pickup:** brief rise with matching icon and label. Avoid rapid flashing; reduced motion removes shake, bob and decorative particles while keeping a static state indicator.
- **Sound:** toy-like rounded clicks, short muted thumps, wooden brick clack, soft brass chime, gentle upbeat original music; control music/effects separately and mute. No copied or scraped sound effects. Audio begins only after user gesture.

## 5. UI and responsive behavior

![Interface concepts](../art/concepts/interface.svg)

Desktop: board centered, small HUD bar (stage, score, lives, wave, pause), minimal instructional text below. Main menu: logo lockup, one primary Play button, stage select and settings secondary. Gameplay UI never competes with the board. Main menu and gameplay share dark ink, cream paper, tactile rounded cards, 2 px outline and soft offset shadows. Use system sans-serif; numeric counters tabular. No generic neon dashboard or excessive badges.

Mobile: portrait board fitted within safe-area, HUD compact; left multi-touch D-pad and right fire button below board, minimum 48 CSS px hit target, fire target ~72 px. Landscape board maximizes visible area, controls in side gutters where possible, adapt to visualViewport/safe areas; no forced orientation. Pointer capture; prevent scrolling only over control region. Pause and settings remain keyboard/screen-reader accessible. Focus visible; no critical text smaller than 14 CSS px for runtime. Reduced motion and sound settings accessible before first play. HUD text and button contrast ≥ WCAG AA target, validate real CSS implementation in T5.

## 6. Visual quality acceptance

Golden frames (T1–T5): empty scene, player front/side/rear, all 4 tanks in same scale, first stage fresh, heavy enemy behind brick, mid-wave battle, brick destroyed, low quality tier, mobile 390×844 portrait and 844×390 landscape, pause overlay, reduced motion. Capture at fixed seed/tick and documented viewport. Verify board boundaries, base and bullets visible; no clipping or shadow acne; tank silhouettes identifiable at small screen size; color-blind variants remain identifiable by marks/shape. Compare against these SVG targets for style, not pixel-perfect geometry.

## 7. Art production handoff

- T0: source concept plates and palette (this package).
- T1: one playable mint tank + 3 representative tile types, orthographic camera/light and real benchmark; verify silhouettes against these plates.
- T2/T3: complete functional tile kit, enemies and pickups; update specs when collision or scale changes.
- T4: final models, VFX, audio, menu/level art, low-tier variants and golden frames.
- T5: responsive UI and access checks; do not call art final until seen on physical devices.

All concept SVGs in `art/concepts/` are original, self-contained, editable, and not downloaded third-party assets. The static gallery is viewable locally. No runtime model, playable scene, texture atlas, audio or measured performance is claimed at T0. Working art direction is subject to owner approval.
