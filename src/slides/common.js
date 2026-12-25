// @ts-check
// What every prepared slide shares: random numbers that repeat, and the glass itself.
// A slide is a stack of layers at different heights. Each layer draws itself in slide coordinates
// (micrometres from the centre of the coverslip); the microscope decides how blurred each one is.

/**
 * @typedef {object} View
 * @property {number} x  centre of the field, slide coordinates
 * @property {number} y
 * @property {number} r  radius to draw, micrometres
 * @property {number} k  screen pixels per micrometre
 * @property {number} s  canvas pixels per micrometre
 */

/**
 * @typedef {object} Layer
 * @property {string} id
 * @property {number} z       height above the specimen plane, micrometres (the coverslip is above, +)
 * @property {number} [thick] depth of the layer: it stays sharp over this range
 * @property {(ctx: CanvasRenderingContext2D, v: View) => void} draw
 */

/**
 * @typedef {object} Prepared  One physical slide, made from a seed.
 * @property {Layer[]} layers
 * @property {{a: number, b: number}} tilt
 * @property {number} focusZ  the layer a student is meant to focus on
 * @property {number[]} spot  a place on the slide worth looking at
 * @property {Record<string, {x: number, y: number, r: number}>} [targets]  named places an experiment can send the student to
 * @property {{z: number, thick: number}[]} [planes]  the heights that count as "in focus" (default: focusZ)
 * @property {import('../scope/tasks.js').Thing[]} [things]  what can be pointed at and counted
 * @property {(ctx: CanvasRenderingContext2D) => void} map  the specimen as the naked eye sees it
 */

/** Coverslip half-width: an 18 mm square. */
export const COVER = 9000;

/** A seeded random number generator (mulberry32). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hash2 = (ix, iy, seed) => {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Smooth noise in 0..1. */
export function noise2(x, y, seed = 1) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed), c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** Whether a thing of radius rad at (x, y) can be in the drawn field. */
export const seen = (/** @type {View} */ v, x, y, rad = 0) => Math.abs(x - v.x) < v.r + rad && Math.abs(y - v.y) < v.r + rad;

/** A line width in micrometres that never gets thinner than minPx canvas pixels. */
export const lw = (/** @type {View} */ v, um, minPx = 0.8) => Math.max(um, minPx / v.s);

/**
 * An irregular patch of tissue: a wobbly ellipse.
 * @returns {{inside: (x: number, y: number) => boolean, outline: () => number[][]}}
 */
export function blob(r, ox, oy, rx, ry) {
  const p1 = r() * 6.283, p2 = r() * 6.283, p3 = r() * 6.283;
  const rad = (t) => 1 + 0.11 * Math.sin(3 * t + p1) + 0.07 * Math.sin(5 * t + p2) + 0.04 * Math.sin(9 * t + p3);
  return {
    inside(x, y) {
      const dx = (x - ox) / rx, dy = (y - oy) / ry;
      const q = rad(Math.atan2(dy, dx));
      return dx * dx + dy * dy < q * q;
    },
    outline() {
      const pts = [];
      for (let i = 0; i < 56; i++) {
        const t = (i / 56) * 6.283;
        pts.push([ox + Math.cos(t) * rx * rad(t), oy + Math.sin(t) * ry * rad(t)]);
      }
      return pts;
    },
  };
}

/** Trace a closed outline. */
export function trace(ctx, pts) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

/**
 * The glass around a specimen: dust on top of the coverslip and under the slide, the edge of the
 * coverslip, and air bubbles trapped in the mount. Students focus on all of these by mistake.
 * @param {() => number} r
 * @param {{bubbles?: number, near?: {x: number, y: number, spread: number}}} [opts]
 * @returns {Layer[]}
 */
