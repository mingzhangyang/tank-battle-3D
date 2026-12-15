# T5.3 — Interface and emotional polish (candidate)

Baseline: PR #15 merge `0b3b38ea99193d3329a751ebb0e23d4ebcba8313`.
Scope: T4 visual review issues 4, 5 and 6.

- The native front dialog becomes an opaque, full-viewport title/guide surface. It retains
  focus containment, nested settings, scrollable small screens, Escape-to-home from the
  guide and initial campaign order. Ordinary title/guide frames no longer render the
  obscured battlefield; capture-only stills still render for GL evidence.
- Graphics counters are displayed and updated only on laboratory, profile or explicit
  `?debug=1` routes. Ordinary art captures remain clean while retaining exact tick and GL
  statistics in JSON. The fixed lab fixture and T5.2 presentation revision remain unchanged.
- Victory, defeat and finale use distinct static marks, scrim, text and primary action.
  Pause, restart, stage carry, menu return, reload, reduced motion and audio lifecycle
  retain their existing behavior. No new runtime assets or gameplay changes.

## Acceptance

```sh
npm ci --no-audit --no-fund
npm run format:check
npm run typecheck
npm test
npm run build
npx playwright test tests/browser/t53-presentation.spec.ts tests/browser/t45-menu.spec.ts
npm run test:browser
```

- [ ] Title fully covers the field at desktop, portrait and short landscape sizes;
      no underlying HUD, stage headline or Resume control visible. Settings alignment,
      title/guide scrolling, keyboard focus, settings return and Escape verified.
- [ ] Standard/capture HUD has no DC readout; explicit debug, profile and lab retain
      tier and count. Capture JSON still contains positive GL evidence.
- [ ] Matched title, guide, settings, pause, win, loss and campaign-complete captures
      on T5.2/T5.3; added title portrait/landscape, victory portrait and loss landscape.
      Check legibility and emotional differentiation; verify result actions remain reachable.
- [ ] Check real game paths: next-stage score/lives carry, retry, return home, settings,
      context-loss recovery, page visibility and reduced motion; no extra audio or input.
- [ ] Re-run the existing T5.1/T5.2 regression and physical-device gates. Inspect real
      iOS Safari and Android Chrome, safe areas, keyboard/screen reader and touch.
      Art captures are staged stills, not gameplay, hardware or accessibility sign-off.

## Isolated layout evidence (implementation session)

System Chromium was exercised on a reconstructed HTML fixture using the candidate CSS,
the patched title/result markup, representative stage-cover SVG and the existing layout
rules. Nine viewport sizes (1280x900, 1366x768, 390x844, 430x932, 320x568, 320x400,
600x330, 844x390 and 667x375) passed the full-screen bounds, horizontal overflow, action
alignment, settings focus return, guide Escape return and canvas focus checks. Eighteen
result-card checks verified the win/loss scrims, visible marks and reachable primary action.
The compact landscape title fits without scrolling at the three tested landscape sizes;
the two shortest portrait sizes intentionally permit internal vertical scrolling.

The fixture is not the compiled game and uses a reconstructed subset of baseline CSS and
menu interactions. No historical captures are overwritten. Full CI, actual WebGL screenshots,
simulation transitions and physical device checks remain unverified until executed.
