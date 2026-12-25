// @ts-check
// Human cheek epithelium, smeared and stained with methylene blue. Thin, flat, irregular cells with a small
// dark nucleus and no wall: the animal cell every student compares with the onion.
import { tr } from '../lang.js';
import { rng, glass, lw, seen } from './common.js';

const INKS = {
  methylene: { body: 'rgba(120,170,226,0.3)', rim: 'rgba(52,96,170,0.6)', nucleus: 'rgba(22,52,140,0.88)', grain: 'rgba(40,80,160,0.35)', bug: 'rgba(20,40,120,0.75)', map: 'rgba(60,110,200,0.35)' },
  none: { body: 'rgba(210,216,214,0.06)', rim: 'rgba(110,120,118,0.3)', nucleus: 'rgba(120,128,126,0.22)', grain: 'rgba(110,118,116,0.15)', bug: 'rgba(110,118,116,0.25)', map: 'rgba(220,224,222,0.15)' },
};

export default {
  id: 'cheek-cells',
  name: tr('Cheek cells', '口腔上皮細胞'),
  note: tr('Smear, methylene blue stain', '抹片，亞甲藍液染色'),
  swatch: '#3f6fc4',

  /**
   * @param {number} seed
   * @param {{stain?: 'methylene' | 'none'}} [opts]
   * @returns {import('./common.js').Prepared}
   */
  make(seed, opts = {}) {
    const r = rng(seed);
    const ink = INKS[opts.stain === 'none' ? 'none' : 'methylene'];
    const ox = (r() * 2 - 1) * 1500, oy = (r() * 2 - 1) * 1200, rot = r() * 3.14;
    // the swab leaves a streak: cells singly and in clumps along it
    /** @type {any[]} */
    const cells = [];
    const cell = (x, y) => {
      const rad = 26 + r() * 12;
      const n = 9 + Math.floor(r() * 4);
      const p0 = r() * 6.283;
      // an irregular polygon with rounded corners, sometimes with one edge folded over
      const pts = Array.from({ length: n }, (_, i) => {
        const t = p0 + (i / n) * 6.283;
        const q = rad * (0.78 + r() * 0.36);
        return [Math.cos(t) * q, Math.sin(t) * q];
      });
      cells.push({ x, y, rad, pts, nx: (r() - 0.5) * rad * 0.5, ny: (r() - 0.5) * rad * 0.5, nr: 4.2 + r() * 1.4, nt: r() * 3.14, fold: r() < 0.3 ? r() * 6.283 : -1, g: Math.floor(r() * 1e9), L: r() < 0.25 ? 1 : 0 });
    };
    const c0 = Math.cos(rot), s0 = Math.sin(rot);
    const at = (u, w) => [ox + u * c0 - w * s0, oy + u * s0 + w * c0];
    let clump = null, most = 0;
    for (let i = 0; i < 46; i++) {
      const u = (r() * 2 - 1) * 3600, w = (r() + r() - 1) * 900;
      const k = r() < 0.4 ? 1 : 2 + Math.floor(r() * r() * 9);
      const [cx, cy] = at(u, w);
      for (let j = 0; j < k; j++) cell(cx + (r() - 0.5) * 34 * Math.sqrt(k) * 2.2, cy + (r() - 0.5) * 34 * Math.sqrt(k) * 2.2);
      if (k > most && Math.abs(u) < 2000) { most = k; clump = { x: cx, y: cy, r: 60 }; }
    }
    const bugs = Array.from({ length: 500 }, () => { const [x, y] = at((r() * 2 - 1) * 3800, (r() + r() - 1) * 1100); return { x, y, t: r() * 3.14, len: 1.5 + r() * 2 }; });

    const draw = (which) => (ctx, v) => {
      const detail = v.k > 0.45;
      for (const c of cells) {
        if (c.L !== which || !seen(v, c.x, c.y, c.rad + 6)) continue;
        ctx.save();
        ctx.translate(c.x, c.y);
        const trace = () => {
          ctx.beginPath();
          const n = c.pts.length;
          for (let i = 0; i <= n; i++) {
            const a = c.pts[i % n], b = c.pts[(i + 1) % n];
            const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
            if (i === 0) ctx.moveTo(mx, my);
            else ctx.quadraticCurveTo(a[0], a[1], mx, my);
          }
          ctx.closePath();
        };
        trace();
        ctx.fillStyle = ink.body;
        ctx.fill();
        ctx.strokeStyle = ink.rim;
        ctx.lineWidth = lw(v, 0.9, 0.7);
        ctx.stroke();
        if (c.fold >= 0 && v.k > 0.15) {
          // a folded edge is two thicknesses of cell, so it takes up twice the stain
          ctx.save();
          trace();
          ctx.clip();
          ctx.fillStyle = ink.body;
          ctx.beginPath();
          ctx.arc(Math.cos(c.fold) * c.rad * 1.25, Math.sin(c.fold) * c.rad * 1.25, c.rad * 0.75, 0, 6.283);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        if (detail) {
          const rr = rng(c.g);
          ctx.fillStyle = ink.grain;
          for (let i = 0; i < 26; i++) {
            const t = rr() * 6.283, q = rr() * c.rad * 0.7;
            ctx.beginPath();
            ctx.arc(Math.cos(t) * q, Math.sin(t) * q, 0.5 + rr() * 0.5, 0, 6.283);
            ctx.fill();
          }
        }
        ctx.fillStyle = ink.nucleus;
        ctx.beginPath();
        ctx.ellipse(c.nx, c.ny, Math.max(c.nr, 1 / v.s), Math.max(c.nr * 0.78, 1 / v.s), c.nt, 0, 6.283);
        ctx.fill();
        ctx.restore();
      }
      if (which === 0 && v.k > 0.45) {
        // mouth bacteria: tiny rods on and between the cells
        ctx.strokeStyle = ink.bug;
        ctx.lineWidth = lw(v, 0.6, 0.6);
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (const b of bugs) {
          if (!seen(v, b.x, b.y, 4)) continue;
          ctx.moveTo(b.x, b.y);
          ctx.lineTo(b.x + Math.cos(b.t) * b.len, b.y + Math.sin(b.t) * b.len);
        }
        ctx.stroke();
      }
    };

    const spot = clump || { x: ox, y: oy, r: 60 };
    return {
      spot: [spot.x, spot.y],
      targets: { specimen: { x: ox, y: oy, r: 2400 }, cells: spot },
      things: cells.map((c, i) => ({ id: i, x: c.x, y: c.y, r: c.rad, cls: 'cell', z: c.L ? 2.5 : 0 })),
      planes: [{ z: 0, thick: 2 }, { z: 2.5, thick: 2 }],
      focusZ: 0,
      tilt: { a: (r() * 2 - 1) * 0.002, b: (r() * 2 - 1) * 0.002 },
      layers: [
        ...glass(r, { bubbles: 3, near: { x: ox, y: oy, spread: 3600 } }).filter((l) => l.id !== 'dust-top'),
        { id: 'cells', z: 0, thick: 2, draw: draw(0) },
        { id: 'cells-high', z: 2.5, thick: 2, draw: draw(1) },
        ...glass(rng(seed + 1), { bubbles: 0 }).filter((l) => l.id === 'dust-top'),
      ],
      map(ctx) {
        ctx.save();
        ctx.translate(ox, oy);
        ctx.rotate(rot);
        ctx.fillStyle = ink.map;
        ctx.beginPath();
        ctx.ellipse(0, 0, 3800, 1000, 0, 0, 6.283);
        ctx.fill();
        ctx.restore();
      },
    };
  },
};
