// @ts-check
// Inline SVG icons: reagent containers, tools, hazard diamonds, PPE and UI glyphs.
import { css, cssA, parseColor } from '../engine/color.js';
import { tr } from '../lang.js';

const svg = (w, h, body, extra = '') => `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true" ${extra}>${body}</svg>`;
const line = 'fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"';

/**
 * Container icon for a reagent, tinted with its colour.
 * @param {string} form
 * @param {string} color
 */
export function reagentIcon(form, color) {
  const c = parseColor(color);
  const fill = cssA(c, Math.max(0.55, c[3]));
  const solid = css([c[0], c[1], c[2], 1]);
  switch (form) {
    case 'drops':
      return svg(36, 44, `<path d="M15 6h6v7c4 2 6 5 6 9v15a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3V22c0-4 2-7 6-9z" class="glass"/><path d="M9.6 26h16.8v11a2.4 2.4 0 0 1-2.4 2.4H12A2.4 2.4 0 0 1 9.6 37z" fill="${fill}"/><rect x="14" y="1" width="8" height="7" rx="3" fill="#a03a30"/>`);
    case 'powder':
      return svg(36, 44, `<rect x="7" y="12" width="22" height="28" rx="4" class="glass"/><path d="M8 40V32c3-5 6-2 9-5s7 0 11-3v16z" fill="${solid}"/><rect x="6" y="6" width="24" height="7" rx="2" fill="#5b6672"/>`);
    case 'solid':
      return svg(36, 44, `<rect x="7" y="12" width="22" height="28" rx="4" class="glass"/><path d="M11 39l2-6 5 1 1 5zM19 39l3-8 5 3-1 5zM13 31l3-5 5 2-2 4z" fill="${solid}" stroke="rgba(255,255,255,.5)" stroke-width=".6"/><rect x="6" y="6" width="24" height="7" rx="2" fill="#5b6672"/>`);
    case 'gas':
      return svg(36, 44, `<rect x="11" y="10" width="14" height="31" rx="6" fill="#7d8a96"/><rect x="11" y="18" width="14" height="9" fill="${solid}" opacity=".9"/><rect x="15" y="4" width="6" height="7" rx="1.5" fill="#4d5863"/><rect x="13" y="2" width="10" height="3" rx="1" fill="#c9a06a"/>`);
    default:
      return svg(36, 44, `<path d="M14 3h8v9c4 2 6 5 6 9v16a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3V21c0-4 2-7 6-9z" class="glass"/><path d="M8.6 24h18.8v13a2.4 2.4 0 0 1-2.4 2.4H11A2.4 2.4 0 0 1 8.6 37z" fill="${fill}"/><rect x="13" y="1" width="10" height="4" rx="1.5" fill="#5b6672"/>`);
  }
}

