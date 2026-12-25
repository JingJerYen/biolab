// Touch test: plays the first experiment on an emulated phone using real touch events (tap to arm,
// finger drag, press-and-hold), and checks that the page does not scroll sideways.
// Run with `node scripts/touch.mjs`.
import { createRequire } from 'node:module';
process.env.PORT = '0';
const { ready, server } = await import('./serve.mjs');
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const base = `http://localhost:${await ready}`;
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPhone 13 landscape'] });
const page = await ctx.newPage();
// the step flow is tested one tap per step; scripts/skills.mjs covers the hands-on operations by touch
await page.addInitScript(() => localStorage.getItem('biolab:v1') || localStorage.setItem('biolab:v1', JSON.stringify({ handsOn: false })));
const cdp = await ctx.newCDPSession(page);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.stack || e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

let failed = 0;
const check = (name, ok, note = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `  (${note})` : ''}`);
  if (!ok) failed++;
};
const state = () => page.evaluate(() => { const r = /** @type {any} */ (window).biolab.screen.runner; return { index: r.index, score: r.score, done: r.done }; });
const settle = (i) => page.waitForFunction((i) => { const r = /** @type {any} */ (window).biolab.screen.runner; return r.index >= i || r.done; }, i, { timeout: 15000 });
/** Centre of a bench item in viewport coordinates, scrolled into view first. */
const pos = async (id) => {
  await page.evaluate(() => /** @type {any} */ (window).biolab.screen.scene.cv.scrollIntoView({ block: 'center' }));
  return page.evaluate((id) => {
    const sc = /** @type {any} */ (window).biolab.screen.scene;
    const b = sc.bbox(sc.item(id));
    const r = sc.cv.getBoundingClientRect();
    const [x0, y0, x1, y1] = sc.view;
    return { x: r.left + (((b[0] + b[2]) / 2 - x0) / (x1 - x0)) * r.width, y: r.top + (((b[1] + b[3]) / 2 - y0) / (y1 - y0)) * r.height };
  }, id);
};
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y), id: 1 })) });
const tapChip = (id) => page.locator(`[data-chip="${id}"]`).tap();
const tapItem = async (id) => { const p = await pos(id); await page.touchscreen.tap(p.x, p.y); };

await page.goto(`${base}/#acid-base-titration`);
await page.waitForSelector('.sheet.intro');
for (const n of ['goggles', 'coat']) await page.locator('.ppe-item', { hasText: new RegExp(n, 'i') }).first().tap();
await page.locator('text=Enter the lab').tap();
await page.waitForSelector('.sheet.intro', { state: 'detached' });
const coach = page.locator('.coach:not([hidden])');
if (await coach.count()) await coach.locator('button').tap();

// 1. tap the bottle, then tap the apparatus
{
  const rails = await page.evaluate(() => [...document.querySelectorAll('.rail')].filter((r) => r.offsetParent).map((r) => ({ w: r.getBoundingClientRect().width, cols: getComputedStyle(r.querySelector('.rail-items')).gridTemplateColumns.split(' ').length, pan: getComputedStyle(r.querySelector('.chip')).touchAction })));
  const benchW = await page.evaluate(() => document.querySelector('canvas.bench').getBoundingClientRect().width / innerWidth);
  check('each shelf is one narrow column that scrolls, and the bench keeps the width', rails.length > 0 && rails.every((r) => r.w <= 80 && r.cols === 1 && r.pan === 'pan-y') && benchW > 0.75, `${JSON.stringify(rails)} bench ${Math.round(benchW * 100)}%`);
}
await tapChip('naoh');
await tapItem('burette');
await settle(1);
check('tap a bottle, then tap the apparatus', (await state()).index === 1);

