import { test, expect } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { installCaptureClock } from '../../scripts/art-capture.mjs';

// Each frame has an independent context and emits PNG + provenance in the CI artifact.
const desktop = { width: 1280, height: 900 };
const portrait = { width: 390, height: 844 };
const landscape = { width: 844, height: 390 };

const frames = [
  { name: 'home', screen: 'home', tick: 0 },
  { name: 'home-portrait', screen: 'home', tick: 0, viewport: portrait },
  { name: 'home-landscape', screen: 'home', tick: 0, viewport: landscape },
  { name: 'editor-portrait', screen: 'editor', tick: 0, viewport: portrait },
  { name: 'guide', screen: 'guide', tick: 0 },
  { name: 'settings', screen: 'settings', tick: 0, viewport: portrait },
  { name: 'pause', screen: 'pause', tick: 5 },
  { name: 'meadow-high', stage: 0, tick: 150 },
  { name: 'river-high', stage: 1, tick: 150 },
  { name: 'citadel-high', stage: 2, tick: 150 },
  { name: 'meadow-balanced-portrait', stage: 0, tick: 150, viewport: portrait },
  { name: 'river-balanced-portrait', stage: 1, tick: 150, viewport: portrait },
  { name: 'citadel-balanced-portrait', stage: 2, tick: 150, viewport: portrait },
  { name: 'meadow-balanced-landscape', stage: 0, tick: 150, viewport: landscape },
  { name: 'river-balanced-landscape', stage: 1, tick: 150, viewport: landscape },
  { name: 'citadel-balanced-landscape', stage: 2, tick: 150, viewport: landscape },
  { name: 'meadow-low', stage: 0, tick: 150, quality: 'low' },
  { name: 'river-low', stage: 1, tick: 150, quality: 'low' },
  { name: 'citadel-low', stage: 2, tick: 150, quality: 'low' },
  { name: 'vehicles-variants', scene: 'variants', tick: 120 },
  { name: 'vehicles-front', scene: 'front', tick: 120 },
  { name: 'vehicles-side', scene: 'side', tick: 120 },
  { name: 'vehicles-rear', scene: 'rear', tick: 120 },
  { name: 'combat', scene: 'combat', tick: 120 },
  { name: 'brick', scene: 'brick', tick: 120 },
  { name: 'damage', scene: 'damage', tick: 120 },
  { name: 'shield', scene: 'shield', tick: 120 },
  { name: 'defeat', scene: 'defeat', tick: 120 },
  { name: 'victory', scene: 'win', tick: 120 },
  { name: 'victory-portrait', scene: 'win', tick: 120, viewport: portrait },
  { name: 'loss', scene: 'loss', tick: 120 },
  { name: 'loss-landscape', scene: 'loss', tick: 120, viewport: landscape },
  { name: 'locks-portrait', stage: 3, tick: 150, viewport: portrait },
  { name: 'relay-landscape', stage: 4, tick: 150, viewport: landscape },
  { name: 'campaign-complete', scene: 'complete', stage: 4, tick: 120 },
  {
    name: 'reduced-motion',
    scene: 'combat',
    tick: 120,
    viewport: portrait,
    reduced: true,
  },
];

// CI gives each of these fields its own machine: two desktop High replays at once can time out.
const fields = ['@meadow', '@river', '@citadel'];

test('standalone replay report keeps renderer metadata without visible diagnostics', async ({
  page,
}) => {
  await page.addInitScript(installCaptureClock);
  for (const { route, tier, diagnostic } of [
    { route: '', tier: 'balanced', diagnostic: false },
    { route: '&benchmark=1', tier: 'low', diagnostic: true },
  ]) {
    await page.goto(`/?capture=1&quality=${tier}${route}`);
    await expect(page.locator('#battle')).toHaveAttribute('data-ready', 'true');
    const report = await page.evaluate(() => window.__captureTick(2));
    expect(report.tick).toBe(2);
    expect(report.effectiveTier).toBe(tier);
    expect(report.rendererDrawCalls).toBeGreaterThan(0);
    expect(report.glDrawCalls).toBeGreaterThan(0);
    expect(report.hud).toBe(`${tier.toUpperCase()} · ${report.rendererDrawCalls} DC`);
    const stats = page.locator('#stats');
    if (diagnostic) {
      await expect(stats).toBeVisible();
      await expect(stats).toHaveText(report.hud);
    } else {
      await expect(stats).toBeHidden();
      await expect(stats).toHaveText('—');
    }
  }
});

