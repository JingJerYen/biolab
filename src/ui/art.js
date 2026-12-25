// @ts-check
// Drawings of the bottles and tools that stand beside the bench, made to be picked up.
import { css, cssA, parseColor } from '../engine/color.js';
import { toolIcon } from './icons.js';

const svg = (body) => `<svg viewBox="0 0 48 64" width="48" height="64" aria-hidden="true">${body}</svg>`;
const G = 'fill="none" stroke="#e7eef2" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';
const esc = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** A paper label with the formula on it when the formula is short enough to read. */
function label(x, y, w, hgt, text) {
  const t = (text || '').replace(/\s/g, '');
  const size = t.length <= 4 ? 8 : t.length <= 6 ? 6.4 : 5.2;
  const words = t && t.length <= 8
    ? `<text x="${x + w / 2}" y="${y + hgt / 2 + size * 0.36}" text-anchor="middle" font-size="${size}" font-weight="600" fill="#14212b" font-family="IBM Plex Mono, monospace">${esc(t)}</text>`
    : `<path d="M${x + 4} ${y + hgt / 2 - 2}h${w - 8}M${x + 4} ${y + hgt / 2 + 2}h${w - 14}" stroke="#7b8794" stroke-width="1.2" stroke-linecap="round"/>`;
  return `<rect x="${x}" y="${y}" width="${w}" height="${hgt}" rx="1.5" fill="#f3f4f0"/>${words}`;
}

/**
 * The container a reagent is kept in: a reagent bottle, a dropper bottle or a jar.
 * @param {{form: string, color: string, formula?: string}} r
 */
export function reagentArt(r) {
  const c = parseColor(r.color);
  const liquid = cssA(c, Math.max(0.42, Math.min(0.85, c[3])));
  const solid = css([c[0], c[1], c[2], 1]);
  if (r.form === 'drops') {
    return svg(`<path d="M10.5 38h27v18a3 3 0 0 1-3 3h-21a3 3 0 0 1-3-3z" fill="${liquid}"/>`
      + `<path ${G} d="M18 20h12v4c5 2 9 6 9 11v21a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4V35c0-5 4-9 9-11z"/>`
      + `<rect x="19" y="15" width="10" height="5" rx="1" fill="#9fb0bc"/><ellipse cx="24" cy="8.500" rx="5.500" ry="7.500" fill="#b8483c"/>`
      + label(13, 39, 22, 13, r.formula));
  }
  if (r.form === 'powder' || r.form === 'solid') {
    const inside = r.form === 'powder'
      ? `<path d="M9.500 57V46c4-6 8-2 12-5s9 0 17-4v20a2 2 0 0 1-2 2h-25a2 2 0 0 1-2-2z" fill="${solid}"/>`
      : `<path d="M12 58l3-9 7 2 1 7zM24 58l4-11 7 4-1 7zM15 47l4-7 7 3-3 6z" fill="${solid}" stroke="rgba(255,255,255,.55)" stroke-width=".8"/>`;
    return svg(inside + `<rect ${G} x="8" y="15" width="32" height="45" rx="5"/><rect x="7" y="7" width="34" height="9" rx="2.500" fill="#7b8794"/>` + label(13, 24, 22, 13, r.formula));
  }
  return svg(`<path d="M8.500 34h31v22a3 3 0 0 1-3 3h-25a3 3 0 0 1-3-3z" fill="${liquid}"/>`
    + `<path ${G} d="M19 8h10v9c0 4 11 6 11 14v25a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4V31c0-8 11-10 11-14z"/>`
    + `<rect x="17" y="2" width="14" height="6.500" rx="1.500" fill="#9fb0bc"/>`
    + label(12, 37, 24, 15, r.formula));
}

const stick = (col, w) => `<path d="M13 58L33 16" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`;
const strip = (col) => `<rect x="17" y="6" width="14" height="52" rx="2" fill="${col}"/><path d="M17 40h14" stroke="rgba(20,33,43,.25)" stroke-width="1"/>`;

