// @ts-check
// Glassware drawn from lathe profiles, plus everything that can happen inside:
// liquids, layers, precipitates, solids, bubbles, foam, vapour, flames, glow.
import { clamp, css, cssA, mix, parseColor, shade } from './color.js';
import { C } from './chem.js';
import { drawFlame, GLASS, GLASS_FILL, GLASS_HI, glow, rng } from './draw-util.js';

/** Default state for every item. Colours are parsed to RGBA arrays when an item is created. */
export const STATE0 = {
  level: 0, color: C.water, level2: 0, color2: C.organic,
  turbidity: 0, turbidityColor: '', ppt: 0, pptColor: '#f4f4f2',
  solid: 0, solidColor: '#9ea7b2', solidKind: 'chunks', coat: 0, coatColor: '#c0703a',
  bubbles: 0, boil: 0, foam: 0, foamColor: '#fbfbf8', vapor: 0, vaporColor: C.steam,
  gas: 0, gasColor: C.no2, stir: 0,
  glow: 0, glowColor: '#7ad7ff', fire: 0, fireColor: '#ffb030', sparks: 0, heat: 0, temp: 21,
  frost: 0, mirror: 0, stopper: 0, lid: 0, blush: 0, blushColor: C.phph,
  on: 0, flameColor: '', air: 1,
  reading: '', unit: '', flow: 0,
  receiverLevel: 0, receiverColor: C.water, pour: 0, pourColor: C.water, residue: 0, residueColor: '#f4f4f2',
  plunger: 0, collected: 0, gasL: 0, gasR: 0, front: 0,
  deposit: 0, depositColor: '#c0703a', erode: 0,
  visible: 1, label: '', dx: 0, dy: 0, tilt: 0,
  // a piece of metal skating about on the surface: size 0–1, and how wildly it darts (0–1)
  floater: 0, floaterColor: '#c9ced6', dart: 0,
};

export const COLOR_KEYS = new Set([
  'color', 'color2', 'turbidityColor', 'pptColor', 'solidColor', 'coatColor', 'foamColor', 'vaporColor',
  'gasColor', 'glowColor', 'fireColor', 'flameColor', 'receiverColor', 'pourColor', 'residueColor',
  'depositColor', 'blushColor', 'floaterColor',
]);

/* ------------------------------------------------------------------ profiles */

/** Half-width of a profile at height h. @param {number[][]} p */
export function rAt(p, h) {
  if (h <= p[0][0]) return p[0][1];
  for (let i = 1; i < p.length; i++) {
    if (h <= p[i][0]) {
      const t = (h - p[i - 1][0]) / (p[i][0] - p[i - 1][0] || 1);
      return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t;
    }
  }
  return p[p.length - 1][1];
}

/** Round bottom of radius r, then straight up to h. */
function tube(r, h) {
  const p = [];
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    p.push([r - Math.cos(a) * r, Math.sin(a) * r]);
  }
  p.push([h, r]);
  return p;
}

/** Sphere of radius R sitting on the bench with a neck of radius n up to height h. */
function bulb(R, n, h, flat = 0) {
  const p = [];
  const aEnd = Math.PI - Math.asin(n / R);
  for (let i = 0; i <= 18; i++) {
    const a = (i / 18) * aEnd;
    p.push([R - Math.cos(a) * R, Math.max(Math.sin(a) * R, flat && i === 0 ? flat : 0)]);
  }
  if (flat) p[0] = [0, flat];
  p.push([h - 5, n]);
  p.push([h, n + 2.5]);
  return p;
}

/** Densify a profile with a Catmull-Rom spline so bulbs look blown, not folded. */
function smooth(pts, per = 6) {
  const out = [];
  const at = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < per; k++) {
      const t = k / per;
      const f = (a, b, c, d) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), Math.max(1, f(p0[1], p1[1], p2[1], p3[1]))]);
    }
  }
  out.push(pts[pts.length - 1].slice());
  for (let i = 1; i < out.length; i++) out[i][0] = Math.max(out[i][0], out[i - 1][0] + 0.01);
  return out;
}

/**
 * @typedef {object} Vessel
 * @property {number[][]} profile
 * @property {number} [fill]   fraction of the height that level = 1 reaches
 * @property {number} [base]   thickness of the bottom
 * @property {number} [grads]  number of graduation ticks
 * @property {'glass'|'porcelain'|'foam'} [material]
 * @property {'mouth'|'surface'} [fireAt]
 * @property {number} [foot]   half-width of a base plate (measuring cylinder)
 * @property {boolean} [spout]
 */