for (const shot of frames) {
  const replay = !shot.screen && !shot.scene;
  const tag = (replay && fields[shot.stage]) || [];
  test(`T4.5 golden frame: ${shot.name}`, { tag }, async ({ browser, baseURL }, info) => {
    const viewport = shot.viewport ?? desktop;
    const quality = shot.quality ?? (shot.viewport ? 'balanced' : 'high');
    const reducedMotion = shot.reduced ? 'reduce' : 'no-preference';
    // Desktop High at DPR 2 can be slow on CI's software GPU, including PNG readback.
    // Keep the exact replay and image settings; this timeout is not a performance budget.
    if (replay) test.setTimeout(quality === 'high' && !shot.viewport ? 240_000 : 120_000);
    const context = await browser.newContext({
      viewport,
      deviceScaleFactor: 2,
      hasTouch: Boolean(shot.viewport),
      isMobile: Boolean(shot.viewport),
      reducedMotion,
    });
    try {
      const page = await context.newPage();
      await page.addInitScript(installCaptureClock);
      const params = new URLSearchParams({ capture: '1', quality, stage: String(shot.stage ?? 0) });
      if (shot.scene) params.set('scene', shot.scene);
      if (shot.screen && shot.screen !== 'pause') params.set('screen', 'home');
      await page.goto(`${baseURL}/?${params}`);
      await expect(page.locator('#battle')).toHaveAttribute('data-ready', 'true');
      await expect(page.locator('#stats')).toBeHidden();
      if (shot.screen === 'editor') {
        await page.locator('#show-editor').click();
        await expect(page.locator('#field-grid')).toBeInViewport({ ratio: 1 });
      }
      if (shot.screen === 'guide') await page.locator('#show-stages').click();
      if (shot.screen === 'settings') {
        await page.locator('#home-settings').click();
        await expect(page.locator('#audio-settings')).toBeVisible();
      }
      const still = Boolean(shot.scene || (shot.screen && shot.screen !== 'pause'));
      const gl = await page.evaluate(
        ({ tick, still }) => (still ? window.__captureStill(tick) : window.__captureTick(tick)),
        { tick: shot.tick, still },
      );
      if (shot.screen === 'pause') {
        await page.locator('#pause').click();
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
      }
      await expect(page.locator('#battle')).toHaveAttribute('data-tick', String(shot.tick));
      if (shot.stage !== undefined && !shot.scene)
        await expect(page.locator('#stage-number')).toHaveText(`· 0${shot.stage + 1}`);
      if (shot.scene === 'win' || shot.scene === 'complete') {
        await expect(page.locator('#enemies')).toHaveText('0');
        await expect(page.locator('#campaign-note')).toHaveText(
          shot.scene === 'complete' ? 'Clear in 118s · Wave 3/3' : 'Wave 3/3',
        );
        await expect(page.locator('#overlay')).toHaveAttribute(
          'data-finale',
          String(shot.scene === 'complete'),
        );
      }
      const image = info.outputPath(`${shot.name}.png`);
      await page.screenshot({ path: image });
      await expect(page.locator('#battle')).toHaveAttribute('data-tick', String(shot.tick));
      const manifest = {
        ...gl,
        seed: 20261214 + (shot.stage ?? 0),
        stage: shot.stage ?? 0,
        scenario: shot.scene ?? shot.screen ?? 'replay',
        viewport,
        deviceScaleFactor: 2,
        quality,
        reducedMotion,
        audio: 'disabled',
        evidence: still ? 'staged still (not a gameplay replay)' : 'fixed-tick gameplay',
      };
      await writeFile(info.outputPath(`${shot.name}.json`), JSON.stringify(manifest, null, 2));
      await info.attach(shot.name, { path: image, contentType: 'image/png' });
    } finally {
      await context.close();
    }
  });
}
