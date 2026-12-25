// The hands-on operations, driven the way a student drives them: real pointer presses on the dock
// controls, on a desktop and on a phone.
//   node scripts/skills.mjs [--shots]
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const shots = process.argv.includes('--shots');
const out = resolve('shots/skills');
if (shots) await mkdir(out, { recursive: true });

process.env.PORT = '0';
const { server, ready } = await import('./serve.mjs');
const base = `http://localhost:${await ready}`;
const browser = await chromium.launch();
let failed = 0;
const check = (name, ok, extra = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? '  ' + extra : ''}`);
};

/**
 * Open an experiment, enter the lab and play it automatically up to a step.
 * @param {string} id
 * @param {{phone?: boolean, until?: (kind: string, index: number) => boolean}} [o]
 */
async function open(id, o = {}) {
  const ctx = await browser.newContext(o.phone ? { ...devices['iPhone 13 landscape'] } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  // the checks below ask the page about the operation in progress
  await page.addInitScript(() => { /** @type {any} */ (window).skill = () => /** @type {any} */ (window).biolab.screen.runner.session; });
  await page.goto(`${base}/?lang=en#${id}`);
  await page.waitForSelector('.sheet.intro');
  await page.evaluate(() => { for (const b of document.querySelectorAll('.ppe-item')) /** @type {HTMLElement} */ (b).click(); });
  await page.evaluate(() => /** @type {HTMLElement} */ (document.querySelector('.sheet.intro button.primary')).click());
  await page.waitForSelector('.sheet.intro', { state: 'detached' });
  const coach = page.locator('.coach:not([hidden])');
  if (await coach.count()) await coach.locator('button').click();

  const S = () => page.evaluate(() => {
    const r = /** @type {any} */ (window).biolab.screen.runner;
    const s = r.session && r.session.skill ? r.session : null;
    return {
      index: r.index, score: r.score, done: r.done, busy: r.busy, mistakes: r.mistakes,
      kind: s ? s.kind : '', v: s ? s.v : 0, m: s ? s.m : 0, n: s ? s.n : 0, h: s ? s.h : 0, p: s ? s.p : 0, temp: s ? s.temp : 0,
      target: s ? s.target : 0, slips: s ? s.slips : 0, fails: s ? s.fails : 0, lower: s ? !!s.lower : false, band: s ? s.band : null,
      tech: r.technique.map((t) => t.grade),
    };
  });
  /** Play on automatically until a hands-on operation of this kind is open and waiting. */
  const until = async (kind) => {
    for (let i = 0; i < 80; i++) {
      const got = await page.evaluate(async (kind) => {
        const r = /** @type {any} */ (window).biolab.screen.runner;
        if (r.done) return 'done';
        const { gestureFor } = await import('/src/engine/runner.js');
        const g = gestureFor(r.step.action);
        r.scene.timeScale = 6;
        try {
          if (!g) return void (await r.autoStep());
          await r.perform(g);
          const s = r.session && r.session.skill ? r.session : null;
          if (s && s.kind === kind) return 'found';
          if (s) await s.auto();
        } finally {
          r.scene.timeScale = 1;
        }
      }, kind);
      if (got === 'found') return true;
      if (got === 'done') return false;
    }
    return false;
  };
  const settle = (index) => page.waitForFunction((i) => /** @type {any} */ (window).biolab.screen.runner.index >= i || /** @type {any} */ (window).biolab.screen.runner.done, index, { timeout: 15000 });
  /** Wait until the skill state satisfies a test (polled in the page). */
  const when = (fn, arg, timeout = 15000) => page.waitForFunction(fn, arg, { timeout, polling: 20 });
  const press = async (text) => {
    const b = await page.locator('.skill button', { hasText: text }).first().boundingBox();
    if (!b) throw new Error(`no button "${text}"`);
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  /** Hold a dock button down until the page says to let go. */
  const hold = async (text, fn, arg) => {
    const c = await press(text);
    if (o.phone) {
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c.x, y: c.y }] });
      await when(fn, arg);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      return;
    }
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    await when(fn, arg);
    await page.mouse.up();
  };
  const tap = async (text) => {
    const c = await press(text);
    if (o.phone) await page.touchscreen.tap(c.x, c.y);
    else await page.mouse.click(c.x, c.y);
  };
  /** Drag the tilt lever to a fraction of its travel and keep it there until the page says to let go. */
  const tilt = async (frac, fn, arg) => {
    const b = await page.locator('.tilt').boundingBox();
    if (!b) throw new Error('no tilt lever');
    const y = b.y + b.height / 2;
    const x0 = b.x + 24;
    const x1 = b.x + 24 + (b.width - 48) * frac;
    if (o.phone) {
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
      for (let i = 1; i <= 5; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + ((x1 - x0) * i) / 5, y }] });
      await when(fn, arg);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      return;
    }
    await page.mouse.move(x0, y);
    await page.mouse.down();
    await page.mouse.move(x1, y, { steps: 5 });
    await when(fn, arg);
    await page.mouse.up();
  };
  /** Draw circles on the stirring pad at a number of turns per second until the page says to stop. */
  const stir = async (turns, fn, arg) => {
    const b = await page.locator('.stir-pad').boundingBox();
    if (!b) throw new Error('no stirring pad');
    const cx = b.x + b.width / 2;
    const cy = b.y + b.height / 2;
    const r = b.width * 0.3;
    const at = (t) => ({ x: cx + Math.cos(t * 2 * Math.PI * turns) * r, y: cy + Math.sin(t * 2 * Math.PI * turns) * r });
    const cdp = o.phone ? await ctx.newCDPSession(page) : null;
    const t0 = Date.now();
    const p0 = at(0);
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p0] });
    else {
      await page.mouse.move(p0.x, p0.y);
      await page.mouse.down();
    }
    for (let i = 0; ; i++) {
      const t = (Date.now() - t0) / 1000;
      const p = at(t);
      if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] });
      else await page.mouse.move(p.x, p.y);
      if (i % 6 === 5 && (await page.evaluate(fn, arg))) break;
      if (t > 25) throw new Error('stirring did not get there');
    }
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else await page.mouse.up();
  };
  const toast = () => page.evaluate(() => document.querySelector('.toast')?.textContent || '');
  const shot = async (name) => shots && (await page.screenshot({ path: `${out}/${name}.png` }));
  return { page, ctx, errors, S, until, settle, when, hold, tap, tilt, stir, toast, shot };
}

