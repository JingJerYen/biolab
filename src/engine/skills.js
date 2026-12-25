// @ts-check
// Hands-on technique. A step that says "add 25 mL" or "add 3 drops" is not finished by one click:
// the student controls the bottle, dropper, spatula, pipette or flame, and how well they do it is
// graded and has consequences. Every experiment gets this from its existing step definitions.
import { tr, sourcesOf } from '../lang.js';
import { loop, sfx } from './audio.js';
import { liveAdd, livePour, liveStir, liveDraw } from './actors.js';
import { clamp } from './color.js';
import { parseAmount } from './live.js';

export { parseAmount };

/** @typedef {'great' | 'ok' | 'bad'} Grade */
/** @typedef {{grade: Grade, say: string, actual: string}} Verdict */

const NARROW = new Set(['testTube', 'boilingTube', 'burette', 'volumetric', 'cylinder', 'vial', 'cuvette', 'sepFunnel']);
const HEATERS = new Set(['burner', 'spiritBurner', 'hotplate']);
const STIRRERS = new Set(['glass-rod', 'stirrer']);

/**
 * Which hands-on operation, if any, a step calls for.
 * @param {import('./runner.js').Runner} runner
 * @param {import('../types').Step} st
 */
export function skillFor(runner, st) {
  const a = /** @type {any} */ (st.action);
  const sc = runner.scene;
  if (a.type === 'add') {
    const r = runner.reagents.get(a.reagent);
    const target = sc.item(a.to);
    if (!r || !target) return null;
    const amt = parseAmount(a.amount);
    if (!amt) return null;
    const how = a.mode || r.form;
    const kind = target.def.kind;
    if (amt.type === 'fill') return how === 'solution' || how === 'liquid' || how === 'pour' ? { kind: 'meniscus', when: 'after', lower: kind === 'burette', amt } : null;
    if (amt.type === 'drops') return { kind: 'count', when: 'before', then: 'fire', tool: 'drops', amt };
    if (amt.type === 'scoops') return how === 'powder' || how === 'solid' ? { kind: 'count', when: 'before', then: 'fire', tool: 'powder', amt } : null;
    if (amt.type === 'mass') return how === 'powder' || how === 'solid' ? { kind: 'weigh', when: 'before', then: 'fire', amt } : null;
    if (amt.type === 'volume') {
      if (how === 'pipette' || (amt.decimals > 0 && (how === 'solution' || how === 'liquid'))) return { kind: 'meniscus', when: 'before', then: 'animate', lower: true, pipette: true, amt };
      if (how === 'solution' || how === 'liquid' || how === 'pour') return { kind: 'pour', when: 'before', then: 'fire', amt, narrow: NARROW.has(kind) };
    }
    return null;
  }
  if (a.type === 'pour') {
    const from = sc.item(a.from);
    const to = sc.item(a.to);
    if (!from || !to || !from.kind.vessel || from.parent === a.to) return null;
    return { kind: 'transfer', when: 'before', then: 'wait', narrow: NARROW.has(to.def.kind) || to.def.kind === 'filtration' };
  }
  // a rod or stirrer that the title says is for stirring (not for testing a drop on a cold rod)
  if (a.type === 'use' && STIRRERS.has(a.tool)) {
    const it = sc.item(a.on);
    const title = (sourcesOf(st.title)[0] || st.title).toLowerCase();
    if (it && it.kind.vessel && /stir|mix|dissolv/.test(title)) return { kind: 'stir', when: 'before', then: 'wait', gentle: /gentl/.test(title) };
  }
  // topping a volumetric flask up to its mark with a dropper
  if (a.type === 'use' && a.skill === 'mark') return { kind: 'meniscus', when: 'after', lower: false, amt: { type: 'fill' } };
  if (a.type === 'tap' || a.type === 'use') {
    // a step that lights a burner or switches a hotplate on is followed by controlling the heat
    for (const e of st.effects || []) {
      if (!('on' in e) || !(Number(e.set.on) > 0)) continue;
      const it = sc.item(e.on);
      if (it && HEATERS.has(it.def.kind) && !(it.s.on > 0.02)) {
        const title = (sourcesOf(st.title)[0] || st.title).toLowerCase();
        const band = /strong|roar|red heat|vigorous/.test(title) ? [0.74, 0.94] : /gentl|warm|low/.test(title) ? [0.32, 0.54] : [0.5, 0.72];
        return { kind: 'heat', when: 'after', heater: e.on, final: e.set.on, band, flame: it.def.kind !== 'hotplate' };
      }
    }
  }
  return null;
}

/** @param {import('./runner.js').Runner} runner @param {import('../types').Step} st @param {any} spec */
export function makeSkill(runner, st, spec) {
  switch (spec.kind) {
    case 'pour': return new PourSkill(runner, st, spec);
    case 'transfer': return new TransferSkill(runner, st, spec);
    case 'count': return new CountSkill(runner, st, spec);
    case 'weigh': return new WeighSkill(runner, st, spec);
    case 'meniscus': return new MeniscusSkill(runner, st, spec);
    case 'stir': return new StirSkill(runner, st, spec);
    default: return new HeatSkill(runner, st, spec);
  }
}

