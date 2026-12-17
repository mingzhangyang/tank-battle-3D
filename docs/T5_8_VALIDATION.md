# T5.8 — Campaign handling and combat

Merged as #21 at 52b9738. Final head 017415b passed 123 unit and 82 browser checks per the handoff. PR and main workflows succeeded. See [T5.9](T5_9_VALIDATION.md) for follow-up measurements.

Baseline: main 37b3537 (merged #20, successful PR workflow). T5.5 touch, T5.6 lighting and T5.7 scenery retained. No open issues or PRs at intake.

## Review and repeatable checks

No P0 blocker reproduced. Run `npm test` (117 → 122 tests, including the unchanged T1 golden fixtures). See tests/campaign-regression.test.ts. Simulation remains at 60 Hz.

| Priority | Probe | Baseline | Candidate |
|---|---|---|---|
| P1 | Meadow, z=10.5, x=6.30…6.70 by .05, north for 40 ticks, finish z<9 | 3/9 | 9/9, worst z=8.65 |
| P1 | Tap at ticks 1 and 20, count at 40 | 1 | 2 |
| P1 | Destroy distant brick mid-leg | Can reverse toward old center | Finish leg, check aim every tick |
| P1 | Blocked AI move, retry delay | 12–19 ticks | 4–8 ticks, staggered by ID |
| P2 | First two arrivals by stage, clear lanes | 3/3/3 s | 3.5/3/2.75 s |
| P2 | Repair at full HP | Wasted | 4 s depot shield, preserves longer protection |

Corner correction spends normal movement on lateral clearance within 0.21 tiles. It checks terrain and tanks. Late presses buffer for four ticks and cancel on turn, interruption or death. Holding retains the 22-tick cooldown (11 with rapid fire). Shell speed stays at 9 tiles/s. Keyboard and two-thumb controls share the command path. Existing stick hysteresis, spawn protection, heavy windup, pickup schedule (every second defeat before clear), hit effects and reduced-motion camera limits remain in place.

Wider orange enemy trails and thin cyan player trails share existing instance batches. The HUD checks incoming fire within one second against terrain at its existing update cadence. A tank may still intercept. Very short flights can land between HUD updates.

## Limits and evidence

Seed 1, fresh campaign per stage, hold fire without moving until loss. Survival ticks changed from 999/1311/3035 to 1058/1311/2931 and kills from 3/4/11 to 3/4/10. The third board rewards stationary fire. Wave spacing alone does not establish player difficulty. Check moving-player completion rates before further adjustments to target priorities or map balance.

Chromium SwiftShader on the candidate build, starting from the menu with Space held, [844×390](screenshots/t58-landscape.png) and [390×844](screenshots/t58-portrait.png). [Combat fixture](screenshots/t58-combat.png) uses the staged combat scene for a simultaneous projectile comparison. The PR workflow records the full browser matrix.

Pending physical review: physical iOS Safari and Android Chrome, low-end latency and p95, thumb reach, accessibility and reduced-motion review. Browser emulation cannot close these gates.

The baseline Chromium layout check at 320×568 measured 570 px document height. Reducing the short portrait control padding from 7 to 4 px per edge restored the 568 px limit without shrinking targets. Original 320×568 and 375×667 checks, two-thumb movement/fire and cancellation passed on the candidate. Production gzip total increased from 177,131 to 177,643 bytes (+512 bytes). Format, type check, build, 122 Vitest cases and two gallery contrast checks passed locally.