/** Defined in the page by `open`; declared here so the page functions below read naturally. */
/** @type {() => any} */
const skill = () => null;

/* 1. Titration: fill the burette to the mark, pipette, count drops. */
for (const phone of [false, true]) {
  const tag = phone ? 'phone' : 'desktop';
  const t = await open('acid-base-titration', { phone });
  check(`${tag}: filling the burette opens the meniscus view`, await t.until('meniscus') && (await t.S()).lower);
  const scroll0 = await t.page.evaluate(() => window.scrollY);
  await t.hold('pour in', () => skill().h > -4);
  for (let i = 0; i < 40 && (await t.S()).h < -0.3; i++) await t.tap('one drop');
  await t.shot(`${tag}-meniscus`);
  let s = await t.S();
  check(`${tag}: the meniscus can be brought onto the mark drop by drop`, Math.abs(s.h) <= 0.6, `h = ${s.h.toFixed(2)} mm`);
  await t.tap('on the mark');
  await t.settle(1);
  s = await t.S();
  check(`${tag}: an accurate fill is graded spot on and costs nothing`, s.index === 1 && s.tech[0] === 'great' && s.score === 100, `score ${s.score}`);
  check(`${tag}: the page did not scroll under the controls`, Math.abs((await t.page.evaluate(() => window.scrollY)) - scroll0) < 2 || phone);

  // the pipette comes off the rack and is filled at a beaker of the acid set down on the bench: nothing is
  // drawn up out of thin air over the flask
  const pick = (id) => (phone ? t.page.locator(`[data-chip="${id}"]`).tap() : t.page.click(`[data-chip="${id}"]`));
  const stage = () => t.page.evaluate(() => {
    const r = /** @type {any} */ (window).biolab.screen.runner;
    const sc = r.scene;
    const fl = sc.bbox(sc.item('flask'));
    return { kind: r.session && r.session.kind, stage: r.session && r.session.spec.stage, x: sc.stock ? sc.stock.x : null, flask: [fl[0], fl[2]], drawn: !!r.drawn, index: r.index, hand: document.querySelector('.inhand[hidden]') ? '' : document.querySelector('.inhand strong')?.textContent };
  });
  await pick('pipette');
  await pick('hcl');
  let at = await stage();
  check(`${tag}: the pipette is filled at a beaker of the acid beside the flask`, at.kind === 'meniscus' && at.stage === 'draw' && at.x != null && (at.x > at.flask[1] + 20 || at.x < at.flask[0] - 20), JSON.stringify(at));
  check(`${tag}: the pipette step opens a draw-up-and-let-down view`, (await t.S()).h < -20);
  await t.hold('draw up', () => skill().h > 3);
  await t.hold('let out', () => skill().h < 1.2);
  for (let i = 0; i < 30 && (await t.S()).h > 0.3; i++) await t.tap('drop');
  await t.tap('on the mark');
  await t.page.waitForFunction(() => !!(/** @type {any} */ (window).biolab.screen.runner.drawn), null, { timeout: 15000 });
  at = await stage();
  check(`${tag}: on the mark, the full pipette is in the hand and the beaker stays on the bench`, at.index === 1 && at.drawn && /·/.test(at.hand || '') && at.x != null, JSON.stringify(at));
  {
    const p = await t.page.evaluate(() => {
      const sc = /** @type {any} */ (window).biolab.screen.scene;
      const b = sc.bbox(sc.item('flask'));
      const r = sc.cv.getBoundingClientRect();
      const [x0, y0, x1, y1] = sc.view;
      return { x: r.left + (((b[0] + b[2]) / 2 - x0) / (x1 - x0)) * r.width, y: r.top + ((b[3] - 20 - y0) / (y1 - y0)) * r.height };
    });
    if (phone) await t.page.touchscreen.tap(p.x, p.y);
    else await t.page.mouse.click(p.x, p.y);
  }
  await t.settle(2);
  s = await t.S();
  at = await stage();
  check(`${tag}: running it into the flask finishes the step and clears the beaker away`, s.index === 2 && !at.drawn && at.x == null, JSON.stringify(at));
  check(`${tag}: pipetting to the mark completes the step`, s.index === 2 && s.tech[1] === 'great', `grades ${s.tech.join(',')}`);

  check(`${tag}: adding the indicator opens the dropper`, await t.until('count'));
  for (let i = 0; i < 3; i++) {
    await t.tap('Squeeze');
    await t.page.waitForTimeout(160);
  }
  await t.shot(`${tag}-drops`);
  check(`${tag}: three short squeezes give three drops`, (await t.S()).n === 3);
  await t.settle(3);
  s = await t.S();
  check(`${tag}: the right number of drops finishes the step by itself`, s.index === 3 && s.tech[2] === 'great' && s.score === 100);
  check(`${tag}: no errors`, t.errors.length === 0, t.errors.slice(0, 2).join(' | '));
  await t.ctx.close();
}

