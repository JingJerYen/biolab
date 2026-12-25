// @ts-check
// Interface language. English is the source language; Traditional Chinese is the translation.
//
// The language is fixed for the lifetime of the page. Experiment files call tr() while they are being
// evaluated, so their text is chosen once, at import. Switching language therefore reloads the page.

/** @typedef {'en' | 'zh'} Lang */

const KEY = 'biolab:lang';
const isLang = (/** @type {any} */ v) => v === 'en' || v === 'zh';

/** @returns {Lang} */
function detect() {
  const g = /** @type {any} */ (globalThis);
  // Node scripts: BIOLAB_LANG=zh node scripts/validate.mjs
  const env = g.process && g.process.env && g.process.env.BIOLAB_LANG;
  if (isLang(env)) return env;
  if (typeof location !== 'undefined') {
    // ?lang=zh makes a link that opens in one language
    const q = new URLSearchParams(location.search).get('lang');
    if (isLang(q)) return /** @type {Lang} */ (q);
  }
  try {
    const s = localStorage.getItem(KEY);
    if (isLang(s)) return /** @type {Lang} */ (s);
  } catch {
    /* storage unavailable */
  }
  if (typeof window !== 'undefined') {
    // window.name survives a reload even where storage is unavailable
    const m = /(?:^|;)biolab-lang=(en|zh)(?:;|$)/.exec(window.name || '');
    if (m) return /** @type {Lang} */ (m[1]);
  }
  if (typeof document === 'undefined') return 'en';
  const nav = typeof navigator !== 'undefined' ? (navigator.languages && navigator.languages[0]) || navigator.language || '' : '';
  return /^zh\b/i.test(nav) ? 'zh' : 'en';
}

/** The language of this page. */
export const LANG = detect();

/** Translated text -> the English text(s) it stands for. */
const sources = new Map();
/** Text deliberately left the same in both languages: tr('pH', 'pH'). */
const kept = new Set();

/**
 * Pick the text for the current language.
 *
 *   tr('Burette', '滴定管')
 *   tr(`Add ${n} drops`, `加入 ${n} 滴`)
 *
 * @param {string} en
 * @param {string} zh
 * @returns {string}
 */
export function tr(en, zh) {
  if (zh === en) kept.add(en);
  if (LANG !== 'zh' || zh == null) return en;
  if (zh !== en) {
    let s = sources.get(zh);
    if (!s) sources.set(zh, (s = new Set()));
    s.add(en);
  }
  return zh;
}

/**
 * The English text(s) a translated string was made from. Recorded data is keyed by its English label, so
 * `d['Mass of crucible']` in an answer function works in every language.
 * @param {string} text
 * @returns {string[]}
 */
export function sourcesOf(text) {
  const s = sources.get(text);
  return s ? [...s] : [];
}

/** Used by scripts/i18n.mjs. */
export const keptTexts = () => [...kept];

/** Switch language. Reloads the page. @param {Lang} lang */
export function setLang(lang) {
  if (!isLang(lang) || lang === LANG) return;
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    /* storage unavailable */
  }
  const rest = (window.name || '').split(';').filter((p) => p && !p.startsWith('biolab-lang='));
  window.name = [...rest, `biolab-lang=${lang}`].join(';');
  const url = new URL(location.href);
  if (url.searchParams.has('lang')) {
    url.searchParams.delete('lang');
    location.replace(url.href);
  } else location.reload();
}

/** Fonts and document language. Call once at boot. */
export function applyLang() {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = LANG === 'zh' ? 'zh-Hant' : 'en';
  if (LANG === 'zh' && !document.getElementById('cjk-font')) {
    const link = document.createElement('link');
    link.id = 'cjk-font';
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;700;900&display=swap';
    document.head.appendChild(link);
  }
}