/** @type {Record<string, Vessel>} */
export const VESSELS = {
  beaker: { profile: [[0, 42], [3, 46], [7, 48], [118, 48], [122, 50]], fill: 0.86, grads: 4, spout: true },
  flask: { profile: [[0, 50], [4, 54], [10, 55], [84, 17], [92, 15], [134, 15], [139, 18]], fill: 0.58, grads: 3 },
  roundFlask: { profile: bulb(46, 13, 140), fill: 0.6 },
  testTube: { profile: tube(13, 128).concat([[131, 14.5]]), fill: 0.86 },
  boilingTube: { profile: tube(18, 150).concat([[153, 19.5]]), fill: 0.86 },
  cylinder: { profile: [[0, 15], [2, 16], [176, 16], [180, 18]], fill: 0.92, grads: 9, foot: 30, base: 6 },
  volumetric: { profile: smooth([[0, 26], [3, 36], [16, 42.5], [32, 43], [48, 36], [62, 20], [74, 9.5], [86, 7]]).concat([[168, 7], [172, 9]]), fill: 0.62 },
  crucible: { profile: [[0, 13], [3, 16], [36, 25]], fill: 0.9, material: 'porcelain', fireAt: 'surface', base: 4 },
  dish: { profile: [[0, 16], [4, 34], [14, 46], [28, 54]], fill: 0.85, material: 'porcelain', fireAt: 'surface', base: 4 },
  watchGlass: { profile: [[0, 10], [3, 30], [8, 42]], fill: 0.9, fireAt: 'surface' },
  petri: { profile: [[0, 44], [2, 46], [16, 46]], fill: 0.8, fireAt: 'surface' },
  cuvette: { profile: [[0, 9], [1, 10], [52, 10]], fill: 0.9 },
  gasJar: { profile: [[0, 30], [3, 33], [150, 33], [153, 37]], fill: 0.9 },
  bottle: { profile: [[0, 26], [3, 29], [62, 29], [76, 13], [96, 13], [99, 15]], fill: 0.6 },
  vial: { profile: [[0, 13], [2, 15], [46, 15], [52, 10], [62, 10], [64, 11.5]], fill: 0.66 },
  sepFunnel: { profile: smooth([[0, 4], [14, 6.5], [34, 21], [60, 38], [86, 44], [108, 40], [124, 24], [134, 14], [140, 13]]).concat([[152, 13], [155, 15]]), fill: 0.72, base: 2 },
  trough: { profile: [[0, 104], [4, 108], [88, 108], [92, 110]], fill: 0.9 },
  waterBath: { profile: [[0, 104], [4, 108], [96, 108], [100, 110]], fill: 0.9 },
  iceBath: { profile: [[0, 104], [4, 108], [96, 108], [100, 110]], fill: 0.9 },
  calorimeter: { profile: [[0, 30], [3, 33], [98, 42], [102, 44]], fill: 0.86, material: 'foam', base: 7 },
};

for (const v of Object.values(VESSELS)) {
  const p = v.profile;
  /** @type {any} */ (v).hTop = p[p.length - 1][0];
  /** @type {any} */ (v).rTop = p[p.length - 1][1];
  /** @type {any} */ (v).rMax = Math.max(...p.map((q) => q[1]));
}

/** Trace the closed interior/outline path. @param {CanvasRenderingContext2D} g */
export function tracePath(g, p, inset = 0) {
  const n = p.length;
  g.beginPath();
  g.moveTo(-(p[n - 1][1] - inset), -p[n - 1][0]);
  for (let i = n - 2; i >= 0; i--) g.lineTo(-(p[i][1] - inset), -p[i][0] - (i === 0 ? inset : 0));
  for (let i = 0; i < n; i++) g.lineTo(p[i][1] - inset, -p[i][0] - (i === 0 ? inset : 0));
}

export function makeFx() {
  return { bubbles: [], flakes: [], puffs: [], sparks: [], pops: [], drops: [], ab: 0, av: 0, as: 0, ad: 0, src: null };
}

/** Heights (above the vessel bottom) of the liquid surfaces. */
function levels(v, s) {
  const hTop = /** @type {any} */ (v).hTop;
  const base = v.base ?? 2.5;
  const span = (v.fill ?? 0.85) * hTop - base;
  const h1 = base + clamp(s.level, 0, 1.15) * span;
  const h2 = h1 + clamp(s.level2 || 0, 0, 1) * span;
  return { base, span, h1, h2, hTop };
}

/* ------------------------------------------------------------------ particles */

/**
 * Advance bubbles, flakes, vapour and sparks.
 * @param {Vessel} v
 */