/* 2. Consequences: a squirt of indicator, the filler flooded, the wrong chemical. */
{
  const t = await open('acid-base-titration');
  await t.until('meniscus');
  await t.page.evaluate(() => skill().auto());
  await t.until('meniscus');
  await t.hold('draw up', () => skill().fails > 0);
  let s = await t.S();
  check('drawing liquid into the pipette filler spoils the attempt', s.index === 1 && s.fails === 1 && s.score === 94 && /filler/.test(await t.toast()), await t.toast());
  check('the pipette is emptied to start again', s.h < -20);
  await t.page.evaluate(() => skill().auto());
  await t.until('count');
  await t.hold('Squeeze', () => skill().n >= 9);
  await t.when(() => skill().fails > 0);
  s = await t.S();
  check('holding the teat down squirts a stream and the portion is thrown away', s.index === 2 && s.n === 0 && s.score === 88 && /stream/.test(await t.toast()), `score ${s.score}`);
  for (let i = 0; i < 4; i++) {
    await t.tap('Squeeze');
    await t.page.waitForTimeout(160);
  }
  await t.settle(3);
  s = await t.S();
  check('one drop too many is accepted but marked down', s.index === 3 && s.score === 86 && s.tech[s.tech.length - 1] === 'ok', `score ${s.score}`);
  await t.ctx.close();
}
{
  const t = await open('acid-base-titration');
  await t.until('count');
  await t.page.evaluate(() => skill().auto());
  await t.settle(3);
  // the flask now holds acid and indicator: pour the alkali straight in from the shelf
  const before = await t.page.evaluate(() => /** @type {any} */ (window).biolab.screen.scene.item('flask').s.color.slice());
  await t.page.evaluate(() => { /** @type {any} */ (window).biolab.screen.runner.perform({ type: 'add', reagent: 'naoh', to: 'flask' }); });
  await t.page.waitForTimeout(900);
  const mid = await t.page.evaluate(() => ({ c: /** @type {any} */ (window).biolab.screen.scene.item('flask').s.color.slice(), t: /** @type {any} */ (window).biolab.screen.scene.item('flask').s.turbidity }));
  let s = await t.S();
  check('the wrong chemical really goes in and spoils the flask', s.score === 92 && /contaminated/.test(await t.toast()) && (mid.t > 0.1 || Math.abs(mid.c[0] - before[0]) > 3), await t.toast());
  await t.when(() => !(/** @type {any} */ (window).biolab.screen.runner.busy));
  const after = await t.page.evaluate(() => ({ c: /** @type {any} */ (window).biolab.screen.scene.item('flask').s.color.slice(), t: /** @type {any} */ (window).biolab.screen.scene.item('flask').s.turbidity }));
  check('the spoiled contents are replaced with a fresh portion', after.t < 0.02 && Math.abs(after.c[0] - before[0]) < 1 && (await t.S()).index === 3);
  await t.ctx.close();
}

