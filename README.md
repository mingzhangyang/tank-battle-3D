# Tank Battle 3D

**Pocket Battlefield · 微缩战场**

A browser-first 3D cartoon arcade tank game: defend the base, break through miniature brick forts and outsmart enemy tanks. An original toy-diorama visual identity, not a remake using another game's assets.

![Pocket Battlefield concept — original editable vector artwork](art/concepts/battlefield.svg)

## Design baseline (T0)

- [Game design and development roadmap](docs/DEVELOPMENT.md)
- [Art direction and asset production specification](docs/ART_DIRECTION.md)
- [Pre-T2 art direction review](docs/ART_REVIEW.md), with before/after captures of the shipped render
- [Design tokens](art/design-tokens.json)
- [Tank and terrain concept sheet](art/concepts/asset-sheet.svg)
- [HUD and mobile interaction concept](art/concepts/interface.svg)
- [Effects and progression concept](art/concepts/effects.svg)
- [Local art gallery](art/index.html) — open locally in a browser, no dependencies.

## Technical direction

TypeScript + Vite + Three.js; WebGL 2 first. A deterministic 2D simulation drives real 3D rendering. HTML/CSS handles accessible HUD and menus. Cloudflare Static Assets/PWA for deployment.

## Status

**T2 implementation candidate.** The playable sandbox now has quarter-brick destruction,
terrain collision, explicit spawn positions and enemy-only depot damage. Tank damage, real AI,
and the campaign remain T3. T1 physical-device and visual acceptance are still pending; the
owner authorized starting T2 without claiming those gates passed. See
[T2 validation](docs/T2_VALIDATION.md).

Run with Node 22: `npm ci`, then `npm run dev`. Format with `npm run format`. Open the Performance laboratory in the footer for repeatable benchmarks. See [T1 validation and limitations](docs/T1_VALIDATION.md). The T0 SVGs remain original art targets, not game screenshots; the current shipped look is in [docs/screenshots](docs/screenshots/after-desktop-high.png).

No external asset dependency, game engine installation, or CI workflow is needed to view the concept gallery.