const TOOL = {
  stirrer: `<path d="M9 30L27 6" ${line} stroke-width="2.4"/>`,
  'glass-rod': `<path d="M9 30L27 6" ${line} stroke-width="2.4"/>`,
  'splint-lit': `<path d="M8 30l14-16" stroke="#c9a06a" stroke-width="3" stroke-linecap="round"/><path d="M23 5c3 3 5 5 4 9a5 5 0 0 1-9-1c0-3 3-4 5-8z" fill="#ffa726"/><path d="M23 10c1 1.5 2 2.4 1.6 4a2.4 2.4 0 0 1-4.4-.4c0-1.4 1.6-2 2.8-3.6z" fill="#fff3c0"/>`,
  'splint-glow': `<path d="M8 30l14-16" stroke="#c9a06a" stroke-width="3" stroke-linecap="round"/><circle cx="23" cy="13" r="5" fill="#ff5a1e" opacity=".35"/><circle cx="23" cy="13" r="2.6" fill="#ff6a2e"/>`,
  lighter: `<rect x="12" y="14" width="13" height="18" rx="3" fill="#d2483e"/><rect x="12" y="9" width="9" height="6" rx="1.5" fill="#aab4be"/><path d="M17 2c2 2 3 3.4 2.4 5.6a3 3 0 0 1-5.6-.8C13.8 5 15.8 4.4 17 2z" fill="#ffa726"/>`,
  loop: `<circle cx="9" cy="26" r="4" ${line}/><path d="M12 23L24 11" ${line}/><rect x="22" y="4" width="6" height="12" rx="3" transform="rotate(45 25 10)" fill="currentColor"/>`,
  tongs: `<path d="M8 31l8-14 12-11M11 32l8-13 10-10" ${line}/>`,
  'litmus-red': `<rect x="14" y="5" width="9" height="27" rx="1.5" fill="#e2607a"/>`,
  'litmus-blue': `<rect x="14" y="5" width="9" height="27" rx="1.5" fill="#5b7bd6"/>`,
  'ph-paper': `<rect x="14" y="5" width="9" height="27" rx="1.5" fill="#e8c95a"/><path d="M14 12h9M14 19h9M14 26h9" stroke="rgba(0,0,0,.25)"/>`,
  stopper: `<path d="M10 10h16l-3 16H13z" fill="#8a4a32"/>`,
  lid: `<path d="M6 22c4-8 20-8 24 0z" fill="currentColor" opacity=".8"/><circle cx="18" cy="13" r="2.4" fill="currentColor"/>`,
  spatula: `<path d="M7 29l15-15" ${line} stroke-width="2.2"/><ellipse cx="25" cy="11" rx="6" ry="3.2" transform="rotate(-45 25 11)" fill="currentColor" opacity=".8"/>`,
  dropper: `<path d="M18 32l-2.4-9V13h4.8v10z" ${line}/><ellipse cx="18" cy="8" rx="4" ry="5.4" fill="#a03a30"/>`,
  pipette: `<path d="M18 34V24c-3-2-3-10 0-12V3" ${line}/><path d="M18 24c3-2 3-10 0-12" ${line}/>`,
  syringe: `<path d="M9 28l3-3M12 25l11-11 3 3-11 11zM23 10l5 5M26 7l3 3" ${line}/>`,
  'filter-paper': `<path d="M6 9h24L18 30z" fill="#f4f2ea" stroke="currentColor" stroke-width="1.2"/><path d="M18 9v21" stroke="currentColor" stroke-width=".8" opacity=".5"/>`,
  ice: `<rect x="7" y="16" width="12" height="12" rx="2" ${line}/><rect x="17" y="8" width="12" height="12" rx="2" ${line}/>`,
  pencil: `<path d="M8 28l2-6L24 8l4 4-14 14z" ${line}/>`,
  'uv-lamp': `<rect x="7" y="8" width="22" height="9" rx="3" fill="currentColor"/><path d="M11 21l-2 8M18 21v9M25 21l2 8" stroke="#8a5cff" stroke-width="2" stroke-linecap="round"/>`,
  magnet: `<path d="M9 9v10a9 9 0 0 0 18 0V9h-6v10a3 3 0 0 1-6 0V9z" fill="#d2483e"/><path d="M9 9h6v4H9zM21 9h6v4h-6z" fill="#e9edf0"/>`,
  cloth: `<path d="M7 10c6-3 9 3 14 0s6 2 8 0v16c-4 3-7-2-12 0s-7 0-10 0z" fill="currentColor" opacity=".7"/>`,
  sandpaper: `<rect x="8" y="9" width="20" height="18" rx="2" fill="#b98b54"/><path d="M11 13h2M17 15h2M23 12h2M13 19h2M20 21h2M12 24h2M24 23h1" stroke="#6b4a2e"/>`,
  'wash-bottle': `<rect x="11" y="13" width="14" height="19" rx="4" ${line}/><path d="M18 13V7l-9-2" ${line}/>`,
  stopwatch: `<circle cx="18" cy="20" r="10" ${line}/><path d="M18 20v-6M15 5h6M18 5v5" ${line}/>`,
  thermometer: `<path d="M18 5v17" ${line} stroke-width="4" opacity=".4"/><circle cx="18" cy="27" r="4.4" fill="#e8453c"/><path d="M18 12v13" stroke="#e8453c" stroke-width="2"/>`,
  hairdryer: `<rect x="6" y="9" width="20" height="10" rx="5" fill="currentColor"/><rect x="18" y="17" width="6" height="13" rx="2" fill="currentColor"/>`,
  capillary: `<path d="M18 4v28" ${line}/><path d="M16.6 24h2.8v7h-2.8z" fill="currentColor"/>`,
  scissors: `<circle cx="11" cy="26" r="3.4" ${line}/><circle cx="22" cy="28" r="3.4" ${line}/><path d="M13 23L27 7M20 25L11 7" ${line}/>`,
  funnel: `<path d="M6 8h24L20 20v11h-4V20z" ${line}/>`,
};