const num = (v, d) => v.toFixed(d);

/* ------------------------------------------------------------------ shared machinery */

class Skill {
  /** @param {import('./runner.js').Runner} runner @param {import('../types').Step} st @param {any} spec */
  constructor(runner, st, spec) {
    this.skill = true;
    this.kind = /** @type {string} */ (spec.kind);
    this.r = runner;
    this.st = st;
    this.spec = spec;
    this.a = /** @type {any} */ (st.action);
    this.state = 'running';
    /** Times the operation had to be started again. */
    this.fails = 0;
    /** Something went wrong on the way (a splash, a boil-over): the best grade is then "ok". */
    this.slips = 0;
    this.idle = 0;
    /** @type {any} */
    this.timer = null;
    /** @type {any} */
    this.live = null;
    /** What the notebook says about how it went. */
    this.note = '';
    this.fired = false;
    this.perfect = false;
  }

  /** Called once the dock is on screen. */
  begin() {
    let last = performance.now();
    this.timer = setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (this.state !== 'running') return;
      this.tick(dt);
      this.r.emit('skill', this);
    }, 33);
  }

  /** @param {number} _dt */
  tick(_dt) {}

  hold(live) {
    this.live = live;
    this.r.scene.live.push(live);
  }

  letGo() {
    const sc = this.r.scene;
    if (this.live) {
      this.live.end && this.live.end();
      sc.live = sc.live.filter((l) => l !== this.live);
      this.live = null;
    }
  }

  quiet() {
    loop('pour', 0);
    loop('trickle', 0);
    loop('sizzle', 0);
  }

  /** Stop everything this operation started. */
  close() {
    clearInterval(this.timer);
    this.timer = null;
    this.quiet();
    this.letGo();
  }

  /** A slip on the way: costs a little, and is remembered when the result is graded. */
  slip(text, cost = 2) {
    this.slips++;
    this.r.penalise(cost);
    this.r.toast('warn', text);
  }

  /** @param {Verdict} v */
  finish(v) {
    if (this.state !== 'running') return;
    if (v.grade === 'great' && this.slips) {
      v = { grade: 'ok', actual: tr(`${v.actual}, with a spill on the way`, `${v.actual}，但中途濺出`), say: tr('The amount is right, but some was splashed on the way.', '量是對的，但過程中濺出了一些。') };
    }
    this.quiet();
    this.r.skillDone(this, v);
  }

  /** What was really delivered, for the rest of the experiment to work with. @returns {any} */
  get measured() {
    return null;
  }

  /** Start the operation again with fresh material. */
  reset() {
    this.state = 'running';
    this.idle = 0;
    this.slips = 0;
  }

  /** What a perfect student would do. Used by tests and demos. */
  async auto() {
    // played for the student: exactly the amount the method asks for
    this.perfect = true;
    this.finish({ grade: 'great', say: '', actual: this.targetText });
    const idx = this.r.index;
    for (let i = 0; i < 300 && this.r.index === idx && !this.r.done; i++) await this.r.scene.wait(0.1);
  }

  get targetText() {
    return this.a.amount || '';
  }
}

/**
 * Pouring is worked on the bench itself: a press on what is held tips it (a gentle stream), dragging the
 * finger away tips it further, letting go stands it upright again.
 * @param {any} s a skill with setTilt()
 */
function workOnBench(s) {
  const GENTLE = 0.58;
  s.onBench = true;
  const L = s.live;
  L.cue = s.benchCue;
  L.press = () => {
    L.pressed = true;
    L.cue = '';
    s.setTilt(GENTLE);
  };
  L.drag = (/** @type {number} */ dx, /** @type {number} */ dy) => s.setTilt(GENTLE + (1 - GENTLE) * clamp(Math.hypot(dx, dy) / 120));
  L.release = () => {
    L.pressed = false;
    s.setTilt(0);
  };
  s.showMeter();
}

/** Raise the level of the receiving vessel in step with what has been delivered. */
class Rising extends Skill {
  constructor(runner, st, spec) {
    super(runner, st, spec);
    const it = runner.scene.item(this.a.to);
    this.vessel = it;
    this.level0 = it && typeof it.s.level === 'number' ? it.s.level : 0;
    const eff = (st.effects || []).find((e) => 'on' in e && e.on === this.a.to && typeof e.set.level === 'number');
    /** Level the step ends at, when the experiment says so. */
    this.level1 = eff && 'on' in eff ? /** @type {number} */ (eff.set.level) : null;
  }

  /** @param {number} frac delivered / target */
  rise(frac) {
    if (!this.vessel || this.level1 == null || this.level1 <= this.level0) return;
    this.vessel.s.level = Math.min(0.97, this.level0 + (this.level1 - this.level0) * frac);
  }
}

/* ------------------------------------------------------------------ pouring from a bottle */

