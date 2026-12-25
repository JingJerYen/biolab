// Translation check: every piece of prose in every experiment must have a Chinese version, and the two
// languages must have the same shape. Run with `npm run i18n` or `node scripts/i18n.mjs [id ...]`.
//
// The language is fixed when src/lang.js is first imported, so this script runs itself twice
// (BIOLAB_LANG=en and BIOLAB_LANG=zh), each run printing a flat dump, and compares the two.
import { spawnSync } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { COLOR, SKIP_KEYS } from './i18n-keys.mjs';

const self = fileURLToPath(import.meta.url);
const dir = fileURLToPath(new URL('../experiments/', import.meta.url));
const args = process.argv.slice(2);

const CJK = /[\u3400-\u9fff]/;
// Characters that exist only in Simplified Chinese: a Traditional translation should have none.
const SIMPLIFIED = /[们这为时说过还进与发动应现实验关开对从热观测记录读数变红蓝黄绿气体产质烧锥试剂盐钠钾钙铜铁锌银铅镁铝氢离电极阳阴标计结论础类级题选项确认错误两个么样种没会请让将给称烟雾净显态压温积浓缓冲续继终点击设备护镜带断]/;

async function dump() {
  const { keptTexts } = await import('../src/lang.js');
  const out = {};
  for (const level of ['hs', 'adv', 'uni']) {
    // a level with no experiments yet has no folder in a fresh checkout
    for (const f of (await readdir(dir + level).catch(() => [])).filter((n) => n.endsWith('.js')).sort()) {
      const id = f.replace(/\.js$/, '');
      if (args.length > 1 && !args.slice(1).some((a) => id.includes(a))) continue;
      const exp = (await import(pathToFileURL(`${dir}${level}/${f}`).href)).default;
      /** @type {[string, string, any][]} */
      const rows = [];
      const walk = (v, path, key) => {
        if (v == null) return;
        if (typeof v === 'function') {
          // text built from recorded data: call it with stand-in numbers to see the wording
          if (['solution', 'prompt', 'detail', 'observe', 'explain', 'say', 'title', 'label', 'caption'].includes(key)) {
            try {
              const r = v(new Proxy({}, { get: () => 1.234 }));
              if (typeof r === 'string') rows.push([path + '()', 'text', r.replace(/[\d.]+/g, '#')]);
            } catch {
              /* needs real data */
            }
          }
          rows.push([path, 'fn', null]);
        } else if (Array.isArray(v)) {
          rows.push([path, 'len', v.length]);
          v.forEach((x, i) => walk(x, `${path}[${i}]`, key));
        } else if (typeof v === 'object') {
          for (const k of Object.keys(v)) walk(v[k], path ? `${path}.${k}` : k, k);
        } else if (typeof v === 'string') {
          rows.push([path, SKIP_KEYS.has(key) || COLOR.test(v) || /\.indicator\.name$/.test(path) || /\.opts\./.test(path) ? 'id' : 'text', v]);
        } else rows.push([path, 'val', v]);
      };
      walk(exp, '', '');
      out[`${level}/${id}`] = rows;
    }
  }
  process.stdout.write(JSON.stringify({ exps: out, kept: keptTexts() }));
}

const NUMERALS = ['零', '一', '二兩', '三', '四', '五', '六', '七', '八', '九', '十'];

/**
 * A translation must carry the same formulae (the `...` spans) and the same numbers as the English. A
 * small whole number may be written as a Chinese numeral ("Group 1" as 第一族).
 */
function lostInTranslation(en, zh) {
  const spans = (s) => new Set(s.match(/`[^`]*`/g) || []);
  const a = spans(en);
  const b = spans(zh);
  const formula = [...a].find((x) => !b.has(x)) || [...b].find((x) => !a.has(x));
  if (formula) return `formula ${formula} is not in both languages`;
  const plain = (s) => s.replace(/`[^`]*`/g, '');
  const text = plain(zh);
  for (const n of plain(en).match(/\d+(?:\.\d+)?/g) || []) {
    if (text.includes(n)) continue;
    const words = NUMERALS[Number(n)];
    if (words && [...words].some((w) => text.includes(w))) continue;
    return `number ${n} is missing from the Chinese`;
  }
  return '';
}

function run(lang) {
  const r = spawnSync(process.execPath, [self, '--dump', ...args], { env: { ...process.env, BIOLAB_LANG: lang }, maxBuffer: 1 << 28, encoding: 'utf8' });
  if (r.status !== 0) {
    console.error(r.stderr);
    process.exit(1);
  }
  return JSON.parse(r.stdout);
}

if (args[0] === '--dump') await dump();
else {
  const en = run('en');
  const zh = run('zh');
  const kept = new Set(zh.kept);
  let bad = 0;
  let total = 0;
  let done = 0;
  for (const name of Object.keys(en.exps)) {
    const A = en.exps[name];
    const B = new Map(zh.exps[name].map((r) => [r[0], r]));
    const errs = [];
    if (A.length !== zh.exps[name].length) errs.push(`the two languages have different shapes (${A.length} and ${zh.exps[name].length} values)`);
    const labels = { en: new Set(), zh: new Set() };
    for (const [path, type, value] of A) {
      const b = B.get(path);
      if (!b) {
        errs.push(`${path}: missing in Chinese`);
        continue;
      }
      if (type !== 'text') {
        if (type !== b[1] || value !== b[2]) errs.push(`${path}: differs between languages (${JSON.stringify(value)} and ${JSON.stringify(b[2])})`);
        continue;
      }
      if (/(^|\.)(record\[\d+\]\.label|recordAs)$/.test(path)) {
        labels.en.add(value);
        labels.zh.add(b[2]);
      }
      // prose is anything with a real word in it: 'NaOH', '0.100 M', 'mL' and 'pH' are not
      // units ('mol dm^-3', 'kJ mol^-1') stay as they are unless they are a word such as 'drops'
      const prose = (/\.unit$/.test(path) ? /[a-z]{5,}/ : /[a-z]{3,}/).test(value.replace(/\((aq|s|l|g|ads)\)/g, ''));
      if (!prose) continue;
      total++;
      if (CJK.test(b[2])) {
        done++;
        const m = SIMPLIFIED.exec(b[2]);
        if (m) errs.push(`${path}: Simplified character “${m[0]}” in ${JSON.stringify(b[2].slice(0, 60))}`);
        const lost = lostInTranslation(value, b[2]);
        if (lost) errs.push(`${path}: ${lost}: ${JSON.stringify(value.slice(0, 60))} / ${JSON.stringify(b[2].slice(0, 40))}`);
      } else if (kept.has(value)) done++;
      else errs.push(`${path}: not translated: ${JSON.stringify(value.slice(0, 70))}`);
    }
    if (labels.en.size !== labels.zh.size) errs.push(`data labels collide in Chinese: ${labels.en.size} distinct labels in English, ${labels.zh.size} in Chinese`);
    if (errs.length) {
      bad++;
      console.log(`\n${name}.js  (${errs.length})`);
      for (const e of errs.slice(0, 400)) console.log(`  ${e}`);
    }
  }
  console.log(`\n${Object.keys(en.exps).length} experiments checked: ${done} of ${total} texts translated, ${bad} files with problems`);
  process.exit(bad ? 1 : 0);
}