export function toolIcon(icon) {
  return svg(36, 36, TOOL[icon] || `<path d="M9 28L26 9" ${line} stroke-width="2.4"/><circle cx="27" cy="8" r="3" fill="currentColor"/>`);
}

const HAZ = {
  flammable: [tr('Flammable', '易燃'), `<path d="M12 5.5c2.2 3 4.4 4.6 4.4 7.8a4.4 4.4 0 0 1-8.8 0c0-1.7.9-2.8 1.9-3.9.3 1.1.8 1.8 1.6 2.1-.3-2.4 0-4.200.9-6z"/>`],
  corrosive: [tr('Corrosive', '腐蝕性'), `<path d="M8 5l3 3-1.6 3.4L7 9zM16 5l-3 3 1 2.6L17 9z"/><path d="M10 13c-.5 1.2-.8 1.6-.8 2.2a.9.9 0 0 0 1.800 0c0-.6-.3-1-1-2.200zM5.500 17h13v1.800h-13z"/>`],
  toxic: [tr('Toxic', '有毒'), `<path d="M12 5a5 5 0 0 0-3 9v2h6v-2a5 5 0 0 0-3-9zm-2 4.600a1.200 1.200 0 1 1 0 2.400 1.200 1.200 0 0 1 0-2.400zm4 0a1.200 1.200 0 1 1 0 2.400 1.200 1.200 0 0 1 0-2.400z"/><path d="M6 17l12 2.600M18 17L6 19.600" stroke="#111" stroke-width="1.400" stroke-linecap="round"/>`],
  oxidizer: [tr('Oxidiser', '氧化性'), `<circle cx="12" cy="14.500" r="3.400" fill="none" stroke="#111" stroke-width="1.600"/><path d="M12 4.500c1.500 2 3 3 3 5a3 3 0 0 1-6 0c0-1.100.6-1.800 1.300-2.500.2.700.5 1.200 1.100 1.400-.2-1.600 0-2.700.6-3.900z"/><path d="M5.500 19h13v1.400h-13z"/>`],
  irritant: [tr('Irritant', '刺激性'), `<path d="M10.800 5h2.400l-.5 9h-1.400zM12 16a1.500 1.500 0 1 1 0 3 1.500 1.500 0 0 1 0-3z"/>`],
  harmful: [tr('Harmful', '有害'), `<path d="M10.800 5h2.400l-.5 9h-1.400zM12 16a1.500 1.500 0 1 1 0 3 1.500 1.500 0 0 1 0-3z"/>`],
  environment: [tr('Hazardous to the environment', '危害環境'), `<path d="M5 15c3-3 6-3 9 0-3 3-6 3-9 0zM14 15l3.500-2.200v4.400z"/><path d="M15 5v6M15 7l-2.500-1.500M15 8.500L17.500 7" stroke="#111" stroke-width="1.200" stroke-linecap="round" fill="none"/>`],
  health: [tr('Serious health hazard', '嚴重危害健康'), `<circle cx="12" cy="7" r="2.400"/><path d="M7 19c0-5 2-8 5-8s5 3 5 8z"/><path d="M12 12.500l.8 1.700 1.800.2-1.300 1.300.3 1.800-1.600-.9-1.600.9.3-1.800-1.300-1.300 1.800-.2z" fill="#fff"/>`],
  explosive: [tr('Explosive', '爆炸性'), `<path d="M12 4l1.600 4.200L18 6l-2.200 4.400L20 12l-4.200 1.600L18 18l-4.400-2.200L12 20l-1.600-4.200L6 18l2.200-4.400L4 12l4.200-1.600L6 6l4.400 2.200z"/>`],
  gas: [tr('Gas under pressure', '加壓氣體'), `<rect x="8.500" y="7.500" width="7" height="12" rx="3"/><rect x="10.500" y="4.500" width="3" height="3.500"/>`],
};

