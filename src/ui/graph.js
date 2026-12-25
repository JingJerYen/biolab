// @ts-check
// A small line/scatter plot for the notebook.
import { token } from './dom.js';

const PALETTE = ['#d81b78', '#1f7fd1', '#1e9d6b', '#d98a00', '#7a4fd6', '#c2452f'];

function niceStep(span, target) {
  const raw = span / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * mag;
}

const fmt = (v, step) => {
  // ticks are built by repeated addition, so "zero" can arrive as 5.6e-17
  if (Math.abs(v) < step * 1e-6) v = 0;
  const d = Math.max(0, Math.min(4, -Math.floor(Math.log10(step) + 1e-9)));
  return Math.abs(v) >= 1e4 || (Math.abs(v) < 1e-3 && v !== 0) ? v.toExponential(1) : v.toFixed(d);
};

/**
 * @param {HTMLCanvasElement} cv
 * @param {import('../types').GraphDef | null} def
 */
export function drawGraph(cv, def) {
  const r = cv.getBoundingClientRect();
  const dpr = Math.min(2.5, window.devicePixelRatio || 1);
  const Wc = Math.max(200, r.width || 300);
  const Hc = Math.max(150, r.height || 220);
  if (cv.width !== Math.round(Wc * dpr) || cv.height !== Math.round(Hc * dpr)) {
    cv.width = Math.round(Wc * dpr);
    cv.height = Math.round(Hc * dpr);
  }
  const g = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d'));
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, Wc, Hc);
  const ink = token('--ink') || '#14212b';
  const ink2 = token('--ink-2') || '#4b5a66';
  const line = token('--line') || '#d5dad3';
  const font = '"IBM Plex Sans", "Noto Sans TC", system-ui, sans-serif';
  if (!def) return;

  const all = def.series.flatMap((s) => s.points);
  let [x0, x1] = def.xRange || [Math.min(...all.map((p) => p[0]), 0), Math.max(...all.map((p) => p[0]), 1)];
  let [y0, y1] = def.yRange || [Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[1]))];
  if (!Number.isFinite(x0) || !Number.isFinite(x1) || x0 === x1) { x0 = 0; x1 = (x1 || 1) + 1; }
  if (!Number.isFinite(y0) || !Number.isFinite(y1)) { y0 = 0; y1 = 1; }
  if (!def.yRange) {
    const pad = (y1 - y0) * 0.08 || Math.abs(y1) * 0.1 || 1;
    if (y0 >= 0 && y0 - pad < 0) y0 = 0;
    else y0 -= pad;
    y1 += pad;
  }
  const xs = niceStep(x1 - x0, 5);
  const ys = niceStep(y1 - y0, 5);

  const L = 50;
  const R = 12;
  const T = 30;
  const B = 40;
  const pw = Wc - L - R;
  const ph = Hc - T - B;
  const X = (x) => L + ((x - x0) / (x1 - x0)) * pw;
  const Y = (y) => T + ph - ((y - y0) / (y1 - y0)) * ph;

  g.font = `600 12px ${font}`;
  g.fillStyle = ink;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.fillText(def.title, L, 16);

  g.lineWidth = 1;
  g.font = `400 10.5px ${font}`;
  g.fillStyle = ink2;
  g.strokeStyle = line;
  g.textAlign = 'center';
  g.textBaseline = 'top';
  for (let x = Math.ceil(x0 / xs - 1e-9) * xs; x <= x1 + 1e-9; x += xs) {
    g.beginPath();
    g.moveTo(X(x), T);
    g.lineTo(X(x), T + ph);
    g.stroke();
    g.fillText(fmt(x, xs), X(x), T + ph + 5);
  }
  g.textAlign = 'right';
  g.textBaseline = 'middle';
  for (let y = Math.ceil(y0 / ys - 1e-9) * ys; y <= y1 + 1e-9; y += ys) {
    g.beginPath();
    g.moveTo(L, Y(y));
    g.lineTo(L + pw, Y(y));
    g.stroke();
    g.fillText(fmt(y, ys), L - 6, Y(y));
  }
  g.strokeStyle = ink2;
  g.strokeRect(L, T, pw, ph);
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillText(def.xLabel, L + pw / 2, Hc - 8);
  g.save();
  g.translate(12, T + ph / 2);
  g.rotate(-Math.PI / 2);
  g.fillText(def.yLabel, 0, 0);
  g.restore();

  g.save();
  g.beginPath();
  g.rect(L, T, pw, ph);
  g.clip();
  def.series.forEach((s, i) => {
    const col = s.color || PALETTE[i % PALETTE.length];
    const mode = s.mode || (s.fit ? 'points' : 'line');
    const pts = s.points;
    if (!pts.length) return;
    if (mode !== 'points') {
      g.strokeStyle = col;
      g.lineWidth = 2;
      g.lineJoin = 'round';
      g.beginPath();
      pts.forEach((p, j) => (j ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))));
      g.stroke();
      if (mode === 'line') {
        const last = pts[pts.length - 1];
        g.fillStyle = col;
        g.beginPath();
        g.arc(X(last[0]), Y(last[1]), 3.4, 0, 7);
        g.fill();
      }
    }
    if (mode !== 'line') {
      g.fillStyle = col;
      for (const p of pts) {
        g.beginPath();
        g.arc(X(p[0]), Y(p[1]), 3.6, 0, 7);
        g.fill();
      }
    }
    if (s.fit && pts.length > 1) {
      const n = pts.length;
      const sx = pts.reduce((a, p) => a + p[0], 0);
      const sy = pts.reduce((a, p) => a + p[1], 0);
      const sxx = pts.reduce((a, p) => a + p[0] * p[0], 0);
      const sxy = pts.reduce((a, p) => a + p[0] * p[1], 0);
      const m = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1);
      const c = (sy - m * sx) / n;
      g.strokeStyle = col;
      g.lineWidth = 1.4;
      g.setLineDash([5, 4]);
      g.beginPath();
      g.moveTo(X(x0), Y(m * x0 + c));
      g.lineTo(X(x1), Y(m * x1 + c));
      g.stroke();
      g.setLineDash([]);
    }
  });
  g.restore();

  const named = def.series.filter((s) => s.name);
  if (named.length) {
    g.font = `500 10.5px ${font}`;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    let lx = L + 8;
    const ly = T + 11;
    def.series.forEach((s, i) => {
      if (!s.name) return;
      const col = s.color || PALETTE[i % PALETTE.length];
      g.fillStyle = col;
      g.fillRect(lx, ly - 4, 10, 8);
      g.fillStyle = ink;
      g.fillText(s.name, lx + 14, ly);
      lx += 22 + g.measureText(s.name).width;
    });
  }
}
