import { expect, test, type Page } from '@playwright/test';

const beacon = 'https://static.cloudflareinsights.com/beacon.min.js';
const tag = (page: Page) => page.locator('script[data-cf-beacon]');
const ready = (page: Page) =>
  expect(page.locator('#battle')).toHaveAttribute('data-ready', 'true', { timeout: 15000 });

// The public address is answered with the local build, so no test reaches the real site.
test.use({ serviceWorkers: 'block' });
async function servePublicSite(page: Page, baseURL: string) {
  await page.route('https://tank.orangely.xyz/**', async (route) => {
    const { pathname, search } = new URL(route.request().url());
    await route.fulfill({
      response: await route.fetch({ url: new URL(pathname + search, baseURL).href }),
    });
  });
}

test('the public site counts visits once, and only after the page has loaded', async ({
  page,
  baseURL,
}) => {
  await servePublicSite(page, baseURL!);
  let requests = 0;
  await page.route(beacon, (route) => {
    requests++;
    return route.fulfill({
      contentType: 'text/javascript',
      body: 'window.counted = [document.readyState, document.currentScript.dataset.cfBeacon];',
    });
  });
  await page.goto('https://tank.orangely.xyz/?quality=low');
  await ready(page);
  await expect(tag(page)).toHaveCount(1);
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { counted?: string[] }).counted))
    .toEqual([
      'complete',
      expect.stringMatching(/^\{"token":"[0-9a-f]{32}","send":\{"to":"\/cdn-cgi\/rum"\}\}$/),
    ]);
  expect(requests).toBe(1);
});

test('a blocked visit counter leaves the game playable', async ({ page, baseURL }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await servePublicSite(page, baseURL!);
  await page.route(beacon, (route) => route.abort());
  await page.goto('https://tank.orangely.xyz/?quality=low');
  await ready(page);
  await page.click('#start-campaign');
  await expect
    .poll(async () => Number(await page.locator('#battle').getAttribute('data-tick')))
    .toBeGreaterThan(2);
  expect(errors).toEqual([]);
});

test('other addresses, such as previews, are not counted', async ({ page }) => {
  await page.goto('/?quality=low');
  await ready(page);
  await expect(tag(page)).toHaveCount(0);
});
