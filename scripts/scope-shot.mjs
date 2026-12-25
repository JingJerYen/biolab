// Screenshots of the microscope on an emulated phone, for looking at a change.
// Run with `node scripts/scope-shot.mjs [slide-id]`; the pictures go to shots/.
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
process.env.PORT = '0';
const { ready, server } = await import('./serve.mjs');
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const base = `http://localhost:${await ready}`;
const lang = process.env.BIOLAB_LANG || 'zh';
const only = process.argv[2];
await mkdir('shots', { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPhone 13 landscape'] });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('pageerror', String(e.stack || e)));
page.on('console', (m) => m.type() === 'error' && console.log('console', m.text()));
await page.goto(`${base}/?lang=${lang}#microscope`);
await page.waitForFunction(() => /** @type {any} */ (window).biolab);

/** Put the microscope in a known state: a slide, an objective, in focus on a named spot. */
const set = (slide, obj, opts = {}) => page.evaluate(([slide, obj, opts]) => {
  const s = /** @type {any} */ (window).biolab.screen;
  if (s.slide.id !== slide || opts.fresh) s.load(slide, 42);
  const sc = s.scope;
  sc.obj = obj;
  if (opts.at) { sc.x = opts.at[0]; sc.y = opts.at[1]; }
  sc.lamp = opts.lamp ?? [0.35, 0.45, 0.7, 1][obj];
  sc.iris = opts.iris ?? 0.7;
  if (opts.oil) sc.oil = true;
  sc.z = sc.focusFor(s.prep.focusZ) + (opts.off || 0);
  s.invalidate();
}, [slide, obj, opts]);
const snap = async (name) => {
  await page.waitForTimeout(250);
  await page.screenshot({ path: `shots/${name}.png` });
  console.log(`shots/${name}.png`);
};

const where = (slide) => page.evaluate((slide) => {
  const s = /** @type {any} */ (window).biolab.screen;
  if (s.slide.id !== slide) s.load(slide, 42);
  const m = /** @type {any} */ (s.prep).cells;
  if (m) { const c = m.find((c) => c.ph === 2 && c.zone === 1); return c ? [c.wx, c.wy] : null; }
  return null;
}, slide);

if (!only) await snap('start');
for (const slide of ['letter-e', 'onion-epidermis', 'cheek-cells', 'red-onion', 'onion-root-tip']) {
  if (only && only !== slide) continue;
  const at = await page.evaluate((slide) => {
    const s = /** @type {any} */ (window).biolab.screen;
    s.load(slide, 42);
    return s.prep.spot || [0, 0];
  }, slide);
  for (const obj of [0, 1, 2, 3]) {
    await set(slide, obj, { at, oil: obj === 3 });
    await snap(`${slide}-${[4, 10, 40, 100][obj]}x`);
  }
}
await browser.close();
server.close();