export class PourSkill extends Rising {
  constructor(runner, st, spec) {
    super(runner, st, spec);
    const amt = spec.amt;
    this.target = amt.value;
    this.unit = amt.unit;
    this.great = amt.about ? 0.12 : 0.08;
    this.okay = amt.about ? 0.3 : 0.2;
    this.dp = this.target < 10 ? 1 : this.target < 100 ? 1 : 0;
    this.v = 0;
    this.tilt = 0;
    this.fast = 0;
    this.glug = 0;
    /** what it is being added from: the bottle, a measuring cylinder, or a dropper */
    this.how = runner.howOf(this.a);
    this.hold(liveAdd(runner.scene, this.a.to, /** @type {any} */ (runner.reagents.get(this.a.reagent)), this.how));
    workOnBench(this);
  }

  get benchTip() {
    return this.how === 'drops'
      ? tr(`Press and hold the dropper on the bench to squeeze it; drag away to squeeze harder. Let go at ${this.targetText}.`, `按住實驗桌上的滴管就會擠出溶液，往外拖擠得更用力。到 ${this.targetText} 就放開。`)
      : tr(`Press and hold the ${this.how === 'cylinder' ? 'measuring cylinder' : 'bottle'} on the bench to pour; drag away to tilt it further. Let go at ${this.targetText}.`, `按住實驗桌上的${this.how === 'cylinder' ? '量筒' : '瓶子'}就會倒出，往外拖傾斜更多。到 ${this.targetText} 就放開。`);
  }

  get benchCue() {
    return this.how === 'drops' ? tr('Hold to squeeze', '按住擠出') : tr('Hold to pour', '按住倒出');
  }

  showMeter() {
    if (!this.live) return;
    this.live.meter = {
      text: `${num(this.v, this.dp)} / ${this.fmt(this.target)}`,
      frac: this.v / this.target / 1.6, lo: (1 - this.great) / 1.6, hi: (1 + this.great) / 1.6,
      over: this.v > this.target * (1 + this.great),
    };
  }

  /** Tilt of the bottle, 0 (upright) to 1. */
  setTilt(x) {
    if (this.state !== 'running') return;
    if (x > 0 && this.tilt === 0) sfx('clink');
    this.tilt = clamp(x);
  }

  get rate() {
    // nothing runs until the bottle is tilted past the lip; after that the stream thickens quickly
    return Math.pow(clamp((this.tilt - 0.2) / 0.8), 1.7);
  }

  tick(dt) {
    const f = this.rate;
    this.live.tilt += (this.tilt - this.live.tilt) * Math.min(1, dt * 14);
    this.live.flow = f;
    this.showMeter();
    loop('pour', f > 0 ? 0.35 + f * 0.65 : 0, 0.8 + f * 0.7);
    if (f > 0) {
      this.idle = 0;
      this.v = Math.min(this.target * 1.9, this.v + f * (this.target / 0.95) * dt);
      this.live.fill = Math.max(0.15, 1 - this.v / (this.target * 3));
      this.rise(this.v / this.target);
      this.glug += dt * (0.6 + f * 2.4);
      if (this.glug > 1 && f > 0.3) {
        this.glug = 0;
        sfx('glug');
      }
      const limit = this.spec.narrow ? 0.62 : 0.88;
      this.fast = f > limit ? this.fast + dt : Math.max(0, this.fast - dt * 2);
      if (this.fast > 0.3) {
        this.fast = -1.2;
        this.splash();
      }
      return;
    }
    this.idle += dt;
    const d = this.v / this.target - 1;
    // once enough is in, standing the bottle upright is the student saying "that is it"
    if (this.v > 0 && this.idle > 0.75 && d >= -this.great) this.judge();
  }

  splash() {
    const sc = this.r.scene;
    const m = sc.mouthOf(this.a.to);
    sc.burst(m.x, m.y, /** @type {any} */ (this.r.reagents.get(this.a.reagent)).color, { n: 16, speed: 170 });
    sfx('splash');
    this.v *= 0.93;
    this.slip(this.spec.narrow
      ? tr('Too fast for such a narrow mouth: it splashes back out. Pour slowly down the inside of the glass.', '開口這麼窄，倒得太快，液體濺出來了。要沿著內壁慢慢倒。')
      : tr('Poured too fast: it splashes. Tilt the bottle less.', '倒得太快，液體濺出來了。瓶子不要傾斜那麼多。'));
  }

  fmt(v) {
    return `${num(v, this.dp)} ${this.unit}`;
  }

  /** The student says that is enough (or stopped pouring). */
  get measured() {
    return { value: Number(this.v.toFixed(this.target >= 20 ? 0 : 1)), target: this.target };
  }

