// Static checks on every experiment file: references, colours, answers. Run with `npm run validate`.
// Usage: node scripts/validate.mjs [id-or-path-fragment ...]
import { readdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { phCurve, INDICATORS } from '../src/engine/chem.js';
import { COLOR_KEYS, STATE0 } from '../src/engine/vessels.js';
import { KINDS } from '../src/engine/kinds.js';
import { TOOL_NAMES } from '../src/engine/runner.js';
import { sourcesOf } from '../src/lang.js';
import { valuesOf } from '../src/engine/live.js';
import { SLIDES } from '../src/slides/index.js';
import { Scope } from '../src/scope/optics.js';
import { autoView, inFrame, viewChecks } from '../src/scope/tasks.js';

const dir = fileURLToPath(new URL('../experiments/', import.meta.url));
const only = process.argv.slice(2);
const LEVELS = ['hs', 'adv', 'uni'];
const FIELDS = ['cell', 'biochem', 'physiology', 'microbiology', 'molecular'];
const TOPICS = ['microscopy', 'cell-structure', 'cell-division', 'osmosis', 'enzymes', 'food-tests', 'photosynthesis', 'respiration', 'staining', 'counting', 'measurement', 'chromatography', 'dna', 'microbes', 'plants', 'animals', 'blood', 'transport', 'spectroscopy', 'kinetics', 'separation', 'demonstration'];
const HAZARDS = ['corrosive', 'flammable', 'toxic', 'oxidizer', 'irritant', 'harmful', 'environment', 'health', 'explosive', 'gas'];
const PPE = ['goggles', 'coat', 'gloves', 'fume-hood', 'tie-hair', 'face-shield'];
const FORMS = ['solution', 'liquid', 'drops', 'powder', 'solid', 'gas'];
const SFX = ['pour', 'drop', 'fizz', 'pop', 'ignite', 'sizzle', 'ding', 'click', 'bubble', 'whoosh', 'beep', 'bang', 'crackle', 'splash', 'glug', 'plop', 'clink', 'hiss'];
const SOLIDS = ['chunks', 'granules', 'powder', 'strip', 'ribbon', 'coil', 'crystals', 'ice'];
const RESERVED = /^(home|catalog|settings|sidebar|customize|upgrade|downloads|comment-.*)$/;
const STATE_KEYS = new Set(Object.keys(STATE0));
const COLOR = /^(#[0-9a-f]{3,4}|#[0-9a-f]{6}|#[0-9a-f]{8}|rgba?\(\s*\d+(\.\d+)?\s*,\s*\d+(\.\d+)?\s*,\s*\d+(\.\d+)?\s*(,\s*(0|1|0?\.\d+)\s*)?\))$/i;
const ACTIONS = ['add', 'use', 'tap', 'measure', 'pour', 'place', 'wait', 'choose', 'input', 'set', 'titrate', 'timing', 'scope'];

/**
 * File a recorded value the way the runner does: under its label, and under the English label it was
 * translated from, which is the one answer functions look up.
 */
function put(data, label, value) {
  data[label] = value;
  for (const en of sourcesOf(label)) data[en] = value;
}

let failures = 0;
let warnings = 0;
const seen = new Map();

function check(exp, file) {
  const errs = [];
  const warns = [];
  const err = (m) => errs.push(m);
  const warn = (m) => warns.push(m);
  const str = (v) => typeof v === 'string' && v.trim().length > 0;
  const color = (c, where) => { if (!str(c) || !COLOR.test(c.trim())) err(`${where}: "${c}" is not a valid colour`); };

  if (!exp || typeof exp !== 'object') return { errs: ['no default export'], warns };
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(exp.id || '')) err(`id "${exp.id}" must be kebab-case`);
  if (RESERVED.test(exp.id || '')) err(`id "${exp.id}" is reserved`);
  if (seen.has(exp.id)) err(`id "${exp.id}" is also used by ${seen.get(exp.id)}`);
  seen.set(exp.id, file);
  if (!file.endsWith(`/${exp.id}.js`)) err(`file name should be ${exp.id}.js`);
  if (!LEVELS.includes(exp.level)) err(`level "${exp.level}"`);
  else if (!file.startsWith(`${exp.level}/`)) err(`level "${exp.level}" but the file is in ${file.split('/')[0]}/`);
  if (!FIELDS.includes(exp.field)) err(`field "${exp.field}"`);
  for (const k of ['title', 'subtitle', 'symbol', 'objective']) if (!str(exp[k])) err(`${k} is missing`);
  if (str(exp.symbol) && exp.symbol.length > 3) err(`symbol "${exp.symbol}" is longer than 3 characters`);
  if (![1, 2, 3].includes(exp.difficulty)) err('difficulty must be 1, 2 or 3');
  if (!(exp.minutes > 0)) err('minutes is missing');
  for (const t of exp.topics || []) if (!TOPICS.includes(t)) err(`unknown topic "${t}"`);
  if (!(exp.topics || []).length) err('topics is empty');
  if (!(exp.theory || []).length) err('theory is empty');
  if (!(exp.safety || []).length) err('safety is empty');
  if ((exp.summary || []).length < 2) err('summary needs at least two takeaways');
  for (const p of exp.ppe || []) if (!PPE.includes(p)) err(`unknown ppe "${p}"`);
  // a chemical equation needs an arrow; a physical law (p1V1 = p2V2) is written with an equals sign
  for (const q of exp.equations || []) if (!/->|<=>|\s=\s/.test(q)) warn(`equation without an arrow: ${q}`);

  const reagents = new Map();
  for (const r of exp.reagents || []) {
    if (reagents.has(r.id)) err(`duplicate reagent "${r.id}"`);
    reagents.set(r.id, r);
    if (!str(r.name)) err(`reagent ${r.id}: name is missing`);
    if (!FORMS.includes(r.form)) err(`reagent ${r.id}: form "${r.form}"`);
    color(r.color, `reagent ${r.id}`);
    for (const z of r.hazards || []) if (!HAZARDS.includes(z)) err(`reagent ${r.id}: unknown hazard "${z}"`);
  }
  const tools = new Set();
  for (const t of exp.tools || []) {
    if (typeof t === 'string') {
      if (!TOOL_NAMES[t]) err(`unknown tool "${t}"`);
      tools.add(t);
    } else {
      if (!str(t.id) || !str(t.name)) err('custom tool needs id and name');
      if (t.icon && !TOOL_NAMES[t.icon]) err(`tool ${t.id}: unknown icon "${t.icon}"`);
      tools.add(t.id);
    }
  }
  const items = new Map();
  for (const d of exp.scene || []) {
    if (items.has(d.id)) err(`duplicate scene item "${d.id}"`);
    if (reagents.has(d.id)) warn(`"${d.id}" is both a reagent and a scene item`);
    items.set(d.id, d);
    if (!KINDS[d.kind]) err(`item ${d.id}: unknown kind "${d.kind}"`);
  }
  let live = {};
  try {
    live = valuesOf(exp);
  } catch (e) {
    err(`model() threw ${e.message}`);
  }
  for (const [k, x] of Object.entries(live)) if (typeof x === 'number' && !Number.isFinite(x)) err(`model(): ${k} is not a number at the nominal amounts`);
  // every {{name}} in a text must be a value the model gives
  JSON.stringify(exp, (key, x) => {
    if (typeof x === 'string') for (const m of x.matchAll(/\{\{(\w+)(?::\d)?\}\}/g)) if (!(m[1] in live)) err(`text uses {{${m[1]}}}, which model() does not give`);
    return x;
  });
  const stateOk = (st, where) => {
    for (const [k, v] of Object.entries(st || {})) {
      if (!STATE_KEYS.has(k)) err(`${where}: unknown state key "${k}"`);
      else if (COLOR_KEYS.has(k)) color(v, `${where}.${k}`);
      else if (k === 'solidKind') { if (!SOLIDS.includes(v)) err(`${where}: solidKind "${v}"`); }
      else if (k === 'reading' || k === 'unit' || k === 'label') { /* text */ }
      else if (typeof v !== 'number' || !Number.isFinite(v)) err(`${where}.${k} must be a number`);
    }
  };
  const has = (id, where) => { if (!items.has(id)) err(`${where}: no scene item "${id}"`); };
  for (const d of items.values()) {
    stateOk(d.state, `item ${d.id}`);
    if (d.in) has(d.in, `item ${d.id}.in`);
    if (d.on) has(d.on, `item ${d.id}.on`);
    if (d.in && d.on) err(`item ${d.id}: use either in or on`);
    const p = d.props || {};
    for (const k of ['from', 'to', 'probe', 'of']) if (typeof p[k] === 'string' && (d.kind === 'wire' || d.kind === 'tube' || d.kind === 'saltBridge' || k === 'probe' || (k === 'of' && d.kind === 'topView'))) has(p[k], `item ${d.id}.props.${k}`);
    if ((d.kind === 'wire' || d.kind === 'tube' || d.kind === 'saltBridge') && (!p.from || !p.to)) err(`item ${d.id}: ${d.kind} needs props.from and props.to`);
    if (d.kind === 'paper') for (const sp of p.spots || []) {
      if (!(sp.x >= -1 && sp.x <= 1)) err(`item ${d.id}: spot x must be between -1 and 1`);
      for (const part of sp.parts || [sp]) color(part.color, `item ${d.id} spot`);
    }
    if (d.kind === 'column') for (const b of p.bands || []) color(b.color, `item ${d.id} band`);
    if (d.kind === 'electrode' && p.metal && !/^[a-z]+$/.test(p.metal)) color(p.metal, `item ${d.id}.props.metal`);
  }
  const controls = new Map((exp.controls || []).map((c) => [c.id, c]));
  const effectsOk = (effects, where) => {
    for (const e of effects || []) {
      if ('on' in e) {
        has(e.on, where);
        // a value that follows the student's measurements is checked at its nominal value
        const set = Object.fromEntries(Object.entries(e.set || {}).map(([k, x]) => [k, typeof x === 'function' ? x(live) : x]));
        stateOk(set, `${where} -> ${e.on}`);
        if (!e.set || !Object.keys(e.set).length) err(`${where}: effect on ${e.on} sets nothing`);
      } else if ('flash' in e) color(e.flash, `${where} flash`);
      else if ('sfx' in e) { if (!SFX.includes(e.sfx)) err(`${where}: unknown sfx "${e.sfx}"`); }
      else if (!('shake' in e)) err(`${where}: unknown effect ${JSON.stringify(e)}`);
    }
  };
  const microOk = (m, where) => {
    if (!m) return null;
    const sp = m.species || {};
    for (const [k, v] of Object.entries(sp)) {
      if (!str(v.label)) err(`${where}: species ${k} has no label`);
      color(v.color, `${where} species ${k}`);
    }
    const known = (k, w) => { if (!sp[k]) err(`${where}: ${w} uses unknown species "${k}"`); };
    for (const k of Object.keys(m.init || {})) known(k, 'init');
    for (const l of m.lattice || []) {
      known(l.species, 'lattice');
      if (l.alt) known(l.alt, 'lattice alt');
    }
    for (const k of m.sink || []) known(k, 'sink');
    for (const k of m.rise || []) known(k, 'rise');
    for (const r of m.rules || []) {
      known(r.a, 'rule');
      if (r.b) known(r.b, 'rule');
      else if (!(r.rate > 0)) err(`${where}: a rule without b needs rate`);
      if (r.also) known(r.also, 'rule');
      for (const o of r.out || []) known(o, 'rule out');
    }
    return m;
  };
  let micro = microOk(exp.micro, 'micro');
  const rulesOk = (rules, where) => {
    for (const r of rules || []) {
      if (!str(r.say)) err(`${where}: wrong rule without say`);
      if (!/^(add|use|drag):[^>]+>[^>]+$|^tap:.+$/.test(r.if || '')) err(`${where}: bad wrong-rule pattern "${r.if}"`);
    }
  };
  rulesOk(exp.wrong, 'experiment.wrong');

  /** @type {Record<string, number>} */
  const data = {};
  const steps = exp.steps || [];
  if (steps.length < 4) err(`only ${steps.length} steps`);
  if (exp.cover != null && !(exp.cover >= 0 && exp.cover <= steps.length)) err(`cover ${exp.cover} is out of range`);
  steps.forEach((st, i) => {
    const w = `step ${i + 1}`;
    if (!str(st.title)) err(`${w}: title is missing`);
    const a = st.action;
    if (!a || !ACTIONS.includes(a.type)) return err(`${w}: unknown action type "${a && a.type}"`);
    switch (a.type) {
      case 'add':
        if (!reagents.has(a.reagent)) err(`${w}: no reagent "${a.reagent}"`);
        has(a.to, w);
        break;
      case 'use':
        if (!tools.has(a.tool)) err(`${w}: tool "${a.tool}" is not in tools`);
        has(a.on, w);
        break;
      case 'tap':
      case 'measure':
        has(a.item, w);
        break;
      case 'pour':
        has(a.from, w);
        has(a.to, w);
        if (items.has(a.from) && !KINDS[items.get(a.from).kind]?.movable) err(`${w}: "${a.from}" (${items.get(a.from).kind}) cannot be picked up and poured`);
        break;
      case 'place':
        has(a.item, w);
        has(a.at, w);
        if (items.has(a.item) && !KINDS[items.get(a.item).kind]?.movable) err(`${w}: "${a.item}" (${items.get(a.item).kind}) cannot be dragged`);
        break;
      case 'wait':
        if (!str(a.label)) err(`${w}: wait needs a label`);
        break;
      case 'choose':
        if (!str(a.prompt)) err(`${w}: prompt is missing`);
        if (!Array.isArray(a.options) || a.options.length < 2) err(`${w}: needs at least two options`);
        else if (!(Number.isInteger(a.answer) && a.answer >= 0 && a.answer < a.options.length)) err(`${w}: answer index out of range`);
        if (a.feedback && a.feedback.length > (a.options || []).length) err(`${w}: more feedback entries than options`);
        break;
      case 'input': {
        if (!str(a.prompt)) err(`${w}: prompt is missing`);
        if (!str(a.solution)) err(`${w}: solution is missing`);
        let v;
        try {
          v = typeof a.answer === 'function' ? a.answer({ ...data }) : a.answer;
        } catch (e) {
          err(`${w}: answer() threw ${e.message}`);
        }
        if (typeof v !== 'number' || !Number.isFinite(v)) err(`${w}: answer is not a finite number (got ${v}); data labels available: ${Object.keys(data).join(', ') || 'none'}`);
        break;
      }
      case 'set': {
        const c = controls.get(a.control);
        if (!c) err(`${w}: no control "${a.control}"`);
        else if (a.value < c.min || a.value > c.max) err(`${w}: value ${a.value} outside ${c.min}..${c.max}`);
        break;
      }
      case 'titrate': {
        has(a.burette, w);
        has(a.flask, w);
        if (a.meter) has(a.meter, w);
        if (items.has(a.burette) && items.get(a.burette).kind !== 'burette') err(`${w}: "${a.burette}" is not a burette`);
        let veq = 0;
        try {
          veq = a.model.kind === 'ph' ? phCurve(a.model).veq : a.model.veq;
        } catch (e) {
          err(`${w}: titration model failed: ${e.message}`);
        }
        if (!(veq > 0)) err(`${w}: endpoint volume is ${veq}`);
        const cap = a.capacity || 50;
        const mode = a.until?.volume != null ? 'volume' : a.until?.fraction != null ? 'fraction' : 'endpoint';
        const target = mode === 'volume' ? a.until.volume : mode === 'fraction' ? a.until.fraction * veq : veq;
        if ((a.start || 0) + target > cap - 0.5) err(`${w}: needs ${target.toFixed(1)} mL from reading ${a.start || 0} but the burette holds ${cap} mL`);
        if ('name' in a.indicator) { if (!INDICATORS[a.indicator.name]) err(`${w}: unknown indicator "${a.indicator.name}"`); if (a.model.kind !== 'ph') err(`${w}: a named pH indicator needs a ph model`); }
        else {
          if (!['fraction', 'y', 'volume'].includes(a.indicator.by)) err(`${w}: indicator.by "${a.indicator.by}"`);
          for (const s of a.indicator.stops || []) color(s.color, `${w} indicator stop`);
          if ((a.indicator.stops || []).length < 2) err(`${w}: indicator needs at least two stops`);
          if (a.indicator.by === 'y' && !a.model.y && a.model.kind !== 'ph') err(`${w}: indicator by y needs model.y`);
        }
        if (a.graph && a.model.kind === 'custom' && !a.model.y) err(`${w}: graph needs model.y`);
        if (mode !== 'volume') { data['Initial burette reading'] = a.start || 0; data['Final burette reading'] = (a.start || 0) + target; }
        if (mode === 'endpoint' || a.recordAs) put(data, a.recordAs || 'Titre', Number(target.toFixed(2)));
        break;
      }
      case 'scope': {
        has(a.item, w);
        if (items.has(a.item) && items.get(a.item).kind !== 'microscope') err(`${w}: "${a.item}" is not a microscope`);
        const def = SLIDES.find((d) => d.id === a.slide);
        if (!def) { err(`${w}: unknown slide "${a.slide}"`); break; }
        const t = a.task || {};
        if (!['view', 'label', 'count'].includes(t.kind)) { err(`${w}: task kind "${t.kind}"`); break; }
        if (t.objective && ![4, 10, 40, 100].includes(t.objective)) err(`${w}: objective ${t.objective}`);
        // make one such slide and do the task on it, as the playthrough will
        let prep;
        try {
          prep = def.make(7, typeof a.opts === 'function' ? a.opts(live) : a.opts || {});
        } catch (e) { err(`${w}: slide "${a.slide}" could not be made: ${e.message}`); break; }
        if (t.at && !(prep.targets && prep.targets[t.at])) err(`${w}: slide "${a.slide}" has no place called "${t.at}"`);
        for (const id of [].concat(t.layer || [])) if (!prep.layers.some((l) => l.id === id)) err(`${w}: slide "${a.slide}" has no layer "${id}"`);
        const sc = new Scope();
        sc.newSlide(prep.tilt);
        autoView(t, sc, prep);
        const bad = viewChecks(t, sc, prep, 330).filter((c) => !c.ok);
        if (bad.length) err(`${w}: a perfect student cannot meet: ${bad.map((c) => c.id).join(', ')}`);
        if (t.kind === 'label') {
          if (!Array.isArray(t.classes) || t.classes.length < 2) err(`${w}: label needs at least two classes`);
          for (const c of t.need || []) {
            if (!(t.classes || []).some((x) => x.id === c)) err(`${w}: need "${c}" is not one of the classes`);
            if (!(prep.things || []).some((x) => x.cls === c)) err(`${w}: slide "${a.slide}" has nothing of class "${c}"`);
          }
          if (!(t.need || []).length) err(`${w}: label needs a non-empty need list`);
        }
        if (t.kind === 'count') {
          if (!(t.frame > 0)) err(`${w}: count needs a frame size`);
          if (!str(t.recordAs)) err(`${w}: recordAs is missing`);
          const f = inFrame(t, sc, prep);
          if (f.want.length < (t.min ?? 3)) err(`${w}: only ${f.want.length} to count in the frame at the best place`);
          if (f.want.length > 40) warn(`${w}: ${f.want.length} cells to mark is a lot of tapping`);
          put(data, t.recordAs, f.want.length);
          if (t.totalAs) put(data, t.totalAs, f.all.length);
        }
        break;
      }
      case 'timing':
        if (!str(a.prompt)) err(`${w}: prompt is missing`);
        if (!(a.seconds > 0)) err(`${w}: seconds must be positive`);
        if (!str(a.recordAs)) err(`${w}: recordAs is missing`);
        effectsOk(a.during, `${w} during`);
        if (a.trace) {
          const y = a.trace.fn(a.seconds / 2);
          if (typeof y !== 'number' || !Number.isFinite(y)) err(`${w}: trace.fn does not return a number`);
        }
        put(data, a.recordAs, a.seconds);
        break;
      default:
    }
    effectsOk(st.effects, w);
    rulesOk(st.wrong, w);
    if (st.toolColor) color(st.toolColor, `${w} toolColor`);
    for (const r of st.record || []) {
      if (!str(r.label)) err(`${w}: record without label`);
      let value = r.value;
      if (typeof value === 'function') {
        try {
          value = value(live, { ...data });
        } catch (e) {
          err(`${w}: record "${r.label}" threw ${e.message}`);
        }
        if (typeof value === 'number' && !Number.isFinite(value)) err(`${w}: record "${r.label}" is not a number at the nominal values`);
      }
      if (typeof value === 'number') put(data, r.label, value);
    }
    for (const s of st.graph?.series || []) {
      if (!Array.isArray(s.points) || s.points.some((p) => !Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite))) err(`${w}: graph series has bad points`);
      if (s.color) color(s.color, `${w} graph series`);
    }
    if (st.micro) micro = microOk(st.micro, `${w} micro`);
    if (st.microAdd) {
      if (!micro) err(`${w}: microAdd without a molecular view`);
      else for (const k of Object.keys(st.microAdd)) if (!micro.species[k]) err(`${w}: microAdd uses unknown species "${k}"`);
    }
    if (['add', 'use', 'tap', 'pour', 'place', 'wait', 'titrate', 'timing'].includes(a.type) && !st.observe && !(st.effects || []).length && a.type !== 'titrate') warn(`${w}: no effects and no observation`);
  });
  const acted = steps.filter((s) => !['choose', 'input'].includes(s.action?.type)).length;
  if (acted < 3) warn('fewer than three hands-on steps');
  return { errs, warns };
}

const files = [];
for (const level of LEVELS) {
  let names = [];
  try { names = await readdir(`${dir}${level}`); } catch { continue; }
  for (const n of names.sort()) if (n.endsWith('.js')) files.push(`${level}/${n}`);
}
let count = 0;
for (const f of files) {
  if (only.length && !only.some((o) => f.includes(o))) continue;
  count++;
  let res;
  try {
    const mod = await import(pathToFileURL(`${dir}${f}`).href);
    res = check(mod.default, f);
  } catch (e) {
    res = { errs: [`could not be loaded: ${e.stack || e}`], warns: [] };
  }
  if (res.errs.length || res.warns.length) {
    console.log(`\n${f}`);
    for (const m of res.errs) console.log(`  ERROR  ${m}`);
    for (const m of res.warns) console.log(`  warn   ${m}`);
  }
  failures += res.errs.length;
  warnings += res.warns.length;
}
console.log(`\n${count} experiments checked: ${failures} errors, ${warnings} warnings`);
process.exit(failures ? 1 : 0);