/* 3. Pouring from a bottle with the tilt lever. */
for (const phone of [false, true]) {
  const tag = phone ? 'phone' : 'desktop';
  const t = await open('exothermic-endothermic', { phone });
  check(`${tag}: a measured pour opens the tilt lever`, await t.until('pour'));
  const level0 = await t.page.evaluate(() => /** @type {any} */ (window).biolab.screen.scene.item(skill().a.to).s.level);
  await t.tilt(0.6, () => skill().v >= skill().target * 0.955);
  await t.shot(`${tag}-pour`);
  let s = await t.S();
  check(`${tag}: letting go of the lever stops the pour near the target`, Math.abs(s.v / s.target - 1) <= 0.08, `${s.v.toFixed(1)} of ${s.target} mL`);
  await t.settle(1);
  s = await t.S();
  check(`${tag}: an accurate pour finishes the step by itself`, s.index === 1 && s.tech[0] === 'great' && s.score === 100);
  check(`${tag}: the liquid level rose in the vessel`, (await t.page.evaluate(() => /** @type {any} */ (window).biolab.screen.scene.item('cupA').s.level)) > level0 + 0.1);
  check(`${tag}: no errors`, t.errors.length === 0, t.errors.slice(0, 2).join(' | '));
  await t.ctx.close();
}
{
  const t = await open('exothermic-endothermic');
  await t.until('pour');
  await t.tilt(1, () => skill().slips > 0);
  let s = await t.S();
  check('tilting right over makes it splash', s.slips === 1 && s.score === 98 && /splash/.test(await t.toast()), await t.toast());
  await t.tilt(0.75, () => skill().fails > 0 || skill().v > skill().target * 1.5);
  await t.when(() => skill().fails > 0);
  s = await t.S();
  check('pouring far too much means starting the step again', s.index === 0 && s.fails === 1 && s.v === 0 && /far too much/.test(await t.toast()), `score ${s.score}`);
  await t.tilt(0.45, () => skill().v >= skill().target * 0.8);
  await t.tap('That is enough');
  await t.settle(1);
  s = await t.S();
  check('a short pour is accepted with a note in the results', s.index === 1 && s.tech[s.tech.length - 1] === 'ok');
  await t.ctx.close();
}

