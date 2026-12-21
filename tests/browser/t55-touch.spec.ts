import { expect, test, type CDPSession, type Locator, type Page } from '@playwright/test';

// Real multi-touch through Chromium's input pipeline: these are genuine pointer events
// (pointerType "touch", capture, cancel), not synthetic DOM events.
type Point = { id: number; x: number; y: number };

const landscape = { width: 844, height: 390 };

async function touch(cdp: CDPSession, type: string, points: Point[]) {
  await cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: points.map((p) => ({ ...p, radiusX: 6, radiusY: 6, force: 1 })),
  });
}

async function centre(locator: Locator) {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, r: box.width / 2 };
}

async function startCampaign(page: Page, route = '/') {
  await page.goto(route);
  await page.locator('#start-campaign').click();
  const canvas = page.locator('#battle');
  await expect(canvas).toHaveAttribute('data-ready', 'true');
  await expect.poll(async () => Number(await canvas.getAttribute('data-tick'))).toBeGreaterThan(2);
  spawn = { x: await num(canvas, 'data-player-x'), z: await num(canvas, 'data-player-z') };
  return canvas;
}
let spawn = { x: NaN, z: NaN };

const num = async (canvas: Locator, name: string) => Number(await canvas.getAttribute(name));

async function expectStill(canvas: Locator, ms = 400, attempts = 3): Promise<void> {
  const page = canvas.page();
  // HUD attributes are throttled (~180 ms): let the field advance past a fresh write first.
  const tick = await num(canvas, 'data-tick');
  // Generous: CI's software GPU can render far below 60 fps.
  await expect.poll(() => num(canvas, 'data-tick'), { timeout: 20_000 }).toBeGreaterThan(tick + 20);
  const lives = await page.locator('#lives').textContent();
  const z = await num(canvas, 'data-player-z');
  const x = await num(canvas, 'data-player-x');
  const shots = await num(canvas, 'data-player-shots');
  await page.waitForTimeout(ms);
  // Enemies are live: a respawn teleports the tank. That is not residual input, so re-sample.
  const endX = await num(canvas, 'data-player-x'),
    endZ = await num(canvas, 'data-player-z');
  const respawned =
    (await page.locator('#lives').textContent()) !== lives ||
    /Respawning/.test((await page.locator('#campaign-note').textContent()) ?? '') ||
    (endX === spawn.x && endZ === spawn.z && (endX !== x || endZ !== z));
  if (respawned && attempts > 1) return expectStill(canvas, ms, attempts - 1);
  expect(await num(canvas, 'data-player-z')).toBeCloseTo(z, 5);
  expect(await num(canvas, 'data-player-x')).toBeCloseTo(x, 5);
  expect(await num(canvas, 'data-player-shots')).toBe(shots);
}

