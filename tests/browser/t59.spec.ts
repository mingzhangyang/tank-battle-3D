import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 375, height: 667 }, deviceScaleFactor: 3 });
test('WebGL recovery preserves a paused campaign and keyboard focus', async ({ page }) => {
  await page.goto('/?quality=low');
  await page.locator('#start-campaign').press('Enter');
  const battle = page.locator('#battle');
  await expect(battle).toHaveAccessibleDescription(/Space to fire/);
  await expect.poll(async () => Number(await battle.getAttribute('data-tick'))).toBeGreaterThan(2);
  await page.keyboard.press('Escape');
  const tick = await battle.getAttribute('data-tick');
  await page.evaluate(() => {
    const gl = document.querySelector('canvas')!.getContext('webgl2')!;
    const ext = gl.getExtension('WEBGL_lose_context')!;
    Object.assign(window, { restore: () => ext.restoreContext() });
    ext.loseContext();
  });
  await expect(page.locator('#resume')).toHaveText('Reload');
  await page.evaluate(() => Reflect.get(window, 'restore')());
  await expect(page.locator('#resume')).toHaveText('Resume');
  await expect(page.locator('#resume')).toBeFocused();
  await expect(battle).toHaveAttribute('data-tick', tick!);
  await page.keyboard.press('Enter');
  await expect(battle).toBeFocused();
  await expect
    .poll(async () => Number(await battle.getAttribute('data-tick')))
    .toBeGreaterThan(Number(tick));
  await expect(page.locator('#quality')).toHaveValue('low');
});

test('static pause stops GL draws and resizing repaints the paused field', async ({ page }) => {
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype;
    const draw = gl.drawElementsInstanced;
    gl.drawElementsInstanced = function (...args) {
      document.documentElement.dataset.draws = String(
        Number(document.documentElement.dataset.draws ?? 0) + 1,
      );
      draw.apply(this, args);
    };
  });
  await page.goto('/?quality=low');
  await page.locator('#start-campaign').press('Enter');
  const draws = () => page.evaluate(() => Number(document.documentElement.dataset.draws));
  await expect.poll(draws).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('#resume')).toBeFocused();
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  const stopped = await draws();
  await page.waitForTimeout(400);
  expect(await draws()).toBe(stopped);
  await page.setViewportSize({ width: 375, height: 600 });
  await expect.poll(draws).toBeGreaterThan(stopped);
});