/* 4. Weighing, spatula measures, heating and vessel-to-vessel transfer. */
{
  const t = await open('exothermic-endothermic');
  check('a spatula count opens the scoop control', await t.until('count') && !(await t.page.evaluate(() => skill().drops)));
  for (let i = 0; i < 3; i++) {
    await t.tap('Tip in');
    await t.page.waitForTimeout(150);
  }
  const at = (await t.S()).index;
  await t.settle(at + 1);
  check('three measures complete the step', (await t.S()).index === at + 1);

  check('a mass opens the balance', await t.until('weigh'));
  await t.hold('tip the spatula', () => skill().m > skill().target * 0.86);
  for (let i = 0; i < 60; i++) {
    const s = await t.S();
    if (Math.abs(s.m - s.target) <= s.target * 0.06) break;
    await t.tap(s.m < s.target ? 'Tap in' : 'Take a little out');
  }
  await t.shot('desktop-weigh');
  let s = await t.S();
  check('tapping the spatula brings the balance onto the target', Math.abs(s.m - s.target) <= s.target * 0.07, `${s.m.toFixed(2)} of ${s.target} g`);
  const idx = s.index;
  await t.tap('Record this mass');
  await t.settle(idx + 1);
  s = await t.S();
  check('recording an accurate mass completes the step', s.index === idx + 1 && s.tech[s.tech.length - 1] === 'great');
  check('no errors while weighing', t.errors.length === 0, t.errors.slice(0, 2).join(' | '));
  await t.ctx.close();
}
for (const phone of [false, true]) {
  const tag = phone ? 'phone' : 'desktop';
  const t = await open('making-a-soluble-salt', { phone });
  check(`${tag}: switching the hotplate on opens the heat control`, await t.until('heat'));
  const idx = (await t.S()).index;
  await t.page.locator('#sk-dial').fill('100');
  await t.when(() => skill().slips > 0, undefined, 20000);
  await t.shot(`${tag}-heat`);
  let s = await t.S();
  check(`${tag}: full power overheats and spits`, s.slips === 1 && /too hot/i.test(await t.toast()) && s.index === idx, await t.toast());
  const mid = (s.band[0] + s.band[1]) / 2;
  await t.page.locator('#sk-dial').fill(String(Math.round(Math.pow(mid / 1.12, 1 / 1.15) * 100)));
  await t.settle(idx + 1);
  s = await t.S();
  check(`${tag}: holding the temperature in range completes the step`, s.index === idx + 1 && s.tech[s.tech.length - 1] === 'ok' && s.score < 100, `score ${s.score}`);

  check(`${tag}: pouring one vessel into another opens the tilt lever`, await t.until('transfer'));
  const at = (await t.S()).index;
  await t.tilt(0.55, () => !skill() || skill().p >= 1);
  await t.settle(at + 1);
  s = await t.S();
  check(`${tag}: a steady pour transfers everything`, s.index === at + 1 && s.tech[s.tech.length - 1] === 'great');
  check(`${tag}: no errors`, t.errors.length === 0, t.errors.slice(0, 2).join(' | '));
  await t.ctx.close();
}