  judge() {
    if (this.state !== 'running') return;
    const d = this.v / this.target - 1;
    const got = this.fmt(this.v);
    if (d < -this.okay) return void this.r.toast('warn', tr(`Only ${got} so far. Keep pouring: the step needs ${this.targetText}.`, `目前只倒了 ${got}。繼續倒：這個步驟需要 ${this.targetText}。`));
    if (Math.abs(d) <= this.great) return void this.finish({ grade: 'great', actual: got, say: tr(`${got}: a clean, accurate pour.`, `${got}：倒得又穩又準。`) });
    if (d < 0) return void this.finish({ grade: 'ok', actual: got, say: tr(`${got} is a little short of ${this.targetText}. Usable, but less than the method asks for.`, `${got}，比 ${this.targetText} 少了一點。還能用，但比步驟要求的少。`) });
    if (d <= this.okay) return void this.finish({ grade: 'ok', actual: got, say: tr(`${got} is a little more than ${this.targetText}. Stop tilting earlier next time.`, `${got}，比 ${this.targetText} 多了一點。下次早一點把瓶子扶正。`) });
    this.finish({ grade: 'bad', actual: got, say: tr(`${got} went in instead of ${this.targetText}: far too much.`, `倒進了 ${got}，而不是 ${this.targetText}：多太多了。`) });
  }

  reset() {
    super.reset();
    this.v = 0;
    this.tilt = 0;
    this.live.fill = 1;
    this.live.pressed = false;
    this.live.cue = this.benchCue;
    this.showMeter();
    if (this.vessel) this.vessel.s.level = this.level0;
  }

  close() {
    this.rise(1);
    super.close();
  }
}

/* ------------------------------------------------------------------ tipping one vessel into another */

export class TransferSkill extends Skill {
  constructor(runner, st, spec) {
    super(runner, st, spec);
    this.p = 0;
    this.tilt = 0;
    this.fast = 0;
    this.glug = 0;
    this.end = 0;
    /** Seconds since the first liquid left the vessel. */
    this.t = 0;
    this.hold(livePour(runner.scene, this.a.from, this.a.to));
    workOnBench(this);
  }

  get benchTip() {
    return tr('Press and hold the vessel on the bench to tip it; drag away to tip it further. Keep a steady stream until it is empty: too far over and it splashes.', '按住實驗桌上的容器就會傾倒，往外拖傾斜更多。保持穩定的水流直到倒完：傾斜過頭會濺出來。');
  }

  get benchCue() {
    return tr('Hold to pour', '按住倒出');
  }

  showMeter() {
    if (this.live) this.live.meter = { text: `${Math.round(this.p * 100)} %`, frac: this.p, lo: 0.985, hi: 1, over: false };
  }

  setTilt(x) {
    if (this.state !== 'running') return;
    this.tilt = clamp(x);
  }

  get rate() {
    return Math.pow(clamp((this.tilt - 0.2) / 0.8), 1.7);
  }

  tick(dt) {
    const f = this.rate;
    this.live.tilt += (this.tilt - this.live.tilt) * Math.min(1, dt * 12);
    this.live.flow = f;
    this.showMeter();
    loop('pour', f > 0 ? 0.35 + f * 0.65 : 0, 0.8 + f * 0.7);
    if (this.p > 0) this.t += dt;
    if (f <= 0) return;
    this.p = Math.min(1, this.p + f * dt / 1.5);
    if (!this.fired && this.p > 0.12) {
      // from here on the experiment's own effects move the liquid across
      this.fired = true;
      this.end = this.r.applyEffects(this.st.effects);
    }
    this.glug += dt * (0.6 + f * 2.4);
    if (this.glug > 1 && f > 0.3) {
      this.glug = 0;
      sfx('glug');
    }
    const limit = this.spec.narrow ? 0.6 : 0.85;
    this.fast = f > limit ? this.fast + dt : Math.max(0, this.fast - dt * 2);
    if (this.fast > 0.3) {
      this.fast = -1.2;
      const sc = this.r.scene;
      const m = sc.mouthOf(this.a.to);
      const src = sc.item(this.a.from);
      sc.burst(m.x, m.y, src ? src.s.color : '#cfe8ff', { n: 16, speed: 170 });
      sfx('splash');
      this.slip(tr('Poured too fast: some splashes out and is lost. Tip the vessel more gently.', '倒得太快，有些液體濺出去損失掉了。容器要傾斜得緩一點。'));
    }
    if (this.p >= 1) {
      this.finish(this.slips
        ? { grade: 'ok', actual: tr('some lost in a splash', '濺出損失了一些'), say: tr('Transferred, but with some lost in the splash: that lowers your yield.', '已倒入，但濺出損失了一些，產率會因此降低。') }
        : { grade: 'great', actual: tr('all transferred', '完全倒入'), say: '' });
    }
  }

  get targetText() {
    return tr('pour it all across', '全部倒入');
  }

  /** The fraction that arrived, and how long the pour took. */
  get measured() {
    return { value: Math.max(0.6, 1 - 0.05 * this.slips), target: 1, time: this.t };
  }

  async auto() {
    if (!this.fired) {
      this.fired = true;
      this.end = this.r.applyEffects(this.st.effects);
    }
    await super.auto();
  }
}

/* ------------------------------------------------------------------ stirring */
/** Hand speed, in pad half-widths per second, that mixes without throwing liquid out. */
export const STIR = { lo: 2, hi: 10, max: 14 };

