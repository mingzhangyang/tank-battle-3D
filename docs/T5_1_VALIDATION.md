# T5.1 — Diorama framing and responsive field (candidate)

Scope: issues 1 and 2, plus the quiet-grid recommendation in
[T4 visual review](T4_VISUAL_REVIEW.md). The T4 review and its original captures are
historical evidence and must not be overwritten. Material/brick palette and menu/result
work are separate phases.

- Fixed screen-aligned orthographic camera at 47° (previously about 57°); north remains
  up and east right. Fit the projected tray and a conservative static model/marker
  envelope at every resize; reserve the existing lateral camera feedback.
- Deepen the front/back wooden rim, keep the felt checker/path colours and remove
  the gap between ground tiles. Strengthen the existing directional key relative
  to fill; retain all tier shadow-map sizes, contact shadows and texture batching.
- Wide desktop moves controls alongside the board and uses the available page height.
  Wide landscape puts the D-pad and Fire on opposite sides of the central canvas;
  narrow landscape retains its single control column. Portrait keeps the board
  width-limited, reduces safe horizontal padding and uses spare height for controls.
  Very short portrait screens prioritize reachable controls over maximum tile size.
  No stretch, crop, new render pass, new assets or gameplay-rule changes.

## Reproducible acceptance

The baseline is main at `0e739971200b63e241644d3b5fb1e76f5cd36939` (PR #13 merge).
Use the same Node 22, Chromium, viewport, DPR, quality, stage, seed, tick and capture
clock for paired baseline/candidate captures. The six new frame combinations require
the same capture matrix on the baseline checkout too. Do not compare the half-size
historical PR #13 images as pixel-identical baselines.

```sh
npm ci --no-audit --no-fund
npm run format:check
npm run typecheck
npm test
npm run build
npx playwright test tests/browser/t51-layout.spec.ts tests/browser/t45-frames.spec.mjs
npm run test:browser
```

- [ ] All tests and build pass; compare the twelve stage/tier/orientation stills and
      combat, vehicles, shield, damage, pause and reduced-motion frames.
- [ ] Human review: stronger depth, full tray and edge silhouettes, readable enemy
      rings, tanks and projectiles behind walls, no seam artefacts or clipped cues.
- [ ] Verify desktop, portrait, landscape, narrow screens and resize; no control
      overlaps, clipping, input direction changes or new scroll trapping.
- [ ] Compare draw calls, triangles, particles, estimated geometry/shadow memory and
      render resolution at the same fixed inputs against T4 limits.
- [ ] Matched physical-device benchmark and manual play on iOS Safari and Android
      Chrome; Balanced p95 <= 33.3 ms in each required sample.

Status: implementation candidate; full build, WebGL captures, visual sign-off and
physical-device performance remain unverified until the checks above are executed.