/* 5. Guided mode, the results sheet, and the new experiment end to end. */
{
  const t = await open('acid-base-titration');
  await t.page.click('.icon-btn.hand');
  check('the hand button switches to guided mode', await t.page.evaluate(() => !(/** @type {any} */ (window).biolab.screen.runner.handsOn)) && (await t.page.getAttribute('.icon-btn.hand', 'aria-pressed')) === 'false');
  await t.page.evaluate(() => { /** @type {any} */ (window).biolab.screen.runner.perform({ type: 'add', reagent: 'naoh', to: 'burette' }); });
  await t.settle(1);
  const s = await t.S();
  check('in guided mode one action completes the step', s.index === 1 && s.kind === '' && s.tech.length === 0);
  await t.page.click('.icon-btn.hand');
  await t.ctx.close();
}
{
  const t = await open('alkali-metals-and-water');
  await t.until('pour');
  await t.tilt(1, () => skill().slips > 0);
  await t.page.evaluate(() => /** @type {any} */ (window).biolab.screen.runner.autoplay(8));
  await t.page.waitForSelector('.sheet.results', { timeout: 60000 });
  await t.shot('results');
  const text = (await t.page.textContent('.sheet.results')) || '';
  check('the results list how the hands-on operations went', /Your technique/.test(text) && /1 of 2 hands-on operations were spot on/.test(text), text.slice(0, 80));
  check('the alkali metals experiment plays through', (await t.S()).done && t.errors.length === 0, t.errors.slice(0, 2).join(' | '));
  await t.ctx.close();
}

/* ------------------------------------------------------------------ stirring */
for (const phone of [false, true]) {
  const tag = phone ? 'phone' : 'desktop';
  const t = await open('enthalpy-of-neutralisation', { phone });
  check(`${tag}: a stirring step opens the stirring pad`, await t.until('stir') && (await t.page.locator('.stir-pad').count()) === 1);
  const at = await t.S();
  // too gentle to mix anything
  await t.stir(0.3, () => skill().t > 1.2);
  check(`${tag}: strokes that are too slow mix nothing`, (await t.S()).p < 0.05, `mixed ${Math.round((await t.S()).p * 100)} %`);
  await t.stir(1.3, () => skill().p > 0.5);
  await t.shot(`${tag}-stir`);
  const mid = await t.page.evaluate(() => ({ stir: /** @type {any} */ (window).biolab.screen.scene.item('cup').s.stir, x: skill().live.x }));
  check(`${tag}: steady circles stir the liquid and move the rod on the bench`, mid.stir > 0.2 && mid.x !== 0, `stir ${mid.stir.toFixed(2)}`);
  await t.stir(1.3, () => !skill() || skill().p >= 1);
  await t.settle(at.index + 1);
  const s = await t.S();
  check(`${tag}: steady stirring completes the step at full marks`, s.index === at.index + 1 && s.tech[s.tech.length - 1] === 'great' && s.score === 100, `grades ${s.tech.join(',')}, score ${s.score}`);
  check(`${tag}: stirring: no console errors`, t.errors.length === 0, t.errors.join(' | ').slice(0, 300));
  await t.ctx.close();
}
{
  const t = await open('standard-solution');
  await t.until('stir');
  const at = await t.S();
  await t.stir(4.5, () => skill().slips > 0);
  check('stirring too hard throws liquid out', (await t.S()).slips > 0 && /too hard/.test(await t.toast()), await t.toast());
  await t.stir(1.3, () => !skill() || skill().p >= 1);
  await t.settle(at.index + 1);
  const got = await t.page.evaluate(() => /** @type {any} */ (window).biolab.screen.runner.got.dissolve);
  check('what was thrown out is missing from the solution', got < 1, `kept ${got}`);
  await t.ctx.close();
}