export class StirSkill extends Skill {
  constructor(runner, st, spec) {
    super(runner, st, spec);
    this.p = 0;
    /** What the hand is doing right now, and the smoothed speed the liquid feels. */
    this.raw = 0;
    this.speed = 0;
    this.fast = 0;
    this.end = 0;
    /** A keyboard stroke keeps the hand moving for this long. */
    this.kick = 0;
    /** Seconds since the rod first moved. */
    this.t = 0;
    this.vessel = runner.scene.item(this.a.on);
    this.keepStir = (st.effects || []).some((e) => 'on' in e && e.on === this.a.on && 'stir' in e.set);
    this.hold(liveStir(runner.scene, this.a.on));
  }

  /**
   * The hand moved the rod.
   * @param {number} x across the vessel, −1 … 1
   * @param {number} y −1 … 1
   * @param {number} speed pad half-widths per second
   */
  move(x, y, speed) {
    if (this.state !== 'running') return;
    this.live.x = Math.max(-1, Math.min(1, x));
    this.live.y = Math.max(-1, Math.min(1, y));
    this.raw = Math.min(30, speed);
  }

  /** One steady stroke, for the keyboard. */
  stroke() {
    if (this.state !== 'running') return;
    this.live.x = this.live.x > 0 ? -0.8 : 0.8;
    this.raw = 6;
    this.kick = 0.45;
  }

  tick(dt) {
    this.speed += (this.raw - this.speed) * Math.min(1, dt * 7);
    // a hand that stops sends no more movement: its speed dies away by itself
    if (this.kick > 0) this.kick -= dt;
    else this.raw *= Math.pow(0.004, dt);
    const v = this.speed;
    if (this.vessel) this.vessel.s.stir = clamp(v / STIR.hi);
    if (v > 0.4 || this.p > 0) this.t += dt;
    if (v >= STIR.lo && v <= STIR.hi) this.p = Math.min(1, this.p + dt / 3);
    if (!this.fired && this.p > 0.1) {
      // from here on the experiment's own effects show what the stirring does
      this.fired = true;
      this.end = this.r.applyEffects(this.st.effects);
    }
    this.fast = v > STIR.hi ? this.fast + dt : Math.max(0, this.fast - dt * 2);
    if (this.fast > 0.45) {
      this.fast = -1;
      const sc = this.r.scene;
      const m = sc.mouthOf(this.a.on);
      sc.burst(m.x, m.y, this.vessel ? this.vessel.s.color : '#cfe8ff', { n: 14, speed: 150 });
      sfx('splash');
      sfx('clink');
      this.slip(tr('Stirred too hard: some of the liquid is thrown out. Slow, even strokes are enough.', '攪拌得太猛，有些液體被甩出來了。緩慢而均勻地攪拌就夠了。'));
    }
    if (this.p >= 1) {
      this.finish(this.slips
        ? { grade: 'ok', actual: tr('stirred too hard: some splashed out', '攪拌太猛，濺出了一些'), say: tr('Mixed, but some of the liquid was splashed out on the way.', '已經混勻，但過程中濺出了一些液體。') }
        : { grade: 'great', actual: tr('evenly stirred', '攪拌均勻'), say: '' });
    }
  }

  get targetText() {
    return tr('stir steadily', '穩定攪拌');
  }

  /** The fraction of the liquid still in the vessel, and how long the stirring took. */
  get measured() {
    return { value: Math.max(0.7, 1 - 0.04 * this.slips), target: 1, time: this.t };
  }

  async auto() {
    if (!this.fired) {
      this.fired = true;
      this.end = this.r.applyEffects(this.st.effects);
    }
    await super.auto();
  }

  close() {
    if (this.vessel && !this.keepStir) this.r.scene.set(this.a.on, { stir: 0 }, 0.7);
    super.close();
  }
}

/* ------------------------------------------------------------------ drops and spatula measures */

export class CountSkill extends Skill {
  constructor(runner, st, spec) {
    super(runner, st, spec);
    const amt = spec.amt;
    this.drops = spec.tool === 'drops';
    this.target = amt.value;
    this.lo = amt.lo ?? amt.value;
    this.hi = amt.hi ?? amt.value;
    /** How far off still counts as usable. */
    this.slack = Math.max(1, Math.round(this.target * 0.25));
    this.n = 0;
    this.held = -1;
    this.squirt = 0;
    this.hold(liveAdd(runner.scene, this.a.to, /** @type {any} */ (runner.reagents.get(this.a.reagent)), this.drops ? 'drops' : 'powder'));
    // worked on the bench itself: a press on the dropper (or the spatula) is a squeeze
    this.onBench = true;
    this.live.press = () => this.press();
    this.live.release = () => this.release();
    this.live.cue = this.benchCue;
    this.tally();
  }

  get benchTip() {
    return this.drops
      ? tr(`Tap the dropper on the bench: one short tap, one drop (${this.targetText}). Hold it down and the liquid runs in as a stream.`, `點實驗桌上的滴管：點一下滴一滴（${this.targetText}）。按住不放，溶液會變成一道水流衝進去。`)
      : tr(`Tap the spatula on the bench: each tap tips in one level measure (${this.targetText}).`, `點實驗桌上的藥匙：每點一下加入一平匙（${this.targetText}）。`);
  }

