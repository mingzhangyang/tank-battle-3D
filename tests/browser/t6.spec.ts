import { test, expect } from '@playwright/test';
// Allow software WebGL to finish the multi-screen flows under parallel CI load.
test.describe.configure({ timeout: 90000 });
test('edit, persist, import, play, practice and restart campaign', async ({ page }) => {
  await page.goto('/');
  await page.click('#show-editor');
  const tile = page.locator('#field-grid button').nth(14);
  await tile.click();
  await page.click('#field-save');
  await expect(page.locator('#editor-status')).toContainText('Saved');
  await page.click('summary');
  await page.click('#field-export');
  const data = await page.inputValue('#field-data');
  await page.reload();
  await page.click('#show-editor');
  await page.click('#field-load');
  await expect(tile).toHaveAttribute('data-tile', 'b');
  await page.click('summary');
  await page.fill('#field-data', '{}');
  await page.click('#field-import');
  await expect(page.locator('#editor-status')).toContainText('version');
  await page.fill('#field-data', data.replace('My Depot', 'Test Map'));
  await page.click('#field-import');
  await page.click('#field-play');
  await expect(page.locator('#stage-name')).toHaveText('Test Map');
  for (const title of ['Twin Locks', 'Iron Relay', 'Meadow Depot']) {
    await page.click('#pause');
    await page.click('#return-menu');
    if (title === 'Meadow Depot') await page.click('#start-campaign');
    else {
      await page.click('#show-stages');
      await page.getByRole('button', { name: 'Practice ' + title }).click();
    }
    await expect(page.locator('#stage-name')).toHaveText(title);
    await expect
      .poll(async () => Number(await page.getAttribute('#battle', 'data-tick')))
      .toBeGreaterThan(3);
  }
});

test('small screen editor and timed practice return to the same field', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/');
  await page.click('#show-editor');
  const grid = await page.locator('#field-grid').boundingBox();
  expect(grid!.x).toBeGreaterThanOrEqual(0);
  expect(grid!.x + grid!.width).toBeLessThanOrEqual(375);
  await page.click('#editor-back');
  await page.click('#show-stages');
  await page.getByRole('button', { name: 'Practice Twin Locks' }).click();
  await expect(page.locator('#campaign-note')).toContainText('Hold');
  await expect
    .poll(async () => Number(await page.getAttribute('#battle', 'data-tick')), { timeout: 45000 })
    .toBeGreaterThan(120);
  await page.click('#restart');
  await page.click('#restart');
  await expect(page.locator('#stage-name')).toHaveText('Twin Locks');
  await expect(page.locator('#stage-label')).toHaveText('PRACTICE');
});

test('custom spawns, missions and history survive separate save slots', async ({ page }) => {
  await page.goto('/');
  await page.click('#show-editor');
  await page.click('#field-save');
  await page.selectOption('#field-slot', '2');
  await page.fill('#field-name', 'East Gate');
  await page.selectOption('#field-mission', 'hold');
  const cells = page.locator('#field-grid button');
  await page.selectOption('#brush', 'P');
  await cells.nth(7 * 13 + 8).click();
  await page.click('#field-undo');
  await expect(cells.nth(149)).toHaveText('P');
  await page.click('#field-redo');
  await expect(cells.nth(7 * 13 + 8)).toHaveText('P');
  await page.selectOption('#brush', '.');
  await cells.first().click();
  await page.selectOption('#brush', 'E');
  await cells.nth(3).click();
  await page.click('#field-save');
  await expect(page.locator('#editor-status')).toContainText('Saved');
  await page.reload();
  await page.click('#show-editor');
  await page.selectOption('#field-slot', '2');
  await page.click('#field-load');
  await expect(cells.nth(3)).toHaveText('E');
  await expect(page.locator('#field-name')).toHaveValue('East Gate');
  await page.selectOption('#field-slot', '1');
  await page.click('#field-load');
  await expect(page.locator('#field-name')).toHaveValue('My Depot');
  await page.click('#field-undo');
  await page.click('#field-play');
  await expect(page.locator('#campaign-note')).toContainText('Hold');
  await expect(page.locator('#battle')).toHaveAttribute('data-player-x', '8.500');
});
