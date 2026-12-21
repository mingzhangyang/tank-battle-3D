import { test, expect } from '@playwright/test';
const key = 'pocket-battlefield.campaign.v1';
const save = { best: 3250, checkpoint: { stage: 1, lives: 2, score: 2150 } };
test('continue restores the field start and practice leaves it intact', async ({ page }) => {
  test.setTimeout(90000);
  await page.addInitScript(
    ({ key, save }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(save));
    },
    { key, save },
  );
  await page.goto('/?quality=low');
  const resume = page.locator('#continue-campaign');
  await expect(resume).toBeFocused();
  await expect(resume).toContainText('River Crossing');
  await expect(page.locator('#campaign-best')).toContainText('3250');
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.click('#start-campaign');
  await expect(resume).toBeVisible();
  await page.click('#show-stages');
  await page.getByRole('button', { name: 'Practice Twin Locks' }).click();
  await page.click('#pause');
  await page.click('#return-menu');
  await resume.click();
  await expect(page.locator('#stage-name')).toHaveText('River Crossing');
  await expect(page.locator('#score')).toHaveText('2150');
  await expect(page.locator('#lives')).toHaveText('2');
  await page.click('#pause');
  await page.click('#return-menu');
  await page.click('#show-stages');
  page.once('dialog', (dialog) => dialog.accept());
  await page.click('#guide-start');
  await expect(page.locator('#stage-name')).toHaveText('Meadow Depot');
  await page.reload();
  await expect(page.locator('#start-campaign')).toBeFocused();
  await expect(resume).toHaveCount(0);
  await expect(page.locator('#campaign-best')).toContainText('3250');
});

test('repeated Escape and a single Reset click never discard a checkpoint', async ({ page }) => {
  test.setTimeout(90000);
  await page.addInitScript(({ key, save }) => localStorage.setItem(key, JSON.stringify(save)), {
    key,
    save,
  });
  const stored = () =>
    page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).checkpoint, key);
  await page.goto('/?quality=low');
  const menu = page.locator('#front-menu');
  const resume = page.locator('#continue-campaign');
  await expect(resume).toBeFocused();
  for (let i = 0; i < 4; i++) await page.keyboard.press('Escape');
  await expect(menu).toHaveAttribute('open', '');
  await page.click('#show-editor');
  await page.locator('#editor-title').click();
  for (let i = 0; i < 4; i++) await page.keyboard.press('Escape');
  await expect(resume).toBeFocused();
  // A close request that bypasses the keyboard returns to the title too.
  await menu.evaluate((dialog: HTMLDialogElement) => dialog.close());
  await expect(resume).toBeFocused();
  await expect(page.locator('#battle')).toHaveAttribute('data-tick', '0');

  await resume.click();
  await expect(menu).not.toHaveAttribute('open', '');
  await page.click('#restart');
  await expect(page.locator('#restart')).toHaveText('Click again');
  await expect(page.locator('#stage-name')).toHaveText('River Crossing');
  expect(await stored()).toEqual(save.checkpoint);
  await expect(page.locator('#restart')).toHaveText('Reset');
  await page.click('#restart');
  await page.click('#restart');
  await expect(page.locator('#stage-name')).toHaveText('Meadow Depot');
  expect(await stored()).toBeUndefined();
  await expect(page.locator('#campaign-note')).toContainText('Depot shield');
  // Nothing is saved now, so a mouse reset is immediate again.
  await page.click('#restart');
  await expect(page.locator('#restart')).toHaveText('Reset');
});