  get benchCue() {
    return this.drops ? tr('Tap: one drop', '點一下滴一滴') : tr('Tap: one measure', '點一下加一匙');
  }

  /** The count shown beside the dropper. */
  tally() {
    if (this.live) this.live.count = { n: this.n, of: this.lo === this.hi ? String(this.lo) : `${this.lo}–${this.hi}`, over: this.n > this.hi };
  }

  one() {
    this.n++;
    this.idle = 0;
    if (this.drops) {
      this.live.drop();
      this.live.fill = Math.max(0.2, 1 - this.n * 0.06);
      sfx('drop');
    } else {
      this.live.scatter(10);
      this.live.tilt = 1;
      sfx('grains');
    }
    this.tally();
  }

  /** The teat is squeezed (or the spatula tipped). Holding it down keeps the liquid coming. */
  press() {
    if (this.state !== 'running' || this.held >= 0) return;
    this.held = 0;
    this.squirt = 0;
    this.live.pressed = true;
    this.live.cue = '';
    this.one();
  }

  release() {
    this.held = -1;
    if (this.live) {
      this.live.flow = 0;
      this.live.pressed = false;
    }
  }

  tick(dt) {
    if (!this.drops) this.live.tilt = Math.max(0, this.live.tilt - dt * 3);
    if (this.held >= 0) {
      this.held += dt;
      this.idle = 0;
      if (this.held > 0.45) {
        // squeezed too long: it runs out in a stream
        if (this.drops) this.live.flow = 0.6;
        this.squirt += dt;
        if (this.squirt > 0.11) {
          this.squirt = 0;
          this.one();
        }
      }
      return;
    }
    this.idle += dt;
    if (this.n >= this.lo && this.idle > 1.15) this.judge();
  }

  get measured() {
    return { value: this.n, target: this.lo, hi: this.hi, drops: !!this.drops };
  }

  word(n) {
    return this.drops ? tr(`${n} drop${n === 1 ? '' : 's'}`, `${n} 滴`) : tr(`${n} spatula measure${n === 1 ? '' : 's'}`, `${n} 匙`);
  }

  judge() {
    if (this.state !== 'running') return;
    const n = this.n;
    const got = this.word(n);
    if (n < this.lo - this.slack || n === 0) return void this.r.toast('warn', tr(`Only ${got} so far. The step needs ${this.targetText}.`, `目前只加了 ${got}。這個步驟需要 ${this.targetText}。`));
    if (n >= this.lo && n <= this.hi) return void this.finish({ grade: 'great', actual: got, say: tr(`Exactly ${got}.`, `剛好 ${got}。`) });
    if (n < this.lo) return void this.finish({ grade: 'ok', actual: got, say: tr(`${got} is fewer than the method asks for (${this.targetText}).`, `${got}，比步驟要求的（${this.targetText}）少。`) });
    if (n <= this.hi + this.slack) {
      return void this.finish({
        grade: 'ok', actual: got,
        say: this.drops
          ? tr(`${got} went in, not ${this.targetText}. Squeeze and let go once for each drop.`, `加了 ${got}，不是 ${this.targetText}。每一滴都要輕壓一下就放開。`)
          : tr(`${got} went in, not ${this.targetText}.`, `加了 ${got}，不是 ${this.targetText}。`),
      });
    }
    this.finish({
      grade: 'bad', actual: got,
      say: this.drops
        ? tr(`${got} went in instead of ${this.targetText}: you squeezed the teat for too long and it ran in as a stream.`, `加進了 ${got}，而不是 ${this.targetText}：滴管壓得太久，溶液變成一道水流衝進去了。`)
        : tr(`${got} went in instead of ${this.targetText}: far too much.`, `加進了 ${got}，而不是 ${this.targetText}：多太多了。`),
    });
  }

  reset() {
    super.reset();
    this.n = 0;
    this.held = -1;
    this.live.fill = 1;
    this.live.flow = 0;
    this.live.pressed = false;
    this.live.cue = this.benchCue;
    this.tally();
  }
}

/* ------------------------------------------------------------------ weighing out a solid */

export class WeighSkill extends Skill {
  constructor(runner, st, spec) {
    super(runner, st, spec);
    const amt = spec.amt;
    this.target = amt.value;
    this.exact = !amt.about && amt.decimals >= 2;
    this.great = this.exact ? Math.max(0.01, this.target * 0.012) : this.target * 0.07;
    this.okay = this.exact ? Math.max(0.03, this.target * 0.05) : this.target * 0.2;
    this.dp = Math.max(2, amt.decimals);
    this.m = 0;
    this.tip = 0;
    this.sound = 0;
    this.hold(liveAdd(runner.scene, this.a.to, /** @type {any} */ (runner.reagents.get(this.a.reagent)), 'powder'));
  }

  /** One tap of the spatula: a few grains. */
  tap() {
    if (this.state !== 'running') return;
    this.m += this.target * (0.012 + Math.random() * 0.03);
    this.idle = 0;
    this.live.scatter(4);
    this.live.tilt = 0.6;
    sfx('tick');
  }