test.describe('touch controls', () => {
  test.use({ viewport: landscape, hasTouch: true, isMobile: true });

  test('two thumbs move and fire at the same time without conflict', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const canvas = await startCampaign(page);
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
    const cdp = await page.context().newCDPSession(page);
    const stick = await centre(page.locator('#stick'));
    const fire = await centre(page.locator('#fire'));
    const z = await num(canvas, 'data-player-z');
    const up = { id: 0, x: stick.x, y: stick.y - stick.r * 0.8 };
    await touch(cdp, 'touchStart', [{ id: 0, x: stick.x, y: stick.y }]);
    await touch(cdp, 'touchMove', [up]);
    await touch(cdp, 'touchStart', [up, { id: 1, x: fire.x, y: fire.y }]);
    await expect(page.locator('#stick')).toHaveAttribute('data-direction', '0');
    await expect(page.locator('#fire')).toHaveClass(/held/);
    await expect.poll(() => num(canvas, 'data-player-z')).toBeLessThan(z - 0.2);
    await expect.poll(() => num(canvas, 'data-player-shots')).toBeGreaterThan(0);
    // A thumb sliding off the trigger keeps firing (capture); lifting it stops only the fire.
    const off = { id: 1, x: fire.x - fire.r * 2, y: fire.y };
    await touch(cdp, 'touchMove', [up, off]);
    await expect(page.locator('#fire')).toHaveClass(/held/);
    await touch(cdp, 'touchEnd', [off]);
    await expect(page.locator('#fire')).not.toHaveClass(/held/);
    await expect(page.locator('#stick')).toHaveAttribute('data-direction', '0');
    // A second finger landing on the stick does not steal it from the first.
    const right = { id: 2, x: stick.x + stick.r * 0.9, y: stick.y };
    await touch(cdp, 'touchStart', [up, right]);
    await touch(cdp, 'touchMove', [up, { ...right, y: stick.y + 4 }]);
    await expect(page.locator('#stick')).toHaveAttribute('data-direction', '0');
    await touch(cdp, 'touchEnd', [right]);
    await expect(page.locator('#stick')).toHaveAttribute('data-direction', '0');
    // Turning: the thumb swings to the east with direction snapping.
    await touch(cdp, 'touchMove', [{ id: 0, x: stick.x + stick.r * 0.8, y: stick.y - 6 }]);
    await expect(page.locator('#stick')).toHaveAttribute('data-direction', '1');
    await touch(cdp, 'touchEnd', []);
    await expect(page.locator('#stick')).toHaveAttribute('data-direction', 'idle');
    await expectStill(canvas);
    expect(errors).toEqual([]);
  });

  test('dead zone ignores a resting thumb and the knob stays on the rim', async ({ page }) => {
    const canvas = await startCampaign(page);
    const cdp = await page.context().newCDPSession(page);
    const stick = await centre(page.locator('#stick'));
    await touch(cdp, 'touchStart', [{ id: 0, x: stick.x + 3, y: stick.y - 4 }]);
    await touch(cdp, 'touchMove', [{ id: 0, x: stick.x - 4, y: stick.y + 5 }]);
    await expect(page.locator('#stick')).toHaveAttribute('data-active', 'true');
    await expect(page.locator('#stick')).toHaveAttribute('data-direction', 'idle');
    await expectStill(canvas, 250);
    // Dragging far outside the stick keeps control (pointer capture) and clamps the knob.
    await touch(cdp, 'touchMove', [{ id: 0, x: stick.x, y: stick.y - stick.r * 3 }]);
    await expect(page.locator('#stick')).toHaveAttribute('data-direction', '0');
    const knob = await centre(page.locator('.stick-knob'));
    expect(stick.y - knob.y).toBeLessThan(stick.r);
    await touch(cdp, 'touchEnd', []);
    await expect(page.locator('#stick')).not.toHaveAttribute('data-active', 'true');
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });

  // Split in two so an idle tank is not exposed to live enemies for the whole sequence.
  test('touch cancel and tab switch leave no residual input', async ({ page }) => {
    const canvas = await startCampaign(page);
    const cdp = await page.context().newCDPSession(page);
    const stick = await centre(page.locator('#stick'));
    const fire = await centre(page.locator('#fire'));
    const up = { id: 0, x: stick.x, y: stick.y - stick.r * 0.8 };
    const trigger = { id: 1, x: fire.x, y: fire.y };

    // 1. A system gesture cancels the touches.
    await touch(cdp, 'touchStart', [up]);
    await touch(cdp, 'touchStart', [up, trigger]);
    await expect(page.locator('#fire')).toHaveClass(/held/);
    await touch(cdp, 'touchCancel', []);
    await expect(page.locator('#stick')).toHaveAttribute('data-direction', 'idle');
    await expect(page.locator('#fire')).not.toHaveClass(/held/);
    await expectStill(canvas);

    // 2. Tab hidden/shown while both thumbs stay down: the held fingers are forgotten.
    await touch(cdp, 'touchStart', [up]);
    await touch(cdp, 'touchStart', [up, trigger]);
    await expect(page.locator('#stick')).toHaveAttribute('data-direction', '0');
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(page.locator('#stick')).toHaveAttribute('data-direction', 'idle');
    await touch(cdp, 'touchMove', [{ ...up, y: up.y - 3 }, trigger]);
    await expect(page.locator('#stick')).toHaveAttribute('data-direction', 'idle');
    await expectStill(canvas);
    await touch(cdp, 'touchEnd', []);
  });

  test('app switch and rotation leave no residual input', async ({ page }) => {
    const canvas = await startCampaign(page);
    const cdp = await page.context().newCDPSession(page);
    const stick = await centre(page.locator('#stick'));
    const fire = await centre(page.locator('#fire'));
    const up = { id: 0, x: stick.x, y: stick.y - stick.r * 0.8 };
    const trigger = { id: 1, x: fire.x, y: fire.y };

    // 3. App switch (window blur) pauses; resuming with no finger down stays still.
    await touch(cdp, 'touchStart', [up]);
    await touch(cdp, 'touchStart', [up, trigger]);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await expect(page.locator('#overlay')).toBeVisible();
    await expect(page.locator('#overlay-title')).toHaveText('Paused');
    await touch(cdp, 'touchEnd', []);
    await page.locator('#resume').tap();
    await expect(page.locator('#overlay')).toBeHidden();
    await expectStill(canvas);

    // 4. Rotation with the stick held pauses the run and drops the input.
    await touch(cdp, 'touchStart', [up]);
    await expect(page.locator('#stick')).toHaveAttribute('data-direction', '0');
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('#overlay')).toBeVisible();
    await expect(page.locator('#stick')).toHaveAttribute('data-direction', 'idle');
    await touch(cdp, 'touchEnd', []);
    await page.locator('#resume').tap();
    await expectStill(canvas);
    // Controls in the new orientation work immediately.
    const portraitStick = await centre(page.locator('#stick'));
    const z = await num(canvas, 'data-player-z');
    await touch(cdp, 'touchStart', [{ id: 0, x: portraitStick.x, y: portraitStick.y }]);
    await touch(cdp, 'touchMove', [
      { id: 0, x: portraitStick.x, y: portraitStick.y - portraitStick.r * 0.8 },
    ]);
    await expect.poll(() => num(canvas, 'data-player-z')).toBeLessThan(z - 0.2);
    await touch(cdp, 'touchEnd', []);
    await expectStill(canvas);
  });

  test('pausing mid-drag forgets the finger until it lifts', async ({ page }) => {
    const canvas = await startCampaign(page);
    const cdp = await page.context().newCDPSession(page);
    const stick = await centre(page.locator('#stick'));
    const up = { id: 0, x: stick.x, y: stick.y - stick.r * 0.8 };
    await touch(cdp, 'touchStart', [up]);
    await expect(page.locator('#stick')).toHaveAttribute('data-direction', '0');
    await page.locator('#pause').tap();
    await expect(page.locator('#overlay')).toBeVisible();
    await expect(page.locator('#stick')).toHaveAttribute('data-direction', 'idle');
    await page.locator('#resume').tap();
    await touch(cdp, 'touchMove', [{ ...up, y: up.y - 4 }]);
    await expect(page.locator('#stick')).toHaveAttribute('data-direction', 'idle');
    await expectStill(canvas);
    await touch(cdp, 'touchEnd', []);
  });

  test('a touch on Reset asks for a second tap', async ({ page }) => {
    const canvas = await startCampaign(page);
    await page.locator('#fire').tap();
    await expect.poll(() => num(canvas, 'data-player-shots')).toBeGreaterThan(0);
    // Stop page time only now: the 2.6 s confirmation window cannot expire between taps however
    // slow the runner is, and a stopped clock never makes the render loop catch up on frames.
    // A reset writes the HUD synchronously, so no frame needs to run while time is stopped.
    await page.clock.install();
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 500);
    const reset = page.locator('#restart');
    // An unconfirmed tap expires: one jump past the window fires the due timer.
    await reset.tap();
    await expect(reset).toHaveText('Tap again');
    await expect(reset).toHaveAttribute('data-armed', 'true');
    await page.clock.fastForward(3000);
    await expect(reset).toHaveText('Reset');
    expect(await num(canvas, 'data-player-shots')).toBeGreaterThan(0);
    // A second tap inside the window resets.
    await reset.tap();
    await expect(reset).toHaveText('Tap again');
    expect(await num(canvas, 'data-player-shots')).toBeGreaterThan(0);
    await reset.tap();
    await expect(canvas).toHaveAttribute('data-player-shots', '0');
    await expect(reset).toHaveText('Reset');
  });

  test('an armed Reset never carries across pause, rotation or a new run', async ({ page }) => {
    test.setTimeout(60000);
    // Controllable page clock: time flows normally, and is frozen around each check so the
    // 2.6 s confirmation window cannot expire on its own, however slow the runner is.
    await page.clock.install();
    const canvas = await startCampaign(page);
    const reset = page.locator('#restart');
    // With the page clock frozen, locator.tap can wait forever for stable animation frames.
    // Send a real touch at the current centre, remeasuring after each layout change.
    const tapReset = async () => {
      await expect(reset).toBeVisible();
      await expect(reset).toBeEnabled();
      const { x, y } = await centre(reset);
      await page.touchscreen.tap(x, y);
    };
    // A reset writes tick 0 to the HUD immediately; with time frozen the field cannot advance,
    // so "tick still above zero" means no reset happened. No gameplay or HUD throttle involved.
    const tick = () => num(canvas, 'data-tick');
    const click = (id: string) => page.evaluate((i) => document.getElementById(i)!.click(), id);
    const freeze = async () => page.clock.pauseAt((await page.evaluate(() => Date.now())) + 500);
    // Arm, cross a transition and tap again with time stopped: a leaked deadline would reset.
    const acrossTransition = async (transition: () => Promise<void>) => {
      await expect(reset).toHaveText('Reset');
      await freeze();
      expect(await tick()).toBeGreaterThan(0);
      await tapReset();
      expect(await reset.getAttribute('data-armed')).toBe('true');
      await transition();
      const label = await reset.textContent();
      const armed = await reset.getAttribute('data-armed');
      await tapReset();
      const after = await tick();
      expect(label).toBe('Reset');
      expect(armed).toBeNull();
      expect(after).toBeGreaterThan(0);
      expect(await reset.textContent()).toBe('Tap again');
      // Expire this fresh arm deterministically (one jump fires the due timer), then let time flow.
      await page.clock.fastForward(3000);
      await expect(reset).toHaveText('Reset');
      await page.clock.resume();
    };
    // 1. Pause and resume.
    await acrossTransition(async () => {
      await click('pause');
      await click('resume');
    });
    // 2. App switch (blur pauses), then resume.
    await acrossTransition(async () => {
      await page.evaluate(() => window.dispatchEvent(new Event('blur')));
      await click('resume');
    });
    // 3. Rotation (pauses on touch), then resume.
    await acrossTransition(async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(page.locator('#overlay')).toBeVisible();
      await click('resume');
    });
    // 4. A keyboard reset starts a new run and must not leave the next run armed.
    await freeze();
    await tapReset();
    expect(await reset.getAttribute('data-armed')).toBe('true');
    await reset.focus();
    await page.keyboard.press('Enter');
    expect(await reset.textContent()).toBe('Reset');
    expect(await reset.getAttribute('data-armed')).toBeNull();
    expect(await tick()).toBe(0);
    await page.clock.resume();
  });

  test('touch gestures on the field never scroll or zoom the page', async ({ page }) => {
    await startCampaign(page);
    const cdp = await page.context().newCDPSession(page);
    const field = await centre(page.locator('#battle'));
    const stick = await centre(page.locator('#stick'));
    for (const from of [field, stick]) {
      await touch(cdp, 'touchStart', [{ id: 0, x: from.x, y: from.y }]);
      for (let i = 1; i <= 6; i++)
        await touch(cdp, 'touchMove', [{ id: 0, x: from.x, y: from.y - i * 30 }]);
      await touch(cdp, 'touchEnd', []);
      // Pinch on the field.
      await touch(cdp, 'touchStart', [
        { id: 0, x: field.x - 20, y: field.y },
        { id: 1, x: field.x + 20, y: field.y },
      ]);
      await touch(cdp, 'touchMove', [
        { id: 0, x: field.x - 90, y: field.y },
        { id: 1, x: field.x + 90, y: field.y },
      ]);
      await touch(cdp, 'touchEnd', []);
    }
    const state = await page.evaluate(() => ({
      x: scrollX,
      y: scrollY,
      scale: visualViewport?.scale ?? 1,
      selection: String(getSelection()),
    }));
    expect(state).toEqual({ x: 0, y: 0, scale: 1, selection: '' });
  });
});