export function updateVessel(v, s, fx, dt, t) {
  const { base, h1, h2, hTop } = levels(v, s);
  const p = v.profile;
  const wet = h2 - base > 3;
  // bubbles
  const rate = wet ? s.bubbles * 46 + s.boil * 34 : 0;
  fx.ab += rate * dt;
  while (fx.ab >= 1) {
    fx.ab -= 1;
    if (fx.bubbles.length > 150) continue;
    let x;
    let h;
    if (fx.src && fx.src.length && s.bubbles > 0.02 && Math.random() < 0.85) {
      const q = fx.src[(Math.random() * fx.src.length) | 0];
      x = q[0] + (Math.random() - 0.5) * 4;
      h = Math.min(q[1], h2 - 2);
    } else {
      h = base + 2 + Math.random() * (s.boil > 0.1 ? 6 : (h2 - base) * 0.25);
      x = (Math.random() * 2 - 1) * Math.max(1, rAt(p, h) - 5);
    }
    const big = s.boil > 0.1 && Math.random() < s.boil;
    fx.bubbles.push({ x, h, r: (big ? 2.6 : 1.1) + Math.random() * (big ? 3.4 : 2.2), v: 38 + Math.random() * 46 + (big ? 30 : 0), ph: Math.random() * 6.28 });
  }
  for (let i = fx.bubbles.length - 1; i >= 0; i--) {
    const b = fx.bubbles[i];
    b.h += b.v * dt;
    b.x += Math.sin(t * 7 + b.ph) * 10 * dt;
    const lim = Math.max(0, rAt(p, b.h) - b.r - 2);
    if (b.x > lim) b.x = lim;
    if (b.x < -lim) b.x = -lim;
    if (b.h >= h2 - 1 || !wet) {
      fx.bubbles.splice(i, 1);
      if (wet && s.foam < 0.05 && fx.pops.length < 40) fx.pops.push({ x: b.x, life: 0.22, r: b.r });
    }
  }
  for (let i = fx.pops.length - 1; i >= 0; i--) {
    fx.pops[i].life -= dt;
    if (fx.pops[i].life <= 0) fx.pops.splice(i, 1);
  }
  // precipitate flakes drifting down
  const want = wet && s.turbidity > 0.03 ? Math.min(70, Math.round(s.turbidity * 70)) : 0;
  while (fx.flakes.length < want) {
    const h = base + Math.random() * (h1 - base);
    fx.flakes.push({ x: (Math.random() * 2 - 1) * Math.max(1, rAt(p, h) - 4), h, v: 6 + Math.random() * 14, r: 0.8 + Math.random() * 1.7, ph: Math.random() * 6.28 });
  }
  if (fx.flakes.length > want) fx.flakes.length = Math.max(want, fx.flakes.length - 2);
  const floor = base + s.ppt * 0.3 * (h1 - base);
  for (const f of fx.flakes) {
    f.h -= f.v * dt * (1 - s.stir * 0.9);
    f.x += Math.sin(t * 1.7 + f.ph) * 5 * dt + s.stir * Math.cos(t * 5 + f.ph) * 30 * dt;
    const lim = Math.max(0, rAt(p, f.h) - 3);
    f.x = clamp(f.x, -lim, lim);
    if (f.h < floor) {
      f.h = h1 - 2 - Math.random() * 6;
      f.x = (Math.random() * 2 - 1) * Math.max(1, rAt(p, f.h) - 4);
    }
  }
  // vapour puffs above the mouth
  const rTop = /** @type {any} */ (v).rTop;
  fx.av += s.vapor * 11 * dt;
  while (fx.av >= 1) {
    fx.av -= 1;
    if (fx.puffs.length < 60) fx.puffs.push({ x: (Math.random() - 0.5) * rTop * 1.2, y: 0, r: 4 + Math.random() * 5, life: 0, max: 1.5 + Math.random() * 1.1, vx: (Math.random() - 0.5) * 14, vy: 24 + Math.random() * 22 });
  }
  for (let i = fx.puffs.length - 1; i >= 0; i--) {
    const q = fx.puffs[i];
    q.life += dt;
    q.y += q.vy * dt;
    q.x += (q.vx + Math.sin(t * 2 + q.y * 0.05) * 8) * dt;
    q.r += 9 * dt;
    if (q.life > q.max) fx.puffs.splice(i, 1);
  }
  // sparks
  fx.as += s.sparks * 80 * dt;
  while (fx.as >= 1) {
    fx.as -= 1;
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
    const sp = 60 + Math.random() * 190;
    if (fx.sparks.length < 160) fx.sparks.push({ x: (Math.random() - 0.5) * rTop, y: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.3 + Math.random() * 0.6 });
  }
  for (let i = fx.sparks.length - 1; i >= 0; i--) {
    const q = fx.sparks[i];
    q.life -= dt;
    q.vy += 260 * dt;
    q.x += q.vx * dt;
    q.y += q.vy * dt;
    if (q.life <= 0) fx.sparks.splice(i, 1);
  }
  if (s.blush > 0 && !s.blushKeep) s.blush = Math.max(0, s.blush - dt * (s.blushHold ? 0.6 : 2.4));
  void hTop;
}

/* ------------------------------------------------------------------ contents */

/** @param {CanvasRenderingContext2D} g */
function liquidGradient(g, R, c) {
  const gr = g.createLinearGradient(-R, 0, R, 0);
  const d = css(shade(c, -0.25));
  const m = css(c);
  gr.addColorStop(0, d);
  gr.addColorStop(0.2, m);
  gr.addColorStop(0.55, css(shade(c, 0.1)));
  gr.addColorStop(0.82, m);
  gr.addColorStop(1, d);
  return gr;
}

/** Lumpy mound resting on the bottom. @param {CanvasRenderingContext2D} g */
function mound(g, R, yBase, height, seed, col, speckle) {
  if (height < 0.6) return;
  const rand = rng(seed);
  g.beginPath();
  g.moveTo(-R, yBase);
  const n = 12;
  for (let i = 0; i <= n; i++) {
    const x = -R + (2 * R * i) / n;
    const edge = Math.sin((i / n) * Math.PI);
    g.lineTo(x, yBase - height * (0.45 + 0.55 * edge) * (0.82 + rand() * 0.36));
  }
  g.lineTo(R, yBase);
  g.closePath();
  const gr = g.createLinearGradient(0, yBase - height, 0, yBase);
  gr.addColorStop(0, css(shade(col, 0.12)));
  gr.addColorStop(1, css(shade(col, -0.22)));
  g.fillStyle = gr;
  g.fill();
  if (speckle) {
    g.fillStyle = css(shade(col, 0.3), 0.6);
    for (let i = 0; i < 16; i++) {
      const x = (rand() * 2 - 1) * R * 0.85;
      const y = yBase - rand() * height * 0.6;
      g.fillRect(x, y, 1.3, 1.3);
    }
  }
}

/**
 * Solid reagent sitting in the vessel. Returns sample points on its surface (for bubbles and coatings).
 * @param {CanvasRenderingContext2D} g
 * @returns {number[][]} [x, h] pairs
 */
