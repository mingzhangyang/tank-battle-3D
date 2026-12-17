# T5.5 — Mobile interaction & touch experience (merged #18, physical review pending)

Base: main `7391ee7` (T5.4, PR #17). Scope: input, layout and interaction only. No new
stages, no art rework, no PWA, no adaptive-quality changes. Simulation and rendering are
untouched: the deterministic golden-replay test and all GL counts are unchanged.

## What changed

| Task | Change |
| --- | --- |
| T5.5.1 Input architecture | `src/input/stick.ts`: pure stick math (dead zone, release zone, four-way snapping with axis hysteresis, knob clamp). `src/input/touch.ts`: `TouchStick` and `FireButton`, each owning its own pointer IDs with Pointer Capture. `src/input/actions.ts` combines keyboard, stick, fire and focused-button keys into one `Command`. The simulation still only calls `read()`, and Three.js is never involved. |
| T5.5.2 Stick and fire | The D-pad is replaced by a tin-toy thumb stick: felt base, cream knob, ink outline, lit chevron for the active direction. It snaps to four directions only, with no free aim. Dead zone 26% of the radius, release at 18% (no edge flicker), and 12° hysteresis past the diagonal so a wobbling thumb doesn't flip axes. The thumb can leave the stick and keep control. A second finger on the stick can't take it from the first. Fire tracks every pointer on it. A quick tap is latched until the simulation has read it once, so taps shorter than a tick still shoot (this also applies to the Space key). |
| T5.5.3 Orientation layouts | Short landscape (height ≤ 520 px) becomes a two-thumb console. Title and HUD card sit in the left gutter above the stick. Pause/Reset/Settings sit in the right gutter above Fire. The field takes the full safe height. Coarse-pointer tablets in landscape put the stick left and Fire right of the field. Portrait keeps the T5.4 field size exactly, with the stick sized to the old pad height. Every safe-area inset goes through `--safe-*` variables. The portrait field height limits now subtract the top and bottom insets (they ignored them before, so notched phones scrolled). |
| T5.5.4 HUD and menus | Gutter buttons are ≥ 44 px. On touch the legend shows "Drag the stick · hold Fire" instead of keyboard keys. On touch and pen, Reset during a live run needs a second tap within 2.6 s ("Tap again"); mouse and keyboard reset immediately as before. The confirmation belongs to one run and one uninterrupted stretch of play: any world replacement (reset, next stage), pause/resume, blur, rotation, failure or page disposal disarms it (PR #18 review). On touch screens, inert controls dim under the pause/result overlay. |
| T5.5.5 Interruptions | `pointercancel`, `lostpointercapture`, a release outside the control (window listener), window `blur`, `visibilitychange`, `pagehide` and an orientation change all clear every source. Clearing also forgets the captured pointers, so a finger still on the glass must lift before it can steer again. Rotating with a coarse pointer during play pauses the run. Long-press menus, callouts, text selection and drag are suppressed on the controls, and `touch-action: none` stops scroll and zoom from the field and controls. |

## Layout measurements (CSS px, Chromium, touch emulation)

Canvas size before (T5.4) → after; page scroll height equals the viewport in every case.

| Viewport | Canvas before | Canvas after | Stick / Fire | Scroll before → after |
| --- | --- | --- | --- | --- |
| 1280×900 desktop | 891×681 | 891×681 | 132 / 76 | none → none |
| 390×844 | 378×408 | 378×408 | 120 / 90 | none → none |
| 375×667 | 363×298 | 363×298 | 120 / 72 | none → none |
| 320×568 | 308×225 | 308×225 | 102 / 72 | none → none |
| 430×932 | 418×476 | 418×476 | 123 / 92 | none → none |
| 844×390 | 360×244 | **465×374** | 140 / 94 | none → none |
| 667×375 | 341×229 | **383×359** | 124 / 90 | none → none |
| 568×320 | 374×187 (both controls on the right) | **284×304** | 115 / 77 | **12 px → none** |
| 932×430 | 409×284 | **514×414** | 152 / 100 | none → none |
| 1180×820 touch tablet | stick and Fire both on the right | stick left, Fire right | 168 / 104 | none → none |

![Landscape before](screenshots/t55-landscape-before.png)
![Landscape after](screenshots/t55-landscape-after.png)

Also: [portrait](screenshots/t55-portrait.png), [568×320](screenshots/t55-landscape-568.png),
[landscape pause](screenshots/t55-landscape-pause.png), [touch tablet](screenshots/t55-tablet-touch.png).

## T5.4 golden-frame regression

Fixed-tick replays and staged stills were rendered before and after on the same machine
(software GPU, DPR 1), and the canvas element pixels were hashed:

| Frames | Canvas | Draw calls / triangles | Pixels |
| --- | --- | --- | --- |
| meadow/river/citadel High, meadow Low, combat (desktop) | unchanged | identical | **identical** |
| meadow/river/citadel portrait, victory-portrait | unchanged | identical | **identical** |
| meadow/river/citadel landscape, loss-landscape | 360×244 → 465×374 (intended) | identical | differ by design (larger field) |

The 32-frame T4.5 golden capture suite still passes. In landscape the only intended visual
change is the larger field and the moved controls; board content, palette and framing logic
are unchanged.

## Automated evidence

- `npm run format:check`, `npm run typecheck`: pass.
- Vitest: 105 tests in 12 files, including the new `tests/stick.test.ts` (dead zone, release
  zone, snapping, hysteresis, reversal, degenerate geometry, knob clamp).
- Production build passes; app JS 31.56 kB gzip (T5.4: 30.30), CSS 5.25 kB, Three.js unchanged.
- Playwright: 80 tests, all pass. The new `tests/browser/t55-touch.spec.ts` drives **real
  multi-touch** through Chromium's touch pipeline (genuine `pointerType: touch` events with
  capture and cancel). It covers:
  - two thumbs moving and firing at once; Fire captured off the button; a second finger on
    the stick ignored; snapping to east; release leaves the tank still;
  - dead zone and knob clamp, with the thumb dragged far outside the stick;
  - `touchcancel`, tab hide while fingers stay down, window blur pause, and rotation while
    holding (pauses, input dropped, new orientation steers immediately);
  - pausing mid-drag: the held finger is forgotten until it lifts;
  - touch Reset confirmation and its expiry; an armed Reset never survives pause/resume, blur,
    rotation or a keyboard reset (this test fails against the pre-fix code);
  - drag and pinch on the field and stick: no scroll, no zoom, no selection;
  - a layout matrix of 10 phone sizes, 6 of them also with iPhone-class notch and Home
    Indicator insets: everything inside the safe area, field/stick/Fire never overlap, the
    stick left of the field and Fire right of it in landscape, no page scroll;
  - desktop: mouse drag on the stick, keyboard movement and fire, immediate mouse Reset,
    Enter on a focused stick arrow.

## Acceptance checklist

- [x] Two fingers move and fire at the same time without conflict (real multi-touch, automated).
- [x] No residual input after release, cancel, blur, tab switch or rotation (automated).
- [x] Layout and controls correct after switching between portrait and landscape (automated).
- [x] Notch and Home Indicator respected (emulated insets, automated; physical check pending).
- [x] Field not covered, no accidental page scroll or zoom (automated).
- [x] No desktop keyboard regression (existing and new tests).
- [x] Vitest, Playwright and production build pass locally. CI on the PR is still to confirm.
- [x] T5.4 golden frames: desktop and portrait canvases pixel-identical, GL counts identical
      everywhere; the landscape change is intended and documented above.
- [ ] **iOS Safari and Android Chrome on real devices: pending.** Emulation can't verify real
      `env(safe-area-inset-*)` values, iOS system-gesture cancellation (Control Center, the
      home swipe), app switching, touch feel, thumb reach or real frame time. Record device,
      OS and browser versions, and test both orientations, rotation mid-drag and a full campaign.

## Known limitations

- The stick centre is fixed (not a floating stick). This keeps the four-way mapping
  predictable and the hit area visible; revisit after device playtests.
- No haptics (not available in iOS Safari; deliberately out of scope).
- Rotating on a coarse-pointer device pauses the run by design; desktop window resizes don't.