/* ------------------------------------------------------------------ swirling during a titration */
{
  const t = await open('acid-base-titration');
  const page = t.page;
  await page.evaluate(async () => {
    const r = /** @type {any} */ (window).biolab.screen.runner;
    r.scene.timeScale = 6;
    while (r.step.action.type !== 'titrate') await r.autoStep();
    r.scene.timeScale = 1;
  });
  await page.waitForSelector('.titrate');
  const T = () => page.evaluate(() => {
    const s = /** @type {any} */ (window).biolab.screen.runner.session;
    const r = /** @type {any} */ (window).biolab.screen.runner;
    return { v: s.v, vm: s.vm, veq: s.veq, unmixed: s.unmixed, state: s.state, score: r.score, need: !!document.querySelector('#tr-swirl.need'), same: JSON.stringify(s.look(s.vm).color) === JSON.stringify(s.look(s.v).color) };
  });
  const holdBtn = async (text, fn) => {
    const b = await page.locator('.titrate button', { hasText: text }).first().boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.waitForFunction(fn, null, { polling: 20, timeout: 30000 });
    await page.mouse.up();
  };
  await holdBtn('Hold: fast', () => /** @type {any} */ (window).biolab.screen.runner.session.v >= 8);
  let s = await T();
  check('titrant run in without swirling is not mixed through the flask', s.unmixed && s.vm < s.v * 0.3 && s.need, `delivered ${s.v.toFixed(1)} mL, mixed ${s.vm.toFixed(1)} mL`);
  await page.keyboard.press('s');
  s = await T();
  check('the S key swirls the flask and mixes it', !s.unmixed && s.vm === s.v && !s.need);
  // carry on past the endpoint without swirling: the flask goes on showing the colour from before
  await page.waitForTimeout(3400);
  await holdBtn('Hold: fast', () => { const x = /** @type {any} */ (window).biolab.screen.runner.session; return x.v >= x.veq + 1; });
  s = await T();
  check('past the endpoint an unswirled flask still shows the old colour', s.unmixed && s.vm < s.veq && !s.same, `delivered ${s.v.toFixed(1)} mL of ${s.veq.toFixed(1)}, mixed ${s.vm.toFixed(1)} mL`);
  await t.shot('desktop-unswirled');
  await page.locator('.titrate button', { hasText: 'Record endpoint' }).click();
  const said = await t.toast();
  s = await T();
  check('recording an endpoint in an unmixed flask is refused, and the flask is swirled instead', /Swirl before you decide/.test(said) && s.state === 'running' && !s.unmixed && s.score === 100, said.slice(0, 60));
  await page.locator('.titrate button', { hasText: 'Record endpoint' }).click();
  s = await T();
  check('once mixed, the overshoot is there to see and is judged', s.state === 'overshot', s.state);
  // a click on the flask swirls too
  await page.locator('.titrate button', { hasText: 'Refill and repeat' }).click();
  await holdBtn('Hold: slow', () => /** @type {any} */ (window).biolab.screen.runner.session.v >= 1);
  const before = await T();
  await page.evaluate(() => { const r = /** @type {any} */ (window).biolab.screen.runner; r.perform({ type: 'tap', item: r.session.a.flask }); });
  s = await T();
  check('a click on the flask swirls it', before.unmixed && !s.unmixed);
  check('swirling: no console errors', t.errors.length === 0, t.errors.join(' | ').slice(0, 300));
  await t.ctx.close();
}