function drawSolid(g, v, s, seed, t, lv) {
  const amt = clamp(s.solid, 0, 1);
  if (amt < 0.01) return [];
  const p = v.profile;
  const col = s.solidColor;
  const base = lv.base;
  const R = Math.max(3, rAt(p, base + 6) - 4);
  const rand = rng(seed + 77);
  /** @type {number[][]} */
  const pts = [];
  const lightEdge = css(shade(col, 0.45), 0.8);
  switch (s.solidKind) {
    case 'powder':
      mound(g, R, -base, 4 + amt * 22, seed + 3, col, true);
      for (let i = 0; i < 6; i++) pts.push([(i / 5 - 0.5) * R * 1.4, base + 4 + amt * 12]);
      break;
    case 'crystals': {
      const n = Math.ceil(amt * 9);
      for (let i = 0; i < n; i++) {
        const x = (rand() * 2 - 1) * (R - 6);
        const sz = 5 + rand() * 7 * (0.5 + amt * 0.5);
        const y = -base - 1;
        g.save();
        g.translate(x, y);
        g.rotate((rand() - 0.5) * 0.9);
        g.beginPath();
        g.moveTo(-sz * 0.6, 0);
        g.lineTo(-sz * 0.75, -sz * 0.7);
        g.lineTo(0, -sz * 1.35);
        g.lineTo(sz * 0.75, -sz * 0.7);
        g.lineTo(sz * 0.6, 0);
        g.closePath();
        g.fillStyle = cssA(col, 0.82);
        g.fill();
        g.strokeStyle = lightEdge;
        g.lineWidth = 0.9;
        g.stroke();
        g.beginPath();
        g.moveTo(-sz * 0.75, -sz * 0.7);
        g.lineTo(0, -sz * 0.45);
        g.lineTo(sz * 0.75, -sz * 0.7);
        g.moveTo(0, -sz * 0.45);
        g.lineTo(0, 0);
        g.stroke();
        g.restore();
        pts.push([x, base + sz]);
      }
      break;
    }
    case 'strip': {
      const hgt = 30 + 58 * Math.min(1, amt * 1.4);
      const wd = 5 + 8 * Math.min(1, amt * 1.6);
      g.save();
      g.translate(R * 0.15, -base - 1);
      g.rotate(-0.1);
      const gr = g.createLinearGradient(-wd / 2, 0, wd / 2, 0);
      gr.addColorStop(0, css(shade(col, -0.3)));
      gr.addColorStop(0.4, css(shade(col, 0.3)));
      gr.addColorStop(1, css(shade(col, -0.2)));
      g.fillStyle = gr;
      g.fillRect(-wd / 2, -hgt, wd, hgt);
      g.restore();
      for (let i = 0; i < 8; i++) pts.push([R * 0.15 + (i % 2 ? wd / 2 : -wd / 2) + Math.sin(-0.1) * -(i * hgt) / 8, base + 4 + (i * hgt * 0.8) / 8]);
      break;
    }
    case 'ribbon': {
      g.beginPath();
      const len = R * 1.5 * Math.min(1, 0.3 + amt);
      for (let i = 0; i <= 20; i++) {
        const x = -len / 2 + (len * i) / 20;
        const y = -base - 5 - Math.sin(i * 0.9) * 3.5;
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
        if (i % 4 === 0) pts.push([x, base + 6]);
      }
      g.strokeStyle = css(col);
      g.lineWidth = 2 + 3 * amt;
      g.lineCap = 'round';
      g.stroke();
      g.strokeStyle = lightEdge;
      g.lineWidth = 0.8;
      g.stroke();
      break;
    }
    case 'coil': {
      const turns = 6;
      const top = 62 * Math.min(1, 0.4 + amt);
      g.strokeStyle = css(col);
      g.lineWidth = 2.6;
      for (let i = 0; i < turns; i++) {
        const y = -base - 8 - (top * i) / turns;
        g.beginPath();
        g.ellipse(0, y, R * 0.42, 4, 0, 0, Math.PI * 2);
        g.stroke();
        pts.push([-R * 0.42, base + 8 + (top * i) / turns], [R * 0.42, base + 8 + (top * i) / turns]);
      }
      g.beginPath();
      g.moveTo(R * 0.42, -base - 8 - top + top / turns);
      g.lineTo(R * 0.42, -base - 30 - top);
      g.stroke();
      break;
    }
    case 'ice': {
      const n = Math.ceil(amt * 8);
      const yS = -lv.h1;
      for (let i = 0; i < n; i++) {
        const x = (rand() * 2 - 1) * (rAt(p, lv.h1) - 14);
        const sz = 12 + rand() * 8;
        g.save();
        g.translate(x, yS + 3 + rand() * 8 + Math.sin(t * 1.3 + i) * 1.2);
        g.rotate((rand() - 0.5) * 0.8);
        g.fillStyle = 'rgba(226,242,252,0.55)';
        g.strokeStyle = 'rgba(255,255,255,0.75)';
        g.lineWidth = 1;
        g.beginPath();
        g.rect(-sz / 2, -sz / 2, sz, sz);
        g.fill();
        g.stroke();
        g.restore();
      }
      break;
    }
    default: {
      // chunks / granules
      const small = s.solidKind === 'granules';
      const n = Math.ceil(amt * (small ? 16 : 7));
      const sz0 = small ? 4.2 : 8.5;
      for (let i = 0; i < n; i++) {
        const x = (rand() * 2 - 1) * Math.max(1, R - sz0);
        const sz = sz0 * (0.7 + rand() * 0.6) * (0.55 + 0.45 * Math.min(1, amt * 2));
        const y = -base - sz * 0.7 - (i >= (small ? 8 : 4) ? sz0 * 0.9 : 0);
        const k = 5 + ((rand() * 3) | 0);
        g.beginPath();
        for (let j = 0; j < k; j++) {
          const a = (j / k) * Math.PI * 2 + rand() * 0.5;
          const rr0 = sz * (0.75 + rand() * 0.4);
          const px = x + Math.cos(a) * rr0;
          const py = y + Math.sin(a) * rr0 * 0.8;
          if (j) g.lineTo(px, py);
          else g.moveTo(px, py);
        }
        g.closePath();
        const gr = g.createLinearGradient(x - sz, y - sz, x + sz, y + sz);
        gr.addColorStop(0, css(shade(col, 0.3)));
        gr.addColorStop(1, css(shade(col, -0.3)));
        g.fillStyle = gr;
        g.fill();
        g.strokeStyle = lightEdge;
        g.lineWidth = 0.6;
        g.stroke();
        pts.push([x, base + sz * 1.4], [x - sz * 0.7, base + sz * 0.8], [x + sz * 0.7, base + sz * 0.8]);
      }
    }
  }
  // deposit growing on the solid
  if (s.coat > 0.02 && pts.length) {
    const cr = rng(seed + 991);
    g.fillStyle = css(s.coatColor);
    const n = Math.round(pts.length * 7 * s.coat);
    for (let i = 0; i < n; i++) {
      const q = pts[i % pts.length];
      const d = 1 + cr() * 7 * s.coat;
      const a = cr() * Math.PI * 2;
      g.beginPath();
      g.arc(q[0] + Math.cos(a) * d, -q[1] + Math.sin(a) * d * 0.9 + 3, 0.9 + cr() * 2.1 * s.coat, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = css(shade(s.coatColor, 0.45), 0.7);
    for (let i = 0; i < n / 5; i++) {
      const q = pts[(i * 3) % pts.length];
      g.fillRect(q[0] + (cr() - 0.5) * 9 * s.coat, -q[1] + (cr() - 0.5) * 9 * s.coat + 3, 1.1, 1.1);
    }
  }
  return pts;
}

/**
 * Everything inside the glass. Call with the canvas origin at the vessel's bottom centre.
 * @param {CanvasRenderingContext2D} g
 * @param {Vessel} v
 */
export function drawContents(g, v, s, fx, t, seed) {
  const p = v.profile;
  const lv = levels(v, s);
  const { base, h1, h2, hTop } = lv;
  const R = /** @type {any} */ (v).rMax + 3;
  const agit = Math.max(s.stir, s.boil, s.bubbles * 0.35);
  const wob = Math.sin(t * 9 + seed) * agit * 1.4;
  const y1 = -h1 + wob;
  const y2 = -h2 + wob;
  const hasLiquid = h2 - base > 1.2;

  g.save();
  tracePath(g, p, 1.6);
  g.clip();

  // coloured gas in the headspace
  if (s.gas > 0.01) {
    const gc = s.gasColor;
    const gr = g.createLinearGradient(0, y2, 0, -hTop);
    gr.addColorStop(0, css(gc, s.gas));
    gr.addColorStop(1, css(gc, s.gas * 0.55));
    g.fillStyle = gr;
    g.fillRect(-R, -hTop - 2, R * 2, hTop + 2 + y2);
  }

  if (h1 - base > 1.2) {
    g.fillStyle = liquidGradient(g, R, s.color);
    g.fillRect(-R, y1, R * 2, -y1 + 2);
  }
  if (h2 - h1 > 1.2) {
    g.fillStyle = liquidGradient(g, R, s.color2);
    g.fillRect(-R, y2, R * 2, y1 - y2);
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.fillRect(-R, y1 - 0.8, R * 2, 1.4);
  }

  if (hasLiquid) {
    // cloudiness
    const tc = parseColor(s.turbidityColor)[3] > 0 ? s.turbidityColor : s.pptColor;
    if (s.turbidity > 0.01) {
      g.fillStyle = css(tc, Math.min(0.9, s.turbidity * 0.88));
      g.fillRect(-R, y1, R * 2, -y1);
      for (let i = 0; i < 3; i++) {
        const cx = Math.sin(t * 0.5 + i * 2.1 + seed) * R * 0.5;
        const cy = y1 * (0.3 + 0.25 * i) + Math.cos(t * 0.4 + i) * 6;
        const gr = g.createRadialGradient(cx, cy, 0, cx, cy, R * 0.7);
        gr.addColorStop(0, css(tc, 0.22 * s.turbidity));
        gr.addColorStop(1, css(tc, 0));
        g.fillStyle = gr;
        g.fillRect(-R, y1, R * 2, -y1);
      }
      g.fillStyle = css(shade(tc, 0.2), 0.9);
      for (const f of fx.flakes) {
        g.beginPath();
        g.arc(f.x, -f.h, f.r, 0, Math.PI * 2);
        g.fill();
      }
    }
    // endpoint blush where the drop lands
    if (s.blush > 0.02) {
      const gr = g.createRadialGradient(0, y2 + 8, 0, 0, y2 + 8, 34);
      gr.addColorStop(0, css(s.blushColor, 0.95 * s.blush));
      gr.addColorStop(1, css(s.blushColor, 0));
      g.fillStyle = gr;
      g.fillRect(-R, y2, R * 2, 46);
    }
    // swirl streaks
    if (s.stir > 0.04) {
      g.strokeStyle = `rgba(255,255,255,${0.18 * s.stir})`;
      g.lineWidth = 1.4;
      for (let i = 0; i < 3; i++) {
        const yy = y2 * (0.25 + i * 0.25);
        const rx = Math.max(2, rAt(p, -yy) - 6);
        const a0 = t * 7 + i * 2;
        g.beginPath();
        g.ellipse(0, yy, rx, Math.min(5, rx * 0.2), 0, a0, a0 + 2.2);
        g.stroke();
      }
    }
  }

  // settled precipitate
  if (s.ppt > 0.01) mound(g, Math.max(3, rAt(p, base + 4) - 1.5), -base, Math.max(2.5, s.ppt * 0.3 * Math.max(26, h1 - base)), seed + 5, s.pptColor, false);

  fx.src = drawSolid(g, v, s, seed, t, lv);

  // bubbles
  if (fx.bubbles.length) {
    g.strokeStyle = 'rgba(255,255,255,0.78)';
    g.fillStyle = 'rgba(255,255,255,0.16)';
    g.lineWidth = 0.9;
    for (const b of fx.bubbles) {
      g.beginPath();
      g.arc(b.x, -b.h, b.r, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
  }

  // surface
  if (hasLiquid) {
    const topCol = h2 - h1 > 1.2 ? s.color2 : s.color;
    const rx = Math.max(1, rAt(p, h2) - 1.2);
    const ry = clamp(rx * 0.13, 1.2, 6);
    g.beginPath();
    g.ellipse(0, y2, rx, ry, 0, 0, Math.PI * 2);
    const sc = shade(topCol, 0.28);
    g.fillStyle = cssA(sc, Math.min(1, parseColor(topCol)[3] + 0.16));
    g.fill();
    g.beginPath();
    g.ellipse(0, y2, rx, ry, 0, 0.15, Math.PI - 0.15);
    g.strokeStyle = 'rgba(255,255,255,0.42)';
    g.lineWidth = 1;
    g.stroke();
    for (const q of fx.pops) {
      g.beginPath();
      g.ellipse(q.x, y2, q.r * (2.2 - q.life * 5), 1.2, 0, 0, Math.PI * 2);
      g.strokeStyle = `rgba(255,255,255,${q.life * 3})`;
      g.stroke();
    }
  }

  // foam inside the vessel
  if (s.foam > 0.01) {
    const f = Math.min(1, s.foam);
    const top = h2 + f * (hTop - h2 + 2);
    foam(g, p, h2 - 2, top, s.foamColor, seed, t);
  }

  // light from the contents
  if (s.glow > 0.01 && hasLiquid) {
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = css(s.glowColor, 0.5 * s.glow);
    g.fillRect(-R, y2, R * 2, -y2);
    g.globalCompositeOperation = 'source-over';
  }

  // metallic mirror on the wall
  if (s.mirror > 0.01) {
    g.save();
    g.beginPath();
    g.rect(-R, y2, R * 2, -y2 + 2);
    g.clip();
    tracePath(g, p, 3);
    const gr = g.createLinearGradient(-R, 0, R, 0);
    gr.addColorStop(0, `rgba(250,250,252,${s.mirror})`);
    gr.addColorStop(0.3, `rgba(120,126,134,${s.mirror})`);
    gr.addColorStop(0.5, `rgba(236,238,242,${s.mirror})`);
    gr.addColorStop(0.75, `rgba(104,110,118,${s.mirror})`);
    gr.addColorStop(1, `rgba(244,246,248,${s.mirror})`);
    g.strokeStyle = gr;
    g.lineWidth = 7;
    g.stroke();
    g.fillStyle = `rgba(200,204,210,${s.mirror * 0.55})`;
    g.fill();
    g.restore();
  }

  // frost / condensation
  if (s.frost > 0.01) {
    const fr = rng(seed + 31);
    g.fillStyle = `rgba(240,248,255,${0.55 * s.frost})`;
    for (let i = 0; i < 90; i++) {
      const hh = base + fr() * Math.max(8, h2 - base);
      const x = (fr() * 2 - 1) * rAt(p, hh);
      g.fillRect(x, -hh, 1.6 + fr() * 1.6, 1.4 + fr());
    }
    g.fillStyle = `rgba(226,240,250,${0.2 * s.frost})`;
    g.fillRect(-R, -h2, R * 2, h2);
  }
  g.restore();

  if (s.glow > 0.01) glow(g, 0, -(base + (h2 - base) / 2), R * (1.6 + s.glow), s.glowColor, 0.55 * s.glow);
}

/** Foam cells between two heights. @param {CanvasRenderingContext2D} g */
function foam(g, p, hLo, hHi, col, seed, t) {
  if (hHi - hLo < 1) return;
  const fr = rng(seed + 13);
  const rMax = Math.max(...p.map((q) => q[1]));
  const n = Math.min(110, Math.round(((hHi - hLo) * rMax) / 26) + 6);
  g.fillStyle = css(col, 0.5);
  g.fillRect(-rMax, -hHi, rMax * 2, hHi - hLo);
  for (let i = 0; i < n; i++) {
    const hh = hLo + fr() * (hHi - hLo);
    const x = (fr() * 2 - 1) * Math.max(1, rAt(p, hh) - 2);
    const r = 2.5 + fr() * 5;
    g.beginPath();
    g.arc(x + Math.sin(t * 2 + i) * 0.7, -hh + Math.cos(t * 1.7 + i * 1.3) * 0.7, r, 0, Math.PI * 2);
    g.fillStyle = css(shade(col, 0.1), 0.86);
    g.fill();
    g.strokeStyle = css(shade(col, -0.22), 0.55);
    g.lineWidth = 0.7;
    g.stroke();
  }
}

/* ------------------------------------------------------------------ whole vessel */

/** Rear wall and back of the rim — drawn before anything placed inside. @param {CanvasRenderingContext2D} g */
export function vesselBack(g, v, s) {
  const p = v.profile;
  const hTop = /** @type {any} */ (v).hTop;
  const rTop = /** @type {any} */ (v).rTop;
  if (v.foot) {
    g.fillStyle = 'rgba(190,220,240,0.20)';
    g.strokeStyle = GLASS;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(-v.foot, 0);
    g.lineTo(-v.foot + 6, -5);
    g.lineTo(v.foot - 6, -5);
    g.lineTo(v.foot, 0);
    g.closePath();
    g.fill();
    g.stroke();
  }
  tracePath(g, p, 0);
  if (v.material === 'porcelain') g.fillStyle = 'rgba(28,38,50,0.62)';
  else if (v.material === 'foam') g.fillStyle = 'rgba(24,34,46,0.55)';
  else g.fillStyle = GLASS_FILL;
  g.fill();
  if (!v.material) {
    g.beginPath();
    g.ellipse(0, -hTop, rTop, clamp(rTop * 0.14, 1.2, 5), 0, Math.PI, Math.PI * 2);
    g.strokeStyle = 'rgba(214,236,250,0.4)';
    g.lineWidth = 1.2;
    g.stroke();
  }
  void s;
}

/**
 * Contents, glass, highlights and whatever is happening above the mouth.
 * @param {CanvasRenderingContext2D} g
 * @param {Vessel} v
 */
export function vesselFront(g, v, s, fx, t, seed) {
  const p = v.profile;
  const hTop = /** @type {any} */ (v).hTop;
  const rTop = /** @type {any} */ (v).rTop;
  const rMax = /** @type {any} */ (v).rMax;
  const lv = levels(v, s);

  if (s.heat > 0.01) glow(g, 0, -6, rMax * 1.5, '#ff5a1e', 0.7 * s.heat);

  drawContents(g, v, s, fx, t, seed);

  // wall
  tracePath(g, p, 0);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  if (v.material === 'porcelain') {
    g.strokeStyle = s.heat > 0.3 ? css(mix('#e6eaee', '#ff7a3c', (s.heat - 0.3) * 0.9)) : '#e6eaee';
    g.lineWidth = 4.5;
  } else if (v.material === 'foam') {
    g.strokeStyle = '#f2f4f5';
    g.lineWidth = 7;
  } else {
    g.strokeStyle = GLASS;
    g.lineWidth = 1.8;
  }
  g.stroke();

  if (!v.material) {
    // highlights follow the left wall
    g.beginPath();
    let started = false;
    for (let i = 0; i <= 14; i++) {
      const h = hTop * (0.12 + (0.74 * i) / 14);
      const x = -(rAt(p, h) - Math.min(6, rAt(p, h) * 0.35));
      if (started) g.lineTo(x, -h);
      else {
        g.moveTo(x, -h);
        started = true;
      }
    }
    g.strokeStyle = GLASS_HI;
    g.lineWidth = Math.min(3.2, rMax * 0.12);
    g.stroke();
    g.beginPath();
    const hh = hTop * 0.5;
    g.moveTo(rAt(p, hh * 0.6) - 4, -hh * 0.6);
    g.lineTo(rAt(p, hh) - 4, -hh);
    g.strokeStyle = 'rgba(255,255,255,0.14)';
    g.lineWidth = 1.6;
    g.stroke();
    // rim front
    g.beginPath();
    g.ellipse(0, -hTop, rTop, clamp(rTop * 0.14, 1.2, 5), 0, 0, Math.PI);
    g.strokeStyle = GLASS;
    g.lineWidth = 1.5;
    g.stroke();
    if (v.spout) {
      g.beginPath();
      g.moveTo(-rTop + 1, -hTop);
      g.quadraticCurveTo(-rTop - 7, -hTop - 1, -rTop - 6, -hTop + 4);
      g.stroke();
    }
    // graduations
    if (v.grads) {
      g.strokeStyle = 'rgba(255,255,255,0.34)';
      g.lineWidth = 1;
      for (let i = 1; i <= v.grads; i++) {
        const h = lv.base + (lv.span * i) / v.grads;
        const r = rAt(p, h);
        g.beginPath();
        g.moveTo(r - 3, -h);
        g.lineTo(r - (i % 2 ? 9 : 13), -h);
        g.stroke();
      }
    }
  }

  // bung or lid
  if (s.stopper > 0.5) {
    g.beginPath();
    g.moveTo(-rTop - 2.5, -hTop - 8);
    g.lineTo(rTop + 2.5, -hTop - 8);
    g.lineTo(rTop - 2, -hTop + 9);
    g.lineTo(-rTop + 2, -hTop + 9);
    g.closePath();
    const gr = g.createLinearGradient(-rTop, 0, rTop, 0);
    gr.addColorStop(0, '#5e2f22');
    gr.addColorStop(0.4, '#a65a3c');
    gr.addColorStop(1, '#4c241a');
    g.fillStyle = gr;
    g.fill();
  }
  if (s.lid > 0.5) {
    const wide = rTop + 7;
    g.fillStyle = v.material === 'glass' || !v.material ? 'rgba(214,236,250,0.55)' : '#eef1f3';
    g.beginPath();
    g.moveTo(-wide, -hTop - 1);
    g.quadraticCurveTo(0, -hTop - (v.material === 'porcelain' ? 12 : 6), wide, -hTop - 1);
    g.lineTo(wide, -hTop + 2);
    g.lineTo(-wide, -hTop + 2);
    g.closePath();
    g.fill();
    if (v.material === 'porcelain') {
      g.beginPath();
      g.arc(0, -hTop - 9, 3.4, 0, Math.PI * 2);
      g.fill();
    }
  }

  // above the mouth
  const mouthY = -hTop - (s.stopper > 0.5 ? 8 : 0);
  if (s.foam > 1.001) {
    const over = Math.min(1, s.foam - 1);
    const col = s.foamColor;
    const fr = rng(seed + 57);
    const colH = over * 120;
    for (let i = 0; i < 26 + over * 60; i++) {
      const u = fr();
      const side = fr() < 0.5 ? -1 : 1;
      let x;
      let y;
      if (u < 0.55) {
        x = (fr() * 2 - 1) * rTop * (1.05 + 0.25 * over);
        y = mouthY - fr() * colH;
      } else {
        const d = fr() * over * hTop * 0.95;
        x = side * (rAt(p, Math.max(0, hTop - d)) + 3 + fr() * 9 * over);
        y = mouthY + d;
      }
      const r = 4 + fr() * 7;
      g.beginPath();
      g.arc(x + Math.sin(t * 2 + i) * 0.8, y + Math.cos(t * 1.6 + i) * 0.8, r, 0, Math.PI * 2);
      g.fillStyle = css(shade(col, 0.08), 0.9);
      g.fill();
      g.strokeStyle = css(shade(col, -0.25), 0.5);
      g.lineWidth = 0.7;
      g.stroke();
    }
  }
  const surfaceY = -Math.max(lv.h2, lv.base + (s.solid > 0.02 ? 6 + s.solid * 10 : 0));
  let fy = v.fireAt === 'surface' ? surfaceY : mouthY;
  let fxAt = 0;
  if (s.floater > 0.01) {
    // it rides the surface on a cushion of gas, so it never sits still
    const room = Math.max(4, rAt(v.profile, lv.h2) - 14);
    fxAt = (Math.sin(t * (1.1 + s.dart * 5.2) + seed) * 0.62 + Math.sin(t * (2.3 + s.dart * 8.4) + seed * 1.7) * 0.38) * room * (0.25 + s.dart * 0.7);
    fy = -lv.h2 - 2;
    const r = 3 + s.floater * 7;
    g.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < 5; i++) {
      const q = (t * 3 + i / 5) % 1;
      g.beginPath();
      g.arc(fxAt - Math.sign(Math.cos(t * (1.1 + s.dart * 5.2) + seed)) * (r + q * 16), -lv.h2 + 1, 1.6 * (1 - q) + 0.4, 0, 7);
      g.fill();
    }
    const gr = g.createRadialGradient(fxAt - r * 0.3, fy - r * 0.35, 0.5, fxAt, fy, r);
    gr.addColorStop(0, '#ffffff');
    gr.addColorStop(0.35, css(s.floaterColor));
    gr.addColorStop(1, css(shade(s.floaterColor, -0.45)));
    g.fillStyle = gr;
    g.beginPath();
    g.ellipse(fxAt, fy, r, r * 0.82, 0, 0, 7);
    g.fill();
    fy -= r * 0.6;
  }
  if (s.fire > 0.01) {
    const wide = v.fireAt === 'surface' || s.floater > 0.01 ? 0.34 : 0.24;
    drawFlame(g, fxAt, fy, 18 + s.fire * 66, s.fireColor, t, { seed, wide });
  }
  if (fx.sparks.length) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineWidth = 1.4;
    for (const q of fx.sparks) {
      g.strokeStyle = `rgba(255,${200 + Math.random() * 55 | 0},${120 + q.life * 120 | 0},${Math.min(1, q.life * 2.2)})`;
      g.beginPath();
      g.moveTo(q.x, fy + q.y);
      g.lineTo(q.x - q.vx * 0.03, fy + q.y - q.vy * 0.03);
      g.stroke();
    }
    g.restore();
  }
  if (fx.puffs.length) {
    const vc = s.vaporColor;
    for (const q of fx.puffs) {
      const a = Math.sin((q.life / q.max) * Math.PI) * 0.8;
      const gr = g.createRadialGradient(q.x, mouthY - q.y, 0, q.x, mouthY - q.y, q.r);
      gr.addColorStop(0, css(vc, a));
      gr.addColorStop(1, css(vc, 0));
      g.fillStyle = gr;
      g.fillRect(q.x - q.r, mouthY - q.y - q.r, q.r * 2, q.r * 2);
    }
  }
}

export { levels };
