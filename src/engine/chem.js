// @ts-check
// Chemistry helpers: named colours, formula typesetting, a general pH solver and indicators.
import { mix, parseColor } from './color.js';
import { fill } from './live.js';

/** Named colours for common species. Alpha is the opacity of the solution in a beaker. */
export const C = {
  // colourless things
  water: 'rgba(186,222,244,0.22)',
  clear: 'rgba(186,222,244,0.22)',
  acid: 'rgba(196,226,240,0.24)',
  base: 'rgba(190,220,246,0.24)',
  organic: 'rgba(238,228,170,0.30)',
  ether: 'rgba(226,236,214,0.26)',
  oil: 'rgba(236,198,84,0.62)',
  milky: 'rgba(246,248,250,0.88)',
  // copper
  cuso4: 'rgba(38,128,226,0.80)',
  cuso4Pale: 'rgba(120,184,238,0.50)',
  cuOH2: '#62b0ea',
  cuO: '#1d1d20',
  cuCO3: '#58b28c',
  copper: '#c0703a',
  cuAmmine: 'rgba(34,44,176,0.92)',
  cuCl4: 'rgba(156,196,62,0.82)',
  cuNO3: 'rgba(40,150,210,0.80)',
  // iron
  fe2: 'rgba(176,214,164,0.50)',
  fe3: 'rgba(216,150,40,0.82)',
  feOH2: '#6c8c5c',
  feOH3: '#a2542c',
  feSCN: 'rgba(158,22,22,0.92)',
  rust: '#9a4a22',
  // manganese, chromium
  kmno4: 'rgba(118,20,140,0.93)',
  kmno4Pale: 'rgba(228,120,204,0.52)',
  mn2: 'rgba(244,226,232,0.26)',
  mno2: '#3a2c24',
  manganate: 'rgba(22,120,70,0.9)',
  dichromate: 'rgba(240,122,22,0.88)',
  chromate: 'rgba(246,212,32,0.88)',
  cr3: 'rgba(40,128,92,0.86)',
  // halogens
  iodine: 'rgba(150,72,22,0.90)',
  iodinePale: 'rgba(228,184,84,0.60)',
  starchIodine: 'rgba(20,24,72,0.96)',
  iodineOrganic: 'rgba(164,44,172,0.86)',
  bromine: 'rgba(206,96,22,0.84)',
  bromineWater: 'rgba(232,172,60,0.70)',
  chlorineWater: 'rgba(214,230,150,0.46)',
  chlorineGas: 'rgba(190,214,92,0.55)',
  no2: 'rgba(160,78,24,0.62)',
  // other transition metals
  ni: 'rgba(62,172,112,0.76)',
  co: 'rgba(226,92,132,0.76)',
  coCl4: 'rgba(30,82,204,0.86)',
  vo2plus: 'rgba(240,214,60,0.86)',
  vo2: 'rgba(44,110,214,0.86)',
  v3: 'rgba(40,150,96,0.86)',
  v2: 'rgba(140,90,180,0.86)',
  // precipitates and solids
  agCl: '#f4f4f2',
  agBr: '#ece4bc',
  agI: '#e9dc78',
  ag2CrO4: '#a83a26',
  baSO4: '#fbfbfb',
  pbI2: '#f4c400',
  caCO3: '#f4f3ec',
  white: '#f6f6f4',
  silver: '#cdd0d6',
  zinc: '#9ea7b2',
  magnesium: '#cbd0d6',
  iron: '#70747c',
  aluminium: '#c4c8cf',
  lead: '#6d7078',
  sodium: '#cfcfc8',
  sulfur: '#e9d848',
  carbon: '#26262a',
  salt: '#f3f3f1',
  sand: '#c9a56a',
  marble: '#e8e6e0',
  // biology: stains and test reagents
  benedict: 'rgba(52,128,214,0.72)',
  benedictGreen: 'rgba(96,150,86,0.86)',
  benedictYellow: 'rgba(206,176,52,0.92)',
  benedictOrange: 'rgba(214,122,40,0.95)',
  benedictRed: 'rgba(176,62,36,0.97)',
  biuret: 'rgba(90,150,226,0.62)',
  biuretPurple: 'rgba(132,92,190,0.82)',
  iodineSoln: 'rgba(196,132,38,0.72)',
  starch: 'rgba(240,240,232,0.55)',
  blueBlack: 'rgba(26,28,62,0.96)',
  methyleneBlue: 'rgba(36,92,190,0.82)',
  carmine: 'rgba(176,36,84,0.85)',
  crystalViolet: 'rgba(86,40,150,0.9)',
  safranin: 'rgba(222,70,96,0.8)',
  dcpip: 'rgba(40,66,160,0.85)',
  chlorophyll: 'rgba(58,128,52,0.88)',
  sucrose: 'rgba(214,226,230,0.28)',
  milk: 'rgba(246,244,236,0.94)',
  potato: '#e9dfae',
  onion: '#e8dcc4',
  redOnion: '#8e3a6c',
  liver: '#7a2f2a',
  yeast: 'rgba(222,204,160,0.9)',
  blood: 'rgba(150,20,28,0.95)',
  agar: 'rgba(226,206,150,0.8)',
  bicarbRed: 'rgba(214,74,52,0.7)',
  bicarbYellow: 'rgba(232,196,60,0.72)',
  bicarbPurple: 'rgba(132,58,150,0.76)',
  // indicators
  phph: 'rgba(232,64,154,0.78)',
  // flames
  flameLi: '#e0243c',
  flameNa: '#ffb400',
  flameK: '#b48cf0',
  flameCa: '#f0602a',
  flameSr: '#ff1a2a',
  flameBa: '#a4e05a',
  flameCu: '#28c8a0',
  flameBlue: '#4c8cff',
  // gases and vapours
  steam: 'rgba(236,242,246,0.50)',
  smoke: 'rgba(120,120,126,0.55)',
  whiteSmoke: 'rgba(246,246,246,0.75)',
};

