// Plays every experiment from start to finish in a headless browser, the way a perfect student would,
// and fails if a step cannot be completed, the score drops, or the page logs an error.
// Usage: node scripts/playthrough.mjs [id ...] [--shots] [--speed 8] [--jobs 4]
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return dflt;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const shots = args.includes('--shots') && args.splice(args.indexOf('--shots'), 1).length > 0;
const speed = Number(opt('speed', 8));
const jobs = Number(opt('jobs', 4));
const only = args;

process.env.PORT = '0';
const { server, ready } = await import('./serve.mjs');
const port = await ready;
const base = `http://localhost:${port}`;
// BIOLAB_LANG=zh opens the pages in Chinese
const LQ = process.env.BIOLAB_LANG ? `?lang=${process.env.BIOLAB_LANG}` : '';
const browser = await chromium.launch();

async function newPage() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(String(e.stack || e)));
  page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && page.errors.push(m.text()));
  return page;
}

const first = await newPage();
await first.goto(`${base}/${LQ}#home`);
await first.waitForFunction(() => /** @type {any} */ (window).biolab, null, { timeout: 20000 });
let ids = await first.evaluate(() => /** @type {any} */ (window).biolab.experiments.map((e) => e.id));
const loadErrors = first.errors.slice();
await first.close();
if (only.length) ids = ids.filter((id) => only.includes(id));
if (shots) await mkdir(resolve('shots/play'), { recursive: true });

const results = [];
const queue = ids.slice();

async function worker() {
  const page = await newPage();
  while (queue.length) {
    const id = queue.shift();
    page.errors.length = 0;
    const t0 = Date.now();
    let res;
    try {
      await page.goto(`${base}/${LQ}#home`);
      await page.goto(`${base}/${LQ}#${id}`);
      await page.reload();
      await page.waitForFunction((id) => /** @type {any} */ (window).biolab?.screen?.runner?.exp?.id === id, id, { timeout: 20000 });
      res = await page.evaluate(async ({ speed, shots }) => {
        const lab = /** @type {any} */ (window).biolab.screen;
        document.querySelector('.overlay')?.setAttribute('hidden', '');
        const r = lab.runner;
        const out = { ok: true, error: '', score: 0, steps: r.exp.steps.length, at: 0 };
        try {
          await Promise.race([
            r.autoplay(speed),
            new Promise((_, rej) => setTimeout(() => rej(new Error('timed out')), 150000)),
          ]);
        } catch (e) {
          out.ok = false;
          out.error = String(e.message || e);
        }
        out.score = r.score;
        out.at = r.index;
        if (out.ok && !r.done) { out.ok = false; out.error = 'did not finish'; }
        return out;
      }, { speed, shots });
      if (shots) {
        await page.waitForTimeout(400);
        await page.locator('canvas.bench').screenshot({ path: resolve(`shots/play/${id}.png`) });
      }
    } catch (e) {
      res = { ok: false, error: String(e.message || e), score: 0, steps: 0, at: 0 };
    }
    const errs = [...new Set(page.errors)];
    const bad = !res.ok || errs.length > 0 || res.score !== 100;
    results.push({ id, ...res, errs, bad, ms: Date.now() - t0 });
    console.log(`${bad ? 'FAIL' : 'ok  '} ${id.padEnd(40)} ${String(res.steps).padStart(2)} steps  score ${String(res.score).padStart(3)}  ${((Date.now() - t0) / 1000).toFixed(1)} s${res.ok ? '' : `  -> ${res.error} (at step ${res.at + 1})`}${res.ok && res.score !== 100 ? '  -> a perfect run should score 100' : ''}`);
    for (const e of errs.slice(0, 5)) console.log(`       console: ${e.split('\n').slice(0, 3).join(' | ')}`);
  }
  await page.close();
}

await Promise.all(Array.from({ length: Math.min(jobs, ids.length) }, worker));
await browser.close();
server.close();
const failed = results.filter((r) => r.bad);
for (const e of loadErrors) console.log(`load error: ${e}`);
console.log(`\n${results.length} experiments played, ${failed.length} failed${loadErrors.length ? `, ${loadErrors.length} load errors` : ''}`);
process.exit(failed.length || loadErrors.length ? 1 : 0);
