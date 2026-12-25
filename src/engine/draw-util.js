// @ts-check
// Shared canvas drawing helpers.
import { css, cssA, parseColor, shade } from './color.js';

export const FONT = '"IBM Plex Sans", "Noto Sans TC", system-ui, sans-serif';
export const MONO = '"IBM Plex Mono", "Noto Sans TC", ui-monospace, monospace';

export const GLASS = 'rgba(214,236,250,0.82)';
export const GLASS_FILL = 'rgba(170,210,235,0.07)';
export const GLASS_HI = 'rgba(255,255,255,0.30)';

/** Deterministic PRNG (mulberry32). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** @param {CanvasRenderingContext2D} g */
export function rr(g, x, y, w, h, r) {
  const q = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  g.beginPath();
  g.moveTo(x + q, y);
  g.arcTo(x + w, y, x + w, y + h, q);
  g.arcTo(x + w, y + h, x, y + h, q);
  g.arcTo(x, y + h, x, y, q);
  g.arcTo(x, y, x + w, y, q);
  g.closePath();
}

/**
 * A flame: additive teardrops with a flickering tip.
 * @param {CanvasRenderingContext2D} g
 * @param {number} x base centre
 * @param {number} y base
 * @param {number} h height in px
 * @param {string | number[]} outer colour of the outer mantle
 * @param {number} t time (s)
 * @param {{inner?: string | number[], seed?: number, wide?: number, cone?: boolean}} [o]
 */
export function drawFlame(g, x, y, h, outer, t, o = {}) {
  if (h < 2) return;
  const seed = o.seed || 0;
  const w = h * (o.wide || 0.24);
  const f = (k) => Math.sin(t * k + seed);
  const sway = (f(7.3) * 0.5 + f(12.1) * 0.3 + f(19.7) * 0.2) * w * 0.3;
  const hh = h * (1 + 0.07 * f(15.3) + 0.04 * f(23.9));
  const inner = o.inner || shade(outer, 0.6);
  g.save();
  g.globalCompositeOperation = 'lighter';
  const cy = y - hh * 0.45;
  const halo = g.createRadialGradient(x, cy, 1, x, cy, hh * 1.25);
  halo.addColorStop(0, css(outer, 0.34));
  halo.addColorStop(0.5, css(outer, 0.1));
  halo.addColorStop(1, css(outer, 0));
  g.fillStyle = halo;
  g.fillRect(x - hh * 1.3, cy - hh * 1.3, hh * 2.6, hh * 2.6);
  const tear = (ww, th, sw) => {
    g.beginPath();
    g.moveTo(x - ww * 0.8, y);
    g.bezierCurveTo(x - ww * 1.7, y - th * 0.42, x - ww * 0.3 + sw * 0.6, y - th * 0.78, x + sw, y - th);
    g.bezierCurveTo(x + ww * 0.3 + sw * 0.6, y - th * 0.78, x + ww * 1.7, y - th * 0.42, x + ww * 0.8, y);
    g.closePath();
  };
  let gr = g.createLinearGradient(0, y, 0, y - hh);
  gr.addColorStop(0, css(outer, 0.25));
  gr.addColorStop(0.4, css(outer, 0.8));
  gr.addColorStop(1, css(outer, 0.08));
  g.fillStyle = gr;
  tear(w, hh, sway);
  g.fill();
  gr = g.createLinearGradient(0, y, 0, y - hh * 0.72);
  gr.addColorStop(0, css(inner, 0.55));
  gr.addColorStop(0.5, css(inner, 0.7));
  gr.addColorStop(1, css(inner, 0.0));
  g.fillStyle = gr;
  tear(w * 0.62, hh * 0.72, sway * 0.6);
  g.fill();
  if (o.cone !== false) {
    gr = g.createLinearGradient(0, y, 0, y - hh * 0.4);
    gr.addColorStop(0, 'rgba(255,255,255,0.75)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    tear(w * 0.32, hh * 0.42, sway * 0.3);
    g.fill();
  }
  g.restore();
}

/**
 * Soft glowing disc (additive).
 * @param {CanvasRenderingContext2D} g
 */
export function glow(g, x, y, r, color, alpha = 1) {
  if (alpha <= 0.003 || r <= 0) return;
  g.save();
  g.globalCompositeOperation = 'lighter';
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, css(color, alpha));
  gr.addColorStop(0.4, css(color, alpha * 0.45));
  gr.addColorStop(1, css(color, 0));
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.restore();
}

