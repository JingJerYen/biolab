// Screenshot helper: node scripts/shot.mjs <experiment-id|home> [step] [--play n] [--bench | --micro] [--out file.png] [--w 1440] [--h 900] [--intro] [--dark]
// --play n performs the next n steps (animated) after fast-forwarding; --bench captures only the bench canvas, --micro only the particle view.
// Opens the app headlessly, jumps to the given step (0-based) and saves a PNG.
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = require('/opt/node22/lib/node_modules/playwright'));
}

const args = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return dflt;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const has = (name) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return false;
  args.splice(i, 1);
  return true;
};
const out = flag('out', null);
const w = Number(flag('w', 1440));
const h = Number(flag('h', 900));
const play = Number(flag('play', 0));
const intro = has('intro');
const benchOnly = has('bench');
const microOnly = has('micro');
const dark = has('dark');
const [id = 'home', stepArg = '0'] = args;
const step = Number(stepArg);

process.env.PORT = '0';
const { server, ready } = await import('./serve.mjs');
const port = await ready;
const base = `http://localhost:${port}`;
// BIOLAB_LANG=zh opens the pages in Chinese
const LQ = process.env.BIOLAB_LANG ? `?lang=${process.env.BIOLAB_LANG}` : '';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1, colorScheme: dark ? 'dark' : 'light' });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.stack || e)));
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && errors.push(m.text()));
await page.goto(`${base}/${LQ}#${id}`);
await page.waitForFunction(() => /** @type {any} */ (window).biolab, null, { timeout: 15000 });
if (id !== 'home') {
  await page.evaluate(async ({ step, intro, play }) => {
    const lab = /** @type {any} */ (window).biolab.screen;
    if (!intro) document.querySelector('.overlay')?.setAttribute('hidden', '');
    if (step > 0) {
      lab.runner.fastForward(step);
      lab.runner.begin();
    }
    for (let i = 0; i < play; i++) {
      lab.scene.timeScale = 4;
      await lab.runner.autoStep();
      lab.scene.timeScale = 1;
    }
  }, { step, intro, play });
}
await page.waitForTimeout(900);
const file = resolve(out || `shots/${id}-${step}.png`);
await mkdir(dirname(file), { recursive: true });
if (microOnly && id !== 'home') await page.locator('section.micro').screenshot({ path: file });
else if (benchOnly && id !== 'home') await page.locator('canvas.bench').screenshot({ path: file });
else await page.screenshot({ path: file });
console.log(file);
if (errors.length) console.log('ERRORS:\n' + errors.join('\n'));
await browser.close();
server.close();
