// @ts-check
// A scrap of newsprint with a letter e on it: the first slide in almost every microscopy course, because
// it shows that the image is upside down and that paper is far too thick to be sharp all at once.
import { tr } from '../lang.js';
import { rng, glass, lw, seen } from './common.js';

const W = 3600, H = 2600; // half-size of the scrap

export default {
  id: 'letter-e',
  name: tr('Letter e', '字母 e'),
  note: tr('Dry mount of newsprint', '報紙剪下的字，乾式玻片'),
  swatch: '#8d8574',

  /** @returns {import('./common.js').Prepared} */
  make(seed, opts = {}) {
    const r = rng(seed);
    const ox = (r() * 2 - 1) * 1500, oy = (r() * 2 - 1) * 1200, rot = (r() * 2 - 1) * 0.12;
    const fibres = (n) => Array.from({ length: n }, () => {
      // wood fibres: long flat ribbons, nearly straight, lying every way
      const x = (r() * 2 - 1) * W, y = (r() * 2 - 1) * H, len = 500 + r() * 1300, t = r() * 6.283, bend = (r() - 0.5) * 0.5;
      return { x, y, x2: x + Math.cos(t) * len, y2: y + Math.sin(t) * len, cx: x + Math.cos(t + bend) * len * 0.5, cy: y + Math.sin(t + bend) * len * 0.5, w: 14 + r() * 22, len };
    });
    const sheets = [fibres(620), fibres(620), fibres(620)];
    const lines = ['see', 'here', 'open'];

    const inFrame = (ctx, v, fn) => {
      const c = Math.cos(-rot), s = Math.sin(-rot);
      const lv = { ...v, x: (v.x - ox) * c - (v.y - oy) * s, y: (v.x - ox) * s + (v.y - oy) * c, r: v.r * 1.3 };
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(rot);
      fn(lv);
      ctx.restore();
    };

    const paper = (i) => (ctx, v) => inFrame(ctx, v, (lv) => {
      if (i === 0) {
        // paper lets some light through: a grey ground under the fibres
        ctx.fillStyle = 'rgba(96,86,66,0.42)';
        ctx.fillRect(-W, -H, W * 2, H * 2);
      }
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(74,64,48,0.2)';
      // at scanning power every other fibre is enough
      const step = v.k < 0.14 ? 2 : 1;
      for (let j = 0; j < sheets[i].length; j += step) {
        const f = sheets[i][j];
        if (!seen(lv, f.x, f.y, f.len)) continue;
        ctx.lineWidth = lw(v, f.w * (step === 2 ? 1.4 : 1), 0.7);
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.quadraticCurveTo(f.cx, f.cy, f.x2, f.y2);
        ctx.stroke();
      }
    });

    const ink = (ctx, v) => inFrame(ctx, v, () => {
      ctx.fillStyle = 'rgba(14,13,12,0.9)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '1500px Georgia, "Times New Roman", serif';
      lines.forEach((t, i) => ctx.fillText(t, 0, (i - 1) * 1650));
    });

    return {
      spot: [ox + 620 * Math.cos(rot), oy + 620 * Math.sin(rot)],
      targets: {
        specimen: { x: ox, y: oy, r: 2200 },
        e: { x: ox + 620 * Math.cos(rot), y: oy + 620 * Math.sin(rot), r: 380 },
      },
      focusZ: 22,
      tilt: { a: (r() * 2 - 1) * 0.002, b: (r() * 2 - 1) * 0.002 },
      layers: [
        ...glass(r, { bubbles: 0 }).filter((l) => l.id !== 'dust-top'),
        { id: 'paper-low', z: -28, thick: 18, draw: paper(0) },
        { id: 'paper-mid', z: 0, thick: 18, draw: paper(1) },
        { id: 'ink', z: 22, thick: 14, draw: ink },
        { id: 'paper-high', z: 30, thick: 18, draw: paper(2) },
        ...glass(rng(seed + 1), { bubbles: 0 }).filter((l) => l.id === 'dust-top'),
      ],
      map(ctx) {
        ctx.save();
        ctx.translate(ox, oy);
        ctx.rotate(rot);
        ctx.fillStyle = 'rgba(190,182,160,0.9)';
        ctx.fillRect(-W, -H, W * 2, H * 2);
        ctx.fillStyle = 'rgba(20,18,16,0.85)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '1500px Georgia, "Times New Roman", serif';
        lines.forEach((t, i) => ctx.fillText(t, 0, (i - 1) * 1650));
        ctx.restore();
      },
    };
  },
};
