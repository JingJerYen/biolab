// @ts-check
// Molecular view: a small particle simulation in which species diffuse, collide and react
// according to the rules an experiment declares.
import { clamp, css, parseColor, shade } from './color.js';
import { fmtText } from './chem.js';
import { FONT } from './draw-util.js';
import { tr } from '../lang.js';

const BW = 320;
const BH = 230;
const MAX = 170;

export class Micro {
  /** @param {HTMLCanvasElement} canvas */
  constructor(canvas) {
    this.cv = canvas;
    this.g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
    /** @type {import('../types').MicroDef | null} */
    this.def = null;
    /** @type {any[]} */
    this.ps = [];
    /** @type {any[]} */
    this.rings = [];
    /** @type {{x: number, y: number, ph: number}[]} */
    this.solvent = [];
    this.pile = new Float32Array(40);
    this.time = 0;
    this.raf = 0;
    this.running = false;
    this.last = 0;
    this.scale = 1;
    /** @type {((counts: Record<string, number>) => void) | null} */
    this.onCounts = null;
    this.countTimer = 0;
    if (typeof ResizeObserver !== 'undefined') {
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(canvas);
    }
    this.resize();
  }

  resize() {
    const r = this.cv.getBoundingClientRect();
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const w = Math.max(40, Math.round((r.width || 320) * dpr));
    const h = Math.round((w * BH) / BW);
    if (this.cv.width !== w || this.cv.height !== h) {
      this.cv.width = w;
      this.cv.height = h;
    }
    this.scale = w / BW;
    if (!this.running) this.draw();
  }

  /** @param {import('../types').MicroDef | null | undefined} def */
  load(def) {
    this.def = def || null;
    this.ps = [];
    this.rings = [];
    this.pile.fill(0);
    this.solvent = [];
    if (!def) {
      this.draw();
      return;
    }
    if ((def.medium || 'water') === 'water') {
      for (let i = 0; i < 46; i++) this.solvent.push({ x: Math.random() * BW, y: Math.random() * BH, ph: Math.random() * 6.28 });
    }
    // Several lattices on the same side stack on top of each other instead of overlapping.
    const stacked = { bottom: 0, left: 0, right: 0 };
    for (const L of def.lattice || []) {
      const sp = def.species[L.species];
      if (!sp) continue;
      const alt = L.alt && def.species[L.alt] ? L.alt : null;
      const r = Math.max(sp.r || 12, alt ? def.species[alt].r || 12 : 0);
      const rows = L.rows || 2;
      const at = L.at || 'bottom';
      const cols = L.cols || (at === 'bottom' ? Math.floor((BW - 20) / (r * 2)) : 3);
      const pitch = at === 'bottom' ? r * 1.9 : r * 2;
      const base = stacked[at] || 0;
      for (let i = 0; i < rows; i++) {
        for (let j = 0; j < cols; j++) {
          let x;
          if (at === 'bottom') x = (BW - cols * r * 2) / 2 + r + j * r * 2;
          else x = at === 'left' ? r + j * r * 1.9 : BW - r - j * r * 1.9;
          const y = BH - base - r - i * pitch;
          // `alt` gives a checkerboard of two species, as in an ionic lattice
          const id = alt && (i + j) % 2 ? alt : L.species;
          this.ps.push({ sp: id, x, y, vx: 0, vy: 0, r: def.species[id].r || 12, fixed: true, cool: 0, born: 1 });
        }
      }
      stacked[at] = base + rows * pitch;
    }
    this.add(def.init || {}, true);
    this.emit();
    this.draw();
  }

