// @ts-check
// Runs one experiment: checks each student action against the current step, plays the declared
// effects, keeps score and the notebook, and owns the hands-on widgets (titration, stopwatch).
import { Scope } from '../scope/optics.js';
import { autoView, inFrame } from '../scope/tasks.js';
import { slideById } from '../slides/index.js';
import { tr, sourcesOf } from '../lang.js';
import { INDICATORS, phCurve, stopsAt, zh } from './chem.js';
import { clamp, mix } from './color.js';
import { hush, sfx } from './audio.js';
import { makeSkill, skillFor } from './skills.js';
import { fill, parseAmount, valuesOf } from './live.js';

export const TOOL_NAMES = {
  stirrer: tr('Stirring rod', '攪拌棒'), 'splint-lit': tr('Burning splint', '點燃的木條'), 'splint-glow': tr('Glowing splint', '餘燼木條'), lighter: tr('Lighter', '打火機'),
  loop: tr('Nichrome loop', '鎳鉻絲'), tongs: tr('Tongs', '坩堝鉗'), 'litmus-red': tr('Red litmus paper', '紅色石蕊試紙'), 'litmus-blue': tr('Blue litmus paper', '藍色石蕊試紙'),
  'ph-paper': tr('pH paper', 'pH 試紙'), stopper: tr('Stopper', '瓶塞'), spatula: tr('Spatula', '刮勺'), dropper: tr('Dropper', '滴管'), pipette: tr('Pipette', '吸量管'),
  'filter-paper': tr('Filter paper', '濾紙'), lid: tr('Lid', '蓋子'), ice: tr('Ice', '冰塊'), pencil: tr('Pencil', '鉛筆'), 'uv-lamp': tr('UV lamp', '紫外燈'), magnet: tr('Magnet', '磁鐵'),
  cloth: tr('Cloth', '擦拭布'), sandpaper: tr('Sandpaper', '砂紙'), 'wash-bottle': tr('Wash bottle', '洗瓶'), stopwatch: tr('Stopwatch', '碼錶'),
  thermometer: tr('Thermometer', '溫度計'), hairdryer: tr('Hair dryer', '吹風機'), capillary: tr('Capillary tube', '毛細管'), 'glass-rod': tr('Glass rod', '玻璃棒'),
  scissors: tr('Scissors', '剪刀'), funnel: tr('Funnel', '漏斗'), syringe: tr('Syringe', '針筒'),
  cylinder: tr('Measuring cylinder', '量筒'), tweezers: tr('Tweezers', '鑷子'),
  coverslip: tr('Coverslip', '蓋玻片'), needle: tr('Mounted needle', '解剖針'), scalpel: tr('Scalpel', '解剖刀'), swab: tr('Cotton swab', '棉花棒'), thumb: tr('Paper towel', '擦手紙'),
};

/** Glassware too narrow to pour a reagent bottle into. */
const SMALL = new Set(['testTube', 'boilingTube', 'vial', 'cuvette', 'watchGlass', 'paper', 'dish', 'petri', 'crucible', 'column', 'tube']);

/**
 * What a reagent travels in between its bottle and the apparatus. Nothing on a bench is tipped out of a
 * stock bottle when a dropper, a pipette, a measuring cylinder or a spatula is the way to take it.
 * @param {any} a an add action
 * @param {{form: string}} r
 * @param {string} [kind] the kind of apparatus it goes into
 * @returns {'bottle' | 'dropper' | 'pipette' | 'cylinder' | 'spatula' | 'tweezers'}
 */
export function viaFor(a, r, kind) {
  const how = a.mode || r.form;
  const amt = parseAmount(a.amount);
  if (how === 'gas') return 'bottle';
  if (how === 'powder') return 'spatula';
  if (how === 'solid') return amt && (amt.type === 'scoops' || amt.type === 'mass') ? 'spatula' : 'tweezers';
  if (how === 'pipette') return 'pipette';
  if (how === 'drops' || (amt && amt.type === 'drops')) return 'dropper';
  if (amt && amt.type === 'volume') return amt.decimals > 0 ? 'pipette' : amt.value <= 5 ? 'dropper' : 'cylinder';
  if (amt && amt.type === 'fill') return 'bottle';
  if (amt && amt.type === 'mass') return 'dropper';
  return kind && SMALL.has(kind) ? 'dropper' : 'bottle';
}

/** What each of them can pick up. */
export const CARRIES = { dropper: 'wet', pipette: 'wet', cylinder: 'wet', spatula: 'dry', tweezers: 'dry' };

/** Compact key for a performed action, used by WrongRule patterns. */
export function actionKey(p) {
  switch (p.type) {
    case 'add': return `add:${p.reagent}>${p.to}`;
    case 'use': return `use:${p.tool}>${p.on}`;
    case 'tap': return `tap:${p.item}`;
    case 'drag': return `drag:${p.item}>${p.to}`;
    default: return p.type;
  }
}

/** The gesture that satisfies an action, or null for widget steps. */
export function gestureFor(a) {
  switch (a.type) {
    case 'add': return { type: 'add', reagent: a.reagent, to: a.to };
    case 'use': return { type: 'use', tool: a.tool, on: a.on };
    case 'tap':
    case 'measure': return { type: 'tap', item: a.item };
    case 'pour': return { type: 'drag', item: a.from, to: a.to };
    case 'place': return { type: 'drag', item: a.item, to: a.at };
    default: return null;
  }
}

