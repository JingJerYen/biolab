// Checks that every chemical equation written in the experiments is balanced, for atoms and for charge.
// Equations are found in `equations` lists and in `formula` snippets (backticks) that contain an arrow.
//   node scripts/balance.mjs [id-or-path-fragment ...] [--all]     (--all also lists the ones that pass)
import { readdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dir = fileURLToPath(new URL('../experiments/', import.meta.url));
const args = process.argv.slice(2);
const showAll = args.includes('--all');
const only = args.filter((a) => !a.startsWith('--'));

const ELEMENTS = new Set(('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U').split(' '));
const SUBS = '₀₁₂₃₄₅₆₇₈₉';
const SUPS = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁺': '+', '⁻': '-' };

/** Bring typographic variants back to the ASCII syntax. */
function normalise(s) {
  let out = s.replace(/→|⟶/g, '->').replace(/⇌|⇄/g, '<=>').replace(/−|–/g, '-').replace(/·|•/g, '.');
  out = out.replace(/[₀-₉]/g, (c) => String(SUBS.indexOf(c)));
  out = out.replace(/[⁰¹²³⁴-⁹⁺⁻]+/g, (run) => '^' + [...run].map((c) => SUPS[c]).join(''));
  return out;
}

class Skip extends Error {}

/** Parse one species: returns { atoms: Map, charge }. Throws Skip when it is not a plain formula. */
function species(src) {
  let s = src.trim();
  // state symbols and qualifiers
  s = s.replace(/\((aq|s|l|g|conc|dil|alc|ppt|ethanol|org)\)/g, '');
  // charge, before or after the state symbol
  let charge = 0;
  const cm = s.match(/\^(\d*)([+-])/);
  if (cm) {
    charge = (cm[1] ? Number(cm[1]) : 1) * (cm[2] === '+' ? 1 : -1);
    s = s.replace(cm[0], '');
  }
  s = s.trim();
  if (s === 'e') return { atoms: new Map(), charge };
  if (/\^/.test(s)) throw new Skip(`unexpected ^ in "${src}"`);
  // bonds drawn inside condensed organic formulae
  s = s.replace(/[-=≡]/g, '');
  if (!s || /\s/.test(s)) throw new Skip(`not a formula: "${src}"`);
  let i = 0;
  const num = () => {
    const m = s.slice(i).match(/^\d+/);
    if (!m) return 1;
    i += m[0].length;
    return Number(m[0]);
  };
  const group = (close) => {
    const atoms = new Map();
    const add = (el, n) => atoms.set(el, (atoms.get(el) || 0) + n);
    while (i < s.length) {
      const ch = s[i];
      if (ch === '(' || ch === '[') {
        i++;
        const inner = group(ch === '(' ? ')' : ']');
        const n = num();
        for (const [el, k] of inner) add(el, k * n);
      } else if (ch === ')' || ch === ']') {
        if (ch !== close) throw new Skip(`bracket mismatch in "${src}"`);
        i++;
        return atoms;
      } else if (ch === '.') {
        // water of crystallisation: CuSO4.5H2O
        i++;
        const n = num();
        const inner = group(close);
        for (const [el, k] of inner) add(el, k * n);
        return atoms;
      } else if (/[A-Z]/.test(ch)) {
        let el = ch;
        if (i + 1 < s.length && /[a-z]/.test(s[i + 1]) && ELEMENTS.has(ch + s[i + 1])) el = ch + s[i + 1];
        if (!ELEMENTS.has(el)) throw new Skip(`unknown element "${el}" in "${src}"`);
        i += el.length;
        add(el, num());
      } else throw new Skip(`cannot read "${src}"`);
    }
    if (close) throw new Skip(`unclosed bracket in "${src}"`);
    return atoms;
  };
  return { atoms: group(''), charge };
}

function side(src) {
  const total = new Map();
  let charge = 0;
  for (const raw of src.split(/\s\+\s/)) {
    const t = raw.trim();
    if (!t) throw new Skip('empty term');
    const m = t.match(/^(\d+\/\d+|\d+(?:\.\d+)?)\s*(?=[A-Za-z([])/);
    let coef = 1;
    let body = t;
    if (m) {
      coef = m[1].includes('/') ? Number(m[1].split('/')[0]) / Number(m[1].split('/')[1]) : Number(m[1]);
      body = t.slice(m[0].length);
    }
    const sp = species(body);
    for (const [el, n] of sp.atoms) total.set(el, (total.get(el) || 0) + n * coef);
    charge += sp.charge * coef;
  }
  return { total, charge };
}

/** @returns {{ok: boolean, why?: string} | null} null when the text is not a checkable equation */
function checkEquation(text) {
  const eq = normalise(text);
  const parts = eq.split(/\s*(?:<=>|->)\s*/);
  if (parts.length !== 2) return null;
  let L;
  let R;
  try {
    L = side(parts[0]);
    R = side(parts[1]);
  } catch (err) {
    if (err instanceof Skip) return null;
    throw err;
  }
  const diffs = [];
  for (const el of new Set([...L.total.keys(), ...R.total.keys()])) {
    const a = L.total.get(el) || 0;
    const b = R.total.get(el) || 0;
    if (Math.abs(a - b) > 1e-9) diffs.push(`${el}: ${+a.toFixed(3)} vs ${+b.toFixed(3)}`);
  }
  if (Math.abs(L.charge - R.charge) > 1e-9) diffs.push(`charge: ${L.charge} vs ${R.charge}`);
  return diffs.length ? { ok: false, why: diffs.join(', ') } : { ok: true };
}

/** Every equation-like string in an experiment, with where it was found. */
function collect(exp) {
  const found = [];
  const seen = new Set();
  const push = (text, where) => {
    const key = text.trim();
    if (!/->|<=>|→|⇌/.test(key) || seen.has(key)) return;
    seen.add(key);
    found.push({ text: key, where });
  };
  const walk = (v, where) => {
    if (typeof v === 'string') {
      if (/(^|\.)equations\[/.test(where)) push(v, where);
      for (const m of v.matchAll(/`([^`]+)`/g)) push(m[1], where);
    } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${where}[${i}]`));
    else if (v && typeof v === 'object') {
      // In a multiple-choice question only the right answer has to be balanced: the others are distractors.
      if (v.type === 'choose' && Array.isArray(v.options) && typeof v.answer === 'number') {
        for (const [k, x] of Object.entries(v)) {
          if (k === 'options') walk(v.options[v.answer], `${where}.options[${v.answer}]`);
          else walk(x, `${where}.${k}`);
        }
        return;
      }
      for (const [k, x] of Object.entries(v)) walk(x, where ? `${where}.${k}` : k);
    }
  };
  walk(exp, '');
  return found;
}

let bad = 0;
let good = 0;
let skipped = 0;
const skips = [];
for (const level of ['hs', 'adv', 'uni']) {
  let names = [];
  try {
    names = (await readdir(dir + level)).filter((f) => f.endsWith('.js')).sort();
  } catch { /* level folder may not exist */ }
  for (const name of names) {
    const rel = `${level}/${name}`;
    if (only.length && !only.some((o) => rel.includes(o))) continue;
    const exp = (await import(pathToFileURL(dir + rel).href)).default;
    const lines = [];
    for (const { text, where } of collect(exp)) {
      const res = checkEquation(text);
      if (!res) {
        skipped++;
        skips.push(`${rel}: ${text}`);
      } else if (res.ok) {
        good++;
        if (showAll) lines.push(`  ok     ${text}`);
      } else {
        bad++;
        lines.push(`  ERROR  ${text}\n         ${res.why}   (${where})`);
      }
    }
    if (lines.length) console.log(`\n${rel}\n${lines.join('\n')}`);
  }
}
if (showAll && skips.length) console.log(`\nNot checked (word equations, schemes, partial formulae):\n  ${skips.join('\n  ')}`);
console.log(`\n${good} equations balanced, ${bad} unbalanced, ${skipped} not checkable`);
process.exit(bad ? 1 : 0);
