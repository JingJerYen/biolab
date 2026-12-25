// Contact sheets: every experiment's bench at its cover step and at its final step, a dozen per image.
// A quick way to review the look of the whole catalog.
//   node scripts/contact.mjs [outDir] [--final] [--level hs|adv|uni] [ids...]
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const args = process.argv.slice(2);
const final = args.includes('--final');
const li = args.indexOf('--level');
const level = li >= 0 ? args[li + 1] : null;
const rest = args.filter((a, i) => !a.startsWith('--') && !(li >= 0 && i === li + 1));
const out = resolve(rest.find((a) => a.includes('/')) || 'shots/contact');
const ids = rest.filter((a) => !a.includes('/'));
await mkdir(out, { recursive: true });

process.env.PORT = '0';
const { server, ready } = await import('./serve.mjs');
const base = `http://localhost:${await ready}`;
// BIOLAB_LANG=zh opens the pages in Chinese
const LQ = process.env.BIOLAB_LANG ? `?lang=${process.env.BIOLAB_LANG}` : '';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.stack || e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(`${base}/${LQ}`);
await page.waitForFunction(() => /** @type {any} */ (window).biolab?.experiments?.length > 0);

const total = await page.evaluate(async ({ final, level, ids }) => {
  const { Scene } = await import('/src/engine/scene.js');
  const { Runner } = await import('/src/engine/runner.js');
  const all = /** @type {any} */ (window).biolab.experiments.filter((e) => (!level || e.level === level) && (!ids.length || ids.includes(e.id)));
  document.body.innerHTML = '';
  document.body.style.cssText = 'margin:0;background:#0b1217;color:#dfe8ee;font:13px/1.3 system-ui;overflow:auto;height:auto';
  document.documentElement.style.height = 'auto';
  const grid = document.createElement('div');
  grid.style.cssText = 'display:grid;grid-template-columns:repeat(3,490px);gap:8px;padding:8px';
  document.body.append(grid);
  for (const exp of all) {
    const cell = document.createElement('div');
    cell.className = 'cell';
    const cv = document.createElement('canvas');
    cv.style.cssText = 'width:490px;height:290px;display:block';
    const cap = document.createElement('div');
    cap.style.cssText = 'padding:3px 4px 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
    cell.append(cv, cap);
    grid.append(cell);
    try {
      const sc = new Scene(cv, { interactive: false, headroom: 40 });
      const r = new Runner(exp, sc, null);
      const at = final ? exp.steps.length : Math.min(exp.steps.length - 1, exp.cover ?? Math.round(exp.steps.length * 0.6));
      r.start(Math.min(at, exp.steps.length - 1));
      if (final) r.fastForward?.(exp.steps.length);
      sc.draw();
      sc.destroy();
      cap.textContent = `${exp.level} · ${exp.id} · ${exp.steps.length} steps · ${final ? 'end' : 'step ' + (at + 1)}`;
    } catch (err) {
      cap.textContent = `${exp.id}: FAILED ${err}`;
      cap.style.color = '#ff8a80';
    }
  }
  return all.length;
}, { final, level, ids });

const per = 12;
const cells = page.locator('.cell');
for (let i = 0, n = 0; i < total; i += per, n++) {
  const first = await cells.nth(i).boundingBox();
  const last = await cells.nth(Math.min(total, i + per) - 1).boundingBox();
  const file = `${out}/${final ? 'final' : 'cover'}-${String(n + 1).padStart(2, '0')}.png`;
  await page.screenshot({ path: file, fullPage: true, clip: { x: 0, y: first.y - 4, width: 1500, height: last.y + last.height - first.y + 8 } });
  console.log(file);
}
if (errors.length) console.log('Console errors:\n' + [...new Set(errors)].join('\n'));
await browser.close();
server.close();
