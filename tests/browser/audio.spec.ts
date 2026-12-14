import { expect, test } from '@playwright/test';

test('sound preferences are compact, persistent and independent', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#battle')).toHaveAttribute('data-ready', 'true');
  await page.getByText('Sound', { exact: true }).click();
  const mute = page.getByLabel('Mute all');
  const music = page.getByLabel('Music volume');
  const effects = page.getByLabel('Effects volume');
  await mute.check();
  await music.focus();
  await music.press('Home');
  for (let i = 0; i < 24; i++) await music.press('ArrowRight');
  await effects.focus();
  await effects.press('End');
  for (let i = 0; i < 32; i++) await effects.press('ArrowLeft');
  await page.reload();
  await page.getByText('Sound', { exact: true }).click();
  await expect(mute).toBeChecked();
  await expect(music).toHaveValue('24');
  await expect(effects).toHaveValue('68');
  await page.goto('/?benchmark=1');
  await expect(page.locator('#audio-settings')).toBeHidden();
});

test('missing Web Audio never prevents gameplay', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'AudioContext', { configurable: true, value: undefined });
    Object.defineProperty(window, 'webkitAudioContext', { configurable: true, value: undefined });
  });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  const canvas = page.locator('#battle');
  await expect(canvas).toHaveAttribute('data-ready', 'true');
  await page.keyboard.down('Space');
  await expect
    .poll(async () => Number(await canvas.getAttribute('data-player-shots')))
    .toBeGreaterThan(0);
  await page.keyboard.up('Space');
  expect(errors).toEqual([]);
});
