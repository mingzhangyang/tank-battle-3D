import { expect, test, type Page } from '@playwright/test';

const PROGRESS = 'pocket-battlefield.campaign.v1';
const save = { best: 900, checkpoint: { stage: 2, lives: 2, score: 900 } };
const canvas = (page: Page) => page.locator('#battle');
const read = async (page: Page, name: string) =>
  Number(await canvas(page).getAttribute('data-' + name));

test('a clicked Reset returns the keyboard to play, so Space fires instead of confirming', async ({
  page,
}) => {
  await page.addInitScript(({ key, save }) => localStorage.setItem(key, JSON.stringify(save)), {
    key: PROGRESS,
    save,
  });
  const stored = () =>
    page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).checkpoint, PROGRESS);
  await page.goto('/?quality=low');
  await page.click('#continue-campaign');
  await page.click('#restart');
  await expect(page.locator('#restart')).toHaveAttribute('data-armed', 'true');
  await expect(canvas(page)).toBeFocused();
  const tick = await read(page, 'tick');
  await page.keyboard.press('Space');
  await expect.poll(() => read(page, 'player-shots')).toBeGreaterThan(0);
  expect(await read(page, 'tick')).toBeGreaterThan(tick);
  await expect(page.locator('#stage-name')).toHaveText('Clay Citadel');
  expect(await stored()).toEqual(save.checkpoint);

  // Over a paused field, Space resumes the run.
  await page.click('#pause');
  await expect(page.locator('#restart')).toHaveText('Reset');
  await page.click('#restart');
  await expect(page.locator('#resume')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.locator('#overlay')).toBeHidden();
  await expect(page.locator('#stage-name')).toHaveText('Clay Citadel');
  expect(await stored()).toEqual(save.checkpoint);

  // A keyboard reset still confirms with a second press of the same button.
  await page.locator('#restart').press('Enter');
  await expect(page.locator('#restart')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#stage-name')).toHaveText('Meadow Depot');
  expect(await stored()).toBeUndefined();
});

test('browser shortcuts do not drive the tank and Command releases held keys', async ({ page }) => {
  await page.goto('/?quality=low');
  await page.click('#start-campaign');
  const stick = page.locator('#stick');
  // Dispatch directly: a real shortcut could open browser UI, and no keyup follows on macOS.
  const press = (init: KeyboardEventInit) =>
    canvas(page).evaluate((el, init) => {
      const event = new KeyboardEvent('keydown', { ...init, bubbles: true, cancelable: true });
      el.dispatchEvent(event);
      return event.defaultPrevented;
    }, init);
  for (const modifier of ['metaKey', 'ctrlKey', 'altKey']) {
    expect(await press({ code: 'KeyA', key: 'a', [modifier]: true })).toBe(false);
    await expect(stick).toHaveAttribute('data-direction', 'idle');
  }
  expect(await press({ code: 'KeyW', key: 'w' })).toBe(true);
  await expect(stick).toHaveAttribute('data-direction', '0');
  await press({ code: 'MetaLeft', key: 'Meta', metaKey: true });
  await expect(stick).toHaveAttribute('data-direction', 'idle');
});

test('graphics quality survives a reload and diagnostics leave it alone', async ({ page }) => {
  const quality = page.locator('#quality');
  await page.goto('/');
  await expect(quality).toHaveValue('auto');
  await page.click('#home-settings');
  await quality.selectOption('low');
  await page.reload();
  await expect(canvas(page)).toHaveAttribute('data-ready', 'true');
  await expect(quality).toHaveValue('low');
  // An explicit address wins for that visit, and lab routes ignore the saved choice.
  await page.goto('/?quality=balanced');
  await expect(quality).toHaveValue('balanced');
  await page.goto('/?benchmark=1');
  await expect(quality).toHaveValue('auto');
  await page.goto('/');
  await expect(quality).toHaveValue('low');
  await page.click('#home-settings');
  await quality.selectOption('auto');
  await page.reload();
  await expect(canvas(page)).toHaveAttribute('data-ready', 'true');
  await expect(quality).toHaveValue('auto');
});

test('the widest custom name never widens the page', async ({ page }) => {
  test.setTimeout(60000);
  for (const size of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 700, height: 800 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(size);
    await page.goto('/?quality=low');
    await page.click('#show-editor');
    await page.fill('#field-name', 'W'.repeat(18));
    await page.click('#field-play');
    await expect(page.locator('#stage-name')).toHaveText('W'.repeat(18));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await expect(page.locator('#settings-button')).toBeInViewport({ ratio: 1 });
  }
});

test('the release ships its license notice, link preview and no lab link', async ({
  page,
  request,
}) => {
  await page.goto('/');
  await expect(page.locator('footer a')).toHaveCount(0);
  await page.click('#home-settings');
  const licenses = page.getByRole('link', { name: 'Open-source licenses' });
  await expect(licenses).toBeVisible();
  const notice = await request.get((await licenses.getAttribute('href'))!);
  expect(await notice.text()).toMatch(/The MIT License[\s\S]+three\.js authors/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /miniature/);
  const image = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect((await request.get('/' + image!.split('/').pop())).headers()['content-type']).toBe(
    'image/jpeg',
  );
});

test('a browser without JavaScript explains itself', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  try {
    const page = await context.newPage();
    await page.goto('/');
    // Text selectors skip noscript content, so address it directly.
    const message = page.locator('noscript .loading');
    await expect(message).toContainText('Pocket Battlefield needs JavaScript.');
    await expect(message).toBeInViewport();
  } finally {
    await context.close();
  }
});