/* ------------------------------------------------------------------ formula typesetting */

const SUB = '₀₁₂₃₄₅₆₇₈₉';
const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻' };

/**
 * Tokenise formula syntax.
 *   'Cu^2+(aq) + 2OH^-(aq) -> Cu(OH)2(s)'
 * Digits after a letter or closing bracket are subscripts; '^' starts a superscript (digits and sign);
 * '->' and '<=>' become arrows; '.' between formulas becomes a hydrate dot.
 * @param {string} src
 * @returns {{t: 'n'|'sub'|'sup', s: string}[]}
 */
function tokens(src) {
  /** @type {{t: 'n'|'sub'|'sup', s: string}[]} */
  const out = [];
  const push = (t, s) => {
    const last = out[out.length - 1];
    if (last && last.t === t) last.s += s;
    else out.push({ t, s });
  };
  let i = 0;
  let prev = '';
  while (i < src.length) {
    const ch = src[i];
    if (src.startsWith('<=>', i)) { push('n', ' ⇌ '.trim()); i += 3; prev = ' '; continue; }
    if (src.startsWith('<->', i)) { push('n', '⇌'); i += 3; prev = ' '; continue; }
    if (src.startsWith('->', i)) { push('n', '→'); i += 2; prev = ' '; continue; }
    if (ch === '^') {
      i++;
      let s = '';
      while (i < src.length && /[0-9+\-]/.test(src[i])) s += src[i++];
      if (s) push('sup', s);
      prev = '^';
      continue;
    }
    if (/[0-9]/.test(ch) && /[A-Za-z)\]]/.test(prev)) {
      let s = '';
      while (i < src.length && /[0-9]/.test(src[i])) s += src[i++];
      push('sub', s);
      prev = 'x'; // behaves like a letter: a following '.' is a hydrate dot, a following digit is not a subscript
      continue;
    }
    if (ch === '.' && /[A-Za-z0-9)]/.test(prev) && /[0-9A-Z]/.test(src[i + 1] || '') && !/[0-9]/.test(prev)) {
      push('n', '·');
      i++;
      prev = '.';
      continue;
    }
    push('n', ch);
    prev = ch;
    i++;
  }
  return out;
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Formula → HTML with <sub>/<sup>. */
export function fmtHTML(src) {
  return tokens(String(src))
    .map((k) => (k.t === 'sub' ? `<sub>${esc(k.s)}</sub>` : k.t === 'sup' ? `<sup>${esc(k.s.replace(/-/g, '−'))}</sup>` : esc(k.s)))
    .join('');
}

/** Formula → plain text with Unicode sub/superscripts (for canvas labels). */
export function fmtText(src) {
  return tokens(String(src))
    .map((k) => (k.t === 'sub' ? [...k.s].map((d) => SUB[+d]).join('') : k.t === 'sup' ? [...k.s].map((d) => SUP[d] || d).join('') : k.s))
    .join('');
}

