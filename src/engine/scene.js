// @ts-check
// The lab bench: owns the items, tweens their state, runs the render loop and turns pointer
// gestures into actions ("tap this", "drag this onto that").
import { clamp, css, parseColor } from './color.js';
import { fmtText } from './chem.js';
import { FONT, hashStr, rr } from './draw-util.js';
import { KINDS, portOf } from './kinds.js';
import { COLOR_KEYS, makeFx, STATE0 } from './vessels.js';
import { addActor, clockActor, pourActor, toolActor } from './actors.js';
import { hush, loop } from './audio.js';

export const W = 1000;
export const H = 620;
export const BENCH = 525;

const EASE = {
  linear: (u) => u,
  in: (u) => u * u,
  out: (u) => 1 - (1 - u) * (1 - u),
  inout: (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2),
};

/** Captions on the bench front stack in at most this many rows. */
const MAX_LABEL_ROWS = 6;

export class Scene {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{interactive?: boolean, headroom?: number}} [opts]
   */
  constructor(canvas, opts = {}) {
    this.cv = canvas;
    this.g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
    /** @type {Map<string, any>} */
    this.items = new Map();
    /** @type {any[]} */
    this.roots = [];
    /** @type {any[]} */
    this.drawn = [];
    /** @type {any[]} */
    this.tweens = [];
    /** @type {any[]} */
    this.actors = [];
    /** @type {{at: number, fn: Function}[]} */
    this.timers = [];
    /** Things held on the bench by the student for as long as they like: {draw(g, t), update?(dt, t)}. */
    /** @type {any[]} */
    this.live = [];
    /** Flying droplets and sparks: {x, y, vx, vy, life, age, color, r, glow?}. */
    /** @type {any[]} */
    this.spray = [];
    /** Play the continuous sounds of what is on the bench (off for thumbnails). */
    this.ambient = false;
    /** @type {(() => Record<string, any>) | null} the values that follow the student's measurements */
    this.values = null;
    this.heard = 0;
    this.time = 0;
    this.timeScale = 1;
    /** Apply everything instantly (used when fast-forwarding). */
    this.instant = false;
    this.flash = { color: [255, 255, 255, 1], a: 0 };
    this.shakeAmt = 0;
    /** @type {string | null} */
    this.dropHover = null;
    /** @type {Set<string>} */
    this.pulses = new Set();
    /** @type {((a: any) => void) | null} */
    this.onAction = null;
    /** @type {((it: any) => void) | null} */
    this.onHover = null;
    this.locked = false;
    /** Draw the name plates under items (off for thumbnails). */
    this.showLabels = true;
    this.T = new DOMMatrix();
    this.raf = 0;
    this.last = 0;
    this.running = false;
    /** Device pixels per bench unit, and the bench rectangle [x0, y0, x1, y1] the canvas shows. */
    this.dpr = 1;
    this.view = [0, 0, W, H];
    /** The view of the whole bench, and the view the camera is gliding to. */
    this.home = [0, 0, W, H];
    this.goal = [0, 0, W, H];
    /** Items the camera closes in on while they are worked on (null: no close-up). @type {string[] | null} */
    this.focus = null;
    /** A closer view the student chose with two fingers or the wheel: the bench rectangle's corner and its zoom. @type {{z: number, x: number, y: number} | null} */
    this.zoom = null;
    this.refit = 0;
    this.interactive = opts.interactive !== false;
    /** Empty wall kept above the tallest item, for bottles, pipettes and tools to come in. */
    this.headroom = opts.headroom ?? 118;
    if (this.interactive) this.bind();
    if (typeof ResizeObserver !== 'undefined') {
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(canvas);
    }
    this.resize();
  }

  resize() {
    const r = this.cv.getBoundingClientRect();
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const w = Math.max(50, Math.round((r.width || 300) * dpr));
    const h = Math.max(30, Math.round((r.height || ((r.width || 300) * H) / W) * dpr));
    const changed = this.cv.width !== w || this.cv.height !== h;
    if (changed) {
      this.cv.width = w;
      this.cv.height = h;
    }
    this.frame(changed);
    if (!this.running) this.draw();
  }

  /**
   * Point the camera at the apparatus: the view is as tight as the canvas shape allows while keeping
   * every item, some headroom for pouring and tools, and the front of the bench in shot. While something
   * is being worked on the camera closes in on it (`focus`), and the student can ask for a closer view
   * (`zoom`); the camera glides there unless `snap` is set.
   * @param {boolean} [snap]
   */
  frame(snap = false) {
    const cw = this.cv.width;
    const ch = this.cv.height;
    let x0 = Infinity;
    let x1 = -Infinity;
    let top = BENCH - 170;
    for (const it of this.items.values()) {
      if (it.kind.role === 'link') continue;
      const b = this.bbox(it);
      x0 = Math.min(x0, b[0]);
      x1 = Math.max(x1, b[2]);
      top = Math.min(top, b[1]);
    }
    for (const l of this.live || []) {
      // something set down on the bench for a moment (a beaker of stock) is kept in shot too
      if (!l.extent) continue;
      x0 = Math.min(x0, l.extent[0]);
      x1 = Math.max(x1, l.extent[1]);
    }
    if (!Number.isFinite(x0)) {
      x0 = 0;
      x1 = W;
      top = 0;
    }
    const wNeed = Math.max(x1 - x0 + 110, 540);
    // Room for the captions on the bench front. On a narrow canvas the captions are larger in bench
    // units (they keep a readable size on screen) and stack in more rows, so the space depends on the
    // zoom, which depends on the space: a few passes settle it.
    let front = this.showLabels ? 92 : 40;
    let k = 1;
    let bottom = BENCH + front;
    for (let pass = 0; pass < 4; pass++) {
      bottom = BENCH + front;
      k = Math.min(cw / wNeed, ch / (bottom - (top - this.headroom)));
      if (!this.showLabels) break;
      const fs = this.labelSize(k);
      const rows = this.layoutLabels(this.g, fs, this.home).rows;
      const need = Math.max(92, 12 + rows * (fs * 1.55 + 2) + fs * 0.7);
      if (Math.abs(need - front) < 1) break;
      front = need;
    }
    const vw = cw / k;
    const vh = ch / k;
    const cx = (x0 + x1) / 2;
    const home = [cx - vw / 2, bottom - vh, cx + vw / 2, bottom];
    this.home = home;
    let goal = home;
    const near = this.focus ? this.closeUp(k, front) : null;
    if (near) goal = near;
    else if (this.zoom) {
      const z = this.zoom;
      const w = vw / z.z;
      const h = vh / z.z;
      z.x = clamp(z.x, home[0], home[2] - w);
      z.y = clamp(z.y, home[1], home[3] - h);
      goal = [z.x, z.y, z.x + w, z.y + h];
    }
    this.goal = goal;
    if (snap || !this.running || this.instant) this.cut();
  }

  /**
   * The closest view that still shows every item in `focus`, the room above them where a bottle or a
   * dropper is held, and the captions on the bench front. Null when that is hardly closer than the
   * whole bench.
   * @param {number} k0 zoom of the whole-bench view
   * @param {number} front0 caption space of the whole-bench view
   */
  closeUp(k0, front0) {
    const cw = this.cv.width;
    const ch = this.cv.height;
    let x0 = Infinity;
    let x1 = -Infinity;
    let top = Infinity;
    for (const id of this.focus || []) {
      const it = this.items.get(id);
      if (!it || it.s.visible < 0.5) continue;
      const b = this.bbox(it);
      x0 = Math.min(x0, b[0]);
      x1 = Math.max(x1, b[2]);
      top = Math.min(top, b[1]);
    }
    if (!Number.isFinite(x0)) return null;
    for (const l of this.live || []) {
      if (!l.extent) continue;
      x0 = Math.min(x0, l.extent[0]);
      x1 = Math.max(x1, l.extent[1]);
    }
    top = Math.min(top, BENCH - 30);
    const wNeed = Math.max(x1 - x0 + 170, 330);
    const cx = (x0 + x1) / 2;
    let k = k0;
    let front = this.showLabels ? 40 : 24;
    for (let pass = 0; pass < 4; pass++) {
      k = Math.min(cw / wNeed, ch / (BENCH + front - (top - this.headroom - 26)), k0 * 2.8);
      if (!this.showLabels) break;
      // room for the captions of what is in shot: fewer of them, so usually fewer rows than the whole bench needs
      const fs = this.labelSize(k);
      const vw = cw / k;
      const rows = this.layoutLabels(this.g, fs, [cx - vw / 2, 0, cx + vw / 2, 0]).rows;
      const need = Math.max(40, 12 + rows * (fs * 1.55 + 2) + fs * 0.7);
      if (Math.abs(need - front) < 1) break;
      front = need;
    }
    if (k < k0 * 1.1) return null;
    const vw = cw / k;
    const vh = ch / k;
    return [cx - vw / 2, BENCH + front - vh, cx + vw / 2, BENCH + front];
  }

  /** Put the camera where it is heading, without the glide. */
  cut() {
    this.view = this.goal.slice();
    this.dpr = this.cv.width / (this.view[2] - this.view[0]);
  }

  /** @param {number} dt */
  glide(dt) {
    if (this.focus) {
      // what is in close-up may be moving (a slide carried to the stage): keep it in shot
      this.refit += dt;
      if (this.refit > 0.2) {
        this.refit = 0;
        this.frame();
      }
    }
    const v = this.view;
    const g = this.goal;
    if (v[0] === g[0] && v[1] === g[1] && v[2] === g[2] && v[3] === g[3]) return;
    const a = 1 - Math.exp(-dt * 7.5);
    let far = 0;
    for (let i = 0; i < 4; i++) {
      v[i] += (g[i] - v[i]) * a;
      far = Math.max(far, Math.abs(g[i] - v[i]));
    }
    if (far < 0.3) return void this.cut();
    this.dpr = this.cv.width / (v[2] - v[0]);
  }

  /**
   * Close the camera in on some items, or (with nothing) let it go back to the whole bench.
   * @param {string[] | null} [ids]
   */
  focusOn(ids) {
    this.focus = ids && ids.length ? ids.slice() : null;
    this.refit = 0;
    this.frame();
  }

  /** Back to the whole bench: no close-up, and the student's own zoom is dropped. */
  showAll() {
    this.focus = null;
    this.zoom = null;
    this.frame();
  }

  /**
   * The student's own zoom: `z` times closer than the whole bench, keeping the bench point `p` at the
   * fraction (fx, fy) of the canvas.
   * @param {number} z @param {{x: number, y: number}} p @param {number} fx @param {number} fy
   */
  zoomAt(z, p, fx, fy) {
    z = clamp(z, 1, 3.2);
    const h = this.home;
    if (z < 1.04) this.zoom = null;
    else {
      const w = (h[2] - h[0]) / z;
      const ht = (h[3] - h[1]) / z;
      this.zoom = { z, x: p.x - fx * w, y: p.y - fy * ht };
    }
    this.focus = null;
    this.frame(true);
  }

  /* ---------------------------------------------------------------- items */

  /** @param {import('../types').ItemDef[]} defs */
  load(defs) {
    this.items.clear();
    this.tweens = [];
    this.actors = [];
    this.timers = [];
    this.live = [];
    this.spray = [];
    this.pulses.clear();
    this.focus = null;
    this.zoom = null;
    for (const def of defs) {
      const kind = KINDS[def.kind];
      if (!kind) {
        console.warn(`Unknown item kind "${def.kind}" (${def.id})`);
        continue;
      }
      const s = { ...STATE0, ...(kind.defaults || {}), ...(def.state || {}) };
      for (const k of COLOR_KEYS) s[k] = parseColor(s[k]).slice();
      const it = {
        id: def.id, def, kind, props: def.props || {}, s, fx: makeFx(), seed: hashStr(def.id),
        sc: def.scale || 1, bx: def.x ?? 500, by: BENCH - (def.y || 0),
        wx: def.x ?? 500, wy: BENCH - (def.y || 0),
        parent: def.in || def.on || null, how: def.in ? 'in' : 'on',
        kids: [], ax: 0, ay: 0, rot: 0, pivot: null, lifted: false, drag: null, mv: null,
      };
      this.items.set(def.id, it);
    }
    this.relink();
    this.layout();
    this.frame(true);
  }

  relink() {
    this.roots = [];
    for (const it of this.items.values()) it.kids = [];
    for (const it of this.items.values()) {
      const p = it.parent && this.items.get(it.parent);
      if (p) p.kids.push(it);
      else {
        it.parent = null;
        this.roots.push(it);
      }
    }
  }

  item(id) {
    return this.items.get(id);
  }

  /** Display name of an item for hints and messages. */
  nameOf(id) {
    const it = this.items.get(id);
    if (!it) return id;
    return it.def.label || it.s.label || it.props.title || it.kind.name;
  }

  /**
   * Change item state, tweening numbers and colours.
   * @param {string} id
   * @param {Record<string, any>} state
   * @param {number} [over] seconds
   * @param {number} [delay]
   * @param {keyof typeof EASE} [ease]
   */
  set(id, state, over = 0, delay = 0, ease = 'inout') {
    const it = this.items.get(id);
    if (!it) return;
    for (const [key, raw] of Object.entries(state)) {
      if (raw === undefined) continue;
      const isColor = COLOR_KEYS.has(key);
      const to = isColor ? parseColor(raw).slice() : raw;
      const tweenable = isColor || (typeof to === 'number' && typeof it.s[key] === 'number');
      this.tweens = this.tweens.filter((tw) => !(tw.it === it && tw.key === key && tw.t0 >= this.time + delay - 1e-6));
      if (this.instant || (over <= 0 && delay <= 0)) {
        this.tweens = this.tweens.filter((tw) => !(tw.it === it && tw.key === key));
        it.s[key] = to;
        continue;
      }
      this.tweens.push({ it, key, to, from: null, t0: this.time + delay, dur: tweenable ? Math.max(0.001, over) : 0, ease: EASE[ease] || EASE.inout, isColor, tweenable });
    }
  }

  /** @param {import('../types').Effect} e */
  /**
   * An effect may give a value as `(v) => …`: it is worked out from what the student actually measured.
   * @param {Record<string, any>} set
   */
  resolve(set) {
    let out = set;
    for (const k in set) {
      if (typeof set[k] !== 'function') continue;
      if (out === set) out = { ...set };
      out[k] = set[k](this.values ? this.values() : {});
    }
    return out;
  }

  apply(e, stretch = 0) {
    if ('on' in e) {
      this.set(e.on, this.resolve(e.set), stretch || (e.over ?? 1), e.delay || 0, stretch ? e.ease || 'in' : e.ease || 'inout');
      return (e.delay || 0) + (stretch || (e.over ?? 1));
    }
    if ('flash' in e) {
      this.after(e.delay || 0, () => {
        this.flash.color = parseColor(e.flash);
        this.flash.a = 1;
      });
      return (e.delay || 0) + 0.4;
    }
    if ('shake' in e) {
      this.after(e.delay || 0, () => (this.shakeAmt = Math.max(this.shakeAmt, e.shake)));
      return (e.delay || 0) + 0.4;
    }
    return e.delay || 0;
  }

  /** Run fn after `seconds` of scene time. */
  after(seconds, fn) {
    if (this.instant || seconds <= 0) fn();
    else this.timers.push({ at: this.time + seconds, fn });
  }

  /** @returns {Promise<void>} */
  wait(seconds) {
    return new Promise((res) => this.after(seconds, res));
  }

  /* ---------------------------------------------------------------- actors */

  /** @returns {Promise<void>} */
  play(actor, onContact) {
    if (this.instant) {
      onContact && onContact();
      actor.end && actor.end();
      return Promise.resolve();
    }
    return new Promise((res) => {
      this.actors.push({ a: actor, t0: this.time, fired: false, onContact, res, started: false });
    });
  }

  actAdd(reagent, targetId, mode, onContact) {
    return this.play(addActor(this, targetId, reagent, mode), onContact);
  }

  actUse(tool, targetId, opts, onContact) {
    return this.play(toolActor(this, targetId, tool, opts), onContact);
  }

  actPour(fromId, toId, onContact) {
    return this.play(pourActor(this, fromId, toId), onContact);
  }

  actClock(label, onContact) {
    return this.play(clockActor(label, this), onContact);
  }

  /** Move an item onto/into another item. */
  place(id, parentId, how) {
    const it = this.items.get(id);
    const p = this.items.get(parentId);
    if (!it || !p) return Promise.resolve();
    this.layout();
    const ox = it.wx;
    const oy = it.wy;
    it.parent = parentId;
    it.how = how || (p.kind.role === 'vessel' ? 'in' : 'on');
    it.drag = null;
    this.relink();
    it.ax = 0;
    it.ay = 0;
    it.mv = null;
    this.layout();
    if (this.instant) return Promise.resolve();
    it.mv = { x: ox - it.wx, y: oy - it.wy, t0: this.time, dur: 0.55 };
    return this.wait(0.6);
  }

  /* ---------------------------------------------------------------- frame */

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now) => {
      if (!this.running) return;
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.update(dt * this.timeScale);
      this.glide(dt);
      this.draw();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    if (this.ambient) hush();
  }

  /**
   * Throw droplets (or sparks) from a point on the bench.
   * @param {number} x
   * @param {number} y
   * @param {any} color
   * @param {{n?: number, speed?: number, up?: number, glow?: boolean, r?: number, life?: number}} [o]
   */
  burst(x, y, color, o = {}) {
    if (this.instant) return;
    const c = parseColor(color);
    for (let i = 0; i < (o.n ?? 14); i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * (o.up ?? 2.2);
      const v = (o.speed ?? 150) * (0.45 + Math.random() * 0.8);
      this.spray.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: (o.life ?? 0.7) * (0.6 + Math.random() * 0.7), color: c, r: (o.r ?? 2.2) * (0.6 + Math.random() * 0.8), glow: !!o.glow });
    }
  }

  /** Mouth position of an item, in bench coordinates. */
  mouthOf(id) {
    this.layout();
    const p = portOf(this, id, 'mouth');
    return { x: p.x, y: p.y };
  }

  /** Continuous sounds follow what the bench is doing. */
  listen() {
    let boil = 0;
    let fizz = 0;
    let flame = 0;
    for (const it of this.items.values()) {
      const s = it.s;
      if (s.visible < 0.5) continue;
      const wet = s.level > 0.02 || s.level2 > 0.02;
      if (wet) {
        boil = Math.max(boil, s.boil);
        fizz = Math.max(fizz, s.bubbles, s.foam * 0.7);
      }
      if ((it.def.kind === 'burner' || it.def.kind === 'spiritBurner') && s.on > 0.02) flame = Math.max(flame, 0.35 + s.on * 0.5);
      if (s.fire > 0.05) flame = Math.max(flame, Math.min(1, s.fire));
    }
    loop('boil', Math.min(1, boil));
    loop('fizz', Math.min(1, fizz * 0.9));
    loop('flame', Math.min(1, flame));
  }

  destroy() {
    this.stop();
    this.ro && this.ro.disconnect();
    this.unbind && this.unbind();
  }

  /** Advance without drawing — fills in particles for thumbnails and fast-forwards. */
  settle(seconds = 1.5) {
    for (let t = 0; t < seconds; t += 0.04) this.update(0.04);
  }

  update(dt) {
    // Large steps (accelerated playback) are split so particles and timers stay stable.
    while (dt > 0.05) {
      this.step(0.05);
      dt -= 0.05;
    }
    this.step(dt);
  }

  step(dt) {
    this.time += dt;
    const t = this.time;
    // timers
    if (this.timers.length) {
      const due = this.timers.filter((x) => x.at <= t);
      if (due.length) {
        this.timers = this.timers.filter((x) => x.at > t);
        for (const d of due) d.fn();
      }
    }
    // tweens
    if (this.tweens.length) {
      const keep = [];
      for (const tw of this.tweens) {
        if (tw.dead) continue;
        if (t < tw.t0) {
          keep.push(tw);
          continue;
        }
        const s = tw.it.s;
        if (!tw.begun) {
          // a newer change to the same property supersedes anything that started before it
          tw.begun = true;
          for (const o of this.tweens) if (o !== tw && o.it === tw.it && o.key === tw.key && o.t0 <= tw.t0) o.dead = true;
        }
        if (!tw.tweenable) {
          s[tw.key] = tw.to;
          continue;
        }
        if (tw.from === null) tw.from = tw.isColor ? s[tw.key].slice() : s[tw.key];
        const u = clamp((t - tw.t0) / tw.dur);
        const e = tw.ease(u);
        if (tw.isColor) {
          const a = tw.from;
          const b = tw.to;
          s[tw.key] = [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e, a[3] + (b[3] - a[3]) * e];
        } else s[tw.key] = tw.from + (tw.to - tw.from) * e;
        if (u < 1) keep.push(tw);
        else s[tw.key] = tw.to;
      }
      this.tweens = keep;
    }
    // actors
    if (this.actors.length) {
      const keep = [];
      for (const A of this.actors) {
        const u = (t - A.t0) / A.a.dur;
        if (!A.started) {
          A.started = true;
          A.a.start && A.a.start();
        }
        if (!A.fired && u >= (A.a.contact ?? 0.3)) {
          A.fired = true;
          A.onContact && A.onContact();
        }
        if (u >= 1) {
          if (!A.fired) A.onContact && A.onContact();
          A.a.end && A.a.end();
          A.res();
        } else keep.push(A);
      }
      this.actors = keep;
    }
    for (const it of this.items.values()) {
      if (it.kind.update) it.kind.update(it, dt, t, this);
      if (it.mv) {
        const u = clamp((t - it.mv.t0) / it.mv.dur);
        const e = 1 - EASE.inout(u);
        it.ax = it.mv.x * e;
        it.ay = it.mv.y * e - Math.sin(u * Math.PI) * 26;
        if (u >= 1) {
          it.mv = null;
          it.ax = 0;
          it.ay = 0;
        }
      }
    }
    for (const L of this.live) L.update && L.update(dt, t);
    if (this.spray.length) {
      for (const p of this.spray) {
        p.age += dt;
        p.vy += 620 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.y > BENCH && p.vy > 0) {
          p.y = BENCH;
          p.vy *= -0.25;
          p.vx *= 0.5;
        }
      }
      this.spray = this.spray.filter((p) => p.age < p.life);
    }
    if (this.ambient && !this.instant && t - this.heard > 0.12) {
      this.heard = t;
      this.listen();
    }
    if (this.flash.a > 0) this.flash.a = Math.max(0, this.flash.a - dt * 2.6);
    if (this.shakeAmt > 0) this.shakeAmt = Math.max(0, this.shakeAmt - dt * 2.2);
  }

  /** Resolve world positions (parents first). */
  layout() {
    const place = (it, depth) => {
      if (depth > 8) return;
      const p = it.parent && this.items.get(it.parent);
      if (p) {
        const off = p.kind.slot ? p.kind.slot(p, it, it.how) : { x: 0, y: -p.kind.h * p.sc };
        it.wx = p.wx + off.x;
        it.wy = p.wy + off.y;
      } else {
        it.wx = it.bx;
        it.wy = it.by;
      }
      it.wx += (it.s.dx || 0) + it.ax + (it.drag ? it.drag.x : 0);
      it.wy += (it.s.dy || 0) + it.ay + (it.drag ? it.drag.y : 0);
      for (const k of it.kids) place(k, depth + 1);
    };
    for (const r of this.roots) place(r, 0);
  }

  draw() {
    const g = this.g;
    const k = this.dpr;
    g.setTransform(k, 0, 0, k, -this.view[0] * k, -this.view[1] * k);
    if (this.shakeAmt > 0.01) g.translate((Math.random() - 0.5) * 14 * this.shakeAmt, (Math.random() - 0.5) * 10 * this.shakeAmt);
    this.T = g.getTransform();
    const t = this.time;
    this.backdrop(g);
    this.layout();
    this.drawn = [];
    // shadows
    for (const it of this.items.values()) {
      if (it.kind.role === 'link' || it.s.visible < 0.05) continue;
      if (Math.abs(it.wy - BENCH) < 3 && !it.lifted && !it.drag) {
        const w = (it.kind.box ? it.kind.box[2] - it.kind.box[0] : it.kind.w) * it.sc;
        const cx = it.wx + (it.kind.box ? ((it.kind.box[0] + it.kind.box[2]) / 2) * it.sc : 0);
        const gr = g.createRadialGradient(cx, BENCH + 2, 0, cx, BENCH + 2, w * 0.62);
        gr.addColorStop(0, 'rgba(0,0,0,0.34)');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.save();
        g.translate(0, BENCH + 2);
        g.scale(1, 0.14);
        g.translate(0, -(BENCH + 2));
        g.fillStyle = gr;
        g.fillRect(cx - w, BENCH + 2 - w, w * 2, w * 2);
        g.restore();
      }
    }
    const lifted = [];
    const drawItem = (it) => {
      if (it.s.visible < 0.01) return;
      const alpha = it.s.visible;
      const enter = () => {
        g.save();
        if (alpha < 1) g.globalAlpha = alpha;
        g.translate(it.wx, it.wy);
        g.scale(it.sc, it.sc);
        if (it.rot && it.pivot) {
          g.translate(it.pivot.x, it.pivot.y);
          g.rotate(it.rot);
          g.translate(-it.pivot.x, -it.pivot.y);
        }
      };
      const inner = it.kids.filter((c) => c.how === 'in' || it.kind.wrap);
      const outer = it.kids.filter((c) => !(c.how === 'in' || it.kind.wrap));
      if (it.kind.back) {
        enter();
        it.kind.back(g, it, t, this);
        g.restore();
      }
      for (const c of inner) drawItem(c);
      enter();
      it.kind.draw(g, it, t, this);
      g.restore();
      this.drawn.push(it);
      for (const c of outer) drawItem(c);
    };
    for (const r of this.roots) {
      if (r.lifted || r.drag) lifted.push(r);
      else drawItem(r);
    }
    for (const r of lifted) drawItem(r);

    // actors
    for (const A of this.actors) {
      const u = clamp((t - A.t0) / A.a.dur);
      g.save();
      A.a.draw(g, u, t);
      g.restore();
    }
    for (const L of this.live) {
      g.save();
      L.draw(g, t);
      g.restore();
    }
    for (const p of this.spray) {
      const a = 1 - p.age / p.life;
      if (p.glow) {
        g.globalCompositeOperation = 'lighter';
        g.fillStyle = css(p.color, a * 0.5);
        g.beginPath();
        g.arc(p.x, p.y, p.r * 2.6, 0, 7);
        g.fill();
      }
      g.fillStyle = css(p.color, Math.min(1, a * 1.4));
      g.beginPath();
      g.arc(p.x, p.y, p.r, 0, 7);
      g.fill();
      g.globalCompositeOperation = 'source-over';
    }
    if (this.showLabels) this.labels(g);
    this.overlays(g, t);
  }

  /** @param {CanvasRenderingContext2D} g */
  backdrop(g) {
    const [vx0, vy0, vx1, vy1] = this.view;
    const k = this.dpr;
    g.save();
    g.setTransform(k, 0, 0, k, -vx0 * k, -vy0 * k);
    const vw = vx1 - vx0;
    let gr = g.createLinearGradient(0, Math.min(vy0, BENCH - 400), 0, BENCH);
    gr.addColorStop(0, '#1b2733');
    gr.addColorStop(1, '#2a3b4a');
    g.fillStyle = gr;
    g.fillRect(vx0 - 20, vy0 - 20, vw + 40, BENCH - vy0 + 20);
    // wall tiles
    g.strokeStyle = 'rgba(255,255,255,0.028)';
    g.lineWidth = 1;
    g.beginPath();
    for (let x = Math.floor(vx0 / 62.5) * 62.5; x <= vx1; x += 62.5) {
      g.moveTo(x, vy0);
      g.lineTo(x, BENCH - 16);
    }
    for (let y = BENCH - 16 - 62.5; y > vy0; y -= 62.5) {
      g.moveTo(vx0, y);
      g.lineTo(vx1, y);
    }
    g.stroke();
    // light pool
    const cx = (vx0 + vx1) / 2;
    gr = g.createRadialGradient(cx, BENCH - 150, 40, cx, BENCH - 150, Math.max(420, vw * 0.62));
    gr.addColorStop(0, 'rgba(160,200,230,0.10)');
    gr.addColorStop(1, 'rgba(160,200,230,0)');
    g.fillStyle = gr;
    g.fillRect(vx0, vy0, vw, BENCH - vy0);
    // bench top and front
    gr = g.createLinearGradient(0, BENCH - 16, 0, BENCH + 8);
    gr.addColorStop(0, '#3d4e5f');
    gr.addColorStop(1, '#4f6274');
    g.fillStyle = gr;
    g.fillRect(vx0 - 20, BENCH - 16, vw + 40, 24);
    g.fillStyle = 'rgba(255,255,255,0.16)';
    g.fillRect(vx0 - 20, BENCH + 7, vw + 40, 1.5);
    gr = g.createLinearGradient(0, BENCH + 8, 0, Math.max(vy1, H));
    gr.addColorStop(0, '#1d2933');
    gr.addColorStop(1, '#141d25');
    g.fillStyle = gr;
    g.fillRect(vx0 - 20, BENCH + 8.5, vw + 40, vy1 - BENCH + 20);
    g.restore();
  }

  /** @param {CanvasRenderingContext2D} g */
  /**
   * Caption size in bench units for a zoom of `k` canvas pixels per unit: about 12 CSS px, and never
   * under 10.5 CSS px, so captions stay readable on a phone.
   */
  labelSize(k = this.dpr) {
    const d = Math.min(2.5, window.devicePixelRatio || 1);
    return clamp((12.5 * d) / k, 9, Math.max(15, (10.5 * d) / k));
  }

  /**
   * Place the captions. Things on the bench, and things held up by a support (a tube clamped over a
   * burner, a beaker on a hotplate), are captioned on the bench front so a caption never covers a
   * flame; captions that would collide there stack in rows.
   * @param {CanvasRenderingContext2D} g
   * @param {number} fs caption size in bench units
   * @param {number[]} [view] the bench rectangle they are laid out for (default: what the canvas shows now)
   */
  layoutLabels(g, fs, view = this.view) {
    const lh = fs * 1.55;
    g.save();
    g.font = `500 ${fs}px ${FONT}`;
    /** @type {number[][][]} occupied [x0, x1] spans per row */
    const rows = [];
    /** @type {{str: string, cx: number, y: number, w: number}[]} */
    const list = [];
    for (const it of this.items.values()) {
      const text = it.s.label || it.def.label;
      if (!text || it.s.visible < 0.5 || it.lifted || it.drag) continue;
      const box = it.kind.box;
      let cx = it.wx + (box && it.kind.role === 'assembly' && it.def.kind !== 'burette' ? ((box[0] + box[2]) / 2) * it.sc : 0);
      const low = it.wy > BENCH - 44 || !!it.parent;
      // in a close-up, what is out of shot is not named at the edge of the picture
      if (cx < view[0] - 4 || cx > view[2] + 4) continue;
      const str = fmtText(text);
      const w = g.measureText(str).width + fs;
      // a caption near the edge of the view slides inwards so it is never cut off
      const [vx0, , vx1] = view;
      if (vx1 - vx0 > w + 12) cx = clamp(cx, vx0 + w / 2 + 6, vx1 - w / 2 - 6);
      let y = it.wy + lh * 0.8;
      if (low) {
        let row = Math.min(MAX_LABEL_ROWS - 1, it.props.labelRow || 0);
        const hit = (/** @type {number} */ r) => (rows[r] || []).some((sp) => cx - w / 2 < sp[1] + 4 && cx + w / 2 > sp[0] - 4);
        while (row < MAX_LABEL_ROWS - 1 && hit(row)) row++;
        (rows[row] || (rows[row] = [])).push([cx - w / 2, cx + w / 2]);
        y = BENCH + 12 + lh * (row + 0.55) + row * 2;
      }
      list.push({ str, cx, y, w });
    }
    g.restore();
    return { list, rows: Math.max(1, rows.length) };
  }

  labels(g) {
    const fs = this.labelSize();
    const lh = fs * 1.55;
    g.save();
    g.font = `500 ${fs}px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const { str, cx, y, w } of this.layoutLabels(g, fs).list) {
      rr(g, cx - w / 2, y - lh / 2, w, lh, 5);
      g.fillStyle = 'rgba(10,18,26,0.62)';
      g.fill();
      g.fillStyle = 'rgba(232,240,246,0.94)';
      g.fillText(str, cx, y + 0.5);
    }
    g.restore();
  }

  /** @param {CanvasRenderingContext2D} g */
  overlays(g, t) {
    const ring = (it, color, dash, grow) => {
      const b = this.bbox(it, 7 + grow);
      g.save();
      g.strokeStyle = color;
      g.lineWidth = 2;
      if (dash) g.setLineDash([7, 6]);
      g.lineDashOffset = -t * 22;
      rr(g, b[0], b[1], b[2] - b[0], b[3] - b[1], 12);
      g.stroke();
      g.restore();
    };
    if (this.dropHover) {
      const it = this.items.get(this.dropHover);
      if (it) ring(it, 'rgba(255,255,255,0.85)', true, 0);
    }
    for (const id of this.pulses) {
      const it = this.items.get(id);
      if (!it) continue;
      const u = (t * 0.9) % 1;
      ring(it, `rgba(255,120,190,${0.95 - u * 0.75})`, false, u * 12);
      ring(it, 'rgba(255,120,190,0.9)', false, 0);
    }
    if (this.flash.a > 0.004) {
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = css(this.flash.color, this.flash.a * 0.85);
      g.fillRect(0, 0, this.cv.width, this.cv.height);
      g.restore();
    }
  }

  /* ---------------------------------------------------------------- hit testing */

  bbox(it, pad = 0) {
    const k = it.kind;
    let b = k.box || [-k.w / 2, -k.h, k.w / 2, 0];
    if (it.def.kind === 'thermometer' && it.len) b = [-13, -it.len, 13, 0];
    if (it.def.kind === 'electrode' && it.len) b = [-12, -it.len, 12, 0];
    // a fractionating column raises the still head
    if (it.def.kind === 'distillation' && it.props.column) b = [b[0], b[1] - 80, b[2], b[3]];
    return [it.wx + b[0] * it.sc - pad, it.wy + b[1] * it.sc - pad, it.wx + b[2] * it.sc + pad, it.wy + b[3] * it.sc + pad];
  }

  /**
   * Every item whose box contains the point, smallest first. Apparatus is often stacked
   * (a crucible on a tripod over a burner), so one point can mean several things.
   * @param {number} x
   * @param {number} y
   * @param {string | null} [exclude]
   * @param {number} [pad]
   */
  hits(x, y, exclude = null, pad = 6) {
    /** @type {{it: any, area: number}[]} */
    const out = [];
    for (const it of this.items.values()) {
      if (it.kind.role === 'link' || it.s.visible < 0.5 || it.id === exclude) continue;
      if (exclude && this.isInside(it, exclude)) continue;
      const b = this.bbox(it, pad);
      if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue;
      out.push({ it, area: (b[2] - b[0]) * (b[3] - b[1]) });
    }
    return out.sort((a, b) => a.area - b.area).map((o) => o.it);
  }

  /** Smallest item whose box contains the point. */
  hit(x, y, exclude = null, pad = 6) {
    return this.hits(x, y, exclude, pad)[0] || null;
  }

  isInside(it, ancestorId) {
    let p = it.parent;
    for (let i = 0; i < 8 && p; i++) {
      if (p === ancestorId) return true;
      p = this.items.get(p)?.parent;
    }
    return false;
  }

  /** Client (CSS pixel) coordinates → bench coordinates. */
  toBench(clientX, clientY) {
    const r = this.cv.getBoundingClientRect();
    const v = this.view;
    return { x: v[0] + ((clientX - r.left) / r.width) * (v[2] - v[0]), y: v[1] + ((clientY - r.top) / r.height) * (v[3] - v[1]) };
  }

  /** Items under a client point, smallest first (used by shelf drags). */
  itemsAtClient(clientX, clientY, pad = 14) {
    const r = this.cv.getBoundingClientRect();
    if (clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom) return [];
    const p = this.toBench(clientX, clientY);
    return this.hits(p.x, p.y, null, pad);
  }

  /** Item under a client point, or null. */
  itemAtClient(clientX, clientY, pad = 14) {
    return this.itemsAtClient(clientX, clientY, pad)[0] || null;
  }

  /* ---------------------------------------------------------------- pointer */

  bind() {
    const cv = this.cv;
    /** @type {{it: any, also: string[], x: number, y: number, moved: boolean, id: number} | null} */
    let press = null;
    /** Fingers on the bench, in client pixels. @type {Map<number, {x: number, y: number}>} */
    const touches = new Map();
    /** Two fingers: the bench point between them stays between them. @type {{d: number, z: number, p: {x: number, y: number}} | null} */
    let pinch = null;
    /** One finger on empty bench while zoomed in: the view slides with it. @type {{id: number, x: number, y: number, moved: boolean} | null} */
    let pan = null;
    /** Something held in the hand that answers to a press (the teat of a dropper). @type {any} */
    let held = null;
    let grip = { x: 0, y: 0 };
    let lastEmpty = 0;
    const frac = (x, y) => {
      const r = cv.getBoundingClientRect();
      return [(x - r.left) / r.width, (y - r.top) / r.height];
    };
    const drop = () => {
      if (press && press.it.drag) press.it.drag = null;
      press = null;
      pan = null;
      this.dropHover = null;
      if (held) held.release && held.release();
      held = null;
    };
    const down = (e) => {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) {
        // a second finger: whatever the first was doing stops, and the two of them zoom
        drop();
        const [a, b] = [...touches.values()];
        pinch = { d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), z: (this.home[2] - this.home[0]) / (this.view[2] - this.view[0]), p: this.toBench((a.x + b.x) / 2, (a.y + b.y) / 2) };
        return;
      }
      if (touches.size > 2) return;
      const p = this.toBench(e.clientX, e.clientY);
      const live = this.live.find((l) => l.press && l.hit && l.hit(p.x, p.y));
      if (live) {
        held = live;
        grip = { x: e.clientX, y: e.clientY };
        live.press();
        try { cv.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        return;
      }
      const under = this.hits(p.x, p.y);
      const it = under[0];
      if (!it) {
        // empty bench: a double tap goes back to the whole bench (or, from there, closes in on the spot)
        const now = performance.now();
        if (now - lastEmpty < 340) {
          lastEmpty = 0;
          if (this.zoom || this.focus) this.showAll();
          else {
            const [fx, fy] = frac(e.clientX, e.clientY);
            this.zoom = { z: 2, x: p.x - fx * (this.home[2] - this.home[0]) / 2, y: p.y - fy * (this.home[3] - this.home[1]) / 2 };
            this.frame();
          }
          return;
        }
        lastEmpty = now;
        if (this.zoom && !this.focus) {
          pan = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
          try { cv.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        }
        return;
      }
      if (this.locked) return;
      press = { it, also: under.slice(1).map((o) => o.id), x: p.x, y: p.y, moved: false, id: e.pointerId };
      try { cv.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    };
    const move = (e) => {
      const tp = touches.get(e.pointerId);
      if (tp) {
        tp.x = e.clientX;
        tp.y = e.clientY;
      }
      if (pinch && touches.size >= 2) {
        const [a, b] = [...touches.values()];
        const [fx, fy] = frac((a.x + b.x) / 2, (a.y + b.y) / 2);
        this.zoomAt(pinch.z * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.d), pinch.p, fx, fy);
        return;
      }
      if (pan && this.zoom) {
        const r = cv.getBoundingClientRect();
        const k = (this.view[2] - this.view[0]) / r.width;
        if (Math.hypot(e.clientX - pan.x, e.clientY - pan.y) > 4) pan.moved = true;
        this.zoom.x -= (e.clientX - pan.x) * k;
        this.zoom.y -= (e.clientY - pan.y) * k;
        pan.x = e.clientX;
        pan.y = e.clientY;
        this.frame(true);
        cv.style.cursor = 'grabbing';
        return;
      }
      if (held) {
        held.drag && held.drag(e.clientX - grip.x, e.clientY - grip.y);
        return;
      }
      const p = this.toBench(e.clientX, e.clientY);
      if (!press) {
        const it = this.locked ? null : this.hit(p.x, p.y);
        cv.style.cursor = it || this.live.some((l) => l.press && l.hit && l.hit(p.x, p.y)) ? 'pointer' : 'default';
        this.onHover && this.onHover(it);
        return;
      }
      const dx = p.x - press.x;
      const dy = p.y - press.y;
      if (!press.moved && Math.hypot(dx, dy) > 7) {
        press.moved = true;
        // dragging something fixed (a thermometer in a beaker): pick up the movable item under it instead
        if (!press.it.kind.movable) {
          const alt = press.also.map((id) => this.items.get(id)).find((o) => o && o.kind.movable);
          if (alt) press.it = alt;
        }
      }
      if (press.moved && press.it.kind.movable) {
        press.it.drag = { x: dx, y: dy };
        const over = this.hit(p.x, p.y, press.it.id, 14);
        this.dropHover = over ? over.id : null;
        cv.style.cursor = 'grabbing';
      }
    };
    const up = (e) => {
      touches.delete(e.pointerId);
      try { cv.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
      if (pinch) {
        if (touches.size < 2) pinch = null;
        return;
      }
      if (held) {
        held.release && held.release();
        held = null;
        return;
      }
      if (pan) {
        if (pan.moved) lastEmpty = 0;
        pan = null;
        return;
      }
      if (!press) return;
      const pr = press;
      press = null;
      const p = this.toBench(e.clientX, e.clientY);
      this.dropHover = null;
      if (pr.moved && pr.it.kind.movable) {
        const overs = this.hits(p.x, p.y, pr.it.id, 14);
        const over = overs[0];
        const d = pr.it.drag || { x: 0, y: 0 };
        pr.it.drag = null;
        // glide back; the runner re-parents the item if the drop was a valid placement
        pr.it.mv = { x: d.x, y: d.y, t0: this.time, dur: 0.3 };
        pr.it.ax = d.x;
        pr.it.ay = d.y;
        if (over && this.onAction) this.onAction({ type: 'drag', item: pr.it.id, to: over.id, also: overs.slice(1).map((o) => o.id) });
      } else if (!pr.moved && this.onAction) {
        this.onAction({ type: 'tap', item: pr.it.id, also: pr.also });
      }
    };
    const leave = () => {
      if (!press) this.onHover && this.onHover(null);
    };
    /** @param {WheelEvent} e */
    const wheel = (e) => {
      e.preventDefault();
      const z = (this.home[2] - this.home[0]) / (this.view[2] - this.view[0]);
      const [fx, fy] = frac(e.clientX, e.clientY);
      this.zoomAt(z * Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0022)), this.toBench(e.clientX, e.clientY), fx, fy);
    };
    cv.addEventListener('pointerdown', down);
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', leave);
    cv.addEventListener('wheel', wheel, { passive: false });
    this.unbind = () => {
      cv.removeEventListener('pointerdown', down);
      cv.removeEventListener('pointermove', move);
      cv.removeEventListener('pointerup', up);
      cv.removeEventListener('pointercancel', up);
      cv.removeEventListener('pointerleave', leave);
      cv.removeEventListener('wheel', wheel);
    };
  }
}