export function glass(r, opts = {}) {
  const speck = (n, span) => Array.from({ length: n }, () => ({ x: (r() * 2 - 1) * span, y: (r() * 2 - 1) * span, rad: 3 + r() * r() * 26, a: 0.25 + r() * 0.4 }));
  const fibre = (n, span) => Array.from({ length: n }, () => {
    const x = (r() * 2 - 1) * span, y = (r() * 2 - 1) * span, len = 250 + r() * 900, t = r() * 6.283;
    return { x, y, x2: x + Math.cos(t) * len, y2: y + Math.sin(t) * len, cx: x + Math.cos(t + 0.9) * len * 0.5, cy: y + Math.sin(t + 0.9) * len * 0.5, w: 5 + r() * 9, len };
  });
  const top = { specks: speck(90, COVER), fibres: fibre(9, COVER) };
  const under = { specks: speck(60, COVER * 1.2), fibres: fibre(4, COVER) };
  const near = opts.near || { x: 0, y: 0, spread: 5000 };
  const bubbles = Array.from({ length: opts.bubbles ?? 4 }, () => ({ x: near.x + (r() * 2 - 1) * near.spread, y: near.y + (r() * 2 - 1) * near.spread, rad: 60 + r() * r() * 420 }));

  const dust = (set) => (ctx, v) => {
    ctx.fillStyle = '#2a2622';
    for (const p of set.specks) {
      if (!seen(v, p.x, p.y, p.rad)) continue;
      ctx.globalAlpha = p.a;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(p.rad, 0.7 / v.s), 0, 6.283);
      ctx.fill();
    }
    ctx.strokeStyle = '#3a342c';
    ctx.lineCap = 'round';
    for (const f of set.fibres) {
      if (!seen(v, f.x, f.y, f.len)) continue;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = lw(v, f.w);
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.quadraticCurveTo(f.cx, f.cy, f.x2, f.y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };

  return [
    { id: 'dust-under', z: -1050, draw: dust(under) },
    {
      id: 'mount', z: 6, thick: 30,
      draw(ctx, v) {
        // an air bubble: a black ring with a bright middle, because air bends the light away at its rim
        for (const b of bubbles) {
          if (!seen(v, b.x, b.y, b.rad)) continue;
          const g = ctx.createRadialGradient(b.x, b.y, b.rad * 0.5, b.x, b.y, b.rad);
          g.addColorStop(0, 'rgba(255,255,255,0.22)');
          g.addColorStop(0.62, 'rgba(255,255,255,0.05)');
          g.addColorStop(0.8, 'rgba(20,18,16,0.55)');
          g.addColorStop(0.93, 'rgba(8,8,8,0.96)');
          g.addColorStop(1, 'rgba(8,8,8,0.9)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.rad, 0, 6.283);
          ctx.fill();
        }
      },
    },
    {
      id: 'cover-edge', z: 90, thick: 170,
      draw(ctx, v) {
        if (Math.abs(v.x) + v.r < COVER - 60 && Math.abs(v.y) + v.r < COVER - 60) return;
        ctx.lineJoin = 'miter';
        ctx.strokeStyle = 'rgba(24,32,36,0.75)';
        ctx.lineWidth = lw(v, 34, 1.4);
        ctx.strokeRect(-COVER, -COVER, COVER * 2, COVER * 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = lw(v, 10, 0.7);
        ctx.strokeRect(-COVER + 30, -COVER + 30, COVER * 2 - 60, COVER * 2 - 60);
      },
    },
    { id: 'dust-top', z: 185, draw: dust(top) },
  ];
}

/**
 * The cracks of a coverslip crushed by an objective at (x, y).
 * @returns {Layer}
 */
export function cracks(x, y, seed = 7) {
  const r = rng(seed);
  /** @type {number[][][]} */
  const lines = [];
  const grow = (px, py, t, len, depth) => {
    const pts = [[px, py]];
    let d = 0;
    while (d < len) {
      const step = 40 + r() * 160;
      t += (r() - 0.5) * 0.5;
      px += Math.cos(t) * step;
      py += Math.sin(t) * step;
      d += step;
      pts.push([px, py]);
      if (depth < 2 && r() < 0.16) grow(px, py, t + (r() < 0.5 ? 1 : -1) * (0.5 + r() * 0.6), len * 0.45, depth + 1);
    }
    lines.push(pts);
  };
  const n = 6 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) grow(x, y, (i / n) * 6.283 + r() * 0.5, 2500 + r() * 9000, 0);
  return {
    id: 'cracks', z: 90, thick: 170,
    draw(ctx, v) {
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      for (const [style, w, min] of /** @type {[string, number, number][]} */ ([['rgba(8,10,12,0.9)', 16, 1.6], ['rgba(255,255,255,0.75)', 5, 0.6]])) {
        ctx.strokeStyle = style;
        ctx.lineWidth = lw(v, w, min);
        ctx.beginPath();
        for (const pts of lines) pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
        ctx.stroke();
      }
    },
  };
}
