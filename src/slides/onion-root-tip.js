// @ts-check
// Onion root tip squash, aceto-carmine. Files of small cells behind the root cap, about one in eight of
// them caught in mitosis. The slide every cell-division practical is built on.
import { tr } from '../lang.js';
import { rng, noise2, trace, glass, lw } from './common.js';

const CYTO = 'rgba(232,150,172,0.3)';
const WALL = 'rgba(140,60,92,0.5)';
const NUC = 'rgba(168,38,92,0.62)';
const CHROM = 'rgba(112,12,62,0.92)';
const PALE = 'rgba(240,178,196,0.8)';

/** Stage of the cell cycle. */
export const PHASES = ['interphase', 'prophase', 'metaphase', 'anaphase', 'telophase'];

export default {
  id: 'onion-root-tip',
  name: tr('Onion root tip', '洋蔥根尖'),
  note: tr('Squash, aceto-carmine stain', '壓片，醋酸洋紅染色'),
  swatch: '#b8386a',

  /** @returns {import('./common.js').Prepared & {cells: any[]}} */
  make(seed, opts = {}) {
    const r = rng(seed);
    const ox = (r() * 2 - 1) * 1800 - 2000, oy = (r() * 2 - 1) * 1800, rot = (r() * 2 - 1) * 0.6;
    const LEN = 4200;
    const half = (x) => 500 * Math.sqrt(Math.min(1, Math.max(0, x) / 380)) * (0.94 + 0.12 * noise2(x / 500, 3, seed));
    // cells are short in the meristem and stretch behind it
    const lenAt = (x) => (x < 260 ? 30 : x < 1300 ? 17 + (x - 260) * 0.005 : 22 + (x - 1300) * 0.042);
    const mitotic = (x) => (x < 300 ? 0 : x < 1250 ? 0.13 : x < 1500 ? 0.13 * (1 - (x - 1250) / 250) : 0);

    /** @type {any[]} */
    const cells = [];
    const add = (x, y, a, b, extra = {}) => {
      const p = r();
      const m = mitotic(x);
      // of the dividing cells, about half are in prophase
      const ph = p >= m ? 0 : p < m * 0.5 ? 1 : p < m * 0.68 ? 2 : p < m * 0.8 ? 3 : 4;
      const wx = (noise2(x / 230, y / 230, seed) - 0.5) * 50, wy = (noise2(x / 230 + 40, y / 230, seed) - 0.5) * 50;
      cells.push({
        x: x + wx, y: y + wy, a, b,
        t: (r() - 0.5) * 0.2,
        ph,
        nr: Math.min(a, b) * (x < 260 ? 0.42 : 0.66) * (0.9 + r() * 0.2),
        zone: x < 260 ? 0 : x < 1400 ? 1 : 2,
        L: noise2(x / 320, y / 320, seed + 9) > 0.5 ? 1 : 0,
        g: Math.floor(r() * 1e9),
        ...extra,
      });
    };
    for (let y = -560; y < 560;) {
      const hgt = 21 + r() * 5;
      const yc = y + hgt / 2;
      let x = 0;
      // the file starts where the root is wide enough to hold it
      while (x < LEN && half(x) < Math.abs(yc)) x += 12;
      x += r() * 14;
      while (x < LEN) {
        const len = lenAt(x) * (0.82 + r() * 0.4);
        if (half(x + len / 2) >= Math.abs(yc) && r() > 0.02) add(x + len / 2, yc, len / 2 - 0.7, hgt / 2 - 0.7);
        x += len;
      }
      y += hgt;
    }
    // cells shaken loose by the squash
    for (let i = 0; i < 90; i++) {
      const x = r() * LEN, side = r() < 0.5 ? -1 : 1;
      const len = lenAt(x);
      add(x, side * (half(x) + 20 + r() * r() * 380), len / 2, 11, { t: r() * 3.14 });
    }

    // buckets for finding the cells in view
    const B = 160;
    /** @type {Map<number, any[]>} */
    const grid = new Map();
    for (const c of cells) {
      const key = Math.floor(c.x / B) * 4096 + Math.floor(c.y / B);
      let g = grid.get(key);
      if (!g) grid.set(key, (g = []));
      g.push(c);
    }

    const body = (which) => (ctx, v) => {
      const c0 = Math.cos(-rot), s0 = Math.sin(-rot);
      const lx = (v.x - ox) * c0 - (v.y - oy) * s0, ly = (v.x - ox) * s0 + (v.y - oy) * c0;
      // the field is round, so only cells within its radius are worth drawing
      const rad = v.r + 70, rad2 = rad * rad;
      /** @type {any[]} */
      let list = [];
      if (rad > 1500) list = cells;
      else {
        for (let gx = Math.floor((lx - rad) / B); gx <= Math.floor((lx + rad) / B); gx++) {
          for (let gy = Math.floor((ly - rad) / B); gy <= Math.floor((ly + rad) / B); gy++) {
            const g = grid.get(gx * 4096 + gy);
            if (g) for (const c of g) if ((c.x - lx) * (c.x - lx) + (c.y - ly) * (c.y - ly) < rad2) list.push(c);
          }
        }
      }
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(rot);
      if (v.k < 0.14) scanning(ctx, v, list, which);
      else if (v.k < 0.6) low(ctx, v, list, which);
      else for (const c of list) if (c.L === which) high(ctx, v, c);
      ctx.restore();
    };

    // the root as the naked eye sees it: a pink streak, darker at the tip
    const c1 = Math.cos(rot), s1 = Math.sin(rot);
    const out = [];
    for (let x = 0; x <= LEN; x += 150) out.push([x, half(x) + 30]);
    for (let x = LEN; x >= 0; x -= 150) out.push([x, -half(x) - 30]);
    const outline = out.map(([x, y]) => [ox + x * c1 - y * s1, oy + x * s1 + y * c1]);

    // a good place to look: a cell in metaphase
    const star = cells.find((c) => c.ph === 2 && c.zone === 1 && c.L === 1 && Math.abs(c.y) < 150) || cells[0];

    const world = (x, y) => [ox + x * c1 - y * s1, oy + x * s1 + y * c1];
    const place = (x, y, rad) => { const [wx, wy] = world(x, y); return { x: wx, y: wy, r: rad }; };
    // every cell can be pointed at; a long cell is picked by its middle
    const things = cells.map((c, i) => { const [x, y] = world(c.x, c.y); return { id: i, x, y, r: Math.min(c.a, c.b) + 2, cls: PHASES[c.ph], z: c.L ? 1.6 : -1.6 }; });
    // the best square to count in: where the dividing cells are thickest
    let best = star, most = -1;
    for (const c of cells) {
      if (c.ph === 0 || c.zone !== 1 || Math.abs(c.y) > 250) continue;
      let n = 0;
      for (const o of cells) if (o.ph > 0 && Math.abs(o.x - c.x) < 80 && Math.abs(o.y - c.y) < 80) n++;
      if (n > most) { most = n; best = c; }
    }

    return {
      cells,
      things,
      spot: world(star.x, star.y),
      targets: {
        specimen: place(1500, 0, 1300),
        tip: place(120, 0, 200),
        meristem: place(780, 0, 380),
        elongation: place(2700, 0, 600),
        metaphase: place(star.x, star.y, 14),
        count: place(best.x, best.y, 0),
      },
      planes: [{ z: -1.6, thick: 1.2 }, { z: 1.6, thick: 1.2 }],
      focusZ: 1.6,
      tilt: { a: (r() * 2 - 1) * 0.003, b: (r() * 2 - 1) * 0.003 },
      layers: [
        ...glass(r, { bubbles: 3, near: { x: ox + 1500, y: oy, spread: 3000 } }).filter((l) => l.id !== 'dust-top'),
        { id: 'cells-low', z: -1.6, thick: 1.2, draw: body(0) },
        { id: 'cells-high', z: 1.6, thick: 1.2, draw: body(1) },
        ...glass(rng(seed + 1), { bubbles: 0 }).filter((l) => l.id === 'dust-top'),
      ],
      map(ctx) {
        trace(ctx, outline);
        ctx.fillStyle = 'rgba(184,56,106,0.55)';
        ctx.fill();
      },
    };
  },
};