/* ------------------------------------------------------------------ what was measured carries through */
const finishOff = async (t) => {
  await t.page.evaluate(() => /** @type {any} */ (window).biolab.screen.runner.autoplay(10));
  await t.page.waitForSelector('.sheet.results', { timeout: 120000 });
  return t.page.evaluate(() => {
    const r = /** @type {any} */ (window).biolab.screen.runner;
    const d = {};
    for (const x of r.data) d[x.label] = x.value;
    return { d, got: r.got, values: r.values, outcomes: r.outcomes, report: /** @type {HTMLElement | null} */ (document.querySelector('.outcome'))?.innerText || '', braces: document.body.innerText.includes('{{') };
  });
};
{
  // a pipette left a little above its mark carries more acid, so the endpoint really comes later
  const t = await open('acid-base-titration');
  await t.until('meniscus');
  await t.page.evaluate(() => skill().auto());
  await t.until('meniscus');
  await t.hold('draw up', () => skill().h > 3);
  await t.hold('let out', () => skill().h < 1.6);
  const h = (await t.S()).h;
  await t.tap('on the mark');
  await t.settle(2);
  const s = await t.S();
  check('a pipette left above the mark is accepted with a warning', s.tech[1] === 'ok' && h > 0.6 && h <= 1.8, `h = ${h.toFixed(2)} mm`);
  const r = await finishOff(t);
  const o = r.outcomes[0];
  const part = o && o.parts.find((p) => /pipette/.test(p.label));
  check('the endpoint moves with the volume that was really pipetted', !!o && o.yours > o.ref && !!part && Math.abs(part.d - o.ref * 0.0008 * h) < 0.006, o ? `titre ${o.yours} mL against ${o.ref} mL, pipette +${part ? part.d.toFixed(3) : '?'} mL` : 'no outcome');
  check('the results say what the technique did to the titre', /too large/.test(r.report) && /pipette/.test(r.report));
  check('titration: no console errors', t.errors.length === 0, t.errors.join(' | ').slice(0, 300));
  await t.shot('desktop-outcome-titration');
  await t.ctx.close();
}
{
  // the balance shows the mass that was really weighed, and everything after it follows
  const t = await open('standard-solution');
  await t.until('weigh');
  await t.hold('tip the spatula', () => skill().m > skill().target * 0.88);
  await t.tap('Record this mass');
  await t.settle(1);
  const solid = await t.page.evaluate(() => /** @type {any} */ (window).biolab.screen.runner.got.solid);
  check('weighing a little short is accepted and remembered', solid > 2.2 && solid < 2.6, `${solid} g`);
  // topping up to the mark by hand: one drop too many
  const found = await t.until('meniscus');
  check('making up to the mark is done by hand, and cannot be undone', found && !(await t.S()).lower);
  await t.hold('pour in', () => skill().h > -3);
  for (let i = 0; i < 60 && (await t.S()).h < 0.8; i++) await t.tap('one drop');
  const at = await t.S();
  const h = at.h;
  await t.tap('on the mark');
  await t.settle(at.index + 1);
  const r = await finishOff(t);
  const full = r.d['Mass of bottle + Na2CO3'];
  check('the balance reading follows the mass weighed', Math.abs(full - (12.782 + solid)) < 0.0006, `${full} g for ${solid} g of solid`);
  const conc = (full - 12.826) / 106 / 0.25;
  check('the concentration is worked out from the student\'s own mass', Math.abs(r.d['Concentration of Na2CO3'] - conc) < 0.00006, `${r.d['Concentration of Na2CO3']} mol/dm3`);
  const o = r.outcomes[0];
  check('past the mark: the flask really holds a weaker solution than its label', h > 0.6 && !!o && o.ref < o.yours && /above the mark/.test(r.report), `h = ${h.toFixed(2)} mm, ${o ? o.yours.toFixed(5) + ' against ' + o.ref.toFixed(5) : ''}`);
  check('no unfilled {{values}} on the page', !r.braces);
  check('standard solution: no console errors', t.errors.length === 0, t.errors.join(' | ').slice(0, 300));
  await t.shot('desktop-outcome-standard');
  await t.ctx.close();
}
for (const phone of [false, true]) {
  // calorimetry: alkali splashed out of the cup never reacts, so the temperature rise is smaller
  const tag = phone ? 'phone' : 'desktop';
  const t = await open('enthalpy-of-neutralisation', { phone });
  await t.until('transfer');
  await t.tilt(1, () => skill().slips > 0);
  const at = await t.S();
  await t.tilt(0.6, () => !skill() || skill().p >= 1);
  await t.settle(at.index + 1);
  const r = await finishOff(t);
  const o = r.outcomes[0];
  check(`${tag}: a splashed pour gives a lower highest temperature`, r.got.mix < 1 && r.d['Maximum temperature'] < 27.9, `mix ${r.got.mix}, highest ${r.d['Maximum temperature']} °C`);
  check(`${tag}: the enthalpy comes out too small, and the results say why`, !!o && Math.abs(o.yours) < 56 && /too small/.test(r.report) && /splashed/.test(r.report), o ? `${o.yours.toFixed(1)} kJ/mol` : '');
  check(`${tag}: no unfilled {{values}} on the page`, !r.braces);
  check(`${tag}: calorimetry: no console errors`, t.errors.length === 0, t.errors.join(' | ').slice(0, 300));
  await t.shot(`${tag}-outcome-neutralisation`);
  await t.ctx.close();
}

await browser.close();
server.close();
console.log(failed ? `\n${failed} check(s) failed` : '\nAll hands-on checks passed');
process.exit(failed ? 1 : 0);
