import { test, expect } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';

test('installed shell starts a touch campaign with the network disabled', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  try {
    const page = await context.newPage();
    await page.goto('/');
    await expect(page.locator('#offline-status')).toContainText('Ready to play offline');
    const cdp = await context.newCDPSession(page);
    const manifest = await cdp.send('Page.getAppManifest');
    expect(manifest.errors).toEqual([]);
    const app = JSON.parse(manifest.data!);
    expect(app.display).toBe('standalone');
    expect(app.theme_color).toBe('#174941');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute(
      'content',
      app.theme_color,
    );
    for (const size of [192, 512]) {
      expect(app.icons).toContainEqual(
        expect.objectContaining({
          sizes: `${size}x${size}`,
          purpose: 'any maskable',
        }),
      );
    }
    await page.close();
    await context.setOffline(true);
    const offline = await context.newPage();
    expect((await offline.goto('/?quality=low'))?.fromServiceWorker()).toBe(true);
    await offline.locator('#start-campaign').tap();
    await expect
      .poll(async () => Number(await offline.locator('#battle').getAttribute('data-tick')))
      .toBeGreaterThan(2);
  } finally {
    await context.close();
  }
});

test('incomplete release fails, complete release waits for existing tabs', async ({
  page,
  context,
}) => {
  const worker = await readFile('dist/sw.js', 'utf8');
  const revision = /^const revision = "([^"]+)"/.exec(worker)?.[1];
  if (!revision) throw new Error('Missing generated worker revision');
  let release = 1;
  const server = createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.url === '/sw.js') {
      res.setHeader('Content-Type', 'application/javascript');
      res.end(worker.replace('const revision = "', 'const revision = "' + release));
    } else if (req.url === '/probe') {
      res.setHeader('Content-Type', 'text/html');
      res.end('<title>Probe</title>');
    } else if (release === 2 && req.url === '/icon-192.png') {
      res.end('bad icon');
    } else {
      const path = req.url === '/' ? 'index.html' : req.url!.slice(1);
      if (!/^[\w.-]+$|^assets\/[\w.-]+$/.test(path)) {
        res.writeHead(404).end();
        return;
      }
      readFile('dist/' + path).then(
        (data) => res.end(data),
        () => res.writeHead(404).end(),
      );
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const url = 'http://127.0.0.1:' + (server.address() as { port: number }).port + '/probe';
    const cacheName = (version: number) =>
      `pocket-battlefield:${new URL('/', url).href}:${version}${revision}`;
    await page.goto(url);
    await page.evaluate(async () => {
      await caches.open('unrelated');
      await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
    });
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    expect(await page.evaluate(() => caches.keys())).toEqual(['unrelated', cacheName(1)]);
    const update = () =>
      page.evaluate(async () => {
        const reg = await navigator.serviceWorker.ready;
        const found = new Promise<string>((resolve) =>
          reg.addEventListener(
            'updatefound',
            () => {
              const next = reg.installing!;
              next.onstatechange = () => {
                if (['redundant', 'installed'].includes(next.state)) resolve(next.state);
              };
            },
            { once: true },
          ),
        );
        await reg.update();
        return found;
      });
    release = 2;
    expect(await update()).toBe('redundant');
    release = 3;
    expect(await update()).toBe('installed');
    expect(await page.evaluate(async () => !!(await navigator.serviceWorker.ready).waiting)).toBe(
      true,
    );
    await page.close();
    const probe = await context.newPage();
    await probe.goto(url);
    await expect
      .poll(() => probe.evaluate(() => caches.keys()))
      .toEqual(['unrelated', cacheName(3)]);
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
