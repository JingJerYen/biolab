// @ts-check
// Onion epidermis, wet mount, iodine. One layer of long brick-like cells: the first slide most students make.
import { tr } from '../lang.js';
import { rng, noise2, blob, trace, glass, lw } from './common.js';

// stained with iodine, and as it looks in plain water
const INKS = {
  iodine: { wall: 'rgba(112,78,26,0.8)', tint: 'rgba(214,168,62,0.13)', nucleus: 'rgba(146,92,18,0.8)', nucleolus: 'rgba(84,46,8,0.9)', strand: 'rgba(120,90,40,0.2)', grain: 'rgba(110,80,30,0.4)', rim: 'rgba(84,50,10,0.7)', map: 'rgba(201,150,47,0.5)' },
  none: { wall: 'rgba(96,104,100,0.5)', tint: 'rgba(200,214,208,0.05)', nucleus: 'rgba(120,130,124,0.16)', nucleolus: 'rgba(90,100,96,0.3)', strand: 'rgba(110,120,116,0.1)', grain: 'rgba(100,110,106,0.2)', rim: 'rgba(90,100,96,0.3)', map: 'rgba(214,220,214,0.3)' },
};

export default {
  id: 'onion-epidermis',
  name: tr('Onion epidermis', '洋蔥表皮細胞'),
  note: tr('Wet mount, iodine stain', '水埋玻片，碘液染色'),
  swatch: '#c9962f',

  /**
   * @param {number} seed
   * @param {{stain?: 'iodine' | 'none', bubbles?: number}} [opts]  an unstained mount shows walls and little else
   * @returns {import('./common.js').Prepared}
   */
  make(seed, opts = {}) {
    const r = rng(seed);
    const ink = INKS[opts.stain === 'none' ? 'none' : 'iodine'];
    const WALL = ink.wall, TINT = ink.tint, NUCLEUS = ink.nucleus, NUCLEOLUS = ink.nucleolus;
    const ox = (r() * 2 - 1) * 2200, oy = (r() * 2 - 1) * 1800, rot = (r() * 2 - 1) * 0.5;
    const patch = blob(r, 0, 0, 3300 + r() * 500, 2300 + r() * 400);

    // Rows of cells in the tissue's own frame. Neighbours share their end wall, which is a shallow chevron.
    /** @type {{i: number, y0: number, y1: number, cells: any[]}[]} */
    const rows = [];
    // the wall between two rows wanders a little, and both rows follow the same line
    const edge = (i, y, x) => y + (noise2(x / 330, i * 7.3, seed) - 0.5) * 30;
    for (let y = -2900, i = 0; y < 2900; i++) {
      const hgt = 62 + r() * 40;
      const row = { i, y0: y, y1: y + hgt, cells: [] };
      let a = -3900 + r() * 300, a2 = a + (r() * 2 - 1) * 16, ap = (r() * 2 - 1) * 14;
      while (a < 3900) {
        const len = 190 + r() * 250;
        const b = a + len, b2 = b + (r() * 2 - 1) * 18, bp = (r() * 2 - 1) * 14;
        const cx = (a + b) / 2, cy = y + hgt / 2;
        if (patch.inside(cx, cy)) {
          const side = r();
          row.cells.push({
            a, a2, ap, b, b2, bp,
            nx: a + len * (0.2 + r() * 0.6),
            ny: y + hgt * (side < 0.35 ? 0.24 : side < 0.7 ? 0.76 : 0.5),
            nw: 10 + r() * 3, nh: 7.5 + r() * 2.5, nt: (r() - 0.5) * 0.8,
            nz: r() < 0.5 ? 0 : 1,
            g: Math.floor(r() * 1e9),
          });
        }
        a = b; a2 = b2; ap = bp;
      }
      if (row.cells.length) rows.push(row);
      y += hgt;
    }

    /** Run fn on every cell that can be seen, in the tissue's frame. */
    const each = (ctx, v, fn) => {
      const c = Math.cos(-rot), s = Math.sin(-rot);
      const lx = (v.x - ox) * c - (v.y - oy) * s, ly = (v.x - ox) * s + (v.y - oy) * c;
      // the field is round: each row is cut where the circle crosses it
      const rad = v.r + 40;
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(rot);
      for (const row of rows) {
        const dy = ly < row.y0 ? row.y0 - ly : ly > row.y1 ? ly - row.y1 : 0;
        if (dy > rad) continue;
        const span = Math.sqrt(rad * rad - dy * dy) + 30;
        for (const cell of row.cells) {
          if (cell.b < lx - span || cell.a > lx + span) continue;
          fn(cell, row);
        }
      }
      ctx.restore();
    };

    const walls = (ctx, v) => {
      ctx.beginPath();
      each(ctx, v, (c, row) => {
        const top = (x) => edge(row.i, row.y0, x), bot = (x) => edge(row.i + 1, row.y1, x);
        // at scanning power a straight wall is as good as a wavy one
        const n = v.k < 0.14 ? 1 : Math.max(1, Math.round((c.b - c.a) / 70));
        ctx.moveTo(c.a, top(c.a));
        for (let j = 1; j <= n; j++) { const x = c.a + ((c.b - c.a) * j) / n; ctx.lineTo(x, top(x)); }
        ctx.lineTo((c.b + c.b2) / 2 + c.bp, (top(c.b) + bot(c.b2)) / 2);
        for (let j = 0; j <= n; j++) { const x = c.b2 + ((c.a2 - c.b2) * j) / n; ctx.lineTo(x, bot(x)); }
        ctx.lineTo((c.a + c.a2) / 2 + c.ap, (top(c.a) + bot(c.a2)) / 2);
        ctx.closePath();
      });
      // the path was laid down inside each()'s transform, so paint it in the same frame
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(rot);
      ctx.fillStyle = TINT;
      ctx.fill();
      ctx.strokeStyle = WALL;
      ctx.lineJoin = 'round';
      ctx.lineWidth = lw(v, 3.2, 0.9);
      ctx.globalAlpha = v.s * 3.2 < 0.9 ? 0.55 : 1;
      ctx.stroke();
      ctx.restore();
      ctx.globalAlpha = 1;
    };

    const nuclei = (which) => (ctx, v) => {
      const detail = v.k > 0.45;
      each(ctx, v, (c) => {
        if (c.nz !== which) return;
        const rr = detail ? rng(c.g) : Math.random;
        if (detail) {
          // strands of cytoplasm run from the nucleus to the walls, with granules along them
          ctx.strokeStyle = ink.strand;
          ctx.lineWidth = lw(v, 0.9, 0.6);
          ctx.fillStyle = ink.grain;
          for (let i = 0; i < 4; i++) {
            const t = rr() * 6.283, len = 25 + rr() * 50;
            const ex = c.nx + Math.cos(t) * len, ey = c.ny + Math.sin(t) * len * 0.35;
            ctx.beginPath();
            ctx.moveTo(c.nx, c.ny);
            ctx.lineTo(ex, ey);
            ctx.stroke();
            for (let j = 0; j < 4; j++) {
              const q = rr();
              ctx.beginPath();
              ctx.arc(c.nx + (ex - c.nx) * q + (rr() - 0.5) * 5, c.ny + (ey - c.ny) * q + (rr() - 0.5) * 5, 0.7 + rr() * 0.6, 0, 6.283);
              ctx.fill();
            }
          }
        }
        ctx.fillStyle = NUCLEUS;
        ctx.beginPath();
        ctx.ellipse(c.nx, c.ny, Math.max(c.nw, 1.1 / v.s), Math.max(c.nh, 1.1 / v.s), c.nt, 0, 6.283);
        ctx.fill();
        if (detail) {
          ctx.strokeStyle = ink.rim;
          ctx.lineWidth = lw(v, 0.7, 0.6);
          ctx.stroke();
          ctx.fillStyle = NUCLEOLUS;
          const n = rr() < 0.55 ? 1 : 2;
          for (let i = 0; i < n; i++) {
            ctx.beginPath();
            ctx.arc(c.nx + (rr() - 0.5) * c.nw * 0.9, c.ny + (rr() - 0.5) * c.nh * 0.8, 1.5 + rr() * 0.7, 0, 6.283);
            ctx.fill();
          }
        }
      });
    };

    const outline = patch.outline().map(([x, y]) => [ox + x * Math.cos(rot) - y * Math.sin(rot), oy + x * Math.sin(rot) + y * Math.cos(rot)]);

    return {
      spot: [ox, oy],
      targets: { specimen: { x: ox, y: oy, r: 1700 } },
      planes: [{ z: 0, thick: 14 }],
      focusZ: 0,
      tilt: { a: (r() * 2 - 1) * 0.0022, b: (r() * 2 - 1) * 0.0022 },
      layers: [
        ...glass(r, { bubbles: opts.bubbles ?? 5, near: { x: ox, y: oy, spread: 3600 } }).filter((l) => l.id !== 'dust-top'),
        { id: 'walls', z: 0, thick: 14, draw: walls },
        { id: 'nuclei-low', z: -5, thick: 3, draw: nuclei(0) },
        { id: 'nuclei-high', z: 5, thick: 3, draw: nuclei(1) },
        ...glass(rng(seed + 1), { bubbles: 0 }).filter((l) => l.id === 'dust-top'),
      ],
      map(ctx) {
        trace(ctx, outline);
        ctx.fillStyle = ink.map;
        ctx.fill();
      },
    };
  },
};
