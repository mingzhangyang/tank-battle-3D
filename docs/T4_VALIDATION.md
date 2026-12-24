# T4 — Art production and feel

**T4.5 merged. Automated suite passed on 2026-12-15** (see [acceptance review](ACCEPTANCE_T2_T4.md));
listening, art sign-off and physical-device acceptance pending.
The baseline is T3 main (`f02c679`). The previous art review identified a residual
enemy-versus-brick contrast risk, especially Bastion under deuteranopia. This first
slice refines the vehicle kit without changing campaign rules or tuning.

## T4.1 — Vehicle kit

- Sky: rounded cobalt body and stepped circular turret, gold rear stripe and round badge.
- Pip: narrow short chassis, three visible wheels per side, faceted scout turret and triangle.
- Bolt: four wheels, longer barrel, rectangular gunhouse and chevron.
- Bastion: broad armor and dark cheek plates, thick muzzle, slab roof and hexagon.
- Every enemy has a dark roof cap and rear band; the player retains the cream ground ring.
  The base palette stays unchanged. The tank-only shared satin material uses roughness 0.64;
  terrain stays at 0.72. Small tread pads and insets use simple boxes to reserve geometry for
  large rounded silhouettes. No additional runtime assets or texture requests.
- Models are separated from interpolation and instancing in `src/render/tank-models.ts`.
  Each archetype still has one hull and one turret batch; existing ground cues, pose,
  recoil, rules, collision dimensions, seeded workload and golden digests remain unchanged.
- All tiers use the same economical geometry for now. Separate low LOD is deferred until
  profiling demonstrates need. The renderer revision is `t1-meadow-v3-tank-art`; older
  measurements and screenshots describe the prior model kit, not this candidate.

## Acceptance checklist

- [ ] Locked install, format, typecheck, unit tests, production build and browser CI.
- [ ] Tank tests: finite vertex data, triangle ceilings, bounded dimensions and unchanged batches.
- [ ] Original 6/19/49-proxy golden digests and campaign regression suite unchanged.
- [ ] Capture high, balanced portrait/landscape and low at fixed ticks with `scripts/art-frames.mjs`.
- [ ] Inspect all four archetypes in the lab, front/side/rear, in full board scale, including colour-vision simulation and Bastion against clay walls.
- [ ] Confirm the muzzle, projectiles, spawn/protection markers and cream player ring remain readable.
- [ ] Repeat fixed normal workload on physical iOS/Android in both orientations (three Balanced samples per combination, p95 <= 33.3 ms); compare frame time, draw calls and triangles against the prior renderer under identical conditions.
- [ ] T3 complete three-stage playthrough, difficulty and deadlock review.

The original art assets and committed pre-T2 screenshots are historical references. No
new screenshot, device FPS, completed balance playtest or final art sign-off is claimed
until actually captured or measured.

## T4.2 — Stage-specific environment and damage art

- Meadow Depot preserves sage felt and sand. River Crossing uses cool sea-glass greens,
  wider crossing paths and cooler water; Clay Citadel uses warm, dusty stone-toned tiles
  and a geometric path pattern. Original brick, steel, player and enemy colours remain.
- Stage ID and immutable authored brick masks accompany each grid; no change to map
  occupancy, spawn positions, simulation RNG, collision or damage rules.
- Ground and water tints update only when needed. The tabletop and tray reuse their
  existing meshes; the tabletop texture is not regenerated on stage changes.
  Water ripples are static, alternated and built from inexpensive boxes.
- Newly destroyed brick quarters leave two low, non-blocking clay chips.
  Initially absent quarters are not counted as damage. Rubble is one non-shadow-casting
  instance batch, hidden when empty; retry, stage advance and laboratory transitions
  reconstruct it from the actual current grid, not transient events.
- At two HP the depot shows one roof scar; at one HP a second scar and darker roof.
  Repair reverses the art even when the map version is unchanged. Zero HP hides the
  destroyed depot as before. The blue silhouette, star and HUD remain the primary cues.
- Benchmark render revision: `t1-meadow-v4-environment-art`; fixed simulation unchanged.

### Additional acceptance

- [ ] CI: stage ID/theme fallback, identical-layout theme transition, table texture reuse,
      actual stage transitions, partial bricks, destruction/reset/lab restore, health-only
      changes and repair, unchanged old terrain update tests and simulation goldens.
- [ ] Inspect each real stage at High, Balanced portrait/landscape and Low; inspect damaged
      quarters, 3/2/1/0 HP depot and repair. Verify no false obstacles, obscured tanks,
      projectiles or spawn markers, and check colour-vision variants.
