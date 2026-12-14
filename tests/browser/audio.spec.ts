import { expect, test } from '@playwright/test';

test('sound preferences are compact, persistent and independent', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#battle')).toHaveAttribute('data-ready', 'true');
  await page.locator('#home-settings').click();
  const mute = page.getByLabel('Mute all');
  const music = page.getByLabel('Music volume');
  const effects = page.getByLabel('Effects volume');
  await mute.check();
  await music.press('Home');
  await music.press('ArrowRight');
  await effects.press('End');
  await effects.press('ArrowLeft');
  await page.reload();
  await page.locator('#home-settings').click();
  await expect(mute).toBeChecked();
  await expect(music).toHaveValue('1');
  await expect(effects).toHaveValue('99');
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
  await page.locator('#start-campaign').click();
  const canvas = page.locator('#battle');
  await expect(canvas).toHaveAttribute('data-ready', 'true');
  await page.keyboard.down('Space');
  await expect
    .poll(async () => Number(await canvas.getAttribute('data-player-shots')))
    .toBeGreaterThan(0);
  await page.keyboard.up('Space');
  expect(errors).toEqual([]);
});

test('real browser audio is gesture-gated and the laboratory never opens a context', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const Native = window.AudioContext;
    const stats = { created: 0, closed: 0 };
    Object.assign(window, { audioTestStats: stats });
    window.AudioContext = class extends Native {
      constructor() {
        super();
        stats.created++;
      }
      override close() {
        stats.closed++;
        return super.close();
      }
    };
  });
  const counts = () =>
    page.evaluate(
      () =>
        (window as unknown as { audioTestStats: { created: number; closed: number } })
          .audioTestStats,
    );
  await page.goto('/');
  await expect(page.locator('#battle')).toHaveAttribute('data-ready', 'true');
  expect((await counts()).created).toBe(0);
  await page.keyboard.press('Escape');
  expect((await counts()).created).toBe(0);
  await page.reload();
  await expect(page.locator('#battle')).toHaveAttribute('data-ready', 'true');
  await page.locator('#start-campaign').click();
  await expect.poll(async () => (await counts()).created).toBe(1);
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await page.locator('#resume').click();
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  expect((await counts()).created).toBe(1);
  await page.goto('/?benchmark=1');
  await page.locator('#start-bench').click();
  expect((await counts()).created).toBe(0);
});
