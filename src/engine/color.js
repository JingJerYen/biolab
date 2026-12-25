// @ts-check
// Colour helpers. Internally colours are [r, g, b, a] with r/g/b 0–255 and a 0–1.

/** @typedef {[number, number, number, number]} RGBA */

const cache = new Map();

/**
 * @param {string | number[] | null | undefined} c
 * @returns {RGBA}
 */
export function parseColor(c) {
  if (Array.isArray(c)) return /** @type {RGBA} */ (c);
  if (!c) return [0, 0, 0, 0];
  const hit = cache.get(c);
  if (hit) return hit;
  /** @type {RGBA} */
  let out = [255, 0, 255, 1];
  const s = c.trim();
  if (s[0] === '#') {
    const hex = s.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      const v = [...hex].map((ch) => parseInt(ch + ch, 16));
      out = [v[0], v[1], v[2], v.length === 4 ? v[3] / 255 : 1];
    } else if (hex.length === 6 || hex.length === 8) {
      const n = (i) => parseInt(hex.slice(i, i + 2), 16);
      out = [n(0), n(2), n(4), hex.length === 8 ? n(6) / 255 : 1];
    }
  } else {
    const m = s.match(/rgba?\(([^)]+)\)/i);
    if (m) {
      const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
      out = [p[0] || 0, p[1] || 0, p[2] || 0, p.length > 3 ? p[3] : 1];
    }
  }
  cache.set(c, out);
  return out;
}

/**
 * @param {string | number[]} c
 * @param {number} [alpha] multiplier
 */
export function css(c, alpha = 1) {
  const v = parseColor(c);
  return `rgba(${v[0] | 0},${v[1] | 0},${v[2] | 0},${Math.max(0, Math.min(1, v[3] * alpha)).toFixed(3)})`;
}

/**
 * Same colour with an absolute alpha.
 * @param {string | number[]} c
 * @param {number} alpha
 */
export function cssA(c, alpha) {
  const v = parseColor(c);
  return `rgba(${v[0] | 0},${v[1] | 0},${v[2] | 0},${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

/**
 * @param {string | number[]} a
 * @param {string | number[]} b
 * @param {number} t
 * @returns {RGBA}
 */
export function mix(a, b, t) {
  const x = parseColor(a);
  const y = parseColor(b);
  return [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t, x[3] + (y[3] - x[3]) * t];
}

/**
 * Lighten (f > 0) or darken (f < 0), keeping alpha.
 * @param {string | number[]} c
 * @param {number} f -1…1
 * @returns {RGBA}
 */
export function shade(c, f) {
  const v = parseColor(c);
  const t = f < 0 ? 0 : 255;
  const k = Math.abs(f);
  return [v[0] + (t - v[0]) * k, v[1] + (t - v[1]) * k, v[2] + (t - v[2]) * k, v[3]];
}

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
