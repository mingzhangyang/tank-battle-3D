import { test, expect } from '@playwright/test';
import { installCaptureClock } from '../../scripts/art-capture.mjs';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(installCaptureClock);
  await page.goto('/?quality=low&capture=1');
  await expect(page.locator('#battle')).toHaveAttribute('data-ready', 'true');
});

test('art capture verifies exact ticks and positive draw counts', async ({ page }) => {
  const result = await page.evaluate(() => window.__captureTick(5));
  expect(result.tick).toBe(5);
  expect(result.completedFrames).toBe(6);
  expect(result.glDrawCalls).toBeGreaterThan(0);
  expect(result.glTriangles).toBeGreaterThan(0);
  await expect(page.locator('#battle')).toHaveAttribute('data-tick', '5');
});

test('art capture rejects a render failure', async ({ page }) => {
  await page.evaluate(() => {
    for (const name of [
      'drawElements',
      'drawArrays',
      'drawElementsInstanced',
      'drawArraysInstanced',
    ]) {
      WebGL2RenderingContext.prototype[name] = () => {
        throw new Error('Forced draw failure');
      };
    }
  });
  await expect(page.evaluate(() => window.__captureTick(5))).rejects.toThrow(
    /unpaused battlefield/,
  );
  await expect(page.locator('#overlay-title')).toHaveText('Rendering stopped');
});

test('art capture rejects a paused battlefield', async ({ page }) => {
  await page.evaluate(() => document.getElementById('pause').click());
  await expect(page.evaluate(() => window.__captureTick(5))).rejects.toThrow(
    /unpaused battlefield/,
  );
});
