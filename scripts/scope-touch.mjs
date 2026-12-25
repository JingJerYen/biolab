// Touch test: works the microscope on an emulated phone with real touch events, the way two thumbs do.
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
const cdp = await ctx.newCDPSession(page);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.stack || e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

let failed = 0;
const check = (name, ok, note = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `  (${note})` : ''}`);
  if (!ok) failed++;
};
// the screen is redrawn on the next frame, so wait for one before reading it
const st = async () => (await frame(), raw());
const raw = () => page.evaluate(() => {
  const s = /** @type {any} */ (window).biolab.screen, sc = s.scope;
  const look = sc.look(s.d);
  return { obj: sc.obj, z: sc.z, x: sc.x, y: sc.y, lamp: sc.lamp, iris: sc.iris, oil: sc.oil, dirty: sc.dirty, touching: sc.touching, broken: !!sc.broken, blur: sc.blur(look, s.prep.focusZ), haze: look.extraBlur, off: sc.z - sc.focusFor(s.prep.focusZ), tip: document.querySelector('.tip').textContent };
});
const mid = async (sel) => {
  const b = await page.locator(sel).boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height };
};
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p) => ({ x: p.x, y: p.y, id: p.id })) });
/** One finger: press at a, slide by (dx, dy) in small steps, lift. */
const swipe = async (a, dx, dy, steps = 12) => {
  await touch('touchStart', [{ ...a, id: 1 }]);
  for (let i = 1; i <= steps; i++) await touch('touchMove', [{ x: a.x + (dx * i) / steps, y: a.y + (dy * i) / steps, id: 1 }]);
  await touch('touchEnd', []);
};
const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

await page.goto(`${base}/?lang=en#microscope`);
await page.waitForFunction(() => /** @type {any} */ (window).biolab);
await page.evaluate(() => /** @type {any} */ (window).biolab.screen.load('onion-root-tip', 42));
await frame();

// the layout: two knobs under the left thumb, the stage under the right
{
  const fine = await mid('.wheel.fine'), coarse = await mid('.wheel.coarse'), stage = await mid('.pad'), field = await mid('.field');
  const vw = page.viewportSize().width, vh = page.viewportSize().height;
  check('the field is round and nearly as tall as the screen', Math.abs(field.w - field.h) < 1 && field.h > vh * 0.9, `${Math.round(field.w)} of ${vh}`);
  check('focus knobs are left of the field, the stage is right of it', fine.x < coarse.x && coarse.x < field.x - field.w / 2 && stage.x > field.x + field.w / 2);
  check('each control is big enough for a thumb', fine.w >= 44 && coarse.w >= 44 && fine.h > vh * 0.8 && stage.w >= 140 && stage.h >= 140, `fine ${Math.round(fine.w)}x${Math.round(fine.h)}, stage ${Math.round(stage.w)}x${Math.round(stage.h)}`);
  check('nothing scrolls', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight));
}

// 1. coarse knob: roll up until the specimen is sharp
{
  const a = await mid('.wheel.coarse');
  const before = await st();
  let s = before, swipes = 0;
  while (s.off < -400 && swipes < 12) { await swipe({ x: a.x, y: a.y + 110 }, 0, -Math.min(220, -s.off / 25 * 0.9)); swipes++; s = await st(); }
  while (Math.abs(s.off) > 30 && swipes < 30) { await swipe({ x: a.x, y: a.y }, 0, s.off / 25, 4); swipes++; s = await st(); }
  check('rolling the coarse knob up raises the stage into focus on 4x', before.off < -5000 && s.blur < 1, `${swipes} swipes, blur ${s.blur.toFixed(2)} px`);
}

// 2. the stage: pushing the slide right brings what was to its left under the lens
{
  const a = await mid('.pad');
  const before = await st();
  await swipe(a, 60, 0);
  const s = await st();
  check('dragging the stage right moves the slide right', s.x < before.x - 300 && s.y === before.y, `${Math.round(before.x - s.x)} um`);
  await swipe(a, -60, 0);
}

// 3. find the specimen, 10x, 40x by tapping the nosepiece
{
  await page.evaluate(() => { const s = /** @type {any} */ (window).biolab.screen; [s.scope.x, s.scope.y] = s.prep.spot; s.invalidate(); });
  await page.locator('.obj[data-obj="1"]').tap();
  let s = await st();
  check('10x swings in and is nearly in focus already (parfocal)', s.obj === 1 && s.blur < 12, `blur ${s.blur.toFixed(1)} px`);
  const f = await mid('.wheel.fine');
  for (let i = 0; i < 20 && Math.abs(s.off) > 1; i++) { await swipe(f, 0, Math.max(-150, Math.min(150, s.off / 0.15)), 6); s = await st(); }
  await page.locator('.obj[data-obj="2"]').tap();
  await page.evaluate(() => { const sc = /** @type {any} */ (window).biolab.screen.scope; sc.lamp = 0.7; });
  s = await st();
  for (let i = 0; i < 20 && Math.abs(s.off) > 0.3; i++) { await swipe(f, 0, Math.max(-150, Math.min(150, s.off / 0.15)), 6); s = await st(); }
  check('the fine knob brings 40x sharp', s.obj === 2 && s.blur < 0.7, `obj ${s.obj}, blur ${s.blur.toFixed(2)} px, off ${s.off.toFixed(2)} um, ${s.tip}`);
}