  /** @param {Record<string, number>} counts */
  add(counts, quiet = false) {
    const def = this.def;
    if (!def) return;
    for (const [name, n] of Object.entries(counts)) {
      const sp = def.species[name];
      if (!sp) continue;
      for (let i = 0; i < n && this.ps.length < MAX; i++) {
        const r = sp.r || 12;
        const a = Math.random() * 6.28;
        this.ps.push({
          sp: name,
          x: r + Math.random() * (BW - 2 * r),
          y: quiet ? r + Math.random() * (BH - 2 * r - 40) : r + Math.random() * 30,
          vx: Math.cos(a) * 30,
          vy: quiet ? Math.sin(a) * 30 : 30 + Math.random() * 30,
          r, fixed: false, cool: quiet ? 0 : 0.3, born: quiet ? 1 : 0,
        });
      }
    }
    this.emit();
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now) => {
      if (!this.running) return;
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.update(dt);
      this.draw();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  destroy() {
    this.stop();
    this.ro && this.ro.disconnect();
  }

  emit() {
    if (!this.onCounts) return;
    /** @type {Record<string, number>} */
    const counts = {};
    for (const p of this.ps) counts[p.sp] = (counts[p.sp] || 0) + 1;
    this.onCounts(counts);
  }

  spawn(name, x, y) {
    const def = this.def;
    const sp = def && def.species[name];
    if (!sp || this.ps.length >= MAX) return;
    const a = Math.random() * 6.28;
    const r = sp.r || 12;
    this.ps.push({ sp: name, x: clamp(x + Math.cos(a) * 6, r, BW - r), y: clamp(y + Math.sin(a) * 6, r, BH - r), vx: Math.cos(a) * 40, vy: Math.sin(a) * 40, r, fixed: false, cool: 0.5, born: 0 });
  }

  update(dt) {
    const def = this.def;
    if (!def) return;
    this.time += dt;
    const speed = 34 * (def.speed || 1);
    const sink = new Set(def.sink || []);
    const rise = new Set(def.rise || []);
    const rules = def.rules || [];
    const ps = this.ps;
    for (const s of this.solvent) {
      s.x += Math.cos(s.ph + this.time * 0.7) * 6 * dt;
      s.y += Math.sin(s.ph * 1.3 + this.time * 0.6) * 6 * dt;
    }
    for (const p of ps) {
      if (p.born < 1) p.born = Math.min(1, p.born + dt * 4);
      if (p.cool > 0) p.cool -= dt;
      if (p.fixed) continue;
      // random walk with a preferred speed
      p.vx += (Math.random() - 0.5) * 260 * dt;
      p.vy += (Math.random() - 0.5) * 260 * dt;
      if (sink.has(p.sp)) p.vy += 150 * dt;
      else if (rise.has(p.sp)) p.vy -= 170 * dt;
      const v = Math.hypot(p.vx, p.vy) || 1;
      const want = sink.has(p.sp) || rise.has(p.sp) ? Math.max(speed, v * 0.98) : speed * (0.7 + 6 / p.r);
      const k = 1 + (want / v - 1) * Math.min(1, dt * 3);
      p.vx *= k;
      p.vy *= k;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x < p.r) { p.x = p.r; p.vx = Math.abs(p.vx); }
      if (p.x > BW - p.r) { p.x = BW - p.r; p.vx = -Math.abs(p.vx); }
      if (p.y < p.r) {
        if (rise.has(p.sp)) p.gone = true;
        else { p.y = p.r; p.vy = Math.abs(p.vy); }
      }
      const bin = clamp(Math.floor((p.x / BW) * this.pile.length), 0, this.pile.length - 1);
      const floor = BH - (sink.has(p.sp) ? this.pile[bin] : 0);
      if (p.y > floor - p.r) {
        p.y = floor - p.r;
        if (sink.has(p.sp)) {
          p.fixed = true;
          p.settled = true;
          const span = Math.ceil((p.r / BW) * this.pile.length);
          for (let b = Math.max(0, bin - span); b <= Math.min(this.pile.length - 1, bin + span); b++) this.pile[b] = Math.max(this.pile[b], BH - p.y + p.r * 0.72);
        } else p.vy = -Math.abs(p.vy);
      }
    }
    // spontaneous rules
    for (const rule of rules) {
      if (rule.b || !rule.rate) continue;
      for (const p of ps) {
        if (p.gone || p.sp !== rule.a || p.cool > 0) continue;
        if (Math.random() < rule.rate * dt) {
          p.gone = true;
          for (const o of rule.out) this.spawn(o, p.x, p.y);
          this.rings.push({ x: p.x, y: p.y, life: 0.5 });
        }
      }
    }
    // collisions
    for (let i = 0; i < ps.length; i++) {
      const a = ps[i];
      if (a.gone) continue;
      for (let j = i + 1; j < ps.length; j++) {
        const b = ps[j];
        if (b.gone || (a.fixed && b.fixed)) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const rr = a.r + b.r;
        if (dx * dx + dy * dy > rr * rr) continue;
        if (a.cool <= 0 && b.cool <= 0 && !a.settled && !b.settled && this.react(a, b, rules)) break;
        const d = Math.sqrt(dx * dx + dy * dy) || 0.01;
        const nx = dx / d;
        const ny = dy / d;
        const push = (rr - d) / 2;
        if (!a.fixed) { a.x -= nx * push; a.y -= ny * push; }
        if (!b.fixed) { b.x += nx * push; b.y += ny * push; }
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          if (!a.fixed) { a.vx += rel * nx; a.vy += rel * ny; }
          if (!b.fixed) { b.vx -= rel * nx; b.vy -= rel * ny; }
        }
      }
    }
    if (ps.some((p) => p.gone)) {
      this.ps = ps.filter((p) => !p.gone);
      this.emit();
    }
    for (const r of this.rings) r.life -= dt;
    this.rings = this.rings.filter((r) => r.life > 0);
    this.countTimer += dt;
    if (this.countTimer > 0.6) {
      this.countTimer = 0;
      this.emit();
    }
  }

  react(a, b, rules) {
    for (const rule of rules) {
      if (!rule.b) continue;
      const fwd = a.sp === rule.a && b.sp === rule.b;
      const rev = a.sp === rule.b && b.sp === rule.a;
      if (!fwd && !rev) continue;
      if (rule.p != null && Math.random() > rule.p) return false;
      let third = null;
      if (rule.also) {
        let best = Infinity;
        for (const q of this.ps) {
          if (q === a || q === b || q.gone || q.sp !== rule.also || q.settled) continue;
          const d = (q.x - a.x) ** 2 + (q.y - a.y) ** 2;
          if (d < best) {
            best = d;
            third = q;
          }
        }
        if (!third) return false;
      }
      const x = (a.x + b.x) / 2;
      const y = (a.y + b.y) / 2;
      a.gone = true;
      b.gone = true;
      if (third) third.gone = true;
      for (const o of rule.out) this.spawn(o, x, y);
      this.rings.push({ x, y, life: 0.5 });
      return true;
    }
    return false;
  }

  draw() {
    const g = this.g;
    const k = this.scale;
    g.setTransform(k, 0, 0, k, 0, 0);
    const gr = g.createLinearGradient(0, 0, 0, BH);
    gr.addColorStop(0, '#111c27');
    gr.addColorStop(1, '#17293a');
    g.fillStyle = gr;
    g.fillRect(0, 0, BW, BH);
    const def = this.def;
    if (!def) {
      g.fillStyle = 'rgba(200,220,235,0.5)';
      g.font = `500 12px ${FONT}`;
      g.textAlign = 'center';
      g.fillText(tr('The particle view appears when a reaction starts', '反應開始後，這裡會顯示粒子示意圖'), BW / 2, BH / 2);
      return;
    }
    g.fillStyle = 'rgba(120,180,230,0.16)';
    for (const s of this.solvent) {
      g.beginPath();
      g.arc(((s.x % BW) + BW) % BW, ((s.y % BH) + BH) % BH, 4.5, 0, 7);
      g.fill();
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const p of this.ps) {
      const sp = def.species[p.sp];
      if (!sp) continue;
      const c = parseColor(sp.color);
      const r = p.r * (0.4 + 0.6 * p.born);
      const rg = g.createRadialGradient(p.x - r * 0.35, p.y - r * 0.35, r * 0.1, p.x, p.y, r);
      rg.addColorStop(0, css(shade(c, 0.5)));
      rg.addColorStop(0.6, css(c));
      rg.addColorStop(1, css(shade(c, -0.35)));
      g.globalAlpha = p.born;
      g.fillStyle = rg;
      g.beginPath();
      g.arc(p.x, p.y, r, 0, 7);
      g.fill();
      if (p.fixed && !p.settled) {
        g.strokeStyle = 'rgba(255,255,255,0.25)';
        g.lineWidth = 1;
        g.stroke();
      }
      const lum = (c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114) / 255;
      // Fit the label inside the particle; one that would be too small to read is left to the legend.
      const any = /** @type {any} */ (sp);
      if (!any._m) {
        const text = fmtText(sp.label);
        g.font = `600 10px ${FONT}`;
        any._m = { text, w: Math.max(1, g.measureText(text).width) };
      }
      const size = Math.min(11, ((r * 1.8) / any._m.w) * 10);
      if (size >= 5.6) {
        g.fillStyle = lum > 0.62 ? '#10202c' : '#ffffff';
        g.font = `600 ${size}px ${FONT}`;
        g.fillText(any._m.text, p.x, p.y + 0.5);
      }
    }
    g.globalAlpha = 1;
    for (const r of this.rings) {
      const u = 1 - r.life / 0.5;
      g.strokeStyle = `rgba(255,240,170,${1 - u})`;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(r.x, r.y, 8 + u * 22, 0, 7);
      g.stroke();
    }
  }
}