/** 4x: every cell is a stained speck, and the meristem shows as the dark band behind the tip. */
function scanning(ctx, v, list, which) {
  ctx.fillStyle = 'rgba(226,140,166,0.34)';
  ctx.beginPath();
  for (const c of list) if (c.L === which) ctx.rect(c.x - c.a, c.y - c.b, c.a * 2, c.b * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(150,30,84,0.62)';
  ctx.beginPath();
  for (const c of list) {
    if (c.L !== which) continue;
    const q = Math.max(c.nr, 0.6 / v.s);
    ctx.rect(c.x - q, c.y - q, q * 2, q * 2);
  }
  ctx.fill();
}

/** 10x: cells and nuclei are clear; a dividing cell shows as a darker, tighter figure. */
function low(ctx, v, list, which) {
  ctx.fillStyle = CYTO;
  ctx.strokeStyle = WALL;
  ctx.lineWidth = lw(v, 0.9, 0.6);
  ctx.beginPath();
  for (const c of list) if (c.L === which) ctx.rect(c.x - c.a, c.y - c.b, c.a * 2, c.b * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = NUC;
  ctx.beginPath();
  for (const c of list) {
    if (c.L !== which || c.ph) continue;
    ctx.moveTo(c.x + c.nr, c.y);
    ctx.arc(c.x, c.y, c.nr, 0, 6.283);
  }
  ctx.fill();
  ctx.fillStyle = CHROM;
  ctx.beginPath();
  for (const c of list) {
    if (c.L !== which || !c.ph) continue;
    if (c.ph === 1) {
      ctx.moveTo(c.x + c.nr, c.y);
      ctx.arc(c.x, c.y, c.nr * 0.95, 0, 6.283);
    } else if (c.ph === 2) ctx.rect(c.x - 1.6, c.y - c.b * 0.8, 3.2, c.b * 1.6);
    else {
      const d = c.ph === 3 ? c.a * 0.38 : c.a * 0.6;
      ctx.rect(c.x - d - 1.5, c.y - c.b * 0.68, 3, c.b * 1.36);
      ctx.rect(c.x + d - 1.5, c.y - c.b * 0.68, 3, c.b * 1.36);
    }
  }
  ctx.fill();
}

/** 40x and 100x: one cell with its nucleus or its chromosomes. Onion has 16. */
function high(ctx, v, c) {
  const rr = rng(c.g);
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(c.t);
  const { a, b, nr } = c;
  const corner = Math.min(3.5, b * 0.4);
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(-a, -b, a * 2, b * 2, corner);
  else ctx.rect(-a, -b, a * 2, b * 2);
  ctx.fillStyle = c.zone === 2 ? 'rgba(236,168,186,0.17)' : CYTO;
  ctx.fill();
  ctx.strokeStyle = WALL;
  ctx.lineWidth = lw(v, 0.9, 0.7);
  ctx.stroke();
  ctx.lineCap = 'round';

  if (c.ph === 0) {
    ctx.fillStyle = c.zone === 0 ? 'rgba(168,38,92,0.45)' : NUC;
    ctx.beginPath();
    ctx.arc(0, 0, nr, 0, 6.283);
    ctx.fill();
    // chromatin is grainy; the nucleoli take up little stain
    ctx.fillStyle = 'rgba(120,16,70,0.4)';
    for (let i = 0; i < 9; i++) {
      const t = rr() * 6.283, q = Math.sqrt(rr()) * nr * 0.85;
      ctx.beginPath();
      ctx.arc(Math.cos(t) * q, Math.sin(t) * q, nr * (0.08 + rr() * 0.08), 0, 6.283);
      ctx.fill();
    }
    ctx.fillStyle = PALE;
    const n = rr() < 0.5 ? 1 : 2;
    for (let i = 0; i < n; i++) {
      const t = rr() * 6.283, q = rr() * nr * 0.5;
      ctx.beginPath();
      ctx.arc(Math.cos(t) * q, Math.sin(t) * q, nr * 0.2, 0, 6.283);
      ctx.fill();
    }
  } else if (c.ph === 1) {
    // prophase: the chromatin has drawn itself into threads, still inside a round nucleus
    ctx.fillStyle = 'rgba(168,38,92,0.2)';
    ctx.beginPath();
    ctx.arc(0, 0, nr * 1.05, 0, 6.283);
    ctx.fill();
    ctx.strokeStyle = CHROM;
    ctx.lineWidth = lw(v, 1.05, 0.7);
    for (let i = 0; i < 16; i++) {
      const t = rr() * 6.283, q = Math.sqrt(rr()) * nr * 0.8, u = rr() * 6.283, len = nr * (0.5 + rr() * 0.5);
      const x = Math.cos(t) * q, y = Math.sin(t) * q;
      ctx.beginPath();
      ctx.moveTo(x - Math.cos(u) * len * 0.5, y - Math.sin(u) * len * 0.5);
      ctx.quadraticCurveTo(x + Math.cos(u + 1.6) * len * 0.5, y + Math.sin(u + 1.6) * len * 0.5, x + Math.cos(u) * len * 0.5, y + Math.sin(u) * len * 0.5);
      ctx.stroke();
    }
  } else if (c.ph === 2) {
    // metaphase: every chromosome on the equator, arms hanging out to both sides
    ctx.strokeStyle = CHROM;
    ctx.lineWidth = lw(v, 1.5, 0.8);
    for (let i = 0; i < 16; i++) {
      const y = ((i + 0.5) / 16 - 0.5) * b * 1.55 + (rr() - 0.5) * 1.2, x = (rr() - 0.5) * 1.2;
      for (const sgn of [-1, 1]) {
        const len = 2.2 + rr() * 2.4;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + sgn * len, y + (rr() - 0.5) * 3);
        ctx.stroke();
      }
    }
  } else if (c.ph === 3) {
    // anaphase: two sets pulled apart centromere first, the arms trailing
    const d = a * (0.3 + rr() * 0.22);
    ctx.strokeStyle = CHROM;
    ctx.lineWidth = lw(v, 1.3, 0.8);
    for (const sgn of [-1, 1]) {
      for (let i = 0; i < 16; i++) {
        const y = ((i + 0.5) / 16 - 0.5) * b * 1.3 + (rr() - 0.5), x = sgn * (d + (rr() - 0.5) * 1.2);
        const len = 2.4 + rr() * 2.2;
        ctx.beginPath();
        ctx.moveTo(x - sgn * len, y - 0.9 - rr());
        ctx.lineTo(x, y);
        ctx.lineTo(x - sgn * len, y + 0.9 + rr());
        ctx.stroke();
      }
    }
  } else {
    // telophase: a dense clump at each end, and the cell plate growing across the middle
    ctx.fillStyle = CHROM;
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(sgn * a * 0.58, 0, Math.min(3.2, a * 0.26), b * 0.66, 0, 0, 6.283);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(140,60,92,0.6)';
    ctx.lineWidth = lw(v, 0.8, 0.6);
    ctx.setLineDash([1.6, 1.4]);
    ctx.beginPath();
    ctx.moveTo(0, -b * 0.86);
    ctx.lineTo(0, b * 0.86);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}