// 4. both thumbs at once: scan with the right while the left keeps the focus
{
  const f = await mid('.wheel.fine'), p = await mid('.pad');
  const before = await st();
  await touch('touchStart', [{ ...f, id: 1 }]);
  await touch('touchStart', [{ ...f, id: 1 }, { ...p, id: 2 }]);
  for (let i = 1; i <= 10; i++) await touch('touchMove', [{ x: f.x, y: f.y - i * 2, id: 1 }, { x: p.x + i * 4, y: p.y + i * 2, id: 2 }]);
  const s = await st();
  await touch('touchEnd', []);
  check('two thumbs work two controls at the same time', s.z > before.z + 2 && s.x < before.x - 50 && s.y < before.y - 20, `z +${(s.z - before.z).toFixed(1)} um, x ${Math.round(s.x - before.x)} um`);
}

// 4b. a button answers a second finger while the first is still on a knob
{
  const f = await mid('.wheel.fine'), b = await mid('.obj[data-obj="1"]');
  await touch('touchStart', [{ ...f, id: 1 }]);
  await touch('touchStart', [{ ...f, id: 1 }, { x: b.x, y: b.y, id: 2 }]);
  // touchEnd names the fingers that lift
  await touch('touchEnd', [{ x: b.x, y: b.y, id: 2 }]);
  let s = await st();
  await touch('touchEnd', []);
  check('an objective can be tapped while the other thumb holds a knob', s.obj === 1);
  await page.locator('.obj[data-obj="2"]').tap();
  s = await st();
  check('one tap is one change', s.obj === 2);
}

// 5. the lamp lever follows the finger
{
  const l = await mid('.lever:nth-child(1)');
  await swipe({ x: l.x, y: l.y }, 0, -l.h * 0.3);
  const s = await st();
  check('the lamp lever sets the brightness', s.lamp > 0.6, `lamp ${s.lamp.toFixed(2)}`);
}

// 6. 100x without oil, then with it; going back to 40x through the oil smears that lens
{
  await page.locator('.obj[data-obj="3"]').tap();
  let s = await st();
  check('100x without oil is hazy and says why', s.obj === 3 && s.blur > 3 && /oil/i.test(s.tip), s.tip);
  await page.locator('.tool').first().tap();
  s = await st();
  check('a drop of oil clears it', s.oil && s.haze === 0);
  await page.locator('.obj[data-obj="2"]').tap();
  s = await st();
  check('the dry 40x lens picks up the oil', s.dirty && /lens paper/i.test(s.tip), s.tip);
  await page.locator('.tool').nth(1).tap();
  s = await st();
  check('lens paper cleans it', !s.dirty);
}

// 7. the coarse knob on 40x: contact, then a cracked coverslip
{
  const a = await mid('.wheel.coarse');
  await swipe({ x: a.x, y: a.y + 60 }, 0, -26, 13);
  let s = await st();
  check('the lens touches the coverslip after a few millimetres of coarse knob', s.touching && !s.broken, s.tip);
  await swipe({ x: a.x, y: a.y + 60 }, 0, -40, 10);
  s = await st();
  check('rolling on cracks the coverslip', s.broken);
  await page.waitForSelector('.overlay:not([hidden]) .card');
  await page.locator('.overlay .btn.primary').tap();
  s = await st();
  check('a new slide starts on 4x with the stage down', !s.broken && s.obj === 0 && s.off < -5000);
}

// 8. a long objective will not swing in over a raised stage
{
  await page.evaluate(() => { const s = /** @type {any} */ (window).biolab.screen; s.scope.z = 1000; s.invalidate(); });
  await page.locator('.obj[data-obj="2"]').tap();
  const s = await st();
  check('40x is refused when the slide is too close', s.obj === 0 && await page.locator('.toast:not([hidden])').count() === 1);
}

// 9. the slide box
{
  await page.locator('.slide-btn').tap();
  await page.locator('.slide', { hasText: 'Letter e' }).tap();
  const id = await page.evaluate(() => /** @type {any} */ (window).biolab.screen.slide.id);
  check('the slide box changes the slide', id === 'letter-e');
}

check('nothing was logged to the console', errors.length === 0, errors.join(' | ').slice(0, 300));
await browser.close();
server.close();
if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all passed');
