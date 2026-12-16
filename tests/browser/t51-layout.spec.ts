import { expect, test } from '@playwright/test';

test('field and controls remain separate on desktop, portrait and landscape', async ({ page }) => {
  await page.goto('/');
  await page.locator('#start-campaign').click();
  await expect(page.locator('#battle')).toHaveAttribute('data-ready', 'true');
  for (const size of [
    { width: 1280, height: 900 },
    { width: 390, height: 844 },
    { width: 844, height: 390 },
    { width: 320, height: 640 },
    { width: 320, height: 568 },
    { width: 430, height: 932 },
    { width: 600, height: 340 },
  ]) {
    await page.setViewportSize(size);
    const canvas = page.locator('#battle');
    const fire = page.locator('#fire');
    await expect(canvas).toBeVisible();
    await expect(fire).toBeInViewport({ ratio: 1 });
    for (const dir of [0, 1, 2, 3]) {
      await expect(page.locator(`[data-dir="${dir}"]`)).toBeInViewport({ ratio: 1 });
    }
    const field = (await canvas.boundingBox())!;
    const dpad = (await page.locator('#stick').boundingBox())!;
    const fireBox = (await fire.boundingBox())!;
    for (const control of [dpad, fireBox]) {
      expect(
        control.x + control.width <= field.x + 1 ||
          field.x + field.width <= control.x + 1 ||
          field.y + field.height <= control.y + 1,
      ).toBe(true);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    if (size.width === 1280) expect(field.height).toBeGreaterThan(size.height * 0.66);
    if (size.width === 390) expect(field.width).toBeGreaterThan(size.width * 0.95);
    if (size.width === 844) {
      expect(dpad.x + dpad.width).toBeLessThan(field.x + 1);
      expect(fireBox.x).toBeGreaterThan(field.x + field.width - 1);
    }
  }
});

test('benchmark survives HUD relayout and rejects viewport resize', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/?benchmark=1&quality=balanced');
  await expect(page.locator('#battle')).toHaveAttribute('data-ready', 'true');
  const start = page.locator('#start-bench');
  const status = page.locator('#lab-status');
  await start.click();
  await expect(page.locator('#hud')).toHaveAttribute('data-mode', 'training');
  await expect(status).toHaveText(/Run 1\/3 · warm-up [1-9]\d*\/30 s/, { timeout: 15000 });
  await expect(start).toBeDisabled();
  await page.setViewportSize({ width: 1200, height: 900 });
  await expect(status).toContainText('Invalidated: visibility or viewport changed');
  await expect(start).toBeEnabled();
});