const wild = (pattern, key) => new RegExp('^' + pattern.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$').test(key);

export class Runner {
  /**
   * @param {import('../types').Experiment} exp
   * @param {import('./scene.js').Scene} scene
   * @param {{mode?: 'practice' | 'exam', handsOn?: boolean}} [opts]
   */
  constructor(exp, scene, opts = {}) {
    this.exp = exp;
    this.scene = scene;
    this.mode = opts.mode || 'practice';
    /** Counts the camera's moves, so that a close-up asked for since is not undone by an older step ending. */
    this.shot = 0;
    /** Pouring, dropping, weighing and heating are done by hand and graded (off: one click does it). */
    this.handsOn = opts.handsOn !== false;
    /** How each hands-on operation went. */
    /** @type {{step: number, title: string, target: string, actual: string, grade: 'great' | 'ok' | 'bad'}[]} */
    this.technique = [];
    /** What each hands-on operation really delivered, in the order they were done. */
    /** @type {{step: number, kind: string, as?: string, to?: string, value: number, target: number, [k: string]: any}[]} */
    this.measures = [];
    /** The same, by the name the experiment gave the step (`action.as`). */
    /** @type {Record<string, number>} */
    this.got = {};
    /** @type {Record<string, any> | null} */
    this.cache = null;
    /** What the technique did to the result: shown with the score. */
    /** @type {{label: string, yours: number, ref: number, unit: string, digits: number, refLabel: string, parts?: {label: string, d: number}[], causes?: string[]}[]} */
    this.outcomes = [];
    scene.values = () => this.values;
    /** @type {Record<string, Function[]>} */
    this.listeners = {};
    this.index = 0;
    this.score = 100;
    this.mistakes = 0;
    this.hintsUsed = 0;
    this.hintLevel = 0;
    this.attempts = 0;
    /** @type {import('../types').DataRecord[]} */
    this.data = [];
    /** @type {any[]} */
    this.log = [];
    /** @type {import('../types').GraphDef | null} */
    this.graph = null;
    this.done = false;
    this.busy = false;
    this.lastTitre = 0;
    /** Burette reading at the start of the titration in progress. */
    this.lastStart = 0;
    /** @type {any} TitrationSession, TimingSession or one of the skills */
    this.session = null;
    this.startedAt = Date.now();
    /** @type {Record<string, number>} */
    this.controls = {};
    for (const c of exp.controls || []) this.controls[c.id] = c.value;
    /** @type {Map<string, import('../types').ReagentDef>} */
    this.reagents = new Map(exp.reagents.map((r) => [r.id, r]));
    /** @type {{index: number, s: any, live: any} | null} a pipette filled at the bench and not yet emptied */
    this.drawn = null;
    /** @type {Map<string, {id: string, name: string, icon: string}>} */
    this.tools = new Map();
    for (const t of exp.tools || []) {
      if (typeof t === 'string') this.tools.set(t, { id: t, name: TOOL_NAMES[t] || t, icon: t });
      else this.tools.set(t.id, { id: t.id, name: t.name, icon: t.icon || t.id });
    }
    // whatever the reagents have to be taken with hangs on the rack with the other tools
    for (const st of exp.steps) {
      const a = /** @type {any} */ (st.action);
      const r = a.type === 'add' && this.reagents.get(a.reagent);
      if (!r) continue;
      const via = viaFor(a, r, this.kindOf(a.to));
      if (via !== 'bottle' && ![...this.tools.values()].some((t) => t.icon === via)) this.tools.set(via, { id: via, name: TOOL_NAMES[via], icon: via });
    }
    this.tappable = new Set(exp.steps.filter((s) => s.action.type === 'tap' || s.action.type === 'measure').map((s) => /** @type {any} */ (s.action).item));
    /** The microscopes on the bench: clicking one is always allowed, it only means looking. */
    this.scopes = new Set(exp.scene.filter((d) => d.kind === 'microscope').map((d) => d.id));
    /** @type {{scope: Scope, def: any, seed: number, opts: any, prep: any, key: string} | null} the microscope and the slide on its stage */
    this.bench = null;
    this.slideSeed = 1 + Math.floor(Math.random() * 1e6);
  }

  /**
   * Make sure the slide a microscope step needs is on the stage. The same slide stays where it was left;
   * a different one starts from the bottom, on the lowest power.
   * @param {any} a a ScopeAction
   */
  mountSlide(a) {
    const opts = typeof a.opts === 'function' ? a.opts(this.values) : a.opts || {};
    const key = `${a.slide}|${JSON.stringify(opts)}`;
    if (this.bench && this.bench.key === key) return this.bench;
    const def = slideById(a.slide);
    const scope = this.bench ? this.bench.scope : new Scope();
    // treated in place, it is the same specimen under the same lens
    const same = !!a.keep && !!this.bench && this.bench.def === def;
    const seed = same ? this.bench.seed : this.slideSeed++;
    const prep = def.make(seed, opts);
    if (!same) scope.newSlide(prep.tilt);
    // the same object is kept, so that an open eyepiece goes on looking at the right bench
    this.bench = Object.assign(this.bench || {}, { scope, def, seed, opts, prep, key });
    this.emit('slide', this.bench);
    return this.bench;
  }

  on(ev, fn) {
    (this.listeners[ev] ||= []).push(fn);
    return this;
  }

  emit(ev, payload) {
    for (const fn of this.listeners[ev] || []) fn(payload);
  }

  get step() {
    return this.exp.steps[this.index];
  }

  /** Every value that follows the student's own measurements (see live.js). */
  get values() {
    return (this.cache ||= valuesOf(this.exp, this.got));
  }

  /** @param {any} s a finished skill */
  measure(s) {
    const m = s.perfect ? null : s.measured;
    if (!m) return;
    const a = s.a;
    this.measures.push({ step: this.index, kind: s.kind, as: a.as, to: a.to || a.on, ...m });
    if (a.as) {
      this.got[a.as] = m.value;
      if (m.time != null) this.got[a.as + 'Time'] = m.time;
      this.cache = null;
    }
  }

  /** The latest measurement that fits, if any. @param {(m: any) => boolean} fn */
  lastMeasure(fn) {
    for (let i = this.measures.length - 1; i >= 0; i--) if (fn(this.measures[i])) return this.measures[i];
    return null;
  }

  get dataMap() {
    /** @type {Record<string, number>} */
    const m = {};
    for (const r of this.data) {
      if (typeof r.value !== 'number') continue;
      m[r.label] = r.value;
      // answer functions look values up by their English label, whatever the page language
      for (const en of sourcesOf(r.label)) m[en] = r.value;
    }
    return m;
  }

  /** Load the scene and open the first step. */
  start(at = 0) {
    this.scene.load(this.exp.scene);
    for (const c of this.exp.controls || []) c.apply && c.apply(c.value, this.controlApi(0));
    if (at > 0) this.fastForward(at);
    this.begin();
  }

  begin() {
    const st = this.step;
    this.session = null;
    this.dropDrawn();
    if (st.action.type === 'titrate') this.session = new TitrationSession(this, st.action);
    else if (st.action.type === 'timing') this.session = new TimingSession(this, st.action);
    else if (st.action.type === 'scope') this.session = new ScopeSession(this, st.action);
    this.emit('step', { index: this.index, step: st });
  }

  setBusy(b) {
    this.busy = b;
    this.scene.locked = b;
    this.emit('busy', b);
  }

  penalise(n) {
    this.score = Math.max(0, this.score - n);
    this.emit('score', this.score);
  }

  toast(kind, text) {
    this.emit('toast', { kind, text: fill(text) });
  }

  /* ---------------------------------------------------------------- gestures */

  /**
   * A gesture may land on something inside the intended target, or on one of several stacked
   * items (`also`); offer the ancestors and the other items under the pointer too.
   */
  candidates(p) {
    const field = p.type === 'add' ? 'to' : p.type === 'use' ? 'on' : p.type === 'drag' ? 'to' : 'item';
    const { also = [], ...base } = p;
    const seen = new Set();
    const out = [];
    for (const id of [base[field], ...also]) {
      let cur = id;
      for (let i = 0; i < 5 && cur && !seen.has(cur); i++) {
        seen.add(cur);
        out.push({ ...base, [field]: cur });
        cur = this.scene.item(cur)?.parent;
      }
    }
    return out;
  }

  matches(a, p) {
    const g = gestureFor(a);
    if (!g || g.type !== p.type) return false;
    return Object.keys(g).every((k) => g[k] === p[k]);
  }

  /**
   * The student did something on the bench or shelf.
   * @param {any} p {type: 'add'|'use'|'tap'|'drag', ...}
   */
  async perform(p) {
    if (this.done || this.busy) return false;
    if (this.session && this.session.skill) return false; // hands are full
    // during a titration a click on the flask swirls it
    if (this.session && this.session.kind === 'titrate' && p.type === 'tap' && p.item === this.session.a.flask) return this.session.swirl(), true;
    // a click on the microscope is a look down it, whatever the step
    if (p.type === 'tap' && this.scopes.has(p.item)) {
      if (this.session && this.session.kind === 'scope') this.session.mount();
      if (!this.bench) return this.toast('info', tr('There is no slide on the stage yet.', '載物台上還沒有玻片。')), false;
      this.emit('eyepiece', this.session && this.session.kind === 'scope' ? this.session : null);
      return true;
    }
    const st = this.step;
    const cands = this.candidates(p);
    const hit = cands.find((c) => this.matches(st.action, c));
    if (hit) {
      await this.execute(st);
      return true;
    }
    if (p.type === 'tap' && !cands.some((c) => this.tappable.has(c.item))) return false;
    this.wrong(cands[0], cands);
    return false;
  }

  async execute(st) {
    const a = st.action;
    const sc = this.scene;
    const spec = this.handsOn && !sc.instant ? skillFor(this, st) : null;
    sc.pulses.clear();
    this.closeIn(st);
    if (this.drawn && this.drawn.index === this.index && a.type === 'add') return void this.deliverDrawn(st);
    if (spec && spec.when === 'before') return void this.openSkill(st, spec);
    this.setBusy(true);
    let fired = false;
    let end = 0;
    let firedAt = 0;
    const fire = () => {
      if (fired) return;
      fired = true;
      firedAt = sc.time;
      end = this.applyEffects(st.effects);
    };
    switch (a.type) {
      case 'add': {
        const r = this.reagents.get(a.reagent);
        if (r) {
          const how = this.howOf(a);
          sfx(how === 'drops' ? 'drop' : how === 'powder' || how === 'solid' ? 'click' : how === 'gas' ? 'whoosh' : 'pour');
          await sc.actAdd(r, a.to, how, fire);
        }
        break;
      }
      case 'use': {
        const t = this.tools.get(a.tool) || { id: a.tool, name: a.tool, icon: a.tool };
        if (t.icon === 'lighter') sfx('ignite');
        await sc.actUse(t.icon, a.on, { color: st.toolColor, name: t.name }, fire);
        break;
      }
      case 'pour':
        sfx('pour');
        await sc.actPour(a.from, a.to, fire);
        break;
      case 'place':
        await sc.place(a.item, a.at, a.how);
        sfx('clink');
        break;
      default:
        sfx('click');
    }
    fire();
    const left = (st.settle ?? Math.min(3.5, end)) - (sc.time - firedAt);
    await sc.wait(Math.max(0, left) + 0.12);
    if (spec) {
      // the bulk is in (or the burner is lit); now the careful part is done by hand
      this.setBusy(false);
      return void this.openSkill(st, spec);
    }
    this.completeStep(st);
  }

  /* ---------------------------------------------------------------- hands-on technique */

  /**
   * The pipette in the hand goes to the stock of a reagent. When that is what the step needs, bringing the
   * meniscus to the mark happens now, at the beaker; delivering it is the next move.
   * @param {string} reagent
   * @returns {'open' | 'have' | false} false when there is nothing to judge and the pipette simply fills
   */
  draw(reagent) {
    if (this.done || this.busy || this.session) return false;
    const st = this.step;
    const a = /** @type {any} */ (st.action);
    if (a.type !== 'add' || a.reagent !== reagent) return false;
    if (this.drawn && this.drawn.index === this.index) return 'have';
    const spec = this.handsOn && !this.scene.instant ? skillFor(this, st) : null;
    if (!spec || !spec.pipette) return false;
    this.scene.pulses.clear();
    this.openSkill(st, { ...spec, stage: 'draw' });
    return 'open';
  }

  /** Throw away what was drawn up and take the beaker off the bench. */
  dropDrawn() {
    const d = this.drawn;
    this.drawn = null;
    if (!d) return;
    const sc = this.scene;
    d.live.end();
    sc.live = sc.live.filter((l) => l !== d.live);
    if (d.live.extent) sc.resize();
  }

  /** What was drawn up goes into the vessel. */
  async deliverDrawn(st) {
    const sc = this.scene;
    const a = st.action;
    const d = this.drawn;
    this.setBusy(true);
    let fired = false;
    let end = 0;
    let firedAt = sc.time;
    const fire = () => {
      if (fired) return;
      fired = true;
      firedAt = sc.time;
      end = this.applyEffects(st.effects);
    };
    const r = this.reagents.get(a.reagent);
    if (r) {
      sfx('pour');
      await sc.actAdd(r, a.to, 'pipette', fire);
    }
    fire();
    const left = (st.settle ?? Math.min(3.5, end)) - (sc.time - firedAt);
    await sc.wait(Math.max(0, left) + 0.12);
    this.dropDrawn();
    this.completeStep(st, { note: d.s.note });
  }

  openSkill(st, spec) {
    this.session = makeSkill(this, st, spec);
    this.emit('skillopen', this.session);
    this.session.begin();
  }

  /**
   * A hands-on operation has been judged.
   * @param {any} s the skill
   * @param {{grade: 'great' | 'ok' | 'bad', say: string, actual: string}} v
   */
  skillDone(s, v) {
    const st = s.st;
    this.technique.push({ step: this.index, title: st.title, target: s.targetText, actual: v.actual, grade: v.grade });
    if (v.grade === 'bad') {
      this.mistakes++;
      this.penalise(6);
      sfx('error');
      this.emit('mistake', {});
      if (s.fails < 2) {
        s.fails++;
        this.toast('bad', tr(`${v.say} That portion is thrown away: do this step again with a fresh one.`, `${v.say}這一份只能倒掉：換一份新的，把這個步驟重做一次。`));
        s.reset();
        this.emit('skill', s);
        return;
      }
      s.note = tr('Technique: this took several attempts.', '操作技巧：這一步重做了好幾次。');
      this.toast('bad', tr(`${v.say} Moving on, but in the lab this would have cost you the sample.`, `${v.say}先繼續往下做，但在實驗室裡，這份樣品就報廢了。`));
    } else if (v.grade === 'ok') {
      this.penalise(2);
      s.note = v.say;
      if (v.say) this.toast('warn', v.say);
    } else if (v.say) this.toast('ok', v.say);
    s.state = 'done';
    this.measure(s);
    this.afterSkill(st, s);
  }

  async afterSkill(st, s) {
    const sc = this.scene;
    const a = st.action;
    const spec = s.spec;
    if (spec.stage === 'draw') {
      // the pipette is full and in the hand; the beaker it came from stays on the bench
      const live = s.live;
      s.live = null;
      s.close();
      live.lift();
      this.session = null;
      this.drawn = { index: this.index, s, live };
      this.emit('skillclose', s);
      this.emit('drawn', s);
      return;
    }
    s.close();
    this.session = null;
    this.setBusy(true);
    this.emit('skillclose', s);
    if (spec.when === 'after') {
      await sc.wait(0.35);
      return void this.completeStep(st, { note: s.note });
    }
    let fired = !!s.fired;
    let end = s.end || 0;
    let firedAt = sc.time;
    const fire = () => {
      if (fired) return;
      fired = true;
      firedAt = sc.time;
      end = this.applyEffects(st.effects);
    };
    if (spec.then === 'animate') {
      const r = this.reagents.get(a.reagent);
      if (r) {
        sfx('pour');
        await sc.actAdd(r, a.to, this.howOf(a), fire);
      }
    }
    fire();
    const left = (st.settle ?? Math.min(3.5, end)) - (sc.time - firedAt);
    await sc.wait(Math.max(0, left) + 0.12);
    this.completeStep(st, { note: s.note });
  }

  /**
   * The wrong reagent really goes in: the vessel's contents are spoiled and have to be replaced.
   * @param {any[]} cands
   */
  spoil(cands) {
    const sc = this.scene;
    if (!this.handsOn || sc.instant) return null;
    const c = cands.find((x) => {
      const it = sc.item(x.to);
      return it && it.kind.vessel && it.s.level > 0.03 && it.s.visible > 0.5;
    });
    const r = c && this.reagents.get(c.reagent);
    if (!c || !r || r.form === 'gas') return null;
    const it = sc.item(c.to);
    const keep = { color: it.s.color.slice(), level: it.s.level, turbidity: it.s.turbidity, turbidityColor: it.s.turbidityColor.slice() };
    this.setBusy(true);
    sfx(r.form === 'drops' ? 'drop' : r.form === 'powder' || r.form === 'solid' ? 'grains' : 'pour');
    sc.actAdd(r, c.to, undefined, () => {
      sc.set(c.to, { color: mix(mix(keep.color, r.color, 0.5), '#7d6f5c', 0.3), turbidity: Math.max(keep.turbidity, 0.4), turbidityColor: '#b9b2a4', level: Math.min(0.96, keep.level + 0.05) }, 0.5);
    })
      .then(() => sc.wait(1.3))
      .then(() => {
        sfx('splash');
        sc.set(c.to, keep, 0.6);
        return sc.wait(0.6);
      })
      .then(() => this.setBusy(false));
    return sc.nameOf(c.to);
  }

  /* ---------------------------------------------------------------- the camera */

  /**
   * The apparatus a step works on: what its action names and, unless `strict`, what its effects change.
   * @param {import('../types').Step} st
   * @param {boolean} [strict]
   */
  itemsOf(st, strict = false) {
    const sc = this.scene;
    const a = /** @type {any} */ (st.action);
    /** @type {Set<string>} */
    const ids = new Set();
    const add = (/** @type {any} */ id) => {
      if (typeof id === 'string' && sc.item(id)) ids.add(id);
    };
    for (const k of ['to', 'on', 'from', 'item', 'at', 'flask', 'burette']) add(a[k]);
    if (!strict) {
      for (const e of [...(st.effects || []), ...(a.during || [])]) if ('on' in e) add(e.on);
    }
    return [...ids];
  }

  /** The camera closes in on what this step works on, so the pouring, the drop, the colour can be seen. */
  closeIn(st) {
    const ids = this.itemsOf(st);
    if (!ids.length || this.scene.instant) return;
    this.shot++;
    this.scene.focusOn(ids);
  }

  /**
   * A step is over. The close-up stays while a question is asked about what has just happened, and in
   * practice while the next step works on the same apparatus; otherwise the camera goes back to the
   * whole bench after a moment, so the next thing can be found.
   */
  easeOut() {
    const sc = this.scene;
    const focus = sc.focus;
    if (!focus) return;
    const nx = this.done ? null : this.exp.steps[this.index];
    let keep = false;
    if (nx) {
      const t = nx.action.type;
      if (t === 'choose' || t === 'input') keep = true;
      else if (this.mode === 'practice' && t !== 'scope') {
        const need = this.itemsOf(nx, true);
        keep = need.every((id) => focus.includes(id)) && (need.length > 0 || t === 'wait');
      }
    }
    if (keep) return;
    const shot = ++this.shot;
    sc.after(this.done ? 0.4 : 1.1, () => {
      if (this.shot === shot) sc.focusOn(null);
    });
  }

  /** @param {import('../types').Effect[] | undefined} effects */
  applyEffects(effects) {
    let end = 0;
    let fizz = false;
    for (const e of effects || []) {
      if ('sfx' in e) {
        this.scene.after(e.delay || 0, () => sfx(e.sfx));
        continue;
      }
      end = Math.max(end, this.scene.apply(e));
      const set = /** @type {any} */ ('on' in e ? e.set : {});
      if (Number(set.bubbles) >= 0.4 || Number(set.foam) >= 0.5) fizz = true;
      if (Number(set.fire) > 0.3) this.scene.after(e.delay || 0, () => sfx('ignite'));
    }
    if (fizz && !this.scene.instant) sfx('fizz');
    return end;
  }

  completeStep(st, extra = {}) {
    const entry = {
      index: this.index,
      title: st.title,
      observe: st.observe || '',
      equations: st.equation ? [].concat(/** @type {any} */ (st.equation)) : [],
      explain: extra.explain ?? st.explain ?? '',
      note: extra.note || '',
    };
    this.log.push(entry);
    for (const r of st.record || []) this.record(r, true);
    if (st.record && st.record.length) this.emit('data', this.data);
    if (st.graph) this.setGraph(st.graph);
    this.emit('stepdone', entry);
    this.index++;
    this.hintLevel = 0;
    this.attempts = 0;
    this.session = null;
    this.scene.pulses.clear();
    this.setBusy(false);
    if (this.index >= this.exp.steps.length) this.finish();
    else {
      if (!this.scene.instant) sfx('ding');
      this.begin();
    }
    this.easeOut();
  }

  record(r, quiet = false) {
    // a value written as (v, d) => … follows the student's measurements and the data recorded so far
    if (typeof r.value === 'function') r = { ...r, value: /** @type {any} */ (r.value)(this.values, this.dataMap) };
    const i = this.data.findIndex((d) => d.label === r.label);
    if (i >= 0) this.data[i] = r;
    else this.data.push(r);
    if (!quiet) this.emit('data', this.data);
  }

  setGraph(g) {
    this.graph = g;
    this.emit('graph', g);
  }

  finish() {
    this.done = true;
    const stars = this.score >= 90 ? 3 : this.score >= 70 ? 2 : 1;
    if (!this.scene.instant) sfx('win');
    // the finished bench goes quiet: nothing should fizz or roar under the results
    this.scene.ambient = false;
    hush();
    const res = /** @type {any} */ (this.exp).result;
    if (res) {
      const yours = res.yours(this.dataMap, this.values);
      const ref = typeof res.ref === 'function' ? res.ref(this.values, this.dataMap) : res.ref;
      const causes = res.causes ? res.causes(this.values, this.dataMap).filter(Boolean) : [];
      if (Number.isFinite(yours) && Number.isFinite(ref)) this.outcomes.push({ label: res.label, yours, ref, unit: res.unit || '', digits: res.digits ?? 2, refLabel: res.refLabel || '', causes });
    }
    this.emit('done', { score: this.score, stars, mistakes: this.mistakes, hints: this.hintsUsed, seconds: Math.round((Date.now() - this.startedAt) / 1000) });
  }

  /* ---------------------------------------------------------------- mistakes & hints */

  wrong(p, cands) {
    const st = this.step;
    const keys = cands.map(actionKey);
    const rule = [...(st.wrong || []), ...(this.exp.wrong || [])].find((r) => keys.some((k) => wild(r.if, k)));
    let text;
    if (rule) text = rule.say;
    else {
      const idx = this.exp.steps.findIndex((s) => cands.some((c) => this.matches(s.action, c)));
      if (idx > this.index) text = tr('Not yet. That belongs to a later step of the procedure.', '還沒輪到這個動作，它是後面步驟才要做的。');
      else if (idx >= 0 && idx < this.index) text = tr('You have already done that. Look at what the current step asks for.', '這個動作你已經做過了。看看目前的步驟要你做什麼。');
      else text = this.genericWrong(p);
    }
    const spoiled = p.type === 'add' ? this.spoil(cands) : null;
    this.mistakes++;
    this.penalise(spoiled ? 8 : 5);
    sfx('error');
    this.toast('bad', spoiled
      ? tr(`${text} It has gone in, so the ${spoiled} is contaminated: its contents are thrown away and replaced.`, zh`${text}藥品已經加進去，${spoiled}受到污染：裡面的東西只能倒掉，換一份新的。`)
      : text);
    this.emit('mistake', p);
  }

  genericWrong(p) {
    const sc = this.scene;
    switch (p.type) {
      case 'add': {
        const r = this.reagents.get(p.reagent);
        return tr(`${r ? r.name : 'That reagent'} does not go into the ${sc.nameOf(p.to)} at this point.`, zh`現在不是把${r ? r.name : '這種藥品'}加進${sc.nameOf(p.to)}的時候。`);
      }
      case 'use': {
        const t = this.tools.get(p.tool);
        return tr(`The ${(t ? t.name : 'tool').toLowerCase()} is not needed on the ${sc.nameOf(p.on)} right now.`, zh`現在不需要對${sc.nameOf(p.on)}使用${t ? t.name : '這件工具'}。`);
      }
      case 'drag':
        return tr(`Moving the ${sc.nameOf(p.item)} to the ${sc.nameOf(p.to)} is not the next step.`, zh`下一步並不是把${sc.nameOf(p.item)}移到${sc.nameOf(p.to)}。`);
      default:
        return tr(`The ${sc.nameOf(p.item)} is not what you need to operate right now.`, zh`現在要操作的不是${sc.nameOf(p.item)}。`);
    }
  }

  /** Reveal the next hint for the current step. */
  hint() {
    if (this.done) return null;
    if (this.session && this.session.skill) {
      // the right thing is already in hand: what is left is doing it well, which no hint can do for you
      this.toast('info', this.session.onBench
        ? (this.session.drops
          ? tr('You have the right thing in hand. Tap the dropper on the bench: one tap, one drop.', '你已經拿對東西了。點實驗桌上的滴管：點一下滴一滴。')
          : tr('You have the right thing in hand. Tap the spatula on the bench: one tap, one measure.', '你已經拿對東西了。點實驗桌上的藥匙：點一下加一匙。'))
        : tr('You have the right thing in hand. Use the controls under the bench to finish the step.', '你已經拿對東西了。用實驗桌下方的控制項完成這個步驟。'));
      return null;
    }
    const st = this.step;
    const custom = st.hints || [];
    const lvl = this.hintLevel;
    let text;
    let explicit = false;
    if (lvl < custom.length) {
      text = custom[lvl];
      this.penalise(3);
      this.hintsUsed++;
    } else {
      explicit = true;
      const ex = this.explicitHint(st);
      text = ex.text;
      if (lvl === custom.length) {
        this.penalise(5);
        this.hintsUsed++;
      }
      this.scene.pulses.clear();
      // a hint points at something on the bench: the whole bench has to be in view
      this.scene.showAll();
      for (const id of ex.items) this.scene.pulses.add(id);
      this.emit('pulse', ex);
    }
    this.hintLevel = Math.min(lvl + 1, custom.length + 1);
    const h = { text, level: lvl + 1, total: custom.length + 1, explicit };
    this.emit('hint', h);
    return h;
  }

  /** @param {string} id the kind of a piece of apparatus, from the experiment as written */
  kindOf(id) {
    const it = this.scene && this.scene.item(id);
    if (it) return it.def.kind;
    const d = (this.exp.scene || []).find((x) => x.id === id);
    return d ? d.kind : '';
  }

  /** What the reagent of an add step is taken with. @param {any} a */
  viaOf(a) {
    const r = this.reagents.get(a.reagent);
    return r ? viaFor(a, r, this.kindOf(a.to)) : 'bottle';
  }

  /** The tool on the rack that does that, if it is not the bottle itself. @param {any} a */
  carrierOf(a) {
    const via = this.viaOf(a);
    return via === 'bottle' ? null : [...this.tools.values()].find((t) => t.icon === via) || null;
  }

  /** How the reagent is seen going in. @param {any} a */
  howOf(a) {
    const r = this.reagents.get(a.reagent);
    const how = a.mode || (r ? r.form : 'pour');
    if (how !== 'solution' && how !== 'liquid' && how !== 'pour') return how;
    const via = this.viaOf(a);
    return via === 'dropper' ? 'drops' : via === 'cylinder' ? 'cylinder' : via === 'pipette' ? 'pipette' : 'pour';
  }

  explicitHint(st) {
    const a = st.action;
    const sc = this.scene;
    const b = (s) => `**${s}**`;
    switch (a.type) {
      case 'add': {
        const r = this.reagents.get(a.reagent);
        const t = this.carrierOf(a);
        const rn = b(r ? r.name : a.reagent);
        if (t) return { text: tr(`Take the ${b(t.name.toLowerCase())} from the rack, click the ${rn} bottle to take some, then click the ${b(sc.nameOf(a.to))}.`, zh`從工具架拿${b(t.name)}，點${rn}的瓶子取用，再點${b(sc.nameOf(a.to))}。`), items: [a.to], shelf: a.reagent, via: t.id };
        return { text: tr(`Drag ${b(r ? r.name : a.reagent)} from the shelf onto the ${b(sc.nameOf(a.to))}.`, zh`把${b(r ? r.name : a.reagent)}從藥品架拖到${b(sc.nameOf(a.to))}上。`), items: [a.to], shelf: a.reagent };
      }
      case 'use': {
        const t = this.tools.get(a.tool);
        return { text: tr(`Drag the ${b((t ? t.name : a.tool).toLowerCase())} from the shelf onto the ${b(sc.nameOf(a.on))}.`, zh`把${b(t ? t.name : a.tool)}從工具架拖到${b(sc.nameOf(a.on))}上。`), items: [a.on], shelf: a.tool };
      }
      case 'tap':
      case 'measure':
        return { text: tr(`Click the ${b(sc.nameOf(a.item))} on the bench.`, zh`點一下實驗桌上的${b(sc.nameOf(a.item))}。`), items: [a.item], shelf: null };
      case 'pour':
        return { text: tr(`Drag the ${b(sc.nameOf(a.from))} onto the ${b(sc.nameOf(a.to))} to pour it in.`, zh`把${b(sc.nameOf(a.from))}拖到${b(sc.nameOf(a.to))}上，把裡面的東西倒進去。`), items: [a.from, a.to], shelf: null };
      case 'place':
        return { text: tr(`Drag the ${b(sc.nameOf(a.item))} onto the ${b(sc.nameOf(a.at))}.`, zh`把${b(sc.nameOf(a.item))}拖到${b(sc.nameOf(a.at))}上。`), items: [a.item, a.at], shelf: null };
      case 'wait':
        return { text: tr(`Press the ${b(a.label)} button under the bench.`, zh`按下實驗桌下方的${b(a.label)}按鈕。`), items: [], shelf: null };
      case 'choose':
        return { text: tr(`The answer is: ${b(a.options[a.answer])}`, `答案是：${b(a.options[a.answer])}`), items: [], shelf: null };
      case 'input':
        return { text: a.solution, items: [], shelf: null };
      case 'set': {
        const c = (this.exp.controls || []).find((x) => x.id === a.control);
        return { text: tr(`Move the ${b(c ? c.label : a.control)} slider to ${b(a.value + (c && c.unit ? ' ' + c.unit : ''))}.`, zh`把${b(c ? c.label : a.control)}滑桿調到${b(a.value + (c && c.unit ? ' ' + c.unit : ''))}。`), items: [], shelf: null };
      }
      case 'titrate': {
        const s = /** @type {TitrationSession} */ (this.session);
        const tgt = s ? s.target : 0;
        return {
          text: s && s.mode === 'volume'
            ? tr(`Run in titrant until the burette has delivered ${b(tgt.toFixed(1) + ' mL')}.`, zh`繼續加入滴定液，直到滴入的體積達到${b(tgt.toFixed(1) + ' mL')}。`)
            : tr(
                `The colour change comes close to ${b(tgt.toFixed(1) + ' mL')} delivered. Run in quickly to about 2 mL before that, then add drop by drop, swirling, and record as soon as the change stays.`,
                zh`滴入大約${b(tgt.toFixed(1) + ' mL')}時會變色。先快速加到比這個體積少約 2 mL 的地方，再一滴一滴地加，邊加邊搖晃；顏色變了而且不再變回去時，立刻記錄。`,
              ),
          items: [a.burette, a.flask],
          shelf: null,
        };
      }
      case 'scope': {
        const t = a.task;
        const parts = [tr(`Click the ${b(sc.nameOf(a.item))} to look down it.`, zh`點${b(sc.nameOf(a.item))}，從目鏡往下看。`)];
        if (t.objective) parts.push(tr(`Work up to the ${b(t.objective + '×')} objective one step at a time, centring and refocusing at each.`, zh`一級一級換到${b(t.objective + '×')}物鏡，每換一次都重新置中、對焦。`));
        if (t.at) parts.push(tr('The orange dot on the stage map shows where to go.', '載物台小地圖上的橘色圓點就是要去的地方。'));
        if (t.kind === 'view') parts.push(tr('The step is done when every light under the instruction is green.', '指示下方的燈號全部變綠，這一步就完成了。'));
        if (t.kind === 'label') parts.push(tr('Tap a cell, then choose what it is. An orange ring marks one you still need.', '點一個細胞，再選它是什麼。橘色圓圈標出一個你還沒找到的。'));
        if (t.kind === 'count') parts.push(tr('Tap every cell that counts inside the square, then press Counted.', '把方框內該數的細胞一個一個點起來，再按「數完了」。'));
        return { text: parts.join(' '), items: [a.item], shelf: null, eyepiece: true };
      }
      case 'timing':
        if (a.auto) return { text: tr(`Press ${b('Start')} and watch the bench: the run stops by itself. ${a.prompt || ''}`, `按下${b('開始')}並觀察實驗桌，時間到會自動停止。${a.prompt || ''}`), items: [], shelf: null };
        return { text: tr(`Press ${b('Start')}, watch the bench closely, and press ${b('Stop')} the moment it happens. ${a.prompt}`, `按下${b('開始')}，仔細觀察實驗桌，變化一出現就立刻按${b('停止')}。${a.prompt}`), items: [], shelf: null };
      default:
        return { text: '', items: [], shelf: null };
    }
  }

  /* ---------------------------------------------------------------- dock actions */

  async doWait() {
    const st = this.step;
    if (this.busy || this.done || st.action.type !== 'wait') return;
    this.closeIn(st);
    this.setBusy(true);
    let end = 0;
    const t0 = this.scene.time;
    await this.scene.actClock(st.action.label, () => {
      end = this.applyEffects(st.effects);
    });
    const left = (st.settle ?? Math.min(3.5, end)) - (this.scene.time - t0);
    await this.scene.wait(Math.max(0, left) + 0.1);
    this.completeStep(st);
  }

  /** Multiple-choice answer. */
  async answer(i) {
    const st = this.step;
    const a = st.action;
    if (this.busy || this.done || a.type !== 'choose') return false;
    if (i === a.answer) {
      await this.finishQuestion(st);
      return true;
    }
    this.attempts++;
    this.mistakes++;
    this.penalise(5);
    sfx('error');
    this.toast('bad', (a.feedback && a.feedback[i]) || tr('Not quite. Think about what you observed and try again.', '不太對。想想你觀察到的現象，再試一次。'));
    this.emit('attempt', { wrong: i });
    return false;
  }

  /** Numeric answer. */
  async submit(value) {
    const st = this.step;
    const a = st.action;
    if (this.busy || this.done || a.type !== 'input') return false;
    const want = this.expected(a);
    const tol = a.tolerance ?? 0.03;
    const ok = Number.isFinite(value) && Math.abs(value - want) <= Math.max(Math.abs(want) * tol, 1e-9);
    if (ok) {
      await this.finishQuestion(st, { explain: a.solution });
      return true;
    }
    this.attempts++;
    this.mistakes++;
    this.penalise(5);
    sfx('error');
    const dir = Number.isFinite(value) && want !== 0 ? (Math.abs(value / want - 1) < 0.25 ? tr(' You are close: check your rounding and units.', '已經很接近了：檢查一下四捨五入和單位。') : Math.abs(Math.log10(Math.abs(value / want || 1))) > 0.7 ? tr(' Check the powers of ten and unit conversions.', '檢查一下 10 的次方和單位換算。') : '') : '';
    this.toast('bad', tr(`That is not the expected value.${dir}`, `這不是正確的數值。${dir}`));
    this.emit('attempt', { wrong: value });
    return false;
  }

  expected(a) {
    return typeof a.answer === 'function' ? a.answer(this.dataMap) : a.answer;
  }

  /** Give up on a calculation: show the worked solution and move on. */
  async reveal() {
    const st = this.step;
    const a = st.action;
    if (this.busy || this.done || (a.type !== 'input' && a.type !== 'choose')) return;
    this.penalise(8);
    await this.finishQuestion(st, { explain: a.type === 'input' ? a.solution : st.explain, note: tr('Solution revealed.', '已顯示詳解。') });
  }

  async finishQuestion(st, extra = {}) {
    this.setBusy(true);
    const end = this.applyEffects(st.effects);
    await this.scene.wait(Math.min(3, st.settle ?? end) + 0.05);
    this.completeStep(st, extra);
  }

  /* ---------------------------------------------------------------- controls */

  controlApi(over = 0.2) {
    return {
      set: (item, state, o) => this.scene.set(item, state, o ?? over),
      get: (id) => this.controls[id],
    };
  }

  /**
   * @param {string} id
   * @param {number} value
   * @param {boolean} [commit] true when the student releases the slider
   */
  async setControl(id, value, commit = false) {
    const def = (this.exp.controls || []).find((c) => c.id === id);
    if (!def) return;
    this.controls[id] = value;
    def.apply && def.apply(value, this.controlApi());
    this.emit('controls', this.controls);
    if (!commit || this.busy || this.done) return;
    const st = this.step;
    const a = st.action;
    if (a.type !== 'set' || a.control !== id) return;
    if (Math.abs(value - a.value) <= (a.tolerance ?? def.step) + 1e-9) {
      this.setBusy(true);
      const end = this.applyEffects(st.effects);
      await this.scene.wait(Math.min(3, st.settle ?? end) + 0.3);
      this.completeStep(st);
    }
  }

  /* ---------------------------------------------------------------- fast-forward & autoplay */

  /** Jump to step n by applying everything before it instantly. */
  fastForward(n) {
    const sc = this.scene;
    sc.instant = true;
    for (let i = 0; i < n && i < this.exp.steps.length; i++) {
      const st = this.exp.steps[i];
      const a = st.action;
      this.index = i;
      if (a.type === 'place') sc.place(a.item, a.at, a.how);
      if (a.type === 'titrate') {
        const s = new TitrationSession(this, a);
        s.v = s.mode === 'endpoint' ? s.veq + 0.03 : s.target;
        s.sync();
        s.writeRecords();
        this.lastTitre = s.v;
      }
      if (a.type === 'timing') {
        for (const e of a.during || []) sc.apply(e);
        this.record({ label: a.recordAs, value: a.seconds, unit: 's' }, true);
        if (a.trace) this.graph = TimingSession.fullGraph(this, a);
      }
      if (a.type === 'scope') {
        const s = new ScopeSession(this, a);
        s.mount();
        autoView(a.task, s.bench.scope, s.bench.prep);
        for (const r of s.records(s.truth())) this.record(r, true);
      }
      if (a.type === 'set') {
        this.controls[a.control] = a.value;
        const def = (this.exp.controls || []).find((c) => c.id === a.control);
        def && def.apply && def.apply(a.value, this.controlApi(0));
      }
      this.applyEffects(st.effects);
      for (const r of st.record || []) this.record(r, true);
      if (st.graph) this.graph = st.graph;
      this.log.push({ index: i, title: st.title, observe: st.observe || '', equations: st.equation ? [].concat(/** @type {any} */ (st.equation)) : [], explain: st.explain || '', note: '' });
    }
    this.index = Math.min(n, this.exp.steps.length - 1);
    sc.instant = false;
    sc.settle(1.6);
    this.emit('data', this.data);
    if (this.graph) this.emit('graph', this.graph);
    this.emit('controls', this.controls);
  }

  /** Perform the current step exactly as a perfect student would. Used by tests and demos. */
  async autoStep() {
    if (this.done) return;
    const st = this.step;
    const a = st.action;
    const g = gestureFor(a);
    if (g) {
      await this.perform(g);
      if (this.session && this.session.skill) await this.session.auto();
      return;
    }
    switch (a.type) {
      case 'wait': return void (await this.doWait());
      case 'choose': return void (await this.answer(a.answer));
      case 'input': return void (await this.submit(this.expected(a)));
      case 'set': return void (await this.setControl(a.control, a.value, true));
      case 'titrate': return void (await /** @type {TitrationSession} */ (this.session).autoFinish());
      case 'timing': return void (await /** @type {TimingSession} */ (this.session).autoRun());
      case 'scope': return void (await /** @type {ScopeSession} */ (this.session).auto());
      default:
    }
  }

  async autoplay(speed = 6) {
    this.scene.timeScale = speed;
    let guard = 0;
    while (!this.done && guard++ < 400) {
      const before = this.index;
      await this.autoStep();
      if (this.index === before && !this.done) throw new Error(`Step ${before + 1} ("${this.step.title}") did not complete`);
    }
    this.scene.timeScale = 1;
  }
}

/* ------------------------------------------------------------------ titration */

export class TitrationSession {
  /**
   * @param {Runner} runner
   * @param {import('../types').TitrateAction} a
   */
  constructor(runner, a) {
    this.kind = 'titrate';
    this.r = runner;
    this.a = a;
    const m = a.model;
    /** @type {((v: number) => number) | null} */
    this.y = null;
    // What went into the flask by hand decides where the endpoint really is: a pipette that was not on
    // its mark carries more or less analyte, and every drop of indicator too many uses up a little titrant.
    const aliquot = runner.lastMeasure((x) => x.pipette && x.to === a.flask);
    const drops = runner.lastMeasure((x) => x.drops && x.to === a.flask);
    const k = aliquot ? aliquot.value / aliquot.target : 1;
    const extra = drops ? Math.max(0, drops.value - drops.hi) * 0.01 : 0;
    /** Volume on the experiment's own scale: stops and curves written for a perfect aliquot use this. */
    this.vx = (v) => (v - extra) / k;
    if (m.kind === 'ph') {
      this.ideal = phCurve(m).veq;
      const c = k === 1 ? phCurve(m) : phCurve({ ...m, analyte: { ...m.analyte, volume: m.analyte.volume * k } });
      this.y = extra ? (v) => c.y(Math.max(0, v - extra)) : c.y;
      this.veq = c.veq + extra;
    } else {
      this.ideal = m.veq;
      this.veq = m.veq * k + extra;
      const y0 = m.y || null;
      this.y = y0 && (k !== 1 || extra) ? (v) => y0(Math.max(0, this.vx(v))) : y0;
    }
    /** Where the titre would be with a perfect aliquot, and what moved it. */
    this.shifts = { aliquot: this.ideal * (k - 1), indicator: extra };
    this.cap = a.capacity || 50;
    this.startReading = a.start || 0;
    // a burette does not have to start at zero, as long as the reading is taken where the meniscus is
    const filled = runner.lastMeasure((x) => x.fill && x.to === a.burette);
    if (filled && filled.h < -0.3 && !a.continued) this.startReading += Math.round(-filled.h * 9) / 100;
    // a titration that carries on from an earlier step reads the same burette
    if (a.continued) this.startReading = runner.lastStart;
    else runner.lastStart = this.startReading;
    this.v = a.continued ? runner.lastTitre : 0;
    this.v0 = this.v;
    /**
     * Titrant only reaches the whole flask when the flask is swirled. Until then the colour of the flask is
     * the colour of what has been mixed in so far. A step with a probe in the flask has a magnetic stirrer.
     */
    this.needSwirl = runner.handsOn && !a.meter;
    /** mL that have been mixed through the flask. */
    this.vm = this.v;
    /** A swirl keeps the flask mixing until this time (ms). */
    this.swirlUntil = 0;
    this.tol = a.tolerance ?? 0.15;
    this.mode = a.until && a.until.volume != null ? 'volume' : a.until && a.until.fraction != null ? 'fraction' : 'endpoint';
    this.target = this.mode === 'volume' ? /** @type {number} */ (a.until?.volume) : this.mode === 'fraction' ? /** @type {number} */ (a.until?.fraction) * this.veq : this.veq;
    this.rate = 0;
    /** @type {[number, number][]} */
    this.points = [];
    /** @type {any} */
    this.timer = null;
    this.failed = 0;
    this.state = 'running';
    this.overshoot = 0;
    const flask = runner.scene.item(a.flask);
    this.level0 = flask ? flask.s.level - this.v * 0.0035 : 0.3;
    this.endColor = this.look(this.veq * 1.03 + 0.05).color;
    this.hasTurbidity = 'stops' in a.indicator && a.indicator.stops.some((s) => s.turbidity != null);
    if (this.y && a.graph) for (let v = 0; v <= this.v; v += 0.25) this.points.push([v, this.y(v)]);
    this.sync();
  }

  /** Colour (and cloudiness) of the flask after v mL. */
  look(v) {
    const ind = this.a.indicator;
    if ('name' in ind) {
      const pH = this.y ? this.y(v) : 7;
      return stopsAt((INDICATORS[ind.name] || INDICATORS.universal).map(([at, color]) => ({ at, color })), pH);
    }
    const x = ind.by === 'fraction' ? v / this.veq : ind.by === 'y' && this.y ? this.y(v) : this.vx(v);
    return stopsAt(ind.stops, x);
  }

  get reading() {
    return this.startReading + this.v;
  }

  /** @param {number} [over] seconds the flask takes to reach its new colour */
  sync(over = 0) {
    const sc = this.r.scene;
    const a = this.a;
    sc.set(a.burette, { level: 1 - this.reading / this.cap });
    const lk = this.look(this.needSwirl ? this.vm : this.v);
    /** @type {Record<string, any>} */
    const st = { color: lk.color, level: this.level0 + this.v * 0.0035 };
    if (this.hasTurbidity) st.turbidity = lk.turbidity;
    sc.set(a.flask, st, over);
    if (a.meter && this.y) sc.set(a.meter, { reading: this.y(this.v).toFixed(2) });
    if (this.y && a.graph) {
      this.r.graph = {
        title: a.graph.title,
        xLabel: tr('Volume of titrant added / mL', '加入滴定液的體積 / mL'),
        yLabel: a.graph.yLabel,
        series: [{ points: this.points, mode: 'line' }],
        xRange: [0, Math.ceil(Math.max(this.veq * 1.4, this.target) / 5) * 5],
        yRange: a.graph.yRange,
      };
      this.r.emit('graph', this.r.graph);
    }
    this.r.emit('titration', this);
  }

  deliver(dv) {
    if (this.state !== 'running' || dv <= 0) return;
    const max = this.mode === 'volume' ? this.target : this.cap - this.startReading;
    const before = this.v;
    this.v = Math.min(max, this.v + dv);
    if (this.v <= before) {
      this.flow(0);
      if (this.mode !== 'volume') this.r.toast('warn', tr('The burette is empty. Refill it and repeat the titration.', '滴定管已經空了。重新裝滿後再滴定一次。'));
      return;
    }
    if (this.needSwirl) {
      // a flask that is being swirled mixes as the titrant arrives; left standing, very little spreads
      if (performance.now() < this.swirlUntil) this.vm = this.v;
      else this.vm += (this.v - before) * 0.1;
    }
    const flask = this.r.scene.item(this.a.flask);
    const unmixed = this.unmixed;
    if (flask && this.mode === 'endpoint' && (unmixed || (this.v < this.veq && this.veq - this.v < 2.5))) {
      flask.s.blush = 1;
      flask.s.blushColor = this.endColor;
      flask.s.blushHold = unmixed || this.veq - this.v < 0.45;
      // titrant that has not been mixed in sits where it landed until the flask is swirled
      flask.s.blushKeep = unmixed;
    }
    if (this.y && this.a.graph) {
      const last = this.points[this.points.length - 1];
      if (!last || this.v - last[0] >= 0.045) this.points.push([this.v, this.y(this.v)]);
    }
    this.sync();
    if (this.mode === 'volume' && this.v >= this.target - 1e-9) this.complete('');
  }

  /** Open the tap: mL per second (0 closes it). */
  flow(rate) {
    this.rate = this.state === 'running' ? rate : 0;
    this.r.scene.set(this.a.burette, { flow: this.rate > 1 ? 1 : this.rate > 0 ? 0.35 : 0 });
    if (this.rate > 0 && !this.timer) {
      let last = performance.now();
      this.timer = setInterval(() => {
        const now = performance.now();
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        this.deliver(this.rate * dt);
      }, 33);
    } else if (this.rate <= 0 && this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  drop() {
    if (this.state !== 'running') return;
    sfx('drop');
    this.r.scene.set(this.a.burette, { flow: 0.3 });
    this.r.scene.set(this.a.burette, { flow: 0 }, 0, 0.22);
    this.deliver(0.05);
  }

  /** Titrant has gone in that the flask as a whole has not seen yet. */
  get unmixed() {
    return this.needSwirl && this.v - this.vm > 0.02;
  }

  swirl() {
    if (this.state !== 'running') return;
    const sc = this.r.scene;
    sc.set(this.a.flask, { stir: 1 }, 0.2);
    sc.set(this.a.flask, { stir: 0 }, 0.7, this.needSwirl ? 2.5 : 0.7);
    const f = sc.item(this.a.flask);
    if (f) {
      f.s.blush = 0;
      f.s.blushHold = false;
      f.s.blushKeep = false;
    }
    if (!this.needSwirl) return;
    if (!sc.instant) sfx('glug');
    this.swirlUntil = performance.now() + 3200;
    this.vm = this.v;
    this.sync(0.45);
  }

  /** Student says the endpoint (or target) has been reached. */
  judge() {
    if (this.state !== 'running') return;
    this.flow(0);
    const r = this.r;
    if (this.unmixed) {
      // nobody can judge a colour in a flask that has not been mixed
      this.swirl();
      return void r.toast('warn', tr('Swirl before you decide. The flask had not been mixed, so its colour was behind what is really in it. Look again.', '先搖晃再判斷。錐形瓶還沒混勻，你看到的顏色落後於實際的情況。再看一次。'));
    }
    const d = this.v - this.target;
    if (this.mode === 'fraction') {
      const win = Math.max(this.tol, 0.07 * this.veq);
      if (d < -win) return void this.soft(tr(`Not far enough yet. Keep going until the solution is ${this.a.until?.label || 'the right shade'}.`, zh`加得還不夠。繼續加，直到溶液變成${this.a.until?.label || '該有的顏色'}。`));
      if (this.v >= this.veq - 0.02) return void this.over(this.v - this.veq, tr('You ran straight through the endpoint.', '你直接滴過終點了。'));
      return void this.complete(d > win ? tr('A little further than ideal, but still short of the endpoint.', '比理想的位置多加了一點，但還沒到終點。') : '');
    }
    if (d < -0.02) return void this.soft(tr('No permanent colour change yet. Keep adding titrant, swirling as you go.', '顏色還沒有持久的變化。繼續加入滴定液，邊加邊搖晃。'));
    if (d <= this.tol) {
      r.toast('ok', tr(`Endpoint judged within ${Math.max(0.01, d).toFixed(2)} mL. Excellent technique.`, `你判斷的終點誤差在 ${Math.max(0.01, d).toFixed(2)} mL 以內，技巧很好。`));
      return void this.complete('');
    }
    if (d <= this.tol * 3 + 0.25) {
      r.penalise(4);
      r.toast('warn', tr(`Slightly overshot, by about ${d.toFixed(2)} mL. Acceptable, but add single drops near the end next time.`, `稍微滴過頭了，大約多了 ${d.toFixed(2)} mL。還可以接受，但下次接近終點時要一滴一滴地加。`));
      return void this.complete(tr(`Overshot by ${d.toFixed(2)} mL.`, `滴過頭 ${d.toFixed(2)} mL。`));
    }
    this.over(d, '');
  }

  soft(text) {
    this.r.penalise(2);
    this.r.toast('warn', text);
  }

  over(d, lead) {
    this.failed++;
    this.overshoot = d;
    this.state = 'overshot';
    this.r.mistakes++;
    this.r.penalise(8);
    sfx('error');
    this.r.toast('bad', tr(`${lead ? lead + ' ' : ''}Overshot by ${d.toFixed(2)} mL, so this titre is too large. In the lab you would refill and repeat.`, `${lead}滴過頭 ${d.toFixed(2)} mL，所以這次的滴定體積偏大。在實驗室裡，這時要重新裝滿滴定管再做一次。`));
    this.r.emit('titration', this);
  }

  /** Refill and start again. */
  reset() {
    this.flow(0);
    this.v = this.v0;
    this.vm = this.v0;
    this.swirlUntil = 0;
    this.points = [];
    this.state = 'running';
    const f = this.r.scene.item(this.a.flask);
    if (f) f.s.blush = 0;
    this.sync();
    this.r.toast('info', tr('Burette refilled and a fresh sample prepared. Go slowly near the endpoint.', '滴定管已重新裝滿，也換上了新的待測溶液。接近終點時要放慢速度。'));
  }

  /** Keep the overshot result and move on. */
  accept() {
    if (this.state !== 'overshot') return;
    this.complete(tr(`Overshot by ${this.overshoot.toFixed(2)} mL; result kept.`, `滴過頭 ${this.overshoot.toFixed(2)} mL；保留這次的結果。`));
  }

  writeRecords() {
    const a = this.a;
    const r = this.r;
    if (this.mode !== 'volume') {
      if (!a.continued) r.record({ label: tr('Initial burette reading', '滴定管初讀數'), value: Number(this.startReading.toFixed(2)), unit: 'mL' }, true);
      r.record({ label: tr('Final burette reading', '滴定管終讀數'), value: Number(this.reading.toFixed(2)), unit: 'mL' }, true);
    }
    if (this.mode === 'endpoint' || a.recordAs) r.record({ label: a.recordAs || tr('Titre', '滴定體積'), value: Number(this.v.toFixed(2)), unit: 'mL' }, true);
    if (this.mode === 'endpoint') {
      const label = a.recordAs || tr('Titre', '滴定體積');
      const parts = [
        { label: tr('aliquot not exactly on the pipette mark', '吸量管沒有對準刻度線'), d: this.shifts.aliquot },
        { label: tr('extra drops of indicator', '多加的指示劑'), d: this.shifts.indicator },
        { label: tr('where you stopped the burette', '你停下滴定管的位置'), d: this.v - this.veq },
      ].filter((p) => Math.abs(p.d) >= 0.005);
      const o = { label, yours: Number(this.v.toFixed(2)), ref: Number(this.ideal.toFixed(2)), unit: 'mL', digits: 2, refLabel: tr('the exact endpoint', '準確的終點'), parts };
      const i = r.outcomes.findIndex((x) => x.label === label);
      if (i >= 0) r.outcomes[i] = o;
      else r.outcomes.push(o);
    }
  }

  complete(note) {
    this.flow(0);
    if (this.vm !== this.v) {
      this.vm = this.v;
      this.sync(0.4);
    }
    this.state = 'done';
    this.r.lastTitre = this.v;
    this.writeRecords();
    this.r.emit('data', this.r.data);
    const st = this.r.step;
    this.r.setBusy(true);
    const end = this.r.applyEffects(st.effects);
    this.r.scene.after(Math.min(2.5, end) + 0.5, () => this.r.completeStep(st, { note }));
  }

  async autoFinish() {
    // played for the student: the flask is swirled all the way
    this.needSwirl = false;
    const goal = this.mode === 'endpoint' ? this.veq + 0.03 : this.target;
    while (this.state === 'running' && this.v < goal - 1e-6) this.deliver(Math.min(0.5, goal - this.v));
    if (this.state === 'running') this.judge();
    const idx = this.r.index;
    for (let i = 0; i < 200 && this.r.index === idx && !this.r.done; i++) await this.r.scene.wait(0.1);
  }
}

/* ------------------------------------------------------------------ timed runs */

export class TimingSession {
  /**
   * @param {Runner} runner
   * @param {import('../types').TimingAction} a
   */
  constructor(runner, a) {
    this.kind = 'timing';
    this.r = runner;
    this.a = a;
    this.real = a.realSeconds ?? clamp(a.seconds / 8, 4, 9);
    this.tol = a.tolerance ?? 0.15;
    this.state = 'idle';
    this.t0 = 0;
    /** @type {[number, number][]} */
    this.points = [];
    /** @type {any[]} */
    this.base = [];
    this.result = 0;
  }

  static fullGraph(runner, a) {
    const tr = a.trace;
    const pts = [];
    for (let i = 0; i <= 50; i++) pts.push([(a.seconds * i) / 50, tr.fn((a.seconds * i) / 50)]);
    const base = tr.append && runner.graph && runner.graph.title === tr.title ? runner.graph.series : [];
    return { title: tr.title, xLabel: tr.xLabel, yLabel: tr.yLabel, yRange: tr.yRange, series: [...base, { name: tr.name, color: tr.color, points: pts, mode: 'line' }] };
  }

  get frac() {
    return this.state === 'idle' ? 0 : (this.r.scene.time - this.t0) / this.real;
  }

  /** Simulated seconds on the stopwatch. */
  get sim() {
    return this.state === 'done' ? this.result : this.frac * this.a.seconds;
  }

  start() {
    if (this.state !== 'idle') return;
    const sc = this.r.scene;
    const a = this.a;
    this.state = 'running';
    this.t0 = sc.time;
    this.r.closeIn(this.r.step);
    sfx('beep');
    for (const e of a.during || []) {
      if ('on' in e) sc.apply(e, Math.max(0.2, this.real - (e.delay || 0)));
      else sc.apply(e);
    }
    if (a.trace) this.base = a.trace.append && this.r.graph && this.r.graph.title === a.trace.title ? this.r.graph.series : [];
    this.r.emit('timing', this);
    const poll = () => {
      if (this.state !== 'running') return;
      const f = this.frac;
      this.trace(Math.min(f, 1));
      if (a.auto && f >= 1) return void this.finish(a.seconds, '');
      if (!a.auto && f >= 1 + this.tol + 0.3) {
        this.r.penalise(3);
        this.r.toast('warn', tr('You missed the moment, so the recorded time is too long. Watch the bench, not the clock.', '你錯過了那一刻，所以記錄到的時間偏長。眼睛要看實驗桌，不是看碼錶。'));
        return void this.finish(a.seconds * (1 + this.tol), tr('Stopped late.', '太晚按停。'));
      }
      sc.after(0.07, poll);
    };
    sc.after(0.07, poll);
  }

  trace(f) {
    const tr = this.a.trace;
    if (!tr) return;
    const t = f * this.a.seconds;
    const last = this.points[this.points.length - 1];
    if (!last || t - last[0] >= this.a.seconds / 80) this.points.push([t, tr.fn(t)]);
    this.r.graph = { title: tr.title, xLabel: tr.xLabel, yLabel: tr.yLabel, yRange: tr.yRange, xRange: [0, this.a.seconds], series: [...this.base, { name: tr.name, color: tr.color, points: this.points, mode: 'line' }] };
    this.r.emit('graph', this.r.graph);
  }

  /** Student presses Stop. */
  stop() {
    if (this.state !== 'running' || this.a.auto) return;
    const f = this.frac;
    if (f < 1 - this.tol) {
      this.r.penalise(2);
      this.r.toast('warn', tr(`Too early: it has not happened yet. ${this.a.prompt}`, `太早了：變化還沒出現。${this.a.prompt}`));
      return;
    }
    const late = f > 1 + this.tol;
    if (late) this.r.penalise(2);
    this.finish(this.a.seconds * Math.min(f, 1 + this.tol * 1.6), late ? tr('Stopped a little late.', '按停的時間稍微晚了一點。') : '');
  }

  finish(seconds, note) {
    if (this.state !== 'running') return;
    this.state = 'done';
    const a = this.a;
    this.result = seconds;
    if (a.trace) {
      this.trace(1);
      this.points.push([a.seconds, a.trace.fn(a.seconds)]);
    }
    const value = seconds >= 20 ? Math.round(seconds) : Number(seconds.toFixed(1));
    this.r.record({ label: a.recordAs, value, unit: 's' });
    sfx('beep');
    this.r.emit('timing', this);
    const st = this.r.step;
    this.r.setBusy(true);
    const end = this.r.applyEffects(st.effects);
    this.r.scene.after(Math.min(2.5, end) + 0.6, () => this.r.completeStep(st, { note }));
  }

  async autoRun() {
    this.start();
    const idx = this.r.index;
    await this.r.scene.wait(this.real * 1.02);
    if (!this.a.auto) this.stop();
    for (let i = 0; i < 300 && this.r.index === idx && !this.r.done; i++) await this.r.scene.wait(0.1);
  }
}

/* ------------------------------------------------------------------ at the microscope */

/**
 * A step done at the eyepiece. The session owns no screen: the lab opens the microscope on the bench
 * the runner keeps, hands it the task, and reports back here when the task has been met.
 */
export class ScopeSession {
  /**
   * @param {Runner} runner
   * @param {import('../types').ScopeAction} a
   */
  constructor(runner, a) {
    this.kind = 'scope';
    this.r = runner;
    this.a = a;
    this.task = a.task;
    this.finished = false;
  }

  /** The microscope with this step's slide on it. */
  mount() {
    return this.r.mountSlide(this.a);
  }

  get bench() {
    return this.mount();
  }

  /** What a perfect student would report: the real numbers on the slide where the microscope is now. */
  truth() {
    const t = /** @type {any} */ (this.task);
    const b = this.bench;
    if (t.kind !== 'count') return {};
    const f = inFrame(t, b.scope, b.prep);
    return { count: f.want.length, total: f.all.length };
  }

  /** @param {any} result @returns {import('../types').DataRecord[]} */
  records(result) {
    const t = /** @type {any} */ (this.task);
    if (t.kind !== 'count') return [];
    const out = [{ label: t.recordAs, value: result.count, unit: t.unit || '' }];
    if (t.totalAs) out.push({ label: t.totalAs, value: result.total, unit: t.unit || '' });
    return out;
  }

  /** Something went wrong at the eyepiece. */
  mistake(kind, text) {
    const r = this.r;
    if (r.done) return;
    r.mistakes++;
    r.penalise(kind === 'crack' ? 10 : kind === 'contact' ? 2 : 3);
    sfx('error');
    r.emit('mistake', { type: 'scope', kind, text });
  }

  /** The task has been met. */
  complete(result = {}) {
    if (this.finished || this.r.session !== this) return;
    this.finished = true;
    const r = this.r;
    const st = r.step;
    for (const rec of this.records(result)) r.record(rec);
    r.setBusy(true);
    const end = r.applyEffects(st.effects);
    r.scene.after(Math.min(1.2, st.settle ?? end) + 0.5, () => r.completeStep(st));
  }

  async auto() {
    const b = this.mount();
    autoView(this.task, b.scope, b.prep);
    const idx = this.r.index;
    this.r.emit('eyepiece', this);
    this.complete(this.truth());
    for (let i = 0; i < 100 && this.r.index === idx && !this.r.done; i++) await this.r.scene.wait(0.1);
  }
}