/** @type {Record<string, string>} */
const TOOLS = {
  pipette: `<path ${G} stroke-width="1.5" d="M23 15v12c-3 2-4.500 5-4.500 8v6c0 3 1.500 6 4.500 8v11l1 3 1-3V49c3-2 4.500-5 4.500-8v-6c0-3-1.500-6-4.500-8V15z"/><path d="M20 21h8" stroke="#7fe8cd" stroke-width="1.600"/><ellipse cx="24" cy="8" rx="6.500" ry="7.500" fill="#d8493f"/>`,
  dropper: `<path ${G} stroke-width="1.5" d="M21 20h6v23l-2 16h-2l-2-16z"/><ellipse cx="24" cy="11" rx="6" ry="9.500" fill="#e0934a"/>`,
  'glass-rod': `<path d="M12 59L36 5" stroke="#e7eef2" stroke-width="4" stroke-linecap="round" opacity=".5"/><path d="M12 59L36 5" stroke="#e7eef2" stroke-width="1.200" stroke-linecap="round"/>`,
  stirrer: `<path d="M14 54L36 5" stroke="#cbd5e1" stroke-width="3" stroke-linecap="round"/><ellipse cx="12.500" cy="57" rx="5" ry="3.500" transform="rotate(-24 12.500 57)" ${G}/>`,
  spatula: `<path d="M12 58L31 18" stroke="#9fb0bc" stroke-width="3" stroke-linecap="round"/><path d="M28 20l7-15 6 3-7 15z" fill="#d5dde3"/>`,
  'wash-bottle': `<rect x="14.500" y="38" width="19" height="20" rx="3" fill="rgba(150,205,255,.4)"/><rect ${G} x="13" y="24" width="22" height="36" rx="5"/><rect x="19" y="17" width="10" height="7" rx="1.500" fill="#4c9be8"/><path ${G} d="M24 17v-6q0-5 6-4l12 4"/>`,
  thermometer: `<rect ${G} stroke-width="1.400" x="21.500" y="4" width="5" height="47" rx="2.500"/><path d="M24 26v25" stroke="#ef5b50" stroke-width="2"/><circle cx="24" cy="55" r="6" fill="#ef5b50"/>`,
  lighter: `<rect x="15" y="26" width="18" height="33" rx="3.500" fill="#4c9be8"/><rect x="15" y="18" width="11" height="9" rx="1.500" fill="#9fb0bc"/><path d="M21 3c4.500 4 4.500 9 0 12c-4.500-3-4.500-8 0-12z" fill="#ffb454"/>`,
  'splint-lit': stick('#c9a06a', 4) + `<path d="M35 1c6 6 6 12 0 17c-6-5-6-11 0-17z" fill="#ffb454"/><path d="M35 8c2.500 3 2.500 6 0 8c-2.500-2-2.500-5 0-8z" fill="#fff3c4"/>`,
  'splint-glow': stick('#c9a06a', 4) + `<circle cx="34" cy="14" r="8" fill="#ff6b4a" opacity=".3"/><circle cx="34" cy="14" r="4" fill="#ff7a52"/>`,
  stopper: `<path d="M13 22h22l-4 28H17z" fill="#8a4a32"/><ellipse cx="24" cy="22" rx="11" ry="3.500" fill="#a86244"/>`,
  lid: `<path d="M6 44c5-17 31-17 36 0z" fill="#cbd5e1"/><rect x="20" y="22" width="8" height="8" rx="2" fill="#9fb0bc"/>`,
  cylinder: `<path ${G} stroke-width="1.6" d="M17 6l2 3v46h10V6M12 57h24"/><path d="M25 16h4M26 22h3M25 28h4M26 34h3M25 40h4M26 46h3" stroke="#9fb0bc" stroke-width="1"/>`,
  tweezers: `<path ${G} stroke-width="2" d="M22 6c-3 14-4 30 1 52M26 6c3 14 4 30-1 52"/><path d="M21 6h6" stroke="#e7eef2" stroke-width="3" stroke-linecap="round"/>`,
  tongs: `<path ${G} stroke-width="2.200" d="M12 60l7-30 13-24M20 60l5-28 13-22"/><circle cx="17" cy="38" r="2" fill="#e7eef2"/>`,
  loop: `<path d="M24 60V32" stroke="#9fb0bc" stroke-width="4.500" stroke-linecap="round"/><path ${G} stroke-width="1.300" d="M24 32V15"/><circle ${G} stroke-width="1.300" cx="24" cy="10" r="5"/>`,
  'litmus-red': strip('#ef8a8a'),
  'litmus-blue': strip('#7aa7f0'),
  'ph-paper': strip('#ecd67c') + `<path d="M17 14h14M17 20h14M17 26h14" stroke="#b9862a" stroke-width="2.500"/>`,
  coverslip: `<path d="M12 22l22-6 6 22-22 6z" fill="rgba(214,236,250,.22)" ${G.replace('fill="none" ', '')} stroke-width="1.400"/><path d="M18 26l10-2.700" stroke="#e7eef2" stroke-width="1" opacity=".6"/>`,
  needle: `<path d="M34 8L22 36" stroke="#c9a06a" stroke-width="6" stroke-linecap="round"/><path d="M22 36l-8 20" stroke="#d7e0e8" stroke-width="1.600" stroke-linecap="round"/>`,
  scalpel: `<path d="M35 7L22 36" stroke="#8e99a6" stroke-width="6" stroke-linecap="round"/><path d="M24 33l-12 25 4-22z" fill="#dfe7ee"/>`,
  swab: `<path d="M34 8L18 48" stroke="#e9e2d0" stroke-width="3" stroke-linecap="round"/><ellipse cx="16" cy="52" rx="5" ry="7" transform="rotate(22 16 52)" fill="#fbfbf6"/>`,
  thumb: `<rect x="6" y="40" width="36" height="9" rx="3" fill="#f1efe6"/><rect x="16" y="12" width="16" height="30" rx="8" fill="#e7c3a6"/><path d="M19 18h10" stroke="#d2a888" stroke-width="1.500" stroke-linecap="round"/>`,
  'filter-paper': `<path d="M5 14a19 19 0 0 0 38 0z" fill="#f4f2ea"/><path d="M24 14v19M24 14L11 28M24 14l13 14" stroke="#b9b6aa" stroke-width="1"/><path d="M5 14h38" stroke="#d9d6c9" stroke-width="1.500"/>`,
  pencil: `<path d="M14 50L32 10l7 3-18 40z" fill="#f0c24b"/><path d="M14 50l-1 9 8-6z" fill="#e8d2a8"/><path d="M13 59l2.500-1.800-2.200-1z" fill="#14212b"/><path d="M32 10l2-4 7 3-2 4z" fill="#e88a8a"/>`,
  capillary: `<path d="M24 4v56" stroke="#e7eef2" stroke-width="3" opacity=".45" stroke-linecap="round"/><path d="M24 4v56" stroke="#e7eef2" stroke-width="1" stroke-linecap="round"/><path d="M24 46v14" stroke="#7fc0ff" stroke-width="2" stroke-linecap="round"/>`,
  ice: `<rect ${G} x="7" y="30" width="18" height="18" rx="3" fill="rgba(170,215,255,.4)"/><rect ${G} x="24" y="36" width="17" height="17" rx="3" fill="rgba(170,215,255,.4)"/><rect ${G} x="17" y="14" width="17" height="17" rx="3" fill="rgba(170,215,255,.4)" transform="rotate(12 25 22)"/>`,
  hairdryer: `<rect x="6" y="14" width="30" height="16" rx="7" fill="#cbd5e1"/><path d="M36 17l7-3v16l-7-3z" fill="#9fb0bc"/><rect x="14" y="28" width="9" height="26" rx="3" fill="#9fb0bc"/>`,
  cloth: `<path d="M7 16c7-4 11 4 17 0s8 3 17-1v34c-6 4-10-3-17 0s-10 3-17 0z" fill="#cbd5e1"/><path d="M12 26c5-2 8 2 12 0M12 36c5-2 8 2 12 0" stroke="#9fb0bc" stroke-width="1.200" fill="none"/>`,
  'uv-lamp': `<rect x="6" y="14" width="36" height="14" rx="4" fill="#4b5a66"/><rect x="10" y="26" width="28" height="4" rx="2" fill="#b58cff"/><path d="M12 34l-3 18M24 34v20M36 34l3 18" stroke="#b58cff" stroke-width="2" stroke-linecap="round" opacity=".55"/>`,
};

