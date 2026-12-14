# Tank Battle 3D

**Pocket Battlefield · 微缩战场**

A browser-first 3D cartoon arcade tank game: defend the base, break through miniature brick forts and outsmart enemy tanks. An original toy-diorama visual identity, not a remake using another game's assets.

![Pocket Battlefield concept — original editable vector artwork](art/concepts/battlefield.svg)

## Design baseline (T0)

- [Game design and development roadmap](docs/DEVELOPMENT.md)
- [Art direction and asset production specification](docs/ART_DIRECTION.md)
- [Design tokens](art/design-tokens.json)
- [Tank and terrain concept sheet](art/concepts/asset-sheet.svg)
- [HUD and mobile interaction concept](art/concepts/interface.svg)
- [Effects and progression concept](art/concepts/effects.svg)
- [Local art gallery](art/index.html) — open locally in a browser, no dependencies.

## Technical direction

TypeScript + Vite + Three.js; WebGL 2 first. A deterministic 2D simulation drives real 3D rendering. HTML/CSS handles accessible HUD and menus. Cloudflare Static Assets/PWA for deployment.

## Status

**Design only.** T0 establishes the target art and engineering specification. The SVG concepts are original editable illustrations, not runtime 3D models or screenshots of an implemented game. T1 will implement and benchmark a real 3D vertical slice.

No external asset dependency, game engine installation, or CI workflow is needed to view the concept gallery.