/**
 * Prose → HTML. Supports **bold**, `formula` and line breaks. Everything else is escaped.
 * @param {string} text
 */
export function rich(text) {
  let out = '';
  // {{name}} takes the value the student's own measurements gave
  const parts = fill(String(text ?? '')).split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  for (const p of parts) {
    if (!p) continue;
    if (p[0] === '`') out += `<span class="chem">${fmtHTML(p.slice(1, -1))}</span>`;
    else if (p.startsWith('**')) out += `<strong>${esc(p.slice(2, -2))}</strong>`;
    else out += esc(p).replace(/\n/g, '<br>');
  }
  return out;
}

const HAN = /[\u3400-\u9fff]/;
const LATIN = /[A-Za-z0-9]/;
/** Half-width space where Chinese meets a Latin letter or digit; `**` and backtick markers are looked through. */
const gap = (a, b) => {
  const x = a.replace(/[*`]/g, '').slice(-1);
  const y = b.replace(/[*`]/g, '').slice(0, 1);
  return (HAN.test(x) && LATIN.test(y)) || (LATIN.test(x) && HAN.test(y)) ? ' ' : '';
};

/**
 * Tagged template for a Chinese sentence that takes a name or a value. Chinese text keeps a half-width
 * space next to Latin letters and digits; this adds it wherever a value joins the sentence:
 *   zh`把${'pH 試紙'}拖到${'試管'}上。`  ->  '把 pH 試紙拖到試管上。'
 * @param {TemplateStringsArray} strings
 * @param {...any} values
 */
export function zh(strings, ...values) {
  let out = strings[0];
  values.forEach((v, i) => {
    const s = String(v);
    out += gap(out, s) + s;
    out += gap(out, strings[i + 1]) + strings[i + 1];
  });
  return out;
}

/* ------------------------------------------------------------------ acid–base equilibria */

const KW = 1e-14;

/**
 * Solve the charge balance for pH.
 * @param {{acids?: {pKas: number[], charge0?: number, conc: number}[], cation?: number, anion?: number}} sys
 *   acids: weak acid/base systems (total concentration `conc`, fully protonated form has charge `charge0`)
 *   cation / anion: total charge concentration of spectator ions (Na+, Cl- …)
 */