/** A tool as it looks lying on the rack. @param {string} [icon] */
/** What a tool looks like with something in it. */
const LOADS = {
  dropper: (c) => `<path d="M22 32h4v11l-1.400 13h-1.200L22 43z" fill="${c}"/>`,
  pipette: (c) => `<path d="M23 29c-2.400 1.800-3.200 4-3.200 6.500v5c0 2.500 1 4.800 3.200 6.500v12h2V47c2.200-1.700 3.200-4 3.200-6.500v-5c0-2.500-.800-4.700-3.200-6.500z" fill="${c}"/>`,
  cylinder: (c) => `<path d="M20 24h8v30h-8z" fill="${c}"/>`,
  spatula: (c) => `<path d="M29.500 17l5.500-11.500 4.500 2.200-5.600 11.600z" fill="${c}"/>`,
  tweezers: (c) => `<rect x="20" y="54" width="8" height="6" rx="1.500" fill="${c}"/>`,
};

/**
 * @param {string} [icon]
 * @param {string | number[]} [load] the colour of what it has picked up
 */
export function toolArt(icon, load) {
  if (!icon || !TOOLS[icon]) return toolIcon(icon || '');
  if (!load || !LOADS[icon]) return svg(TOOLS[icon]);
  const c = parseColor(/** @type {any} */ (load));
  const wet = icon !== 'spatula' && icon !== 'tweezers';
  return svg(LOADS[icon](wet ? cssA(c, Math.max(0.55, c[3])) : cssA(c, 1)) + TOOLS[icon]);
}