/** GHS-style hazard diamond. */
export function hazardIcon(hz) {
  const [name, glyph] = HAZ[hz] || HAZ.irritant;
  return `<span class="haz" title="${name}" role="img" aria-label="${name}"><svg viewBox="0 0 24 24" width="20" height="20"><path d="M12 1.200L22.800 12 12 22.800 1.200 12z" fill="#fff" stroke="#d4261c" stroke-width="2"/><g fill="#111" transform="translate(4.200 4.200) scale(.65)">${glyph}</g></svg></span>`;
}

export const hazardName = (hz) => (HAZ[hz] || HAZ.irritant)[0];

const PPE = {
  goggles: [tr('Safety goggles', '護目鏡'), `<path d="M4 17c0-4 3-6 8-6 3 0 5 1 8 1s5-1 8-1c5 0 8 2 8 6s-3 8-8 8c-4 0-6-3-8-3s-4 3-8 3c-5 0-8-4-8-8z" ${line}/><path d="M2 15l2 1M38 15l-2 1" ${line}/>`],
  coat: [tr('Lab coat', '實驗衣'), `<path d="M14 6l6 6 6-6 8 4v24H6V10z" ${line}/><path d="M20 12v22M14 6l2 10 4-4 4 4 2-10M10 22h5M25 22h5" ${line}/>`],
  gloves: [tr('Gloves', '手套'), `<path d="M13 34V20l-3-8a2 2 0 0 1 4-1l2 5V7a2 2 0 0 1 4 0v8-10a2 2 0 0 1 4 0v10-8a2 2 0 0 1 4 0v9-5a2 2 0 0 1 4 0v12c0 4-2 6-4 8v3z" ${line}/>`],
  'fume-hood': [tr('Fume cupboard', '抽氣櫃'), `<rect x="5" y="6" width="30" height="28" rx="2" ${line}/><path d="M5 14h30M9 30V20h22v10M14 6V3h12v3M16 25c0-3 2-3 2-6M22 25c0-3 2-3 2-6" ${line}/>`],
  'tie-hair': [tr('Hair tied back', '綁好頭髮'), `<circle cx="18" cy="14" r="8" ${line}/><path d="M26 12c5 1 8 5 7 12-1 5-3 8-3 11M25 17c3 2 4 5 3 9" ${line}/><path d="M10 34c1-6 4-9 8-9s7 3 8 9" ${line}/>`],
  'face-shield': [tr('Face shield', '防護面罩'), `<path d="M8 10c8-4 16-4 24 0v14c0 6-6 10-12 10S8 30 8 24z" ${line}/><path d="M6 10c9-5 19-5 28 0" ${line} stroke-width="2.600"/>`],
};

export function ppeIcon(id) {
  return svg(40, 40, (PPE[id] || PPE.goggles)[1]);
}

