import { expect, test } from '@playwright/test';

test.use({ hasTouch: true });
test('terrain strokes validate routes, undo as a unit and preserve saved previews', async ({
  page,
}) => {
  await page.goto('/');
  await page.click('#show-editor');
  const cells = page.locator('#field-grid button');
  const check = page.locator('#field-check');
  await expect(check).toContainText('6 spawns');
  await page.click('#field-save');
  const saved = page.locator('#field-preview span');
  await expect(saved).toHaveCount(169);
  await page.locator('#field-grid').scrollIntoViewIfNeeded();
  const first = 7 * 13;
  const a = (await cells.nth(first).boundingBox())!;
  const b = (await cells.nth(first + 12).boundingBox())!;
  const y = a.y + a.height / 2;
  await page.mouse.move(a.x + a.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, y);
  await page.mouse.up();
  await expect(check).toContainText('blocked');
  await expect(page.locator('#field-grid [aria-invalid]')).toHaveCount(1);
  await expect(saved.nth(first + 6)).toHaveAttribute('data-tile', '.');
  await page.click('#field-undo');
  await expect(check).toContainText('Ready');
  await expect(page.locator('#field-undo')).toBeDisabled();
  await page.click('#field-redo');
  await expect(check).toContainText('blocked');
  await page.click('#field-undo');
  await page.selectOption('#brush', 'w');
  await page.locator('#field-grid').scrollIntoViewIfNeeded();
  const touchRow = (await cells.nth(first).boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const touch = async (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y: touchRow.y + touchRow.height / 2, id: 1 }],
    });
  await touch('touchStart', a.x + a.width / 2);
  await touch('touchMove', b.x + b.width / 2);
  await touch('touchEnd', 0);
  await expect(cells.nth(first + 6)).toHaveAttribute('data-tile', 'w');
  await page.click('#field-undo');
  await expect(cells.nth(first + 6)).toHaveAttribute('data-tile', '.');
  await cells.nth(first + 6).press('Enter');
  await expect(cells.nth(first + 6)).toHaveAttribute('data-tile', 'w');
  await page.selectOption('#field-slot', '2');
  await expect(saved).toHaveCount(0);
  await page.selectOption('#field-slot', '1');
  await expect(saved).toHaveCount(169);
});
