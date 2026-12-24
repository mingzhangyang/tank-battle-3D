# Tank Battle 3D

**Pocket Battlefield · 微缩战场**

A browser-first 3D cartoon arcade tank game: defend the base, break through miniature brick forts and outsmart enemy tanks. An original toy-diorama visual identity, not a remake using another game's assets.

![Pocket Battlefield concept — original editable vector artwork](art/concepts/battlefield.svg)

## Design baseline (T0)

- [Game design and development roadmap](docs/DEVELOPMENT.md)
- [Art direction and asset production specification](docs/ART_DIRECTION.md)
- [Pre-T2 art direction review](docs/ART_REVIEW.md), with before/after captures of the shipped render
- [T4 visual review](docs/T4_VISUAL_REVIEW.md) of the interface and battlefield, with recommendations
- [Design tokens](art/design-tokens.json)
- [Tank and terrain concept sheet](art/concepts/asset-sheet.svg)
- [HUD and mobile interaction concept](art/concepts/interface.svg)
- [Effects and progression concept](art/concepts/effects.svg)
- [Local art gallery](art/index.html) — open locally in a browser, no dependencies.

## Technical direction

TypeScript + Vite + Three.js; WebGL 2 first. A deterministic 2D simulation drives real 3D rendering. HTML/CSS handles accessible HUD and menus. Cloudflare Static Assets/PWA for deployment.

## Status

**1.0.0 is ready for release. The five-field campaign and map editor are playable offline. Acceptance on physical phones and the production deployment are pending.**
Five playable campaign boards, enemy AI, three hits per player tank, three lives, respawn protection, waves,
scoring, pickups and stage progression, with stage palettes, combat effects, original audio and
a unified field-kit interface. The T1 fixed laboratory remains separate. Listening, art sign-off
and the T1 physical-device gate are still pending.
See the [T2–T4 acceptance review](docs/ACCEPTANCE_T2_T4.md), [T3 validation](docs/T3_VALIDATION.md)
and [T4 validation](docs/T4_VALIDATION.md).

**T5.5: mobile touch.** A four-way thumb stick and a multi-touch Fire button,
a two-thumb landscape console with a full-height field, safe-area-aware portrait, and input
that is cleared on cancel, blur, tab switch and rotation. Keyboard play is unchanged. See the
[T5.5 validation](docs/T5_5_VALIDATION.md); checks on physical iOS/Android devices are pending.

**T5.6** adds soft contact shadows, painted road details, shoreline highlights,
grass and satin toy finishes. A mild perspective camera keeps the board axes aligned at the
centre. A cool rim light picks out bevels without another shadow pass. Physical-device checks
for far-row readability and frame time are pending.

**T5.7** adds stage-specific landscapes, perimeter scenery and atmosphere on all three boards.

**[T5.8 · merged in #21](docs/T5_8_VALIDATION.md)** improves narrow turns, late taps, route stability and wave spacing. Blue trails are yours. Wider orange trails are incoming fire. A repair at full health grants four seconds of depot protection.

**[T5.9](docs/T5_9_VALIDATION.md)** reduces paused rendering, restores a lost WebGL field into pause and reports average FPS, P99 and resource counts. Use `/?benchmark=1&quality=balanced` for the fixed fixture or `/?profile=1&quality=balanced` for a live report on pause. Physical iOS and Android acceptance is pending.

**[T5 installation and release](docs/T5_RELEASE.md)** · Build with `npm run build` and serve with `npm run preview`. Open Settings and wait for “Ready to play offline.” Use Install game when offered, or Share → Add to Home Screen in iOS Safari. Close all game windows to apply a downloaded update.

**T7 diorama pass** rebuilds the 3D art without touching the simulation. Walls are bonded clay courses, steel blocks are braced strongpoints, and the depot is a small bunker with a door, buttresses and visible damage. Tanks have sloped hulls, looped tracks and gun mantlets, and leave fading track prints. Each pickup has its own raised icon. High and Balanced add image-based light from a generated studio panorama. Low skips it. Desk props sit outside the tray. All geometry and textures are generated in code.

Run with Node 22: `npm ci`, then `npm run dev`. Format with `npm run format`. Open `/?benchmark=1&quality=balanced` for the Performance laboratory and repeatable benchmarks. See [T1 validation and limitations](docs/T1_VALIDATION.md). The T0 SVGs remain original art targets, not game screenshots; the historical pre-T2 render is in [docs/screenshots](docs/screenshots/after-desktop-high.png).

No external asset dependency, game engine installation, or CI workflow is needed to view the concept gallery.

## T6 field guide

**Start campaign** carries lives and score across five fields. Clearing a field saves the
next field’s starting lives and score locally. **Continue** returns to that checkpoint even
after a reload. Leaving a fight discards progress within that field. Starting over, resetting
a campaign, losing the run or finishing the final field clears the checkpoint. The best campaign
score stays on the title screen. Reset asks for a second press when it would erase a checkpoint. “Session only” means browser storage is unavailable.

**Field guide → Practice** starts a single field with fresh lives. Reset and Play again
repeat that field. Practice, custom maps and laboratory runs leave campaign records alone.

- **Meadow Depot** shields the depot for the first 20 seconds. Enemies fire at a third of their usual rate until
  four are down.
- **Clay Citadel** starts two tiles east of the depot. Cross the open back row to intercept
  either flank. See the [five-field replay and input comparisons](docs/T6_BALANCE.md).
- **Twin Locks** starts on the left bank. Hold the depot for 55 seconds or clear all 12 tanks.
  Darts have cyan fins and a high chirp. They chase quickly but fall in one hit.
- **Iron Relay** requires 12 kills within 120 seconds. Purple-armored Siege tanks take two hits and
  signal their shots for one second. Use the open crossroad to change lanes.
- **Map editor** starts with a copy of Meadow Depot. Tap or drag to paint terrain. Undo reverses a whole stroke.
  Move the player (P) or depot (A) in one tap. Add enemy spawns (E) or erase them with Ground.
  The editor flags blocked routes while you paint. Pick Clear 12, Hold 55s or Clear in 120s. Play field starts an independent practice run.
- **Local slot** previews one of three browser saves before loading. Save slot asks before replacing different data.
  Load slot replaces the draft. Undo and Redo cover up to 100 edits, including loads and imports.
  Reloading the page discards unsaved edits and undo history.
- **Share field** exports copyable JSON and validates imports before replacing the draft.
  Version 2 stores `version`, `name` (1–18 characters), `mission` (`clear`, `hold` or `blitz`)
  and `rows` (13 strings of 13 tiles). The input limit is 4096 characters.
  Ground, brick, steel and water use `.`, `b`, `s` and `w`. Include one A, one P and 1–6 E.
  Each enemy needs clearance and an open route to the player. Version 1 imports use the
  original Meadow spawn points and Clear 12. Existing saves remain in slot one.