export const ppeName = (id) => (PPE[id] || [id])[0];
export const PPE_IDS = Object.keys(PPE);

const UI = {
  bulb: `<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900c.6.500 1 1.200 1 2.100h5c0-.900.400-1.600 1-2.100A6 6 0 0 0 12 3z" ${line}/>`,
  sound: `<path d="M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11" ${line}/>`,
  mute: `<path d="M4 9v6h4l5 4V5L8 9zM17 9.500l5 5M22 9.500l-5 5" ${line}/>`,
  restart: `<path d="M4 12a8 8 0 1 0 2.600-5.900M4 4v5h5" ${line}/>`,
  back: `<path d="M15 5l-7 7 7 7" ${line}/>`,
  check: `<path d="M5 12.500l4.500 4.500L19 7.500" ${line} stroke-width="2.200"/>`,
  star: `<path d="M12 3l2.700 5.600 6.100.800-4.500 4.300 1.100 6.100L12 16.900 6.600 19.800l1.100-6.100L3.200 9.400l6.100-.800z" fill="currentColor"/>`,
  clock: `<circle cx="12" cy="12" r="8.500" ${line}/><path d="M12 7v5l3.500 2" ${line}/>`,
  eye: `<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z" ${line}/><circle cx="12" cy="12" r="2.800" ${line}/>`,
  warn: `<path d="M12 4l9 16H3z" ${line}/><path d="M12 10v4.500M12 17.200v.300" ${line}/>`,
  play: `<path d="M7 5l12 7-12 7z" fill="currentColor"/>`,
  stop: `<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>`,
  download: `<path d="M12 4v11M7.500 10.500 12 15l4.500-4.500M5 19.500h14" ${line}/>`,
  search: `<circle cx="11" cy="11" r="6.500" ${line}/><path d="M16 16l4.500 4.500" ${line}/>`,
  atom: `<circle cx="12" cy="12" r="1.800" fill="currentColor"/><ellipse cx="12" cy="12" rx="9.500" ry="3.800" ${line}/><ellipse cx="12" cy="12" rx="9.500" ry="3.800" transform="rotate(60 12 12)" ${line}/><ellipse cx="12" cy="12" rx="9.500" ry="3.800" transform="rotate(120 12 12)" ${line}/>`,
  close: `<path d="M6 6l12 12M18 6L6 18" ${line}/>`,
  help: `<circle cx="12" cy="12" r="8.500" ${line}/><path d="M9.600 9.400a2.500 2.500 0 1 1 3.600 2.300c-.800.500-1.200 1-1.200 1.900M12 16.600v.300" ${line}/>`,
  hand: `<path d="M8 12V5.500a1.500 1.500 0 0 1 3 0V11V4.500a1.500 1.500 0 0 1 3 0V11V6a1.500 1.500 0 0 1 3 0v8c0 3.500-2 6-5.500 6-2.500 0-4-1-5.300-3.200L4.500 13.500a1.400 1.400 0 0 1 2.300-1.500z" ${line}/>`,
  drop: `<path d="M12 3.500c3.500 4.500 6 7.300 6 10.500a6 6 0 0 1-12 0c0-3.200 2.500-6 6-10.500z" ${line}/>`,
};

export function icon(name, size = 18) {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${UI[name] || ''}</svg>`;
}

/** The BioLab mark: a round field of view with two cells in it. */
export const LOGO = `<svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true"><circle cx="16" cy="16" r="12.500" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 13.500c3-3 7-3 9 0s6 3 8 .500M7 20.500c3 1.500 6 1.500 9-.500s6-1.500 9 0" fill="none" stroke="var(--accent)" stroke-width="1.800" stroke-linecap="round"/><circle cx="12.500" cy="17" r="1.700" fill="var(--accent)"/><circle cx="20.500" cy="10.500" r="1.400" fill="var(--accent)"/><circle cx="21" cy="23" r="1.400" fill="var(--accent)"/></svg>`;