/**
 * Brushed-metal gradient across x.
 * @param {CanvasRenderingContext2D} g
 */
export function metal(g, x0, x1, base = '#8e99a6') {
  const gr = g.createLinearGradient(x0, 0, x1, 0);
  gr.addColorStop(0, css(shade(base, -0.35)));
  gr.addColorStop(0.3, css(shade(base, 0.25)));
  gr.addColorStop(0.6, css(base));
  gr.addColorStop(1, css(shade(base, -0.45)));
  return gr;
}

/**
 * Glass tubing along a polyline with rounded bends.
 * @param {CanvasRenderingContext2D} g
 * @param {[number, number][]} pts
 * @param {number} [width]
 * @param {string | number[] | null} [fill] liquid/gas colour inside
 */
export function glassTube(g, pts, width = 7, fill = null) {
  const path = () => {
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++) g.arcTo(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 10);
    const l = pts[pts.length - 1];
    g.lineTo(l[0], l[1]);
  };
  g.save();
  g.lineCap = 'butt';
  g.lineJoin = 'round';
  path();
  g.strokeStyle = GLASS;
  g.lineWidth = width;
  g.stroke();
  path();
  g.strokeStyle = fill ? css(fill) : 'rgba(22,34,46,0.92)';
  g.lineWidth = width - 2.6;
  g.stroke();
  if (!fill) {
    path();
    g.strokeStyle = 'rgba(190,220,240,0.10)';
    g.lineWidth = width - 2.6;
    g.stroke();
  }
  g.restore();
}

/**
 * Small readout tag (e.g. '23.5 °C') with a dark pill behind it.
 * @param {CanvasRenderingContext2D} g
 */
export function tag(g, x, y, text, o = {}) {
  g.save();
  g.font = `500 ${o.size || 12}px ${MONO}`;
  const w = g.measureText(text).width + 12;
  const h = (o.size || 12) + 8;
  const ax = o.align === 'right' ? x - w : o.align === 'center' ? x - w / 2 : x;
  rr(g, ax, y - h / 2, w, h, 5);
  g.fillStyle = o.bg || 'rgba(8,16,24,0.82)';
  g.fill();
  g.strokeStyle = o.border || 'rgba(140,200,230,0.35)';
  g.lineWidth = 1;
  g.stroke();
  g.fillStyle = o.color || '#bfe9ff';
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  g.fillText(text, ax + 6, y + 0.5);
  g.restore();
}

/**
 * Liquid-crystal display panel.
 * @param {CanvasRenderingContext2D} g
 */
export function lcd(g, x, y, w, h, text, o = {}) {
  rr(g, x, y, w, h, 4);
  g.fillStyle = o.off ? '#27312e' : '#0d1a16';
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.5)';
  g.lineWidth = 1;
  g.stroke();
  if (o.off || text === '' || text == null) return;
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  let size = o.size || Math.min(h * 0.66, 20);
  g.font = `600 ${size}px ${MONO}`;
  const tw = g.measureText(String(text)).width;
  if (tw > w - 8) {
    size *= (w - 8) / tw;
    g.font = `600 ${size}px ${MONO}`;
  }
  g.fillStyle = o.color || '#7dffb0';
  g.shadowColor = o.color || '#7dffb0';
  g.shadowBlur = 6;
  g.textAlign = 'right';
  g.textBaseline = 'middle';
  g.fillText(String(text), x + w - 5, y + h / 2 + 1);
  g.restore();
}

/** Format a meter reading. */
export function fmtReading(v, unit) {
  if (v === '' || v == null) return '';
  const s = typeof v === 'number' ? String(+v.toFixed(3)) : String(v);
  return unit ? `${s} ${unit}` : s;
}

export { css, cssA, parseColor, shade };