  /** Tip the spatula (true) or hold it level (false). */
  tipping(on) {
    if (this.state !== 'running') return;
    this.tip = on ? Math.max(this.tip, 0.01) : 0;
  }

  /** Take a little back out. */
  remove() {
    if (this.state !== 'running' || this.m <= 0) return;
    this.m = Math.max(0, this.m - this.target * (0.03 + Math.random() * 0.05));
    this.idle = 0;
    sfx('tick');
  }

  tick(dt) {
    if (this.tip > 0) {
      // the longer the spatula stays tipped the faster the powder slides off
      this.tip = Math.min(1, this.tip + dt * 0.9);
      this.m += this.target * (0.12 + this.tip * 0.75) * dt;
      this.idle = 0;
      this.live.tilt = 1;
      this.sound += dt;
      if (this.sound > 0.13) {
        this.sound = 0;
        this.live.scatter(5);
        sfx('grains');
      }
      return;
    }
    this.live.tilt = Math.max(0, this.live.tilt - dt * 3);
    this.idle += dt;
    if (this.m > 0 && this.idle > 1.3 && Math.abs(this.m - this.target) <= this.great) this.judge();
  }

  fmt(v) {
    return `${num(v, this.dp)} g`;
  }

  get measured() {
    return { value: Number(this.m.toFixed(Math.max(2, this.spec.amt.decimals || 0))), target: this.target };
  }

  judge() {
    if (this.state !== 'running') return;
    const d = this.m - this.target;
    const got = this.fmt(this.m);
    if (Math.abs(d) <= this.great) {
      sfx('beep');
      return void this.finish({ grade: 'great', actual: got, say: tr(`${got} on the balance: accurately weighed.`, `天平讀數 ${got}：秤得很準。`) });
    }
    if (Math.abs(d) <= this.okay) {
      return void this.finish({ grade: 'ok', actual: got, say: d > 0
        ? tr(`${got} is slightly more than ${this.targetText}. In the lab, record the mass you actually used.`, `${got}，比 ${this.targetText} 稍多。在實驗室裡，要記錄實際使用的質量。`)
        : tr(`${got} is slightly less than ${this.targetText}. In the lab, record the mass you actually used.`, `${got}，比 ${this.targetText} 稍少。在實驗室裡，要記錄實際使用的質量。`) });
    }
    this.r.toast('warn', d > 0
      ? tr(`${got} is too much. Take a little out and try again.`, `${got} 太多了。取出一些再試。`)
      : tr(`${got} is not enough yet. Add more.`, `${got} 還不夠。再加一些。`));
  }

  reset() {
    super.reset();
    this.m = 0;
  }
}

/* ------------------------------------------------------------------ bringing a meniscus to the mark */

export class MeniscusSkill extends Skill {
  constructor(runner, st, spec) {
    super(runner, st, spec);
    this.pipette = !!spec.pipette;
    /** Liquid can be let back out (pipette, burette tap); a volumetric flask cannot be un-filled. */
    this.lower = !!spec.lower;
    /** Height of the bottom of the meniscus above the mark, in mm. */
    this.h = this.pipette ? -26 : -15;
    this.h0 = this.h;
    this.dir = 0;
    this.speed = 0;
    const r = /** @type {any} */ (runner.reagents.get(this.a.reagent));
    this.color = r ? r.color : '#cfe8ff';
    if (this.pipette) {
      this.hold(liveDraw(runner.scene, this.a.to, r));
      if (this.live.extent) runner.scene.resize();
    }
  }

  /** +1 fills, −1 lets liquid out, 0 stops. */
  move(dir) {
    if (this.state !== 'running') return;
    if (dir < 0 && !this.lower) return;
    this.dir = dir;
    this.speed = 0;
  }

  /** A single drop in (or touched off). */
  nudge(dir) {
    if (this.state !== 'running' || (dir < 0 && !this.lower)) return;
    this.h += dir * 0.35;
    sfx('drop');
  }

  tick(dt) {
    if (this.dir) {
      // the level speeds up the longer the control is held: the last few millimetres need short touches
      this.speed = Math.min(1, this.speed + dt * 1.6);
      const top = this.dir > 0 ? (this.pipette ? 17 : 9) : 5;
      this.h += this.dir * (1.2 + top * this.speed) * dt;
      loop('trickle', 0.5 + this.speed * 0.5);
    } else loop('trickle', 0);
    this.h = Math.max(this.h0, this.h);
    if (this.live) {
      this.live.fill = clamp((this.h - this.h0) / -this.h0);
      this.live.flow = this.dir < 0 ? 1 : 0;
    }
    if (this.pipette && this.h > 13) {
      this.dir = 0;
      this.finish({ grade: 'bad', actual: tr('into the filler', '吸進安全吸球'), say: tr('You drew the liquid right up into the pipette filler. The filler is now contaminated and has to be cleaned.', '你把溶液一路吸進安全吸球裡了。吸球受到污染，必須清洗。') });
    }
    if (!this.lower && this.h > 9) {
      this.dir = 0;
      this.judge();
    }
  }

