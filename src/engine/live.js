// @ts-check
/**
 * Values that follow what the student actually did.
 *
 * A step whose action carries `as: 'name'` stores what was really measured under that name: the volume
 * poured or pipetted (mL), the mass weighed (g), the drops counted, the height of a meniscus above its
 * mark (mm), or the fraction that arrived when one vessel was poured into another. An experiment's
 * `model(m)` turns those into the numbers the rest of the experiment shows (a balance reading, a highest
 * temperature). Anything written as `(v) => …` in an effect or a record, and `{{name}}` or `{{name:2}}`
 * in a text, is worked out from them at the moment it is shown.
 */
import { sourcesOf } from '../lang.js';

/** @type {() => Record<string, any>} */
let source = () => ({});

/** @param {(() => Record<string, any>) | null} fn */
export function setLive(fn) {
  source = fn || (() => ({}));
}

/**
 * Put the current values into a text: `{{T:1}}` is the value T to one decimal place.
 * @param {string} text
 */
export function fill(text) {
  if (typeof text !== 'string' || text.indexOf('{{') < 0) return text;
  const v = source();
  return text.replace(/\{\{(\w+)(?::(\d))?\}\}/g, (all, k, d) => {
    const x = v[k];
    if (x == null) return all;
    if (typeof x !== 'number') return String(x);
    return (d ? x.toFixed(Number(d)) : String(x)).replace('-', '−');
  });
}

/**
 * Read an amount such as "25 mL", "about 2.5 g", "3 drops" or "to 0.00 mL".
 * @param {string | undefined} text as written in the experiment (either language)
 */
export function parseAmount(text) {
  if (!text) return null;
  const en = (sourcesOf(text)[0] || text).trim();
  let m = /^(about |approx\. )?(\d+(?:\.\d+)?)\s*(mL|cm³)( each)?$/.exec(en);
  if (m) return { type: 'volume', value: Number(m[2]), unit: m[3], about: !!m[1], decimals: (m[2].split('.')[1] || '').length };
  m = /^(\d+)( more)? drops?$/.exec(en);
  if (m) return { type: 'drops', value: Number(m[1]), lo: Number(m[1]), hi: Number(m[1]) };
  if (en === 'a few drops') return { type: 'drops', value: 3, lo: 2, hi: 4 };
  m = /^(about )?(\d+(?:\.\d+)?)\s*g$/.exec(en);
  if (m) return { type: 'mass', value: Number(m[2]), unit: 'g', about: !!m[1], decimals: (m[2].split('.')[1] || '').length };
  m = /^(½|\d+) spatulas?$/.exec(en);
  if (m) return { type: 'scoops', value: m[1] === '½' ? 1 : Number(m[1]) };
  if (/^to (\d+(?:\.\d+)? mL|the mark|fill)$/.test(en)) return { type: 'fill' };
  return null;
}

/**
 * What every named measurement is when the technique is perfect.
 * @param {import('../types').Experiment} exp
 */
export function nominal(exp) {
  /** @type {Record<string, number>} */
  const m = {};
  for (const st of exp.steps) {
    const a = /** @type {any} */ (st.action);
    if (!a.as) continue;
    // pouring across and stirring keep the fraction of the liquid that is still there
    if (a.type === 'pour' || (a.type === 'use' && a.skill !== 'mark')) {
      m[a.as] = 1;
      m[a.as + 'Time'] = 0;
      continue;
    }
    const amt = parseAmount(a.amount);
    m[a.as] = amt && 'value' in amt ? /** @type {number} */ (amt.value) : 0;
  }
  return m;
}

/**
 * The values an experiment shows for a given set of measurements.
 * @param {import('../types').Experiment} exp
 * @param {Record<string, number>} [got] what was really measured, by name
 */
export function valuesOf(exp, got) {
  const m = { ...nominal(exp), ...(got || {}) };
  const model = /** @type {any} */ (exp).model;
  return model ? { ...m, ...model(m) } : m;
}
