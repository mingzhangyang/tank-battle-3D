# T5.2 - Material and miniature scenery (candidate)

Baseline: PR #14 merge `993238ad6ba4397ff16446a63b8fea87e417c0c9`.
Scope: T4 visual review issues 3 and 7, plus its scenery recommendation from issue 1.
No gameplay, camera, control layout, quality cap, or simulation fixture changes.

- Sand-clay upper course and four coordinate-stable linear tints; slightly asymmetric top
  course rotates by quarter. Quarter positions, damage masks and geometry batch stay intact.
- Steel gets a satin metallic finish, stamped face and more exposed rivets; the same batch
  and material survive capacity growth. Water gets an abutting square plane, satin finish,
  tapered dark and light inlays and the existing bounded ripple motion.
- Four low plants are baked into the existing tray geometry outside the grid. No new
  render passes, meshes, texture assets or animation loops. All tiers keep the same kit.
- Benchmark presentation revision becomes `t5.2-materials`; the deterministic fixture
  revision and seed stay unchanged. Compare actual GL metrics, not just batch counts.

## Acceptance

```sh
npm ci --no-audit --no-fund
npm run format:check
npm run typecheck
npm test
npm run build
npx playwright test tests/browser/t45-frames.spec.mjs tests/browser/t51-layout.spec.ts
npm run test:browser
```

- [ ] Verify nominal upper clay token and four tint variants against the three enemy hull
      tokens in normal and Machado full-severity protan/deutan/tritan linear-sRGB
      simulation (CIELAB Delta E 76 >= 28). This test does not certify lower courses,
      shadows, highlights, tone mapping, or actual screenshot pixels.
- [ ] Compare matched T5.1/T5.2 golden frames on all three stages and tiers, at the same
      seed, tick, DPR, viewport, quality and browser. Review combat, destroyed quarters,
      vehicle angles and reduced motion. Apply color-vision simulation to actual captures;
      check enemy silhouettes, projectile visibility and brick vs path legibility.
- [ ] Verify material reuse across layer growth, brick appearance across damage/reset,
      water vertex restoration and rim plants outside the playable footprint.
- [ ] Record draw calls, triangles, geometry/shadow bytes and render resolution against
      the same fixed silent lab workloads; verify T4 budgets and no additional batches.
- [ ] Physical iOS Safari and Android Chrome: three Balanced samples per orientation;
      p95 <= 33.3 ms. Review normal motion, controls, gameplay and visual quality.

No historical screenshot is overwritten. Full CI, new WebGL captures, art sign-off and
physical-device performance remain unverified until executed and recorded.