- [ ] Measure worst-case rubble and updated normal-load fixture; compare triangle counts
      and frame times with T4.1 using the same device and orientation.

T4.2 uses static water and low-profile debris. Animated water, dynamic debris bursts
and camera feedback belong to T4.3 after visual/performance review. New environment
captures and device timings have not been measured yet.

## T4.3 — Combat feedback and motion

- Muzzle flashes use the actual model socket in the visual layer. Brick impacts emit clay
  chips and dust; other impacts emit compact sparks. Armor damage and confirmed defeats
  add layered toy-like bursts, distinct from protected impacts.
- Compare before/after tick tank references and HP, plus depot HP, without changing the
  simulation event stream, golden digests, collision or balance. Camera feedback is only
  triggered by confirmed damage/defeat, never ordinary fire or training impacts.
- Two instanced batches share the original combined tier particle caps (180/90/40).
  Important impacts can replace less important particles, and tier changes trim the pool.
  Empty batches are hidden; no per-particle meshes or new texture assets.
- Turret recoil travels at most 0.05 tile over 130 ms. Lateral camera impulse lasts 140 ms,
  is capped at 0.065 tile, preserves camera orientation and recenters on pause/reset.
  Reduced motion disables all decorative bursts, recoil, water motion and camera feedback.
  Final result effects settle without ticking the game; ordinary pause freezes animation.
- Shared water ripple geometry shifts by at most 0.035 tile on High/Balanced only; the
  shoreline and surface stay fixed, Low and reduced motion restore the original vertices.
  Identical time or disabled state causes no redundant buffer upload.
- Benchmark revision: `t1-meadow-v5-combat-feel`; original fixed seed and commands unchanged.

### Additional acceptance

- [ ] Automated tests: combined caps, reset and expiry, shielded vs actual damage,
      confirmed defeats/base loss, reduced recoil, bounded camera impulse, ripple restoration.
- [ ] Capture fire, brick impact, heavy armor hit, shielded hit, enemy/player defeat and
      depot destruction in all tiers; check projectile and campaign marker visibility.
- [ ] Verify final effects settle beneath the result overlay and pause/reset/lab transitions
      leave no stale camera offset, particles or recoil.
- [ ] Compare normal-load draw calls, triangles and physical-device frame times with T4.2.
      Test reduced motion and Low on mobile; no real device performance claim yet.

## T4.4 — Original audio and multi-track score

- Optional semantic presentation events distinguish actual brick breaks, armor damage, protection,
  depot damage/destruction, enemy arrivals, pickups and waves; original battle events, rules,
  commands, RNG, maps and golden expectations are unchanged. The adapter has no simulation writes.
- Original deterministic mono PCM recipes, normalized to 0.11 peak, with a ten-effect voice
  limit, per-cue throttle and priority replacement. Music has a separate 24-note voice limit,
  five coordinated tracks, sixteen-bar form, three arrangements and audio-clock lookahead.
- Independent music/effects gain, global mute, conservative master gain (0.48), compressor
  and temporary music ducking for important cues. Versioned local settings tolerate storage errors.
- First trusted gesture creates/resumes the graph; autoplay rejection retries on later gestures.
  Pause, restart and stage transitions cancel all scheduled sources. Resume restarts the phrase
  rather than replaying old events. Hidden/page-cached pages release the graph; returning
  requires the normal resume gesture. Terminal cues play once, with combat music stopped.
- The compact Sound disclosure lives in the footer. It is hidden on benchmark and art-capture
  routes. The benchmark route never creates an AudioContext, collects semantic feedback or
  schedules notes; its JSON records this condition. The existing renderer fixture revision
  remains unchanged. This is a rendering benchmark, not an audio-on performance measurement.

### Verification status and listening checklist

- [x] Source-level scope check: original golden expectations and gameplay rules retained;
      audio API calls isolated in presentation modules.
- [ ] Locked install, format, typecheck, all Vitest tests, build and Playwright: local checkout
      unavailable in this environment; normal public PR CI and subsequent readback required.
- [ ] New automated tests: distinct cue mapping, PCM bounds, score/arrangement/loop, voice caps,
      throttle, gesture creation, disabled lab, pause/reset, result cues, settings and missing API.
- [ ] Listen on headphones and speakers: four shots distinct; brick/steel/tank and shield
      immediately distinguishable; depot damage and destruction audible; pickups, arrivals,
      waves, win/loss clear without harsh peaks.
- [ ] Listen to at least two complete loops of each map; check harmony, counter-melody,
      dynamics, transitions, ducking and absence of fatigue or audible seams.
