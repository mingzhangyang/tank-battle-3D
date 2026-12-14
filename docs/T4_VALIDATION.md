# T4 — Art production and feel

**T4.1 implementation candidate; visual and physical-device acceptance pending.**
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

## Remaining T4 slices

- T4.2: Stage-specific scenery, clay damage and rubble, water and base damage art.
- T4.3: Muzzle flash, impact and defeat effects, recoil and reduced-motion camera feel.
- T4.4: Original gesture-unlocked audio, SFX/music controls and mute.
- T4.5: Unified UI/menu finish, golden frames, accessibility and performance review.

Do not mark T4 complete merely because a model candidate or automated test passes.