// Home-button phones (568/667) have no notch or home indicator; the rest are tested with both.
const layouts = [
  { width: 568, height: 320, notched: false },
  { width: 667, height: 375, notched: false },
  { width: 740, height: 360, notched: true },
  { width: 844, height: 390, notched: true },
  { width: 932, height: 430, notched: true },
  { width: 320, height: 568, notched: false },
  { width: 375, height: 667, notched: false },
  { width: 360, height: 780, notched: true },
  { width: 390, height: 844, notched: true },
  { width: 430, height: 932, notched: true },
];

for (const { notched, ...size } of layouts) {
  const wide = size.width > size.height;
  for (const notch of notched ? [false, true] : [false]) {
    test(`${size.width}×${size.height}${notch ? ' with notch and home indicator' : ''} keeps field and thumbs apart`, async ({
      browser,
    }) => {
      const context = await browser.newContext({ viewport: size, hasTouch: true, isMobile: true });
      const page = await context.newPage();
      await page.goto('/');
      await page.locator('#start-campaign').click();
      await expect(page.locator('#battle')).toHaveAttribute('data-ready', 'true');
      // iPhone-class insets: notch on the long edge, home indicator on the bottom edge.
      const inset = notch
        ? wide
          ? { top: 0, right: 47, bottom: 21, left: 47 }
          : { top: 47, right: 0, bottom: 34, left: 0 }
        : { top: 0, right: 0, bottom: 0, left: 0 };
      await page.evaluate((i) => {
        for (const [k, v] of Object.entries(i))
          document.documentElement.style.setProperty('--safe-' + k, v + 'px');
      }, inset);
      await page.waitForTimeout(100);
      const box = async (s: string) => (await page.locator(s).boundingBox())!;
      const field = await box('#battle');
      const stick = await box('#stick');
      const fire = await box('#fire');
      const safe = {
        left: inset.left,
        top: inset.top,
        right: size.width - inset.right,
        bottom: size.height - inset.bottom,
      };
      for (const b of [field, stick, fire, await box('#pause'), await box('#settings-button')]) {
        expect(b.x).toBeGreaterThanOrEqual(safe.left - 0.5);
        expect(b.y).toBeGreaterThanOrEqual(safe.top - 0.5);
        expect(b.x + b.width).toBeLessThanOrEqual(safe.right + 0.5);
        expect(b.y + b.height).toBeLessThanOrEqual(safe.bottom + 0.5);
      }
      const apart = (a: typeof field, b: typeof field) =>
        a.x + a.width <= b.x + 1 ||
        b.x + b.width <= a.x + 1 ||
        a.y + a.height <= b.y + 1 ||
        b.y + b.height <= a.y + 1;
      expect(apart(field, stick)).toBe(true);
      expect(apart(field, fire)).toBe(true);
      expect(apart(stick, fire)).toBe(true);
      // Thumb-sized targets.
      expect(stick.width).toBeGreaterThanOrEqual(100);
      expect(fire.width).toBeGreaterThanOrEqual(72);
      if (wide) {
        // Two-handed console: stick left of the field, fire right of it, field near full height.
        expect(stick.x + stick.width).toBeLessThanOrEqual(field.x + 1);
        expect(fire.x).toBeGreaterThanOrEqual(field.x + field.width - 1);
        expect(field.height).toBeGreaterThan((safe.bottom - safe.top) * 0.9);
      } else {
        expect(stick.y).toBeGreaterThanOrEqual(field.y + field.height - 1);
        expect(stick.x + stick.width / 2).toBeLessThan(size.width / 2);
        expect(fire.x + fire.width / 2).toBeGreaterThan(size.width / 2);
      }
      const page2 = await page.evaluate(() => ({
        w: document.documentElement.scrollWidth,
        h: document.documentElement.scrollHeight,
      }));
      expect(page2.w).toBeLessThanOrEqual(size.width);
      expect(page2.h).toBeLessThanOrEqual(size.height);
      await context.close();
    });
  }
}

