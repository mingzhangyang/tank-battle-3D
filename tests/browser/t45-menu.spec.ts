import { expect, test } from '@playwright/test';

test('front menu holds the simulation and the field guide preserves campaign order', async ({
  page,
}) => {
  await page.goto('/');
  const canvas = page.locator('#battle');
  await expect(canvas).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('#front-menu')).toBeVisible();
  await expect(page.locator('#start-campaign')).toBeFocused();
  await expect(canvas).toHaveAttribute('data-tick', '0');
  await page.locator('#show-stages').click();
  await expect(page.locator('.stage-card')).toHaveCount(3);
  await expect(page.locator('#guide-title')).toBeFocused();
  await expect(canvas).toHaveAttribute('data-tick', '0');
  await page.keyboard.press('Escape');
  await expect(page.locator('#start-campaign')).toBeFocused();
  await page.locator('#show-stages').click();
  await page.locator('#guide-start').click();
  await expect(page.locator('#front-menu')).toBeHidden();
  await expect(page.locator('#stage-name')).toHaveText('Meadow Depot');
  await expect(canvas).toBeFocused();
  await expect.poll(async () => Number(await canvas.getAttribute('data-tick'))).toBeGreaterThan(2);
});

test('one settings dialog works before play and pauses an active field', async ({ page }) => {
  await page.goto('/');
  await page.locator('#home-settings').click();
  await expect(page.locator('#settings-dialog')).toBeVisible();
  await page.locator('#quality').selectOption('low');
  await page.locator('#settings-done').click();
  await expect(page.locator('#home-settings')).toBeFocused();
  await page.locator('#start-campaign').click();
  await page.locator('#settings-button').click();
  await expect(page.locator('#overlay-title')).toHaveText('Paused');
  await expect(page.locator('#quality')).toHaveValue('low');
  await page.keyboard.press('Escape');
  await expect(page.locator('#settings-dialog')).toBeHidden();
  await page.locator('#resume').click();
  await expect(page.locator('#battle')).toBeFocused();
  await page.locator('#pause').click();
  await page.locator('#return-menu').click();
  await expect(page.locator('#front-menu')).toBeVisible();
  await page.locator('#start-campaign').click();
  await expect(page.locator('#score')).toHaveText('0000');
});

test('front and settings fit small and short viewports with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  for (const size of [
    { width: 320, height: 640 },
    { width: 390, height: 844 },
    { width: 600, height: 330 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(size);
    await page.locator('#show-stages').click();
    await expect(page.locator('#guide-start')).toBeEnabled();
    await page.locator('#guide-back').click();
    await page.locator('#home-settings').click();
    await page.locator('#settings-done').scrollIntoViewIfNeeded();
    await expect(page.locator('#settings-done')).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.locator('#settings-done').click();
  }
});
