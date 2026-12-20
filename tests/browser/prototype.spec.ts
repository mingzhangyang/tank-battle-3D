import { test, expect } from '@playwright/test';
test('real WebGL arena, keyboard, pause and reset', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.locator('#start-campaign').click();
  const canvas = page.locator('#battle');
  await expect(canvas).toHaveAttribute('data-ready', 'true');
  await expect.poll(async () => Number(await canvas.getAttribute('data-tick'))).toBeGreaterThan(2);
  const z = Number(await canvas.getAttribute('data-player-z'));
  await page.keyboard.down('ArrowUp');
  await expect
    .poll(async () => Number(await canvas.getAttribute('data-player-z')))
    .toBeLessThan(z - 0.2);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.down('Space');
  await expect
    .poll(async () => Number(await canvas.getAttribute('data-player-shots')))
    .toBeGreaterThan(0);
  await page.keyboard.up('Space');
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect(page.locator('#overlay')).toBeVisible();
  const tick = await canvas.getAttribute('data-tick');
  await page.waitForTimeout(350);
  expect(await canvas.getAttribute('data-tick')).toBe(tick);
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(canvas).toHaveAttribute('data-player-shots', '0');
  await expect(canvas).toBeFocused();
  const resetZ = Number(await canvas.getAttribute('data-player-z'));
  await page.keyboard.down('w');
  await expect
    .poll(async () => Number(await canvas.getAttribute('data-player-z')))
    .toBeLessThan(resetZ - 0.2);
  await page.keyboard.up('w');
  await page.keyboard.down('Space');
  await expect
    .poll(async () => Number(await canvas.getAttribute('data-player-shots')))
    .toBeGreaterThan(0);
  await page.keyboard.up('Space');
  const reset = page.getByRole('button', { name: 'Reset', exact: true });
  await reset.focus();
  await page.keyboard.press('Enter');
  await expect(canvas).toBeFocused();
  await expect(canvas).toHaveAttribute('data-player-shots', '0');
  expect(errors).toEqual([]);
});
test('portrait and landscape controls fit without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.locator('#start-campaign').click();
  await expect(page.locator('#battle')).toHaveAttribute('data-ready', 'true');
  for (const size of [
    { width: 390, height: 844 },
    { width: 844, height: 390 },
    { width: 320, height: 640 },
  ]) {
    await page.setViewportSize(size);
    await expect(page.getByRole('button', { name: 'Fire', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
});
test('short landscape keeps WebGL recovery controls reachable', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply(target, thisArg, args) {
        if (args[0] === 'webgl2') return null;
        return Reflect.apply(target, thisArg, args);
      },
    });
  });
  await page.setViewportSize({ width: 600, height: 340 });
  await page.goto('/');
  const overlay = page.locator('#overlay');
  const reload = page.getByRole('button', { name: 'Reload', exact: true });
  await expect(page.locator('#overlay-title')).toHaveText('WebGL 2 unavailable');
  await expect(reload).toBeEnabled();
  for (const height of [340, 330]) {
    await page.setViewportSize({ width: 600, height });
    await overlay.evaluate((el) => (el.scrollTop = 0));
    await page.locator('#viewport').evaluate((el) => (el.scrollTop = 0));
    await reload.scrollIntoViewIfNeeded();
    await expect(reload).toBeInViewport({ ratio: 1 });
    expect(await page.locator('#viewport').evaluate((el) => el.scrollTop)).toBe(0);
    // The recovery card may fit without scrolling; either way the action must be reachable.
  }
  await Promise.all([
    page.waitForEvent('framenavigated', (frame) => frame === page.mainFrame()),
    reload.click(),
  ]);
  await expect(page.locator('#overlay-title')).toHaveText('WebGL 2 unavailable');
});

test('benchmark route exposes fixed quality and normal/stress fixtures', async ({ page }) => {
  await page.goto('/?benchmark=1&quality=balanced');
  await expect(page.locator('#lab')).toBeVisible();
  await expect(page.locator('#fixture')).toHaveValue('6');
  await expect(page.locator('#lab-quality')).toHaveValue('balanced');
  await expect(page.locator('#save-bench')).toBeDisabled();
});

test('aborting a lab restores fixed graphics quality', async ({ page }) => {
  await page.goto('/?benchmark=1&quality=high');
  await expect(page.locator('#battle')).toHaveAttribute('data-ready', 'true');
  const stats = page.locator('#stats'),
    quality = page.locator('#quality');
  await expect(stats).toContainText('HIGH');
  await expect(page.locator('#stage-number')).toHaveText('· 01');
  await expect(page.locator('#hud')).toHaveAttribute('data-mode', 'campaign');
  await page.locator('#lab-quality').selectOption('low');
  await page.locator('#start-bench').click();
  await expect(stats).toContainText('LOW');
  await expect(page.locator('#stage-number')).toHaveText('· LAB');
  await expect(page.locator('#hud')).toHaveAttribute('data-mode', 'training');
  await page.setViewportSize({ width: 1024, height: 700 });
  await expect(page.locator('#lab-status')).toContainText('Invalidated:');
  await expect(page.locator('#stage-number')).toHaveText('· 01');
  await expect(page.locator('#hud')).toHaveAttribute('data-mode', 'campaign');
  await expect(quality).toHaveValue('high');
  await expect(quality).toBeEnabled();
  await expect(stats).toContainText('HIGH');
  await expect(page.locator('#overlay')).toBeVisible();
  await page.locator('#resume').click();
  await expect(page.locator('#battle')).toBeFocused();
  await expect(stats).toContainText('HIGH');
});