- [ ] Actual iOS Safari and Android Chrome: initial gesture, mute/unmute, independent gains,
      background/foreground, interruption, repeated pause/resume/reset, retry and next stage.
      Confirm no residual or duplicated voices. Desktop browser smoke is not physical evidence.
- [ ] Measure audio-on normal gameplay separately from the existing silent laboratory; no
      audio-on frame-time, memory, listening or device performance claim yet.


## T4.5 — Field kit and unified interface (implementation candidate)

Baseline: T4.4 merge `6b9bb2d`; its PR and main CI passed, and its three review threads
were resolved. The earlier screenshot review is historical, not a matched T4.4 capture.

- The homepage and field guide use original map-row illustrations and the same token palette.
  The guide previews three sequential campaign missions; starting always begins at Meadow Depot,
  with the existing score/lives carry and stage progression unchanged.
- Native menu/settings dialogs, one graphics and sound entrance, field-aware HUD, pause/result
  plates, recovery/loading states and reduced-motion-compatible, safe-area-aware controls.
  Opening settings during play pauses; closing requires explicit resume. The main menu ends
  the current run; no saved progress or unlock system is introduced.
- A restrained fibre variation is baked into the existing tabletop texture; no new runtime
  textures, materials, draw calls or meshes are requested by this change. Actual rendered
  quality and cost still require measurement.
- The fixed silent lab remains intact. The optional `?profile=1&quality=balanced` route measures
  real gameplay separately; pause to read frame percentiles, geometry, resource counts and the
  number of frames with a ready unmuted audio graph. This is not proof of audible playback.
  Use the same quality, seed, viewport, browser and player commands when comparing revisions.
  Reset, pause, viewport and quality changes delimit or invalidate samples.
- Capture-only stage and scene fixtures cannot affect ordinary gameplay. The golden frame
  suite checks fixed ticks and positive GL draw statistics; staged snapshots are explicitly
  distinguished from deterministic replays.

### Reproducible evidence

Run the following from a locked install and production build:

```sh
npm run format:check
npm run typecheck
npm test
npm run build
npm run test:browser
npx playwright test tests/browser/t45-frames.spec.mjs
```

Each T4.5 frame test writes PNG and JSON under `test-results/`; the standard public PR CI
uploads that directory in the `t1-validation-1` to `-3` artifacts, one per shard. The manifest gives seed,
tick, scene, viewport, DPR, quality, reduced-motion and GL counts. The still fixtures
deliberately arrange art states; they are not proof that gameplay produces those outcomes.
The legacy `scripts/art-frames.mjs` continues to support matched before/after runs against
the T4.4 and T4.5 production previews, with fixed tick 150 and identical browser settings.

### T4 comprehensive acceptance matrix

| Area | Automated / source status at implementation | Evidence still required |
| --- | --- | --- |
| T4.1 model kit, silhouettes and team identity | T4.4 baseline CI passed; T4.5 unchanged | Four model angles, wall contrast, actual visual review |
| T4.2 three maps, tray, rubble and depot health | T4.4 baseline CI passed; texture candidate changed | Inspect all three maps, damage and repair; measured resource cost |
| T4.3 combat effects, recoil, shake and reduced motion | T4.4 baseline CI passed; rules unchanged | Inspect combat, defeat, brick, shield, depot; check audio/visual timing |
| T4.4 original SFX and five-track music | T4.4 baseline CI passed; audio graph diagnostic added | Headphone/speaker listening, full loops, actual mobile audio |
| T4.5 homepage, guide, HUD, settings, recovery and results | 39 browser tests and 27 golden frames passed (2026-12-15) | Independent visual review |
| Deterministic rules, original golden digests | Full locked suite passed at `fa3113a` (2026-12-15) | None |
| Silent performance lab / matched baseline | Existing lab retained | Same-device T4.4/T4.5 reports, all tiers |
| Audio-on gameplay / repeated reset resource use | Diagnostic implemented | Actual measurements, repeated stage/reset/quality changes |
| Keyboard, contrast, touch, safe areas, reduced motion | Browser coverage added; no pass claimed | Review actual captures, screen reader and real device checks |
| Physical iOS Safari / Android Chrome | Not verified | Three Balanced normal-load samples per orientation and device |

Status meanings: **passed** only for executed checks with evidence; **failed** for measured
violations; **unverified** for checks not run; **manual art review** for subjective appearance
and listening; **physical device required** for hardware measurements and actual touch/audio.
No new T4.5 failures or passes are asserted without execution. Local locked install was blocked
by unavailable GitHub/network access; screenshots and performance data have not been generated
or inspected locally. CI passing is not art acceptance. T4 exit / T5 entry remains pending
until review and measurements are recorded (or an explicit owner decision is documented).
