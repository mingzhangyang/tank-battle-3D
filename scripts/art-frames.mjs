// Reproducible art-review frames. Stubs requestAnimationFrame with a fixed 1000/60 ms clock,
// advances a fixed number of frames, then screenshots, so every capture shows the same
// simulation moment. Also reports per-frame GL draw calls / triangles (incl. shadow pass).
//
//   npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort &
//   node scripts/art-frames.mjs <outDir> [frames=150]
//
// Set CHROMIUM_PATH to use a preinstalled browser (e.g. /opt/pw-browsers/chromium).
import { mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const out = process.argv[2] ?? 'art-frames';
const frames = Number(process.argv[3] ?? 150);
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

function init() {
  const queue = [];
  let t = 0;
  window.requestAnimationFrame = (cb) => queue.push(cb);
  window.cancelAnimationFrame = () => {};
  const gl = { calls: 0, tris: 0 };
  const P = WebGL2RenderingContext.prototype;
  const count = (mode, n, instances = 1) => {
    gl.calls++;
    if (mode === 4) gl.tris += (n / 3) * instances;
  };
  const { drawElements, drawArrays, drawElementsInstanced, drawArraysInstanced } = P;
  P.drawElements = function (m, c, ty, o) {
    count(m, c);
    return drawElements.call(this, m, c, ty, o);
  };
  P.drawArrays = function (m, f, c) {
    count(m, c);
    return drawArrays.call(this, m, f, c);
  };
  P.drawElementsInstanced = function (m, c, ty, o, n) {
    count(m, c, n);
    return drawElementsInstanced.call(this, m, c, ty, o, n);
  };
  P.drawArraysInstanced = function (m, f, c, n) {
    count(m, c, n);
    return drawArraysInstanced.call(this, m, f, c, n);
  };
  window.__step = (n) => {
    for (let i = 0; i < n; i++) {
      gl.calls = gl.tris = 0;
      t += 1000 / 60;
      for (const cb of queue.splice(0)) cb(t);
    }
    return { glDrawCalls: gl.calls, glTriangles: Math.round(gl.tris) };
  };
}

await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const report = {};
for (const s of shots) {
  const context = await browser.newContext({
    viewport: s.viewport,
    deviceScaleFactor: 2,
    hasTouch: !!s.mobile,
    isMobile: !!s.mobile,
    reducedMotion: 'no-preference',
  });
  const page = await context.newPage();
  await page.addInitScript(init);
  await page.goto(base + s.url);
  await page.waitForSelector('#battle[data-ready=true]');
  const gl = await page.evaluate((n) => window.__step(n), frames);
  const hud = await page.evaluate(() => document.getElementById('stats')?.textContent);
  await page.screenshot({ path: `${out}/${s.name}.png`, fullPage: !!s.full });
  report[s.name] = { ...gl, hud };
  await context.close();
}
await browser.close();
console.log(JSON.stringify(report, null, 2));