for (const size of [
  { width: 568, height: 320 },
  { width: 667, height: 375 },
  { width: 320, height: 568 },
]) {
  test(`${size.width}×${size.height} fits the longest status note`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: size, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await startCampaign(page, '/?quality=low');
    await page.locator('#pause').click();
    // The game uses the system font, so wrapping varies by device; a wide face is the hard case.
    await page.addStyleTag({ content: ":root { font-family: 'DejaVu Sans', Verdana }" });
    // Every note at once: the HUD grows, but must not push the stick off the screen.
    const bottom = await page.evaluate(() => {
      document.querySelector('#campaign-note')!.textContent =
        'Clear in 114s · Depot under fire! · Siege · 2 HP · Pickup: Depot repair · Rapid fire · Depot shield';
      return Math.max(
        document.documentElement.scrollHeight,
        document.querySelector('#stick')!.getBoundingClientRect().bottom,
      );
    });
    expect(bottom).toBeLessThanOrEqual(size.height);
    await context.close();
  });
}

test('desktop mouse can drive the stick and keyboard still plays', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  // Low tier keeps CI's software GPU responsive; input paths do not depend on the tier.
  const canvas = await startCampaign(page, '/?quality=low');
  const stick = await centre(page.locator('#stick'));
  const z = await num(canvas, 'data-player-z');
  await page.mouse.move(stick.x, stick.y);
  await page.mouse.down();
  await page.mouse.move(stick.x, stick.y - stick.r * 0.8, { steps: 3 });
  await expect(page.locator('[data-dir="0"]')).toHaveClass(/held/);
  await expect.poll(() => num(canvas, 'data-player-z')).toBeLessThan(z - 0.2);
  await page.mouse.up();
  await expect(page.locator('#stick')).toHaveAttribute('data-direction', 'idle');
  await expectStill(canvas, 250);
  // Mouse click on Reset stays immediate on desktop.
  await page.keyboard.down('Space');
  await expect.poll(() => num(canvas, 'data-player-shots')).toBeGreaterThan(0);
  await page.keyboard.up('Space');
  await page.locator('#restart').click();
  await expect(canvas).toHaveAttribute('data-player-shots', '0');
  // Focused stick arrows still respond to Enter for keyboard-only players.
  const zz = await num(canvas, 'data-player-z');
  await page.locator('[data-dir="0"]').focus();
  await page.keyboard.down('Enter');
  await expect.poll(() => num(canvas, 'data-player-z')).toBeLessThan(zz - 0.2);
  await page.keyboard.up('Enter');
  await expect(page.locator('#stick')).toHaveAttribute('data-direction', 'idle');
});