export function solvePH(sys) {
  const acids = sys.acids || [];
  const f = (pH) => {
    const h = 10 ** -pH;
    let q = h - KW / h + (sys.cation || 0) - (sys.anion || 0);
    for (const a of acids) {
      const n = a.pKas.length;
      const terms = [1];
      for (let j = 0; j < n; j++) terms.push((terms[j] * 10 ** -a.pKas[j]) / h);
      let sum = 0;
      for (const x of terms) sum += x;
      for (let j = 0; j <= n; j++) q += a.conc * (terms[j] / sum) * ((a.charge0 || 0) - j);
    }
    return q;
  };
  let lo = -1.5;
  let hi = 15.5;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * Build pH-versus-volume for a titration model.
 * @param {Extract<import('../types').TitrationModel, {kind: 'ph'}>} model
 * @returns {{y: (v: number) => number, veq: number}}
 */
export function phCurve(model) {
  const A = model.analyte;
  const T = model.titrant;
  const n0 = A.conc * A.volume;
  const veq = ((model.equivalents || 1) * n0) / T.conc;
  const y = (v) => {
    const vt = A.volume + v;
    const cA = n0 / vt;
    const cT = (T.conc * v) / vt;
    const sp = (A.spectator || 0) * cA;
    let cation = Math.max(sp, 0);
    let anion = Math.max(-sp, 0);
    if (T.type === 'strong-base') cation += cT;
    else anion += cT;
    return solvePH({ acids: A.pKas.length ? [{ pKas: A.pKas, charge0: A.charge0 || 0, conc: cA }] : [], cation, anion });
  };
  return { y, veq };
}

/* ------------------------------------------------------------------ indicators */

const colourless = C.water;

/** pH → colour stops. @type {Record<string, [number, string][]>} */
export const INDICATORS = {
  phenolphthalein: [[0, colourless], [8.2, colourless], [9.0, 'rgba(240,150,200,0.45)'], [9.8, C.phph], [14, 'rgba(226,52,150,0.82)']],
  'methyl-orange': [[0, 'rgba(226,52,44,0.78)'], [3.1, 'rgba(226,52,44,0.78)'], [3.8, 'rgba(240,138,36,0.78)'], [4.4, 'rgba(245,200,30,0.78)'], [14, 'rgba(245,200,30,0.78)']],
  'bromothymol-blue': [[0, 'rgba(232,200,30,0.78)'], [6.0, 'rgba(232,200,30,0.78)'], [6.8, 'rgba(76,170,80,0.78)'], [7.6, 'rgba(36,88,204,0.82)'], [14, 'rgba(36,88,204,0.82)']],
  'methyl-red': [[0, 'rgba(224,50,74,0.78)'], [4.4, 'rgba(224,50,74,0.78)'], [5.3, 'rgba(240,140,76,0.78)'], [6.2, 'rgba(242,206,48,0.78)'], [14, 'rgba(242,206,48,0.78)']],
  litmus: [[0, 'rgba(218,70,96,0.78)'], [5, 'rgba(218,70,96,0.78)'], [6.5, 'rgba(142,90,168,0.78)'], [8, 'rgba(64,98,196,0.80)'], [14, 'rgba(64,98,196,0.80)']],
  universal: [[0, 'rgba(200,30,44,0.82)'], [1, 'rgba(200,30,44,0.82)'], [3, 'rgba(232,70,44,0.82)'], [4.5, 'rgba(240,150,48,0.82)'], [6, 'rgba(230,208,42,0.82)'], [7, 'rgba(88,182,74,0.82)'], [8, 'rgba(48,158,122,0.82)'], [9.5, 'rgba(42,128,194,0.84)'], [11, 'rgba(62,80,186,0.86)'], [13, 'rgba(92,48,156,0.88)'], [14, 'rgba(76,32,130,0.9)']],
  'bromocresol-green': [[0, 'rgba(230,200,38,0.78)'], [3.8, 'rgba(230,200,38,0.78)'], [4.6, 'rgba(96,174,90,0.78)'], [5.4, 'rgba(48,100,200,0.82)'], [14, 'rgba(48,100,200,0.82)']],
  'phenol-red': [[0, 'rgba(242,200,42,0.78)'], [6.8, 'rgba(242,200,42,0.78)'], [7.6, 'rgba(232,102,58,0.78)'], [8.4, 'rgba(212,42,90,0.80)'], [14, 'rgba(212,42,90,0.80)']],
  'thymol-blue': [[0, 'rgba(224,52,60,0.78)'], [1.2, 'rgba(224,52,60,0.78)'], [2.8, 'rgba(240,206,44,0.78)'], [8.0, 'rgba(240,206,44,0.78)'], [9.6, 'rgba(40,90,200,0.82)'], [14, 'rgba(40,90,200,0.82)']],
  'red-cabbage': [[0, 'rgba(212,36,74,0.82)'], [2, 'rgba(212,36,74,0.82)'], [4, 'rgba(176,58,138,0.82)'], [6, 'rgba(122,74,168,0.82)'], [7, 'rgba(90,80,184,0.82)'], [8, 'rgba(42,122,184,0.82)'], [10, 'rgba(42,160,122,0.82)'], [12, 'rgba(138,184,42,0.82)'], [14, 'rgba(216,200,42,0.82)']],
};

/**
 * Colour of an indicator at a pH.
 * @param {string} name
 * @param {number} pH
 * @returns {string} css rgba()
 */
export function indicatorColor(name, pH) {
  const stops = INDICATORS[name] || INDICATORS.universal;
  return rgbaStr(stopsAt(stops.map(([at, color]) => ({ at, color })), pH).color);
}

/**
 * Interpolate colour (and turbidity) along a list of stops.
 * @param {{at: number, color: string, turbidity?: number}[]} stops
 * @param {number} x
 */
export function stopsAt(stops, x) {
  if (x <= stops[0].at) return { color: parseColor(stops[0].color), turbidity: stops[0].turbidity || 0 };
  for (let i = 1; i < stops.length; i++) {
    if (x <= stops[i].at) {
      const a = stops[i - 1];
      const b = stops[i];
      const t = (x - a.at) / (b.at - a.at || 1);
      return { color: mix(a.color, b.color, t), turbidity: (a.turbidity || 0) + ((b.turbidity || 0) - (a.turbidity || 0)) * t };
    }
  }
  const last = stops[stops.length - 1];
  return { color: parseColor(last.color), turbidity: last.turbidity || 0 };
}

const rgbaStr = (v) => `rgba(${v[0] | 0},${v[1] | 0},${v[2] | 0},${(+v[3]).toFixed(3)})`;