  /** A pipette reports the volume it delivered; a mark that is filled to reports the height above it, in mm. */
  get measured() {
    const amt = this.spec.amt;
    if (this.pipette && amt && amt.value) return { value: amt.value * (1 + 0.0008 * this.h), target: amt.value, pipette: true, h: this.h };
    return { value: this.h, target: 0, fill: true, h: this.h };
  }

  judge() {
    if (this.state !== 'running') return;
    this.dir = 0;
    loop('trickle', 0);
    const h = this.h;
    const mm = `${num(Math.abs(h), 1)} mm`;
    if (h < -1.8) return void this.r.toast('warn', tr(`The meniscus is still ${mm} below the mark.`, `彎月面還在刻度線下方 ${mm}。`));
    if (Math.abs(h) <= 0.6) return void this.finish({ grade: 'great', actual: tr('on the mark', '對準刻度線'), say: tr('The bottom of the meniscus sits exactly on the mark.', '彎月面的最低點正好落在刻度線上。') });
    if (Math.abs(h) <= 1.8) {
      return void this.finish({ grade: 'ok', actual: h > 0 ? tr(`${mm} above the mark`, `高於刻度線 ${mm}`) : tr(`${mm} below the mark`, `低於刻度線 ${mm}`), say: h > 0
        ? tr(`The meniscus is ${mm} above the mark, so the volume is slightly too large.`, `彎月面高於刻度線 ${mm}，體積會稍微偏大。`)
        : tr(`The meniscus is ${mm} below the mark, so the volume is slightly too small.`, `彎月面低於刻度線 ${mm}，體積會稍微偏小。`) });
    }
    if (this.lower) return void this.r.toast('warn', tr(`The meniscus is ${mm} above the mark. Let a little out.`, `彎月面高於刻度線 ${mm}。放掉一點。`));
    this.finish({ grade: 'bad', actual: tr(`${mm} above the mark`, `高於刻度線 ${mm}`), say: tr(`You went ${mm} past the mark. Liquid cannot be taken back out without changing the concentration, so the solution has to be made again.`, `超過刻度線 ${mm}。把液體倒掉會改變濃度，所以這瓶溶液必須重新配製。`) });
  }

  reset() {
    super.reset();
    this.h = this.h0;
    this.dir = 0;
    if (this.live) this.live.fill = 0;
  }

  close() {
    if (this.live) this.live.fill = 1;
    super.close();
  }
}

/* ------------------------------------------------------------------ controlling the heat */

export class HeatSkill extends Skill {
  constructor(runner, st, spec) {
    super(runner, st, spec);
    this.band = /** @type {[number, number]} */ (spec.band);
    this.dial = 0.15;
    this.temp = 0.12;
    this.p = 0;
    this.over = 0;
    this.heater = runner.scene.item(spec.heater);
    this.flame = !!spec.flame;
    if (this.heater) this.heater.s.on = 0.3;
  }

  /** Gas tap or power dial, 0–1. */
  setDial(x) {
    if (this.state !== 'running') return;
    this.dial = clamp(x);
  }

  tick(dt) {
    this.temp += (Math.pow(this.dial, 1.15) * 1.12 - this.temp) * dt * 0.75;
    if (this.heater) this.heater.s.on = 0.22 + this.dial * 0.85;
    const [lo, hi] = this.band;
    if (this.temp >= lo && this.temp <= hi) this.p = Math.min(1, this.p + dt / 3.2);
    this.over = this.temp > hi + 0.07 ? this.over + dt : 0;
    loop('sizzle', this.temp > hi ? clamp((this.temp - hi) * 6) : 0);
    if (this.over > 1.1) {
      this.over = 0;
      this.p = 0;
      this.temp -= 0.2;
      const sc = this.r.scene;
      const m = sc.mouthOf(this.spec.heater);
      sc.burst(m.x, m.y - 60, '#fff3d6', { n: 18, speed: 210, up: 2.6 });
      sc.shakeAmt = Math.max(sc.shakeAmt, 0.5);
      sfx('splash');
      sfx('hiss');
      this.slip(this.flame
        ? tr('Too hot: the contents spit. Turn the gas down and bring the heat up gradually.', '溫度太高，內容物噴濺出來了。把瓦斯關小，慢慢把溫度升上去。')
        : tr('Too hot: it bumps and spits. Turn the hotplate down and heat gradually.', '溫度太高，發生突沸噴濺。把加熱板調低，慢慢加熱。'), 3);
    }
    if (this.p >= 1) {
      this.finish(this.slips
        ? { grade: 'ok', actual: tr('overheated on the way', '中途過熱'), say: tr('Heated, but it overheated on the way. Small changes to the dial and patience give a steady temperature.', '加熱完成，但中途過熱了。每次只調一點並耐心等待，溫度才會穩定。') }
        : { grade: 'great', actual: tr('held steady', '溫度穩定'), say: tr('Steady heat, held in the right range.', '火力穩定，溫度一直保持在適當的範圍。') });
    }
  }

  get targetText() {
    return tr('steady heat', '穩定加熱');
  }

  close() {
    if (this.heater) this.r.scene.set(this.spec.heater, { on: this.spec.final }, 0.4);
    super.close();
  }
}