test('invalidating a lab restores the second campaign stage', async ({ page }) => {
  // Use the existing art-capture stage fixture; expose the existing lab controls only for this test.
  await page.goto('/?capture=1&stage=1&quality=high');
  await expect(page.locator('#battle')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('#stage-number')).toHaveText('· 02');
  await expect(page.locator('#stage-name')).toHaveText('River Crossing');
  await page.locator('#lab').evaluate((lab) => lab.removeAttribute('hidden'));
  await page.locator('#start-bench').click();
  await expect(page.locator('#stage-number')).toHaveText('· LAB');
  await expect(page.locator('#hud')).toHaveAttribute('data-mode', 'training');
  await page.setViewportSize({ width: 1024, height: 700 });
  await expect(page.locator('#lab-status')).toContainText('Invalidated:');
  await expect(page.locator('#stage-number')).toHaveText('· 02');
  await expect(page.locator('#stage-name')).toHaveText('River Crossing');
  await expect(page.locator('#hud')).toHaveAttribute('data-mode', 'campaign');
});

test('completing a lab restores the actual pre-lab Auto tier', async ({ page }) => {
  // Synthetic RAF timestamps accelerate lifecycle testing, not GPU measurement.
  await page.addInitScript(() => {
    const nativeRAF = window.requestAnimationFrame.bind(window);
    let now: number | undefined;
    let advance = 0;
    window.addEventListener('test:advance-raf', (e) => {
      advance += (e as CustomEvent<number>).detail;
    });
    window.requestAnimationFrame = (callback) =>
      nativeRAF((timestamp) => {
        // Anchor after scene startup, not before the expensive WebGL initialization.
        now = (now ?? Math.max(timestamp, performance.now())) + 16 + advance;
        advance = 0;
        callback(now);
      });
  });
  const jump = (ms: number) =>
    page.evaluate(
      (ms) => window.dispatchEvent(new CustomEvent('test:advance-raf', { detail: ms })),
      ms,
    );
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?benchmark=1');
  await expect(page.locator('#battle')).toHaveAttribute('data-ready', 'true');
  const stats = page.locator('#stats'),
    quality = page.locator('#quality'),
    status = page.locator('#lab-status');
  await expect(quality).toHaveValue('auto');
  await expect(stats).toContainText('HIGH');
  await expect
    .poll(async () => Number(await page.locator('#battle').getAttribute('data-tick')))
    .toBeGreaterThan(2);
  // Distribute the 2.3 s pressure across consecutive frames. A single
  // suspension now deliberately leaves Auto unchanged (adaptive-quality.test.ts).
  await page.evaluate(async () => {
    for (let i = 0; i < 10; i++) {
      window.dispatchEvent(new CustomEvent('test:advance-raf', { detail: 230 }));
      await new Promise(requestAnimationFrame);
    }
  });
  await expect(stats).toContainText('BALANCED');
  await expect(page.locator('#stage-number')).toHaveText('· 01');
  await expect(page.locator('#hud')).toHaveAttribute('data-mode', 'campaign');
  await page.locator('#lab-quality').selectOption('high');
  await page.locator('#start-bench').click();
  await expect(stats).toContainText('HIGH');
  for (let run = 1; run <= 3; run++) {
    await expect(status).toContainText(`Run ${run}/3 · warm-up`);
    await expect(page.locator('#stage-number')).toHaveText('· LAB');
    await expect(page.locator('#hud')).toHaveAttribute('data-mode', 'training');
    await jump(30000);
    await expect(status).toContainText(`Run ${run}/3 · sampling`);
    await jump(60000);
  }
  await expect(status).toContainText('Three runs complete');
  await expect(page.locator('#stage-number')).toHaveText('· 01');
  await expect(page.locator('#hud')).toHaveAttribute('data-mode', 'campaign');
  await expect(page.locator('#save-bench')).toBeEnabled();
  await expect(quality).toHaveValue('auto');
  await expect(quality).toBeEnabled();
  await expect(stats).toContainText('BALANCED');
  await expect(page.locator('#overlay')).toBeVisible();
  const report = JSON.parse(await page.locator('#report').innerText());
  expect(report.tier).toBe('high');
  expect(report.results).toHaveLength(3);
  await page.locator('#resume').click();
  await expect(page.locator('#battle')).toBeFocused();
});

test('campaign HUD starts with three lives and resets progress', async ({ page }) => {
  await page.goto('/');
  await page.locator('#start-campaign').click();
  await expect(page.locator('#battle')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('#hud')).toHaveAttribute('data-mode', 'campaign');
  await expect(page.locator('#lives')).toHaveText('3');
  await expect(page.locator('#tank-health')).toHaveText('3/3');
  await expect(page.locator('#enemies')).toHaveText('12');
  await expect(page.locator('#score')).toHaveText('0000');
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(page.locator('#stage-name')).toHaveText('Meadow Depot');
  await expect(page.locator('#stage-number')).toHaveText('· 01');
  await expect(page.locator('#base-health')).toHaveText('3/3');
});
