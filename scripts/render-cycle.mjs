// Run independently of the game and of the wall-clock performance lab.
import { chromium } from 'playwright';
import { createServer } from 'vite';
import assert from 'node:assert/strict';

const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false } });
await server.listen();
let browser;
try {
  browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
  });
  await page.route('**/cycle.html', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<canvas></canvas>' }),
  );
  await page.goto(server.resolvedUrls.local[0] + 'cycle.html');
  const rows = await page.evaluate(async () => {
    const { Battlefield } = await import('/src/render/battlefield.ts');
    const { World } = await import('/src/core/world.ts');
    const { FIXTURE_SEED } = await import('/src/core/fixture.ts');
    const { STAGES } = await import('/src/maps/campaign.ts');
    const { prepareCapture } = await import('/src/app/capture-world.ts');
    const create = (stage) =>
      new World(FIXTURE_SEED + stage, 6, { stage, map: STAGES[stage], rules: 'campaign' });
    const field = new Battlefield(document.querySelector('canvas'), create(0).map);
    field.resize(380, 380);
    const rows = [];
    for (let run = 1; run <= 4; run++) {
      for (const tier of ['low', 'balanced', 'high']) {
        field.setQuality(tier);
        for (const stage of STAGES.keys()) {
          const world = create(stage);
          field.reset();
          field.render(world, 1, 0);
          const before = field.metrics().programCount;
          prepareCapture(world, 'combat', () => field.beforeTick(world));
          field.onEvents(world);
          field.render(world, 1, 0.06);
          const metrics = field.metrics();
          const newPrograms = metrics.programCount - before;
          field.reset();
          const impact = create(stage);
          prepareCapture(impact, 'defeat', () => field.beforeTick(impact));
          field.onEvents(impact);
          field.render(impact, 1, 0.06);
          rows.push({
            run,
            tier,
            stage,
            newPrograms,
            impactPrograms: field.metrics().programCount - metrics.programCount,
            ...metrics,
          });
          await new Promise(requestAnimationFrame);
        }
      }
    }
    field.dispose();
    return rows;
  });
  console.log(JSON.stringify(rows, null, 2));
  for (const row of rows.filter((r) => r.run === 4)) {
    const reference = rows.find((r) => r.run === 2 && r.stage === row.stage && r.tier === row.tier);
    for (const key of ['geometryCount', 'materialCount', 'textureCount', 'programCount'])
      assert.equal(row[key], reference[key], row.tier + ' ' + row.stage + ' ' + key);
  }
} finally {
  await browser?.close();
  await server.close();
}
