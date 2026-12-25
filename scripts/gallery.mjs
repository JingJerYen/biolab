// Visual check of apparatus: node scripts/gallery.mjs <scenes.json> [outDir]
// scenes.json: { "name": [ItemDef, ...], ... } - each scene is rendered to <outDir>/<name>.png
import { createRequire } from 'node:module';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [file, outDir = 'shots/gallery'] = process.argv.slice(2);
const scenes = JSON.parse(await readFile(file, 'utf8'));
process.env.PORT = '0';
const { server, ready } = await import('./serve.mjs');
const port = await ready;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.stack || e)));
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && errors.push(m.text()));
await page.goto(`http://localhost:${port}/#acid-base-titration`);
await page.waitForFunction(() => /** @type {any} */ (window).biolab?.screen?.scene, null, { timeout: 15000 });
await page.evaluate(() => document.querySelector('.overlay')?.setAttribute('hidden', ''));
await mkdir(resolve(outDir), { recursive: true });
for (const [name, defs] of Object.entries(scenes)) {
  await page.evaluate((defs) => {
    const sc = /** @type {any} */ (window).biolab.screen.scene;
    sc.load(defs);
    sc.settle(2.5);
  }, defs);
  await page.waitForTimeout(700);
  const out = resolve(outDir, `${name}.png`);
  await page.locator('canvas.bench').screenshot({ path: out });
  console.log(out);
}
if (errors.length) console.log('ERRORS:\n' + [...new Set(errors)].join('\n'));
await browser.close();
server.close();
