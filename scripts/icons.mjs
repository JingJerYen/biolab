// Renders icons/icon.svg into the PNG sizes an installed app needs. Run with `node scripts/icons.mjs`.
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const svg = await readFile(new URL('../icons/icon.svg', import.meta.url), 'utf8');
const browser = await chromium.launch();
/** `pad` shrinks the drawing so that a round or squircle mask cuts nothing off. */
const sizes = [['icon-192.png', 192, 0], ['icon-512.png', 512, 0], ['maskable-512.png', 512, 0.14], ['apple-touch-icon.png', 180, 0.04]];
for (const [name, size, pad] of sizes) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  const inner = Math.round(size * (1 - 2 * pad));
  await page.setContent(`<body style="margin:0;background:#12202b;display:grid;place-items:center;width:${size}px;height:${size}px"><div style="width:${inner}px;height:${inner}px">${svg.replace('<svg ', '<svg width="100%" height="100%" ')}</div></body>`);
  await page.screenshot({ path: new URL(`../icons/${name}`, import.meta.url).pathname });
  await page.close();
}
await browser.close();
console.log(`${sizes.length} icons written`);