// 2. drag a bottle onto the apparatus with a finger
{
  // the pipette is taken from the rack and filled at the bottle with two taps, then carried over by finger
  await tapChip('hcl');
  await tapItem('flask');
  await page.waitForTimeout(200);
  check('the stock bottle is not tipped into the flask', (await state()).index === 1 && /吸量管|pipette/i.test(await page.evaluate(() => document.querySelector('.toast')?.textContent || '')));
  await tapChip('hcl');
  await tapChip('pipette');
  await tapChip('hcl');
  check('tap the pipette, tap the bottle: it is full and in the hand', /·/.test(await page.evaluate(() => document.querySelector('.inhand strong')?.textContent || '')));
  const chip = page.locator('[data-chip="pipette"]');
  await chip.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  const c = await chip.boundingBox();
  const start = { x: c.x + 24, y: c.y + 18 };
  await touch('touchStart', [start]);
  // the bench may be off-screen above the shelf: drag up towards it in steps, as a finger would
  let p = await page.evaluate((id) => {
    const sc = /** @type {any} */ (window).biolab.screen.scene;
    const b = sc.bbox(sc.item(id));
    const r = sc.cv.getBoundingClientRect();
    const [x0, y0, x1, y1] = sc.view;
    return { x: r.left + (((b[0] + b[2]) / 2 - x0) / (x1 - x0)) * r.width, y: r.top + (((b[1] + b[3]) / 2 - y0) / (y1 - y0)) * r.height };
  }, 'flask');
  for (let i = 1; i <= 12; i++) {
    await touch('touchMove', [{ x: start.x + ((p.x - start.x) * i) / 12, y: start.y + ((p.y - start.y) * i) / 12 }]);
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(80);
  await touch('touchEnd', []);
  await settle(2);
  const after = await page.evaluate(() => window.scrollY);
  check('drag the full pipette onto the flask with a finger', (await state()).index === 2, `flask on screen at y=${Math.round(p.y)}`);
  check('the page does not scroll while a bottle is dragged', Math.abs(after - before) < 4, `scrolled ${after - before}px`);
}

await tapChip('dropper');
await tapChip('phph');
await tapItem('flask');
await settle(3);
check('indicator added by tapping', (await state()).index === 3);

// 3. multiple choice by tap
const right = await page.evaluate(() => /** @type {any} */ (window).biolab.screen.runner.step.action.answer);
await page.locator('.options button').nth(right).tap();
await settle(4);
check('answer a question by tapping', (await state()).index === 4);

// 4. press and hold the burette tap
{
  const fast = page.locator('.dock button:has-text("Hold: fast")');
  await fast.scrollIntoViewIfNeeded();
  const b = await fast.boundingBox();
  const sess = () => page.evaluate(() => { const x = /** @type {any} */ (window).biolab.screen.runner.session; return { v: x.v, veq: x.veq }; });
  await touch('touchStart', [{ x: b.x + 20, y: b.y + 20 }]);
  await page.waitForFunction(() => { const x = /** @type {any} */ (window).biolab.screen.runner.session; return x.v > x.veq - 3; }, null, { timeout: 30000 });
  await touch('touchEnd', []);
  const held = await sess();
  check('press and hold runs the burette', held.v > 5, `${held.v.toFixed(2)} mL delivered`);
  for (let i = 0; i < 300; i++) {
    const { v, veq } = await sess();
    if (v >= veq) break;
    await page.locator('.dock button:has-text("One drop")').tap();
  }
  await page.locator('.dock button:has-text("Record endpoint")').tap();
  await settle(5);
  check('endpoint recorded by touch', (await state()).index === 5);
}

// 4b. sideways phone: the bench is the whole screen
{
  const fit = await page.evaluate(() => ({ h: document.documentElement.scrollHeight - innerHeight, bench: document.querySelector('canvas.bench').getBoundingClientRect().height, win: innerHeight, turn: getComputedStyle(document.querySelector('.rotate')).display }));
  check('the lab fits the screen with nothing to scroll', fit.h <= 0 && fit.bench > fit.win * 0.8 && fit.turn === 'none', JSON.stringify(fit));
  await page.locator('.drawer-btn').first().tap();
  await page.waitForTimeout(350);
  const open = await page.evaluate(() => { const r = document.querySelector('.proc').getBoundingClientRect(); return r.left >= 0 && r.width > 200 && document.querySelectorAll('.proc .step, .proc li').length > 0; });
  check('the step list slides in over the bench', open);
  await page.locator('.drawer-btn').first().tap();
  await page.waitForTimeout(350);
  check('and slides away again', await page.evaluate(() => document.querySelector('.proc').getBoundingClientRect().right <= 1));
  check('going into the lab on a phone took the whole screen', await page.evaluate(() => !!document.fullscreenElement));
  await page.evaluate(() => document.exitFullscreen().catch(() => {}));
  await page.waitForTimeout(200);
  // upright, the phone only asks to be turned
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  const up = await page.evaluate(() => { const r = document.querySelector('.rotate'); const b = r.getBoundingClientRect(); return { shown: getComputedStyle(r).display !== 'none' && b.width >= innerWidth && b.height >= innerHeight, text: r.querySelector('h2').textContent }; });
  check('held upright, the phone asks to be turned sideways', up.shown && /sideways/.test(up.text), up.text);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(200);
}

// 5. layout
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
check('no sideways scrolling', overflow <= 1, `${overflow}px wider than the screen`);
const small = await page.evaluate(() => [...document.querySelectorAll('button, [data-chip], .seg > *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.width < 36 || r.height < 36); }).map((e) => `${e.className || e.tagName}[${(e.textContent || "").trim().slice(0, 14)}] in .${e.parentElement.className} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
check('touch targets are at least 36 px', small.length === 0, small.slice(0, 8).join(', '));
check('no console errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
server.close();
console.log(failed ? `\n${failed} touch check(s) failed` : '\nAll touch checks passed');
process.exit(failed ? 1 : 0);
