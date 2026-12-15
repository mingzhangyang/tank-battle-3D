# T2–T4 acceptance review

Review date: 2026-12-15. Revision: `fa3113a` (T4.5 merge on `main`). Reviewer: automated
checks and simulation probes run in a Linux cloud container, plus inspection of the
generated frames. Not a physical-device, listening or human playtest review.

## Verdict

| Milestone | Decision | Open items |
| --- | --- | --- |
| T2 destructible battlefield | **Accepted (automated scope)** | T1 physical-device gate still pending; repeat with current renderer |
| T3 single-player campaign | **Accepted with follow-ups** | Re-run versioned probes; human three-stage playthrough and difficulty review |
| T4 art, feel, audio, interface | **Automated scope passed; manual acceptance pending** | Listening, art sign-off, physical iOS/Android timing and audio |

T4 exit / T5 entry remains pending until the manual items are recorded or the owner
documents a decision to proceed.

## Historical executed checks (all passed at `fa3113a`)

Environment: Node 22.23.5, Playwright 1.56.1 with the container's Chromium (build 1243),
software WebGL (SwiftShader) as configured in `playwright.config.ts`.

| Check | Result |
| --- | --- |
| `npm ci` | passed |
| `npm run format:check` | passed |
| `npm run typecheck` | passed |
| `npm test` | 10 files, 84 tests passed |
| Golden 6/19/49-proxy digests | unchanged since the pre-T2 refactor (`a864c84`); only `rules: 'training'` was added |
| `npm run build` | passed; total 167,646 B gzip, code 164,910 B, shell 32,270 B (limits 5 MB / 1.5 MB / 500 KB) |
| `npm run test:browser` | 39 tests passed (3.1 min), including all 27 T4.5 golden frames |

The pinned Playwright release looks for a different Chromium build than the one
preinstalled in the container. The browser run therefore used a temporary config
that only set `launchOptions.executablePath`. This is an environment difference,
not a product failure.

## Historical simulation observations (not independently reproducible)

The original scripts were not committed, and exact seed lists and command sequences were
not specified. The numbers below are author-reported observations only, not reproducible
acceptance evidence. T3's conditional automated acceptance rests on the locked suite
above; the versioned probes below must be run before their results can be used as evidence.

1. **Invariant soak.** 3 stages × 20 seeds × {idle player, random move-and-fire player}.
   The probe checked every tick and found no tank-to-tank overlap, no tank inside
   blocking terrain, never more than 12 spawns and no unfinished run within 15 minutes
   of simulation. The longest stretch with no change in kills, depot HP or lives was
   15.1 s. No enemy deadlock was observed.
2. **Respawn safety.** With an idle player, 60 of 160 deaths came at most 2.2 s
   after respawn, right after protection ended. With a player that stays put but
   keeps firing, no death came within 3.4 s (median 9.85 s). Short survival was observed
   in the idle strategy but not in the stationary firing strategy; other strategies were
   not established by this comparison.

   A trial change made respawn prefer spots outside every enemy's open lane. It
   only moved idle deaths to about 2.6 s and did not change the firing-player
   result, so it was reverted. Protection length (currently 2 s) remains a tuning
   question for the human playtest, not a confirmed defect.
3. **Difficulty order signal.** A deliberately crude scripted player (charge the
   nearest enemy, fire when aligned) cleared Clay Citadel in 30/30 seeds and Meadow
   Depot and River Crossing in 0/30. The bot is not representative, but this suggests
   checking whether stage 3 is easier than stages 1–2 during the human playtest.
4. **Active enemy cap.** A new group of four only spawns once the previous group is
   defeated; the historical probe observed at most 4 enemies active, below the configured cap of 6.
   The behaviour is consistent; either the design text (6) or the cap should be
   aligned deliberately.

## Versioned simulation probes (execution pending)

Run from the repository root after `npm ci`:

```sh
npx vitest run tests/acceptance-probes.test.ts
```

The opt-in runner exercises all three stages with world seeds 1–20 for idle, random
move-and-fire and stationary fire, and 1–30 for the charge bot. It caps each run at
54,000 ticks (15 simulation minutes), uses an independent seeded input RNG, defines
movement, firing and tie-breaking in source, and checks terrain clearance, tank overlap,
enemy accounting and spawn/active caps every tick. The idle/random soak also requires
termination within the cap. The JSON output lists each stage, strategy (per output group),
seed, result (including timeout), ticks, kills, lives, depot HP, peak active enemies,
longest progress gap and post-respawn death intervals in ticks. Initial-life deaths are
excluded from respawn intervals; divide ticks by the reported Hz for seconds. Keep the
output with its exact revision and runtime when rerunning.

These are newly specified probes, not a reconstruction of the missing historical scripts.
Their results may differ; no new numeric result or pass is claimed until they are executed.
The charge bot is a diagnostic, not a substitute for a human difficulty review.

## Frame inspection

Inspected meadow-high, meadow-balanced-portrait, citadel-low, vehicles-front and combat.
All four archetypes are distinguishable, Bastion remains readable against clay brick,
the cream player ring and depot star are visible, and HUD and controls are unclipped in
portrait. The header eyebrow was static (`· 01` on every stage); it now follows the campaign
stage (`· 01`–`· 03`, `· LAB` in the laboratory). After `fa3113a`, the browser suite
added assertions for all three campaign numbers and for the stage 1 → LAB → stage 1
transition on benchmark completion and invalidation. A stage 2 art-capture fixture also
checks restoration of `· 02` on invalidation, using the existing lab controls. These
additions are not included in the historical browser results above.

## Still required

- Human playthrough of all three stages: difficulty order, respawn protection length,
  deadlocks, keyboard/touch, pause/reset/retry/next stage and lab transitions.
- Headphone and speaker listening per the T4.4 checklist.
- Art sign-off, including colour-vision review.
- Physical iOS Safari and Android Chrome: T1 normal-load gate (three Balanced runs per
  orientation, p95 ≤ 33.3 ms), touch, audio unlock/interruption, safe areas.
