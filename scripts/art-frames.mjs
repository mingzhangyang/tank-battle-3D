// Reproducible art-review frames. Drives a fixed 1000/60 ms RAF clock to an exact,
// verified simulation tick, then screenshots and reports GL draws (incl. shadow pass).
//
//   npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort &
//   node scripts/art-frames.mjs <outDir> [tick=150]
//
// Set CHROMIUM_PATH to use a preinstalled browser (e.g. /opt/pw-browsers/chromium).
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { installCaptureClock } from './art-capture.mjs';

const out = process.argv[2] ?? 'art-frames';
const targetTick = Number(process.argv[3] ?? 150);
if (!Number.isSafeInteger(targetTick) || targetTick < 1)
  throw new Error('Capture target must be a positive integer tick');
const base = process.env.BASE_URL ?? 'http://127.0.0.1:4173';
const shots = [
  { name: 'desktop-high', url: '/?quality=high', viewport: { width: 1280, height: 900 } },
  {
    name: 'portrait-balanced',
    url: '/?quality=balanced',
    viewport: { width: 390, height: 844 },
    mobile: true,
  },
  {
    name: 'landscape-balanced',
    url: '/?quality=balanced',
    viewport: { width: 844, height: 390 },
    mobile: true,
  },
  {
    name: 'lab-low',
    url: '/?benchmark=1&quality=low',
    viewport: { width: 1280, height: 900 },
    full: true,
  },
];

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const report = {};
const images = new Map();
try {
  for (const s of shots) {
    const context = await browser.newContext({
      viewport: s.viewport,
      deviceScaleFactor: 2,
      hasTouch: !!s.mobile,
      isMobile: !!s.mobile,
      reducedMotion: 'no-preference',
    });
    try {
      const page = await context.newPage();
      await page.addInitScript(installCaptureClock);
      await page.goto(base + s.url + '&capture=1');
      await page.waitForSelector('#battle[data-ready=true]');
      const gl = await page.evaluate((tick) => window.__captureTick(tick), targetTick);
      const hud = await page.evaluate(() => document.getElementById('stats')?.textContent);
      const png = await page.screenshot({ fullPage: !!s.full });
      await page.evaluate((tick) => window.__assertCaptureTick(tick), targetTick);
      images.set(s.name, png);
      report[s.name] = { ...gl, hud };
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
// Do not publish any new images or report until every shot passes validation.
await mkdir(out, { recursive: true });
for (const [name, png] of images) await writeFile(`${out}/${name}.png`, png);
console.log(JSON.stringify(report, null, 2));
