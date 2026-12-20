import { expect, test, type Locator } from '@playwright/test';

async function expectReachableResultAction(action: Locator) {
  await expect(action).toBeVisible();
  await action.scrollIntoViewIfNeeded();
  await action.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
  const geometry = await action.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const overlay = el.closest<HTMLElement>('#overlay')!;
    const frame = overlay.getBoundingClientRect();
    const left = Math.max(0, frame.left + overlay.clientLeft);
    const top = Math.max(0, frame.top + overlay.clientTop);
    const right = Math.min(innerWidth, frame.left + overlay.clientLeft + overlay.clientWidth);
    const bottom = Math.min(innerHeight, frame.top + overlay.clientTop + overlay.clientHeight);
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    // Test the center and inset edge midpoints, not the transparent rounded corners.
    const hit = [
      [x, y],
      [x, rect.top + 2],
      [x, rect.bottom - 2],
      [rect.left + 2, y],
      [rect.right - 2, y],
    ].every(([px, py]) => el.contains(document.elementFromPoint(px, py)));
    const clipped = Math.max(
      0,
      left - rect.left,
      top - rect.top,
      rect.right - right,
      rect.bottom - bottom,
    );
    return { clipped, hit };
  });
  // Scrollport client sizes are integer CSS pixels; fractional edges can round by one pixel.
  expect(geometry.clipped, 'result action clipped by viewport or overlay').toBeLessThanOrEqual(1);
  expect(geometry.hit, 'result action must receive pointer hits').toBe(true);
  await action.click({ trial: true });
}

test('title owns the viewport, keeps actions aligned and returns focus to the field', async ({
  page,
}) => {
  await page.goto('/');
  const front = page.locator('#front-menu');
  const canvas = page.locator('#battle');
  await expect(canvas).toHaveAttribute('data-ready', 'true');
  for (const size of [
    { width: 1280, height: 900 },
    { width: 390, height: 844 },
    { width: 320, height: 568 },
    { width: 600, height: 330 },
    { width: 667, height: 375 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(size);
    const bounds = (await front.boundingBox())!;
    expect(bounds.x).toBeCloseTo(0, 0);
    expect(bounds.y).toBeCloseTo(0, 0);
    expect(bounds.width).toBeCloseTo(size.width, 0);
    expect(bounds.height).toBeCloseTo(size.height, 0);
    const ownsPage = await front.evaluate((el) =>
      [
        [2, 2],
        [innerWidth - 3, innerHeight - 3],
      ].every(([x, y]) => el.contains(document.elementFromPoint(x, y))),
    );
    expect(ownsPage).toBe(true);
    const actions = page.locator('.home-copy .menu-actions button');
    const lefts = await actions.evaluateAll((nodes) =>
      nodes.map((n) => n.getBoundingClientRect().left),
    );
    expect(Math.max(...lefts) - Math.min(...lefts)).toBeLessThan(1);
    expect(await front.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.locator('#home-settings').scrollIntoViewIfNeeded();
    await expect(page.locator('#home-settings')).toBeInViewport({ ratio: 1 });
    await expect(canvas).toHaveAttribute('data-tick', '0');
  }
  await page.locator('#start-campaign').click();
  await expect(front).toBeHidden();
  await expect(canvas).toBeFocused();
  await expect(page.locator('#stats')).toBeHidden();
  await expect.poll(async () => Number(await canvas.getAttribute('data-tick'))).toBeGreaterThan(2);
});

test('art captures are clean and explicit debug retains diagnostic counters', async ({ page }) => {
  await page.goto('/?capture=1&quality=low');
  await expect(page.locator('#battle')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('#stats')).toBeHidden();
  await expect(page.locator('#stats')).toHaveText('—');
  await page.goto('/?debug=1&quality=low');
  await page.locator('#start-campaign').click();
  await expect(page.locator('#stats')).toBeVisible();
  await expect(page.locator('#stats')).toHaveText(/LOW · \d+ DC/);
  await page.goto('/?benchmark=1&quality=low');
  await expect(page.locator('#lab')).toBeVisible();
  await expect(page.locator('#stats')).toHaveText(/LOW · \d+ DC/);
});

test('victory keeps the field light and next stage clears the result presentation', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?capture=1&quality=low&scene=win');
  const overlay = page.locator('#overlay');
  await expect(overlay).toHaveAttribute('data-kind', 'win');
  await expect(overlay).toHaveAttribute('data-finale', 'false');
  await expect(page.locator('#overlay-title')).toHaveText('Stage cleared');
  await expect(page.locator('#result-seal')).toBeVisible();
  await expect(page.locator('#overlay-summary')).toContainText('campaign continues');
  await expect(page.locator('#resume')).toHaveText('Next stage');
  await expect(overlay).toHaveCSS('background-color', /rgba\(244, 233, 213, 0\.27\d*\)/);
  await page.locator('#resume').click();
  await expect(overlay).toBeHidden();
  await expect(page.locator('#result-seal')).toBeHidden();
  await expect(page.locator('#overlay-summary')).toBeHidden();
  await expect(page.locator('#stage-number')).toHaveText('· 02');
  await expect(page.locator('#score')).toHaveText('1200');
  await expect(page.locator('#battle')).toBeFocused();
});

test('loss uses distinct treatment, retry resets the run, and finale can return home', async ({
  page,
}) => {
  await page.setViewportSize({ width: 600, height: 330 });
  await page.goto('/?capture=1&quality=low&scene=loss');
  const overlay = page.locator('#overlay');
  await expect(overlay).toHaveAttribute('data-kind', 'loss');
  await expect(page.locator('#overlay-title')).toHaveText('Mission lost');
  await expect(page.locator('#overlay-summary')).toContainText('fresh run');
  await expect(page.locator('#resume')).toHaveText('Play again');
  await expect(overlay).toHaveCSS('background-color', /rgba\(40, 58, 55, 0\.4[78]\d*\)/);
  await expectReachableResultAction(page.locator('#return-menu'));
  await expectReachableResultAction(page.locator('#resume'));
  await page.locator('#resume').click();
  await expect(overlay).toBeHidden();
  await expect(page.locator('#score')).toHaveText('0000');
  await page.goto('/?capture=1&quality=low&stage=4&scene=complete');
  await expect(overlay).toHaveAttribute('data-kind', 'win');
  await expect(overlay).toHaveAttribute('data-finale', 'true');
  await expect(page.locator('#overlay-title')).toHaveText('Campaign complete');
  await expect(page.locator('#resume')).toHaveText('Play again');
  await expectReachableResultAction(page.locator('#resume'));
  await expectReachableResultAction(page.locator('#return-menu'));
  await page.locator('#return-menu').click();
  await expect(page.locator('#front-menu')).toBeVisible();
  await page.locator('#start-campaign').click();
  await expect(overlay).toBeHidden();
  await expect(page.locator('#stage-number')).toHaveText('· 01');
  await expect(page.locator('#score')).toHaveText('0000');
});
