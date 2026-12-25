// @ts-check
// Every kind of apparatus the bench can show. Each kind draws itself in local coordinates:
// origin at the bottom centre, y negative upwards, already scaled by the scene.
import { clamp, css, cssA, mix, parseColor, shade } from './color.js';
import { drawFlame, fmtReading, glassTube, GLASS, GLASS_FILL, GLASS_HI, glow, lcd, metal, MONO, FONT, rng, rr, tag } from './draw-util.js';
import { COLOR_KEYS, drawContents, levels, makeFx, rAt, STATE0, tracePath, updateVessel, vesselBack, vesselFront, VESSELS } from './vessels.js';
import { LANG, tr } from '../lang.js';

/** STATE0 with colours parsed, used as the prototype for sub-vessels inside assemblies. */
const S0 = {};
for (const [k, v] of Object.entries(STATE0)) S0[k] = COLOR_KEYS.has(k) ? parseColor(/** @type {string} */ (v)) : v;

const sub = (over) => Object.assign(Object.create(S0), over);

/**
 * @typedef {object} Kind
 * @property {string} name
 * @property {number} w
 * @property {number} h
 * @property {number[]} [box]            hit box [x0, y0, x1, y1] in local units
 * @property {'vessel'|'support'|'instrument'|'link'|'assembly'|'heat'} role
 * @property {boolean} [movable]
 * @property {boolean} [wrap]            children are drawn between back() and draw()
 * @property {any} [vessel]
 * @property {Record<string, any>} [defaults]
 * @property {(g: CanvasRenderingContext2D, it: any, t: number, sc: any) => void} [back]
 * @property {(g: CanvasRenderingContext2D, it: any, t: number, sc: any) => void} draw
 * @property {(it: any, dt: number, t: number, sc: any) => void} [update]
 * @property {(it: any) => {x: number, y: number, w: number}} [mouth]
 * @property {(it: any, child: any, how: string) => {x: number, y: number}} [slot]
 * @property {(it: any, name: string) => {x: number, y: number, dir?: string} | null} [port]
 */

/** @type {Record<string, Kind>} */
export const KINDS = {};

/* ------------------------------------------------------------------ glassware */

const NAMES = {
  beaker: tr('beaker', '燒杯'), flask: tr('conical flask', '錐形瓶'), roundFlask: tr('round-bottom flask', '圓底燒瓶'), testTube: tr('test tube', '試管'),
  boilingTube: tr('boiling tube', '大試管'), cylinder: tr('measuring cylinder', '量筒'), volumetric: tr('volumetric flask', '容量瓶'), crucible: tr('crucible', '坩堝'),
  dish: tr('evaporating dish', '蒸發皿'), watchGlass: tr('watch glass', '錶玻璃'), petri: tr('Petri dish', '培養皿'), cuvette: tr('cuvette', '比色槽'), gasJar: tr('gas jar', '集氣瓶'),
  bottle: tr('bottle', '試劑瓶'), vial: tr('vial', '樣品瓶'), trough: tr('trough', '水槽'), waterBath: tr('water bath', '水浴'), iceBath: tr('ice bath', '冰浴'), calorimeter: tr('calorimeter', '卡計'),
};

for (const [name, v] of Object.entries(VESSELS)) {
  if (name === 'sepFunnel') continue;
  const V = /** @type {any} */ (v);
  KINDS[name] = {
    name: NAMES[name] || name,
    w: V.rMax * 2 + 8,
    h: V.hTop,
    role: 'vessel',
    movable: !['trough', 'waterBath', 'iceBath'].includes(name),
    wrap: ['trough', 'waterBath', 'iceBath'].includes(name),
    vessel: v,
    defaults: name === 'waterBath' ? { level: 0.72 } : name === 'iceBath' ? { level: 0.6, solid: 0.9, solidKind: 'ice', temp: 0 } : name === 'trough' ? { level: 0.7 } : {},
    mouth: () => ({ x: 0, y: -V.hTop, w: V.rTop * 2 }),
    back(g, it) {
      vesselBack(g, v, it.s);
      if (name === 'calorimeter') {
        // outer support beaker
        g.save();
        g.translate(0, 0);
        tracePath(g, VESSELS.beaker.profile, 0);
        g.fillStyle = GLASS_FILL;
        g.fill();
        g.strokeStyle = 'rgba(214,236,250,0.5)';
        g.lineWidth = 1.5;
        g.stroke();
        g.restore();
      }
    },
    draw(g, it, t) {
      vesselFront(g, v, it.s, it.fx, t, it.seed);
      if (name === 'volumetric') {
        // the graduation mark on the neck: level 1 brings the meniscus exactly here
        const hm = (v.fill ?? 0.85) * V.hTop;
        g.strokeStyle = 'rgba(240,248,255,0.9)';
        g.lineWidth = 1.3;
        g.beginPath();
        g.ellipse(0, -hm, rAt(v.profile, hm), 1.6, 0, 0, Math.PI);
        g.stroke();
      }
      if (name === 'waterBath') {
        g.fillStyle = '#2a3440';
        rr(g, V.rMax - 4, -V.hTop - 14, 26, 46, 4);
        g.fill();
        lcd(g, V.rMax - 1, -V.hTop - 10, 20, 12, Math.round(it.s.temp) + '°', { size: 9 });
        g.fillStyle = it.s.temp > 30 ? '#ff7a45' : '#51606c';
        g.beginPath();
        g.arc(V.rMax + 9, -V.hTop + 14, 3, 0, 7);
        g.fill();
      }
    },
    update(it, dt, t) {
      updateVessel(v, it.s, it.fx, dt, t);
    },
    slot(it, child, how) {
      if (how === 'in') {
        let dx = child.props.dx ?? 0;
        if (child.def.kind === 'electrode') dx = (child.props.side === 'right' ? 1 : -1) * V.rMax * 0.5;
        else if (child.def.kind === 'thermometer' && child.props.dx == null) dx = V.rMax * 0.28;
        else if (child.props.slot != null) dx = (child.props.slot - ((child.props.of || 3) - 1) / 2) * 46;
        return { x: dx * it.sc, y: -((v.base ?? 2.5) + 5 + (child.props.dy || 0)) * it.sc };
      }
      return { x: (child.props.dx || 0) * it.sc, y: -V.hTop * it.sc };
    },
    port(it, n) {
      if (n === 'in') return { x: 0, y: -(V.hTop * 0.25) };
      return null;
    },
  };
}

// Separating funnel on a ring stand.
KINDS.sepFunnel = {
  name: tr('separating funnel', '分液漏斗'), w: 150, h: 390, box: [-50, -375, 50, -150], role: 'vessel', vessel: VESSELS.sepFunnel,
  defaults: { stopper: 1 },
  mouth: () => ({ x: 0, y: -372, w: 28 }),
  draw(g, it, t) {
    const v = VESSELS.sepFunnel;
    // stand
    g.fillStyle = metal(g, 62, 70);
    g.fillRect(62, -385, 7, 383);
    g.fillStyle = '#39434e';
    rr(g, -40, -8, 150, 8, 3);
    g.fill();
    g.strokeStyle = '#8e99a6';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(66, -262);
    g.lineTo(34, -262);
    g.stroke();
    g.beginPath();
    g.ellipse(0, -262, 34, 6, 0, 0, Math.PI * 2);
    g.stroke();
    // stem and tap
    glassTube(g, [[0, -217], [0, -172]], 8, it.s.flow > 0.02 ? it.s.color : null);
    g.save();
    g.translate(0, -217);
    vesselBack(g, v, it.s);
    vesselFront(g, v, it.s, it.fx, t, it.seed);
    g.restore();
    g.fillStyle = '#d7e2ea';
    rr(g, -13, -216, 26, 8, 3);
    g.fill();
    g.fillStyle = it.s.flow > 0.02 ? '#58d68d' : '#e36a5c';
    rr(g, it.s.flow > 0.02 ? -3 : -13, it.s.flow > 0.02 ? -223 : -214, it.s.flow > 0.02 ? 6 : 26, it.s.flow > 0.02 ? 22 : 4, 2);
    g.fill();
    drops(g, it, 0, -170, 105, it.s.color, t);
  },
  update(it, dt, t) {
    updateVessel(VESSELS.sepFunnel, it.s, it.fx, dt, t);
    updateDrops(it, dt, it.s.flow, 120);
  },
  port: () => ({ x: 0, y: -372 }),
};

/** Falling drops shared by burettes, funnels, condensers and columns. */
function updateDrops(it, dt, rate, fall) {
  const fx = it.fx;
  fx.ad += clamp(rate, 0, 1) * 9 * dt;
  while (fx.ad >= 1) {
    fx.ad -= 1;
    if (fx.drops.length < 14) fx.drops.push({ y: 0, v: 40 });
  }
  for (let i = fx.drops.length - 1; i >= 0; i--) {
    const d = fx.drops[i];
    d.v += 620 * dt;
    d.y += d.v * dt;
    if (d.y > fall) fx.drops.splice(i, 1);
  }
}

/** @param {CanvasRenderingContext2D} g */
function drops(g, it, x, y, fall, color, t) {
  const s = it.s;
  if (s.flow > 0.6) {
    g.strokeStyle = cssA(color, Math.max(0.55, parseColor(color)[3]));
    g.lineWidth = 2 + s.flow * 1.2;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.sin(t * 30) * 0.4, y + fall);
    g.stroke();
    return;
  }
  g.fillStyle = cssA(color, Math.max(0.7, parseColor(color)[3]));
  for (const d of it.fx.drops) {
    g.beginPath();
    g.ellipse(x, y + d.y, 2.1, 3.2, 0, 0, Math.PI * 2);
    g.fill();
  }
}

/* ------------------------------------------------------------------ heat & support */

KINDS.burner = {
  name: tr('Bunsen burner', '本生燈'), w: 64, h: 92, role: 'heat', defaults: { air: 1 },
  draw(g, it, t) {
    const s = it.s;
    g.fillStyle = metal(g, -30, 30, '#59636e');
    rr(g, -30, -11, 60, 11, 4);
    g.fill();
    g.fillStyle = '#b4532a';
    rr(g, 26, -9, 26, 6, 3);
    g.fill();
    g.fillStyle = metal(g, -7, 7, '#a5b0bc');
    g.fillRect(-7, -90, 14, 80);
    g.fillStyle = metal(g, -10, 10, '#77838f');
    rr(g, -10, -40, 20, 16, 3);
    g.fill();
    g.fillStyle = s.air > 0.5 ? '#141c24' : '#4e5964';
    g.beginPath();
    g.ellipse(0, -32, 4, 5, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#68737e';
    g.fillRect(-8.5, -92, 17, 3);
    if (s.on > 0.02) {
      const tint = parseColor(s.flameColor)[3] > 0.05;
      const blue = s.air > 0.5;
      const outer = tint ? s.flameColor : blue ? '#3f7dff' : '#ffb02a';
      const inner = tint ? shade(s.flameColor, 0.45) : blue ? '#9fdcff' : '#fff1a8';
      const hgt = s.on * (blue ? 74 : 92) * (tint ? 1.12 : 1);
      drawFlame(g, 0, -91, hgt, outer, t, { inner, seed: it.seed % 100, wide: blue ? 0.2 : 0.25, cone: blue });
      if (tint) drawFlame(g, 0, -91, hgt * 0.42, '#5a9bff', t, { inner: '#bfe6ff', seed: (it.seed % 100) + 3, wide: 0.2 });
    }
  },
  mouth: (it) => ({ x: 0, y: -92 - it.s.on * 30, w: 16 }),
  slot: (it) => ({ x: 0, y: -(92 + 46) * it.sc }),
};

KINDS.spiritBurner = {
  name: tr('spirit burner', '酒精燈'), w: 70, h: 58, role: 'heat', movable: true, defaults: { level: 0.7, color: 'rgba(200,180,240,0.35)' },
  draw(g, it, t) {
    const s = it.s;
    g.beginPath();
    g.moveTo(-10, -44);
    g.bezierCurveTo(-36, -40, -40, -2, -24, 0);
    g.lineTo(24, 0);
    g.bezierCurveTo(40, -2, 36, -40, 10, -44);
    g.closePath();
    g.fillStyle = GLASS_FILL;
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = css(s.color);
    g.fillRect(-40, -3 - s.level * 36, 80, 40);
    g.restore();
    g.strokeStyle = GLASS;
    g.lineWidth = 1.7;
    g.stroke();
    g.fillStyle = metal(g, -9, 9, '#9aa5b0');
    rr(g, -9, -52, 18, 10, 2);
    g.fill();
    g.fillStyle = '#ece6d6';
    g.fillRect(-2.5, -58, 5, 8);
    g.strokeStyle = 'rgba(236,230,214,0.6)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, -44);
    g.quadraticCurveTo(-6, -20, 2, -6);
    g.stroke();
    if (s.on > 0.02) drawFlame(g, 0, -57, s.on * 46, '#ffac2e', t, { inner: '#fff0b0', seed: it.seed % 50, wide: 0.26, cone: false });
  },
  mouth: () => ({ x: 0, y: -58, w: 10 }),
  slot: (it) => ({ x: 0, y: -(58 + 40) * it.sc }),
};

KINDS.tripod = {
  name: tr('tripod', '三腳架'), w: 120, h: 152, role: 'support',
  draw(g, it) {
    g.strokeStyle = '#6e7985';
    g.lineWidth = 4;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-44, -148);
    g.lineTo(-56, 0);
    g.moveTo(44, -148);
    g.lineTo(56, 0);
    g.moveTo(-50, -150);
    g.lineTo(50, -150);
    g.stroke();
    if (it.props.triangle) {
      g.strokeStyle = '#e8e2d2';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(-30, -151);
      g.lineTo(30, -151);
      g.stroke();
      g.strokeStyle = '#8f8a7c';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(-52, -153);
      g.lineTo(52, -153);
      g.stroke();
    } else {
      g.fillStyle = '#8b96a1';
      g.fillRect(-54, -154, 108, 3);
      g.fillStyle = '#e9e4d8';
      g.fillRect(-26, -155, 52, 4);
    }
  },
  slot: (it) => ({ x: 0, y: -(it.props.triangle ? 140 : 155) * it.sc }),
};

KINDS.hotplate = {
  name: tr('hotplate', '加熱板'), w: 150, h: 46, role: 'heat',
  draw(g, it, t) {
    const s = it.s;
    g.fillStyle = '#2b3540';
    rr(g, -72, -36, 144, 36, 6);
    g.fill();
    g.fillStyle = s.on > 0.02 ? css(mix('#e9edf0', '#ff8a5c', Math.min(1, s.on) * 0.5)) : '#e9edf0';
    rr(g, -66, -46, 132, 12, 3);
    g.fill();
    if (s.on > 0.02) glow(g, 0, -44, 70, '#ff6a2e', 0.25 * s.on);
    for (const [x, on] of /** @type {[number, boolean][]} */ ([[-40, s.on > 0.02], [40, s.stir > 0.02]])) {
      g.fillStyle = '#11181f';
      g.beginPath();
      g.arc(x, -17, 9, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = on ? '#ffb38a' : '#6b7782';
      g.lineWidth = 2;
      g.beginPath();
      const a = on ? 0.9 : -2.2;
      g.moveTo(x, -17);
      g.lineTo(x + Math.cos(a) * 7, -17 + Math.sin(a) * 7);
      g.stroke();
    }
    g.fillStyle = s.on > 0.02 ? '#ff5a3c' : '#4b5560';
    g.beginPath();
    g.arc(0, -17, 3.5, 0, Math.PI * 2);
    g.fill();
  },
  slot: (it) => ({ x: 0, y: -46 * it.sc }),
};

KINDS.mantle = {
  name: tr('heating mantle', '加熱包'), w: 128, h: 58, role: 'heat',
  draw(g, it) {
    const s = it.s;
    g.fillStyle = '#313c47';
    g.beginPath();
    g.moveTo(-60, -56);
    g.lineTo(60, -56);
    g.lineTo(52, 0);
    g.lineTo(-52, 0);
    g.closePath();
    g.fill();
    g.fillStyle = s.on > 0.02 ? css(mix('#8d7b68', '#ff7a3c', s.on * 0.7)) : '#8d7b68';
    g.beginPath();
    g.ellipse(0, -56, 50, 9, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = s.on > 0.02 ? '#ff5a3c' : '#4b5560';
    g.beginPath();
    g.arc(-34, -20, 3.5, 0, 7);
    g.fill();
    g.fillStyle = '#11181f';
    g.beginPath();
    g.arc(30, -22, 9, 0, 7);
    g.fill();
    if (s.on > 0.02) glow(g, 0, -56, 64, '#ff6a2e', 0.3 * s.on);
  },
  slot: (it) => ({ x: 0, y: -40 * it.sc }),
};

KINDS.stand = {
  name: tr('clamp stand', '鐵架'), w: 130, h: 470, box: [-12, -470, 12, 0], role: 'support',
  draw(g, it) {
    const dir = it.props.side === 'right' ? 1 : -1;
    const cy = -(it.props.clampY ?? 260);
    const reach = it.props.reach ?? 72;
    g.fillStyle = '#39434e';
    rr(g, dir > 0 ? -30 : -100, -8, 130, 8, 3);
    g.fill();
    g.fillStyle = metal(g, -4, 4);
    g.fillRect(-3.5, -468, 7, 460);
    g.fillStyle = '#56616d';
    rr(g, -9, cy - 8, 18, 16, 3);
    g.fill();
    g.strokeStyle = '#8e99a6';
    g.lineWidth = 4.5;
    g.beginPath();
    g.moveTo(0, cy);
    g.lineTo(dir * (reach - 15), cy);
    g.stroke();
    g.strokeStyle = '#c9a06a';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(dir * reach, cy, 15, dir > 0 ? Math.PI * 0.6 : -Math.PI * 0.4, dir > 0 ? Math.PI * 1.4 : Math.PI * 0.4);
    g.stroke();
  },
  slot(it, child) {
    const dir = it.props.side === 'right' ? 1 : -1;
    const grip = child.props.grip ?? 0.8;
    return { x: dir * (it.props.reach ?? 72) * it.sc, y: -(it.props.clampY ?? 260) * it.sc + child.kind.h * child.sc * grip };
  },
};

KINDS.rack = {
  name: tr('test-tube rack', '試管架'), w: 190, h: 74, role: 'support', wrap: true,
  // The lower rail and the base are behind the tubes and the upper rail is in front, so the bottom
  // of every tube (where a precipitate settles) stays in view.
  back(g, it) {
    const n = it.props.slots || 4;
    const w = n * 42 + 26;
    g.fillStyle = '#5a3d25';
    g.fillRect(-w / 2, -70, 8, 70);
    g.fillRect(w / 2 - 8, -70, 8, 70);
    g.fillStyle = '#6b4a2e';
    rr(g, -w / 2, -27, w, 9, 2);
    g.fill();
    g.fillStyle = '#4c3320';
    rr(g, -w / 2 - 4, -6, w + 8, 6, 2);
    g.fill();
  },
  draw(g, it) {
    const n = it.props.slots || 4;
    const w = n * 42 + 26;
    g.fillStyle = 'rgba(128,90,56,0.95)';
    rr(g, -w / 2, -64, w, 9, 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.1)';
    g.fillRect(-w / 2, -64, w, 2);
  },
  slot(it, child) {
    const n = it.props.slots || 4;
    const kids = it.kids || [];
    const idx = child.props.slot ?? Math.max(0, kids.indexOf(child));
    return { x: (idx - (n - 1) / 2) * 42 * it.sc, y: -9 * it.sc };
  },
};

/* ------------------------------------------------------------------ instruments */

KINDS.thermometer = {
  name: tr('thermometer', '溫度計'), w: 18, h: 190, role: 'instrument',
  draw(g, it, t, sc) {
    const parent = it.parent ? sc.items.get(it.parent) : null;
    const L = parent && parent.kind.vessel ? (parent.kind.h * parent.sc) / it.sc + 44 : 180;
    it.len = L;
    const temp = parent ? parent.s.temp : it.s.temp;
    g.fillStyle = 'rgba(226,240,250,0.28)';
    g.strokeStyle = GLASS;
    g.lineWidth = 1.2;
    rr(g, -3, -L, 6, L - 4, 3);
    g.fill();
    g.stroke();
    const frac = clamp((temp + 15) / 135, 0.03, 1);
    g.fillStyle = '#e8453c';
    g.fillRect(-1, -6 - frac * (L - 16), 2, frac * (L - 16));
    g.beginPath();
    g.arc(0, -5, 4.6, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.4)';
    g.lineWidth = 0.7;
    for (let i = 1; i < 12; i++) {
      const y = -12 - (i * (L - 22)) / 12;
      g.beginPath();
      g.moveTo(-3, y);
      g.lineTo(i % 2 ? -1 : 0.5, y);
      g.stroke();
    }
    if (it.props.readout !== false) tag(g, 9, -L + 9, `${temp.toFixed(1)} °C`, { size: 11 });
  },
  port: (it) => ({ x: 0, y: -(it.len || 180) }),
};

function meterBody(g, w, h, title, text, on = true) {
  g.fillStyle = '#d9dee3';
  rr(g, -w / 2, -h, w, h, 7);
  g.fill();
  g.fillStyle = '#2b3540';
  rr(g, -w / 2 + 5, -h + 5, w - 10, h - 10, 5);
  g.fill();
  lcd(g, -w / 2 + 11, -h + 21, w - 22, h - 38, text, { off: !on });
  g.fillStyle = '#aeb9c4';
  g.font = `600 9px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillText(faceText(title), 0, -h + 16);
}

/** Lettering on an instrument face: capitals in English, as written in Chinese. */
const faceText = (title) => (LANG === 'zh' ? String(title) : String(title).toUpperCase());

KINDS.meter = {
  name: tr('meter', '儀表'), w: 124, h: 78, role: 'instrument',
  draw(g, it, t, sc) {
    const s = it.s;
    meterBody(g, 124, 78, it.props.title || tr('Meter', '儀表'), fmtReading(s.reading, s.unit));
    g.fillStyle = '#d2483e';
    g.fillRect(-32, -82, 8, 5);
    g.fillStyle = '#20262c';
    g.fillRect(24, -82, 8, 5);
    const probe = it.props.probe && sc.items.get(it.props.probe);
    if (probe) {
      const k = probe.kind;
      // stay inside the mouth of a narrow-necked vessel
      const lim = k.vessel ? Math.max(0, /** @type {any} */ (k.vessel).rTop - 7) : Infinity;
      const px = probe.wx + clamp(it.props.probeDx ?? -(k.w * 0.18), -lim, lim) * probe.sc;
      const top = probe.wy - (k.h + 38) * probe.sc;
      const bottom = probe.wy - 22 * probe.sc;
      g.save();
      g.setTransform(sc.T);
      g.strokeStyle = '#1b2026';
      g.lineWidth = 2.4;
      g.beginPath();
      const sx = it.wx - 40 * it.sc;
      const sy = it.wy - 78 * it.sc;
      g.moveTo(sx, sy);
      g.bezierCurveTo(sx, sy - 90, px, top - 80, px, top);
      g.stroke();
      g.fillStyle = '#2f3943';
      rr(g, px - 4.5, top, 9, 26, 3);
      g.fill();
      g.fillStyle = 'rgba(214,236,250,0.5)';
      g.strokeStyle = GLASS;
      g.lineWidth = 1;
      rr(g, px - 3, top + 24, 6, bottom - top - 24, 3);
      g.fill();
      g.stroke();
      g.fillStyle = it.props.probeColor || '#7fb8e6';
      g.beginPath();
      g.arc(px, bottom - 2, 3.4, 0, 7);
      g.fill();
      g.restore();
    }
  },
  port: (it, n) => ({ x: n === 'right' || n === 'neg' ? 28 : -28, y: -80 }),
};

KINDS.powerSupply = {
  name: tr('power supply', '直流電源供應器'), w: 124, h: 78, role: 'instrument',
  draw(g, it) {
    const s = it.s;
    meterBody(g, 124, 78, it.props.title || tr('DC supply', '直流電源'), s.on > 0.02 ? fmtReading(s.reading, s.unit || 'V') : '', s.on > 0.02);
    g.fillStyle = '#d2483e';
    g.fillRect(-32, -82, 8, 5);
    g.fillStyle = '#20262c';
    g.fillRect(24, -82, 8, 5);
    g.fillStyle = s.on > 0.02 ? '#58d68d' : '#4b5560';
    g.beginPath();
    g.arc(48, -12, 3.2, 0, 7);
    g.fill();
    g.fillStyle = '#e9edf0';
    g.font = `700 10px ${FONT}`;
    g.textAlign = 'center';
    g.fillText('+', -28, -86);
    g.fillText('−', 28, -86);
  },
  port: (it, n) => ({ x: n === 'right' || n === 'neg' ? 28 : -28, y: -80 }),
};

KINDS.balance = {
  name: tr('balance', '天平'), w: 156, h: 52, role: 'instrument',
  draw(g, it) {
    const s = it.s;
    g.fillStyle = '#d9dee3';
    rr(g, -76, -40, 152, 40, 7);
    g.fill();
    g.fillStyle = '#b9c2cb';
    rr(g, -58, -50, 116, 8, 3);
    g.fill();
    g.fillStyle = '#eef1f3';
    g.fillRect(-52, -52, 104, 3);
    lcd(g, -44, -31, 88, 22, fmtReading(s.reading, s.unit || 'g'), { size: 14 });
  },
  slot: (it) => ({ x: 0, y: -52 * it.sc }),
};

KINDS.spec = {
  name: tr('spectrophotometer', '分光光度計'), w: 196, h: 98, role: 'instrument', wrap: true,
  draw(g, it) {
    const s = it.s;
    g.fillStyle = '#d9dee3';
    rr(g, -96, -84, 192, 84, 9);
    g.fill();
    g.fillStyle = '#c3ccd4';
    rr(g, -86, -96, 72, 14, 4);
    g.fill();
    g.fillStyle = '#18222b';
    rr(g, -64, -92, 28, 9, 2);
    g.fill();
    g.fillStyle = '#2b3540';
    rr(g, -6, -74, 92, 46, 5);
    g.fill();
    lcd(g, 0, -68, 80, 34, fmtReading(s.reading, s.unit), { size: 17 });
    g.fillStyle = '#6f7b87';
    g.font = `600 9px ${FONT}`;
    g.textAlign = 'left';
    g.fillText(faceText(it.props.title || tr('Spectrophotometer', '分光光度計')), -84, -14);
    if (it.props.wavelength) g.fillText(`λ ${it.props.wavelength} nm`, -84, -28);
    g.fillStyle = '#58d68d';
    g.beginPath();
    g.arc(80, -14, 3, 0, 7);
    g.fill();
  },
  slot: (it) => ({ x: -50 * it.sc, y: -60 * it.sc }),
};

KINDS.meltingPoint = {
  name: tr('melting-point apparatus', '熔點測定儀'), w: 150, h: 120, role: 'instrument', defaults: { temp: 25 },
  draw(g, it) {
    const s = it.s;
    g.fillStyle = '#d9dee3';
    rr(g, -72, -112, 144, 112, 9);
    g.fill();
    g.fillStyle = '#10181f';
    g.beginPath();
    g.arc(-28, -62, 34, 0, 7);
    g.fill();
    g.save();
    g.beginPath();
    g.arc(-28, -62, 30, 0, 7);
    g.clip();
    g.fillStyle = s.on > 0.02 ? '#3a2a1c' : '#1b232b';
    g.fillRect(-60, -94, 64, 64);
    g.fillStyle = 'rgba(214,236,250,0.25)';
    g.strokeStyle = GLASS;
    g.lineWidth = 1.2;
    g.fillRect(-35, -100, 14, 70);
    g.strokeRect(-35, -100, 14, 70);
    const melt = clamp(s.front, 0, 1);
    g.fillStyle = `rgba(248,248,244,${1 - melt * 0.9})`;
    g.fillRect(-33, -56, 10, 24);
    g.fillStyle = `rgba(190,224,244,${melt * 0.6})`;
    g.fillRect(-33, -56 + (1 - melt) * 10, 10, 24 - (1 - melt) * 10);
    g.restore();
    g.strokeStyle = '#8e99a6';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(-28, -62, 32, 0, 7);
    g.stroke();
    lcd(g, 14, -84, 50, 24, `${s.temp.toFixed(1)}°`, { size: 13, color: '#ffb86b' });
    g.fillStyle = s.on > 0.02 ? '#ff5a3c' : '#4b5560';
    g.beginPath();
    g.arc(24, -30, 3.4, 0, 7);
    g.fill();
    g.fillStyle = '#11181f';
    g.beginPath();
    g.arc(48, -32, 9, 0, 7);
    g.fill();
  },
};

/* ------------------------------------------------------------------ electrochemistry & plumbing */

/** Named electrode materials; `props.metal` may also be any colour. */
export const METALS = {
  graphite: '#3a3d42', carbon: '#3a3d42', platinum: '#d9dce0', copper: '#c0703a', zinc: '#9ea7b2', silver: '#cdd0d6', iron: '#70747c',
  magnesium: '#cbd0d6', lead: '#6d7078', aluminium: '#c4c8cf', nickel: '#a8aa9c', tin: '#b9bdc2', gold: '#d4a838', steel: '#8a9099',
};

KINDS.electrode = {
  name: tr('electrode', '電極'), w: 14, h: 170, role: 'instrument',
  defaults: {},
  draw(g, it, t, sc) {
    const s = it.s;
    const parent = it.parent ? sc.items.get(it.parent) : null;
    const L = parent ? (parent.kind.h * parent.sc) / it.sc + 30 : 160;
    it.len = L;
    const col = parseColor(METALS[it.props.metal] || it.props.metal || '#3a3d42');
    const w = (it.props.width || 11) * (1 - 0.55 * clamp(s.erode, 0, 1));
    let wetTop = 0;
    if (parent && parent.kind.vessel) wetTop = (levels(parent.kind.vessel, parent.s).h2 * parent.sc) / it.sc - 8;
    it.wet = wetTop;
    const gr = g.createLinearGradient(-w / 2, 0, w / 2, 0);
    gr.addColorStop(0, css(shade(col, -0.3)));
    gr.addColorStop(0.4, css(shade(col, 0.28)));
    gr.addColorStop(1, css(shade(col, -0.25)));
    g.fillStyle = gr;
    g.fillRect(-w / 2, -L, w, L);
    if (s.erode > 0.05) {
      const r = rng(it.seed);
      g.fillStyle = 'rgba(10,16,22,0.5)';
      for (let i = 0; i < 18 * s.erode; i++) g.fillRect(-w / 2 + r() * w, -r() * Math.max(10, wetTop), 1.6, 2.4);
    }
    if (s.deposit > 0.02 && wetTop > 4) {
      const dw = w + 5 * s.deposit;
      g.fillStyle = css(s.depositColor, Math.min(1, 0.35 + s.deposit));
      rr(g, -dw / 2, -wetTop + 2, dw, wetTop - 2, 2);
      g.fill();
      const r = rng(it.seed + 9);
      g.fillStyle = css(shade(s.depositColor, 0.35), 0.8);
      for (let i = 0; i < 34 * s.deposit; i++) {
        g.beginPath();
        g.arc((r() < 0.5 ? -1 : 1) * (dw / 2 + r() * 2.5 * s.deposit), -r() * (wetTop - 4) - 2, 0.8 + r() * 1.6, 0, 7);
        g.fill();
      }
    }
    g.fillStyle = '#c9a06a';
    g.fillRect(-w / 2 - 2, -L - 4, w + 4, 6);
    if (it.fx.bubbles.length) {
      g.strokeStyle = 'rgba(255,255,255,0.8)';
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.lineWidth = 0.9;
      for (const b of it.fx.bubbles) {
        g.beginPath();
        g.arc(b.x, -b.h, b.r, 0, 7);
        g.fill();
        g.stroke();
      }
    }
    if (it.props.sign) {
      g.fillStyle = '#e9edf0';
      g.font = `700 13px ${FONT}`;
      g.textAlign = 'center';
      g.fillText(it.props.sign === '-' ? '−' : it.props.sign, 0, -L - 10);
    }
  },
  update(it, dt, t) {
    const fx = it.fx;
    const wet = it.wet || 0;
    fx.ab += (wet > 6 ? it.s.bubbles : 0) * 30 * dt;
    while (fx.ab >= 1) {
      fx.ab -= 1;
      if (fx.bubbles.length < 60) fx.bubbles.push({ x: (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 3), h: 4 + Math.random() * wet * 0.7, r: 1 + Math.random() * 1.8, v: 40 + Math.random() * 40, ph: Math.random() * 6 });
    }
    for (let i = fx.bubbles.length - 1; i >= 0; i--) {
      const b = fx.bubbles[i];
      b.h += b.v * dt;
      b.x += Math.sin(t * 8 + b.ph) * 6 * dt;
      if (b.h > wet) fx.bubbles.splice(i, 1);
    }
  },
  port: (it) => ({ x: 0, y: -(it.len || 160) - 2 }),
};

/** World position of a named port on an item. */
export function portOf(sc, id, name) {
  const it = sc.items.get(id);
  if (!it) return { x: 0, y: 0, dir: '' };
  const k = it.kind;
  let p = k.port ? k.port(it, name) : null;
  if (!p) {
    if (name === 'left') p = { x: -28, y: -k.h };
    else if (name === 'right') p = { x: 28, y: -k.h };
    else if (k.mouth) p = k.mouth(it);
    else p = { x: 0, y: -k.h };
  }
  return { x: it.wx + p.x * it.sc, y: it.wy + p.y * it.sc, dir: /** @type {any} */ (p).dir || '', item: it };
}

KINDS.wire = {
  name: tr('wire', '導線'), w: 0, h: 0, role: 'link',
  draw(g, it, t, sc) {
    const a = portOf(sc, it.props.from, it.props.fromPort || 'top');
    const b = portOf(sc, it.props.to, it.props.toPort || 'top');
    g.save();
    g.setTransform(sc.T);
    const lift = Math.min(70, 26 + Math.abs(a.x - b.x) * 0.12);
    const top = Math.min(a.y, b.y) - lift;
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.bezierCurveTo(a.x, top, b.x, top, b.x, b.y);
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.lineWidth = 4.4;
    g.stroke();
    g.strokeStyle = it.props.color || '#d2483e';
    g.lineWidth = 2.6;
    g.stroke();
    if (it.s.on > 0.02) {
      // electrons moving along the wire
      g.fillStyle = '#ffe98a';
      for (let i = 0; i < 4; i++) {
        const u = (t * 0.45 * (it.props.reverse ? -1 : 1) + i / 4) % 1;
        const q = u < 0 ? u + 1 : u;
        const m = 1 - q;
        const x = m * m * m * a.x + 3 * m * m * q * a.x + 3 * m * q * q * b.x + q * q * q * b.x;
        const y = m * m * m * a.y + 3 * m * m * q * top + 3 * m * q * q * top + q * q * q * b.y;
        g.beginPath();
        g.arc(x, y, 2.6, 0, 7);
        g.fill();
      }
    }
    g.restore();
  },
};

KINDS.saltBridge = {
  name: tr('salt bridge', '鹽橋'), w: 0, h: 0, role: 'link',
  draw(g, it, t, sc) {
    const A = sc.items.get(it.props.from);
    const B = sc.items.get(it.props.to);
    if (!A || !B) return;
    const ax = A.wx + A.kind.w * 0.24 * A.sc;
    const bx = B.wx - B.kind.w * 0.24 * B.sc;
    const top = Math.min(A.wy - A.kind.h * A.sc, B.wy - B.kind.h * B.sc) - 30;
    g.save();
    g.setTransform(sc.T);
    glassTube(g, [[ax, A.wy - 26 * A.sc], [ax, top], [bx, top], [bx, B.wy - 26 * B.sc]], 13, 'rgba(238,232,206,0.9)');
    g.fillStyle = '#f6f6f2';
    g.fillRect(ax - 5, A.wy - 31 * A.sc, 10, 7);
    g.fillRect(bx - 5, B.wy - 31 * B.sc, 10, 7);
    g.restore();
  },
};

KINDS.tube = {
  name: tr('delivery tube', '導管'), w: 0, h: 0, role: 'link',
  draw(g, it, t, sc) {
    const A = sc.items.get(it.props.from);
    const B = sc.items.get(it.props.to);
    if (!A || !B) return;
    const a = portOf(sc, it.props.from, 'mouth');
    const fill = it.s.gas > 0.02 ? css(it.s.gasColor, it.s.gas) : null;
    g.save();
    g.setTransform(sc.T);
    const startY = a.y + 14;
    /** @type {[number, number][]} */
    let pts;
    const bk = B.def.kind;
    if (bk === 'gasSyringe') {
      const b = portOf(sc, it.props.to, 'inlet');
      const top = Math.min(a.y - 34, b.y);
      pts = top < b.y - 4 ? [[a.x, startY], [a.x, top], [b.x - 26, top], [b.x - 26, b.y], [b.x, b.y]] : [[a.x, startY], [a.x, b.y], [b.x, b.y]];
    } else if (bk === 'gasCollect') {
      const b = portOf(sc, it.props.to, 'inlet');
      const left = B.wx - 96 * B.sc;
      const top = Math.min(a.y, B.wy - 92 * B.sc) - 36;
      pts = [[a.x, startY], [a.x, top], [left, top], [left, b.y + 4], [b.x, b.y + 4], [b.x, b.y - 8]];
    } else {
      const bm = portOf(sc, it.props.to, 'mouth');
      const top = Math.min(a.y, bm.y) - 38;
      const depth = it.props.depth ?? B.kind.h * 0.72;
      const bx = bm.x + (it.props.toDx || 0);
      pts = [[a.x, startY], [a.x, top], [bx, top], [bx, bm.y + depth * B.sc]];
    }
    glassTube(g, pts, 7, fill);
    g.restore();
  },
};

/* ------------------------------------------------------------------ burette */

KINDS.burette = {
  name: tr('burette', '滴定管'), w: 120, h: 470, box: [-16, -470, 92, -150], role: 'assembly', defaults: { level: 0 },
  mouth: () => ({ x: 0, y: -456, w: 18 }),
  // a flask can be placed on the white tile under the tip
  slot: () => ({ x: 0, y: 0 }),
  draw(g, it, t) {
    const s = it.s;
    const cap = it.props.capacity || 50;
    // stand, with a white tile under the flask
    g.fillStyle = '#39434e';
    rr(g, -78, -7, 190, 7, 3);
    g.fill();
    g.fillStyle = '#eef1f3';
    rr(g, -60, -10, 120, 4, 1.5);
    g.fill();
    g.fillStyle = metal(g, 75, 82);
    g.fillRect(75, -468, 7, 462);
    for (const y of [-410, -250]) {
      g.strokeStyle = '#8e99a6';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(78, y);
      g.lineTo(10, y);
      g.stroke();
      g.fillStyle = '#56616d';
      rr(g, 70, y - 7, 17, 14, 3);
      g.fill();
      g.strokeStyle = '#c9a06a';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(0, y, 10, -0.5, 0.5);
      g.stroke();
    }
    // tube
    const top = -452;
    const z0 = -438;
    const z1 = -190;
    g.fillStyle = GLASS_FILL;
    g.fillRect(-6.5, top, 13, z1 - top + 6);
    const yLiq = z1 - clamp(s.level, 0, 1.03) * (z1 - z0);
    if (s.level > 0.001) {
      g.fillStyle = cssA(s.color, Math.max(0.3, parseColor(s.color)[3]));
      g.fillRect(-5.5, yLiq, 11, z1 - yLiq + 20);
      g.beginPath();
      g.ellipse(0, yLiq, 5.5, 1.8, 0, 0, Math.PI);
      g.fillStyle = 'rgba(8,16,24,0.5)';
      g.fill();
    }
    g.strokeStyle = GLASS;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(-8.5, top - 3);
    g.lineTo(-6.5, top);
    g.lineTo(-6.5, z1 + 6);
    g.lineTo(-2.5, z1 + 16);
    g.lineTo(-2.5, z1 + 30);
    g.moveTo(8.5, top - 3);
    g.lineTo(6.5, top);
    g.lineTo(6.5, z1 + 6);
    g.lineTo(2.5, z1 + 16);
    g.lineTo(2.5, z1 + 30);
    g.stroke();
    g.strokeStyle = GLASS_HI;
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(-3.5, top + 8);
    g.lineTo(-3.5, z1);
    g.stroke();
    // graduations
    g.strokeStyle = 'rgba(255,255,255,0.5)';
    g.fillStyle = 'rgba(255,255,255,0.62)';
    g.font = `500 8px ${MONO}`;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.lineWidth = 0.8;
    for (let m = 0; m <= cap; m += cap / 50) {
      const y = z0 + (m / cap) * (z1 - z0);
      const major = Math.round(m) % 10 === 0;
      const mid = Math.round(m) % 5 === 0;
      g.beginPath();
      g.moveTo(6.5, y);
      g.lineTo(major ? -1 : mid ? 1.5 : 3.5, y);
      g.stroke();
      if (major) g.fillText(String(Math.round(m)), 10, y);
    }
    // tap
    const open = s.flow > 0.02;
    g.fillStyle = '#d7e2ea';
    rr(g, -8, z1 + 15, 16, 8, 3);
    g.fill();
    g.fillStyle = open ? '#58d68d' : '#e36a5c';
    if (open) rr(g, 8, z1 + 9, 5, 20, 2);
    else rr(g, 8, z1 + 17, 18, 4.5, 2);
    g.fill();
    drops(g, it, 0, z1 + 32, 116, s.color, t);
    if (s.level > 0.001 && it.props.readout !== false) tag(g, -14, yLiq, `${((1 - s.level) * cap).toFixed(2)} mL`, { align: 'right', size: 11 });
  },
  update(it, dt) {
    updateDrops(it, dt, it.s.flow, 116);
  },
};

/* ------------------------------------------------------------------ distillation & reflux */

/** @param {CanvasRenderingContext2D} g */
function condenser(g, len, s, t, water) {
  // drawn along +x from the origin
  g.fillStyle = water ? 'rgba(120,190,240,0.22)' : GLASS_FILL;
  g.strokeStyle = GLASS;
  g.lineWidth = 1.5;
  rr(g, 12, -13, len - 24, 26, 9);
  g.fill();
  g.stroke();
  if (water) {
    g.strokeStyle = 'rgba(170,220,255,0.35)';
    g.lineWidth = 1.2;
    for (let i = 0; i < 6; i++) {
      const u = ((i / 6 - t * 0.25) % 1 + 1) % 1;
      const x = 18 + u * (len - 36);
      g.beginPath();
      g.moveTo(x, -10);
      g.lineTo(x + 6, -10);
      g.moveTo(x + 3, 10);
      g.lineTo(x + 9, 10);
      g.stroke();
    }
  }
  g.fillStyle = 'rgba(22,34,46,0.9)';
  g.fillRect(0, -4.5, len, 9);
  g.strokeStyle = GLASS;
  g.lineWidth = 1.3;
  g.strokeRect(0, -4.5, len, 9);
  g.fillStyle = GLASS_FILL;
  g.strokeStyle = GLASS;
  for (const x of [26, len - 34]) {
    g.fillRect(x, x < 40 ? -24 : 13, 8, 11);
    g.strokeRect(x, x < 40 ? -24 : 13, 8, 11);
  }
  void s;
}

KINDS.distillation = {
  name: tr('distillation set-up', '蒸餾裝置'), w: 420, h: 280, box: [-230, -280, 180, 0], role: 'assembly',
  defaults: { level: 0.6, temp: 21 },
  mouth: (it) => ({ x: -160, y: -(it.props.column ? 320 : 240), w: 24 }),
  draw(g, it, t) {
    const s = it.s;
    const up = it.props.column ? 80 : 0;
    it.fx2 ||= makeFx();
    // mantle
    g.save();
    g.translate(-160, 0);
    KINDS.mantle.draw(g, it, t, null);
    g.restore();
    // pot
    g.save();
    g.translate(-160, -38);
    const pot = sub({ level: s.level, color: s.color, boil: s.boil, bubbles: s.bubbles, solid: s.solid, solidColor: s.solidColor, solidKind: s.solidKind, turbidity: s.turbidity, pptColor: s.pptColor, turbidityColor: s.turbidityColor });
    vesselBack(g, VESSELS.roundFlask, pot);
    vesselFront(g, VESSELS.roundFlask, pot, it.fx, t, it.seed);
    g.restore();
    const neckTop = -178;
    if (up) {
      // fractionating column packed with glass beads
      g.fillStyle = GLASS_FILL;
      g.strokeStyle = GLASS;
      g.lineWidth = 1.5;
      rr(g, -172, neckTop - up, 24, up + 4, 5);
      g.fill();
      g.stroke();
      const r = rng(it.seed + 4);
      g.fillStyle = 'rgba(214,236,250,0.4)';
      for (let i = 0; i < 46; i++) {
        g.beginPath();
        g.arc(-168 + r() * 16, neckTop - 4 - r() * (up - 8), 2.6, 0, 7);
        g.fill();
      }
    }
    // still head
    const headTop = neckTop - up - 62;
    g.fillStyle = GLASS_FILL;
    g.strokeStyle = GLASS;
    g.lineWidth = 1.5;
    rr(g, -171, headTop, 22, 66, 5);
    g.fill();
    g.stroke();
    // thermometer
    g.fillStyle = '#a65a3c';
    rr(g, -168, headTop - 8, 16, 11, 2);
    g.fill();
    g.fillStyle = 'rgba(226,240,250,0.3)';
    g.fillRect(-162.5, headTop - 60, 5, 100);
    g.strokeStyle = GLASS;
    g.lineWidth = 1;
    g.strokeRect(-162.5, headTop - 60, 5, 100);
    const frac = clamp((s.temp + 15) / 135, 0.05, 1);
    g.fillStyle = '#e8453c';
    g.fillRect(-161, headTop + 36 - frac * 90, 2, frac * 90);
    g.beginPath();
    g.arc(-160, headTop + 38, 3.6, 0, 7);
    g.fill();
    tag(g, -150, headTop - 48, `${s.temp.toFixed(1)} °C`, { size: 11 });
    // side arm + condenser
    const ax = -150;
    const ay = headTop + 22;
    const bx = 96;
    const by = -128;
    const ang = Math.atan2(by - ay, bx - ax);
    const len = Math.hypot(bx - ax, by - ay);
    g.save();
    g.translate(ax, ay);
    g.rotate(ang);
    condenser(g, len, s, t, s.flow > 0.02 || s.on > 0.02 || it.props.water !== false);
    if (s.boil > 0.1) {
      g.fillStyle = 'rgba(236,242,246,0.5)';
      for (let i = 0; i < 4; i++) {
        const u = ((t * 0.4 + i / 4) % 1);
        g.globalAlpha = (1 - u) * 0.9 * s.boil;
        g.beginPath();
        g.arc(u * len * 0.7, 0, 3, 0, 7);
        g.fill();
      }
      g.globalAlpha = 1;
    }
    g.restore();
    // adapter and receiver
    glassTube(g, [[bx - 4, by - 1], [bx + 22, by + 8], [bx + 24, by + 34]], 9, null);
    g.save();
    g.translate(120, 0);
    g.scale(0.68, 0.68);
    const rec = sub({ level: s.receiverLevel, color: s.receiverColor });
    vesselBack(g, VESSELS.flask, rec);
    vesselFront(g, VESSELS.flask, rec, it.fx2, t, it.seed + 1);
    g.restore();
    if (s.flow > 0.02) {
      g.fillStyle = cssA(s.receiverColor, 0.9);
      for (const d of it.fx.drops) {
        g.beginPath();
        g.ellipse(120, by + 36 + d.y, 2, 3, 0, 0, 7);
        g.fill();
      }
    }
  },
  update(it, dt, t) {
    it.fx2 ||= makeFx();
    updateVessel(VESSELS.roundFlask, sub({ level: it.s.level, boil: it.s.boil, bubbles: it.s.bubbles }), it.fx, dt, t);
    const fx = it.fx;
    fx.ad += clamp(it.s.flow, 0, 1) * 5 * dt;
    while (fx.ad >= 1) {
      fx.ad -= 1;
      if (fx.drops.length < 10) fx.drops.push({ y: 0, v: 30 });
    }
    for (let i = fx.drops.length - 1; i >= 0; i--) {
      const d = fx.drops[i];
      d.v += 520 * dt;
      d.y += d.v * dt;
      if (d.y > 70) fx.drops.splice(i, 1);
    }
  },
};

KINDS.reflux = {
  name: tr('reflux set-up', '迴流裝置'), w: 200, h: 400, box: [-66, -400, 100, 0], role: 'assembly', defaults: { level: 0.55 },
  mouth: () => ({ x: 0, y: -392, w: 18 }),
  draw(g, it, t) {
    const s = it.s;
    g.fillStyle = '#39434e';
    rr(g, -30, -7, 150, 7, 3);
    g.fill();
    g.fillStyle = metal(g, 86, 93);
    g.fillRect(86, -400, 7, 394);
    for (const y of [-160, -300]) {
      g.strokeStyle = '#8e99a6';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(88, y);
      g.lineTo(18, y);
      g.stroke();
    }
    KINDS.mantle.draw(g, it, t, null);
    g.save();
    g.translate(0, -38);
    const pot = sub({ level: s.level, color: s.color, boil: s.boil, bubbles: s.bubbles, solid: s.solid, solidColor: s.solidColor, solidKind: s.solidKind, level2: s.level2, color2: s.color2, turbidity: s.turbidity, pptColor: s.pptColor, turbidityColor: s.turbidityColor, ppt: s.ppt });
    vesselBack(g, VESSELS.roundFlask, pot);
    vesselFront(g, VESSELS.roundFlask, pot, it.fx, t, it.seed);
    g.restore();
    g.save();
    g.translate(0, -176);
    g.rotate(-Math.PI / 2);
    condenser(g, 214, s, t, s.flow > 0.02);
    g.restore();
    if (s.boil > 0.1) {
      g.fillStyle = cssA(s.color, 0.85);
      for (let i = 0; i < 3; i++) {
        const u = (t * 0.7 + i / 3) % 1;
        g.beginPath();
        g.ellipse(Math.sin(i * 9) * 2, -330 + u * 150, 1.8, 2.8, 0, 0, 7);
        g.fill();
      }
      g.fillStyle = 'rgba(236,242,246,0.4)';
      for (let i = 0; i < 3; i++) {
        const u = (t * 0.35 + i / 3) % 1;
        g.globalAlpha = (1 - u) * s.boil;
        g.beginPath();
        g.arc(0, -180 - u * 110, 3, 0, 7);
        g.fill();
      }
      g.globalAlpha = 1;
    }
  },
  update(it, dt, t) {
    updateVessel(VESSELS.roundFlask, sub({ level: it.s.level, boil: it.s.boil, bubbles: it.s.bubbles, turbidity: it.s.turbidity, ppt: it.s.ppt }), it.fx, dt, t);
  },
};

/* ------------------------------------------------------------------ filtration */

KINDS.filtration = {
  name: tr('filter funnel', '漏斗'), w: 110, h: 222, role: 'assembly',
  mouth: () => ({ x: 0, y: -214, w: 80 }),
  draw(g, it, t) {
    const s = it.s;
    it.fx2 ||= makeFx();
    g.save();
    g.scale(0.9, 0.9);
    const rec = sub({ level: s.level, color: s.color });
    vesselBack(g, VESSELS.flask, rec);
    vesselFront(g, VESSELS.flask, rec, it.fx2, t, it.seed + 1);
    g.restore();
    glassTube(g, [[0, -156], [0, -96]], 8, null);
    const cone = (r, yTop, yTip) => {
      g.beginPath();
      g.moveTo(-r, yTop);
      g.lineTo(0, yTip);
      g.lineTo(r, yTop);
    };
    cone(42, -212, -152);
    g.fillStyle = GLASS_FILL;
    g.fill();
    // paper
    cone(37, -208, -158);
    g.closePath();
    g.fillStyle = 'rgba(246,244,236,0.92)';
    g.fill();
    g.save();
    g.clip();
    if (s.pour > 0.01) {
      g.fillStyle = cssA(s.pourColor, Math.max(0.45, parseColor(s.pourColor)[3]));
      g.fillRect(-40, -160 - s.pour * 44, 80, 60);
    }
    if (s.residue > 0.01) {
      g.fillStyle = css(s.residueColor);
      g.beginPath();
      g.moveTo(-40, -158);
      g.lineTo(-40, -164 - s.residue * 22);
      g.quadraticCurveTo(0, -170 - s.residue * 30, 40, -164 - s.residue * 22);
      g.lineTo(40, -158);
      g.fill();
    }
    g.restore();
    g.strokeStyle = 'rgba(180,170,150,0.7)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, -208);
    g.lineTo(0, -160);
    g.stroke();
    cone(42, -212, -152);
    g.strokeStyle = GLASS;
    g.lineWidth = 1.7;
    g.stroke();
    g.beginPath();
    g.ellipse(0, -212, 42, 5, 0, 0, Math.PI * 2);
    g.stroke();
    drops(g, it, 0, -94, 60, s.color, t);
  },
  update(it, dt) {
    updateDrops(it, dt, it.s.flow, 60);
  },
};

KINDS.buchner = {
  name: tr('Büchner funnel', '布氏漏斗'), w: 170, h: 224, box: [-56, -224, 120, 0], role: 'assembly',
  mouth: () => ({ x: 0, y: -216, w: 76 }),
  draw(g, it, t) {
    const s = it.s;
    it.fx2 ||= makeFx();
    // vacuum hose
    g.strokeStyle = '#7a3b2e';
    g.lineWidth = 7;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(16, -104);
    g.bezierCurveTo(70, -108, 70, -30, 112, -30);
    g.stroke();
    g.fillStyle = '#313c47';
    rr(g, 100, -44, 26, 30, 4);
    g.fill();
    g.fillStyle = s.on > 0.02 ? '#58d68d' : '#4b5560';
    g.beginPath();
    g.arc(113, -29, 3.4, 0, 7);
    g.fill();
    g.save();
    g.scale(0.95, 0.95);
    const rec = sub({ level: s.level, color: s.color });
    vesselBack(g, VESSELS.flask, rec);
    vesselFront(g, VESSELS.flask, rec, it.fx2, t, it.seed + 1);
    g.restore();
    g.fillStyle = '#5e2f22';
    rr(g, -17, -140, 34, 12, 3);
    g.fill();
    // porcelain funnel
    g.fillStyle = '#e6eaee';
    g.beginPath();
    g.moveTo(-40, -216);
    g.lineTo(40, -216);
    g.lineTo(40, -176);
    g.lineTo(8, -150);
    g.lineTo(8, -112);
    g.lineTo(-8, -112);
    g.lineTo(-8, -150);
    g.lineTo(-40, -176);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(20,30,40,0.72)';
    g.fillRect(-35, -212, 70, 34);
    if (s.pour > 0.01) {
      g.fillStyle = cssA(s.pourColor, Math.max(0.45, parseColor(s.pourColor)[3]));
      g.fillRect(-35, -180 - s.pour * 30, 70, s.pour * 30 + 2);
    }
    if (s.residue > 0.01) {
      g.fillStyle = css(s.residueColor);
      rr(g, -35, -180 - s.residue * 16, 70, s.residue * 16 + 2, 2);
      g.fill();
      g.fillStyle = css(shade(s.residueColor, 0.3), 0.6);
      const r = rng(it.seed + 2);
      for (let i = 0; i < 20; i++) g.fillRect(-33 + r() * 66, -180 - r() * s.residue * 14, 1.4, 1.4);
    }
    g.fillStyle = '#f4f2ea';
    g.fillRect(-35, -179, 70, 2);
    drops(g, it, 0, -110, 60, s.color, t);
  },
  update(it, dt) {
    updateDrops(it, dt, it.s.flow, 60);
  },
};

/* ------------------------------------------------------------------ Hofmann voltameter */

KINDS.hofmann = {
  name: tr('Hofmann voltameter', '霍夫曼電解裝置'), w: 170, h: 410, role: 'assembly', defaults: { level: 1, color: 'rgba(186,222,244,0.3)' },
  mouth: () => ({ x: 0, y: -404, w: 30 }),
  draw(g, it, t) {
    const s = it.s;
    const col = s.color;
    const liquid = cssA(col, Math.max(0.3, parseColor(col)[3]));
    const top = -330;
    const bot = -92;
    const filled = s.level > 0.05;
    g.fillStyle = '#313c47';
    rr(g, -78, -26, 156, 26, 6);
    g.fill();
    g.fillStyle = '#e9edf0';
    g.font = `700 13px ${FONT}`;
    g.textAlign = 'center';
    g.fillText('−', -44, -9);
    g.fillText('+', 44, -9);
    g.strokeStyle = '#20262c';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(-44, -26);
    g.lineTo(-44, bot + 8);
    g.moveTo(44, -26);
    g.lineTo(44, bot + 8);
    g.stroke();
    // cross tube and reservoir
    glassTube(g, [[-44, bot - 8], [-44, bot + 12], [44, bot + 12], [44, bot - 8]], 13, filled ? liquid : null);
    const disp = (s.gasL + s.gasR) * 0.5;
    const resTop = -372;
    const resLiq = filled ? -300 - disp * 66 : 0;
    g.fillStyle = GLASS_FILL;
    g.fillRect(-6, resTop, 12, bot + 12 - resTop);
    if (filled) {
      g.fillStyle = liquid;
      g.fillRect(-5, resLiq, 10, bot + 12 - resLiq);
    }
    g.strokeStyle = GLASS;
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(-6, bot + 6);
    g.lineTo(-6, resTop);
    g.moveTo(6, bot + 6);
    g.lineTo(6, resTop);
    g.stroke();
    g.beginPath();
    g.moveTo(-6, resTop);
    g.bezierCurveTo(-30, resTop - 6, -26, resTop - 34, -14, resTop - 34);
    g.lineTo(14, resTop - 34);
    g.bezierCurveTo(26, resTop - 34, 30, resTop - 6, 6, resTop);
    g.fillStyle = GLASS_FILL;
    g.fill();
    g.stroke();
    for (const [x, gas, sign] of [[-44, s.gasL, -1], [44, s.gasR, 1]]) {
      g.fillStyle = GLASS_FILL;
      g.fillRect(x - 9, top, 18, bot - top);
      const gapEnd = top + 6 + clamp(gas, 0, 1) * 200;
      if (filled) {
        g.fillStyle = liquid;
        g.fillRect(x - 8, gapEnd, 16, bot - gapEnd);
        g.fillStyle = 'rgba(255,255,255,0.35)';
        g.fillRect(x - 8, gapEnd - 0.6, 16, 1.2);
      }
      g.strokeStyle = GLASS;
      g.lineWidth = 1.5;
      g.strokeRect(x - 9, top, 18, bot - top);
      g.strokeStyle = 'rgba(255,255,255,0.4)';
      g.lineWidth = 0.8;
      for (let i = 0; i <= 20; i++) {
        const y = top + 6 + i * 10;
        g.beginPath();
        g.moveTo(x + 9, y);
        g.lineTo(x + (i % 5 ? 5 : 2), y);
        g.stroke();
      }
      // tap
      g.fillStyle = '#d7e2ea';
      rr(g, x - 5, top - 16, 10, 16, 3);
      g.fill();
      g.fillStyle = '#e36a5c';
      rr(g, x - 11, top - 10, 22, 4, 2);
      g.fill();
      // platinum foil
      g.fillStyle = '#cfd3d9';
      g.fillRect(x - 4, bot - 30, 8, 24);
      if (gas > 0.005) tag(g, x + sign * 16, gapEnd, `${(gas * (it.props.capacity || 40)).toFixed(1)} mL`, { align: sign < 0 ? 'right' : 'left', size: 10 });
    }
    g.strokeStyle = 'rgba(255,255,255,0.8)';
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.lineWidth = 0.9;
    for (const b of it.fx.bubbles) {
      g.beginPath();
      g.arc(b.x, b.y, b.r, 0, 7);
      g.fill();
      g.stroke();
    }
  },
  update(it, dt, t) {
    const fx = it.fx;
    const s = it.s;
    fx.ab += s.bubbles * 40 * dt;
    while (fx.ab >= 1) {
      fx.ab -= 1;
      const left = Math.random() < 0.667;
      if (fx.bubbles.length < 90) fx.bubbles.push({ x: (left ? -44 : 44) + (Math.random() - 0.5) * 9, y: -100 - Math.random() * 20, r: 0.9 + Math.random() * 1.6, v: 50 + Math.random() * 40, left, ph: Math.random() * 6 });
    }
    for (let i = fx.bubbles.length - 1; i >= 0; i--) {
      const b = fx.bubbles[i];
      b.y -= b.v * dt;
      b.x += Math.sin(t * 8 + b.ph) * 5 * dt;
      const c = b.left ? -44 : 44;
      b.x = clamp(b.x, c - 6, c + 6);
      const end = -324 + clamp(b.left ? s.gasL : s.gasR, 0, 1) * 200;
      if (b.y < end) fx.bubbles.splice(i, 1);
    }
  },
};

/* ------------------------------------------------------------------ chromatography */

KINDS.column = {
  name: tr('chromatography column', '層析管柱'), w: 110, h: 420, box: [-26, -420, 80, -140], role: 'assembly', defaults: { level: 0.5, color: 'rgba(210,226,236,0.35)' },
  mouth: () => ({ x: 0, y: -414, w: 26 }),
  draw(g, it, t) {
    const s = it.s;
    g.fillStyle = '#39434e';
    rr(g, -60, -7, 150, 7, 3);
    g.fill();
    g.fillStyle = metal(g, 62, 69);
    g.fillRect(62, -420, 7, 414);
    for (const y of [-380, -230]) {
      g.strokeStyle = '#8e99a6';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(64, y);
      g.lineTo(15, y);
      g.stroke();
    }
    const top = -410;
    const bedTop = -345;
    const bedBot = -188;
    g.fillStyle = GLASS_FILL;
    g.fillRect(-13, top, 26, bedBot - top + 8);
    // solvent head
    const yS = bedTop - clamp(s.level, 0, 1) * 55;
    g.fillStyle = css(s.color);
    g.fillRect(-12, yS, 24, bedTop - yS);
    // silica
    g.fillStyle = 'rgba(236,236,230,0.92)';
    g.fillRect(-12, bedTop, 24, bedBot - bedTop);
    g.fillStyle = '#d2b98a';
    g.fillRect(-12, bedTop - 4, 24, 4);
    g.fillRect(-12, bedBot, 24, 4);
    g.fillStyle = '#f6f6f2';
    g.fillRect(-12, bedBot + 4, 24, 4);
    // bands
    const bands = it.props.bands || [];
    let eluting = null;
    g.save();
    g.beginPath();
    g.rect(-12, bedTop, 24, bedBot - bedTop);
    g.clip();
    for (const b of bands) {
      const travel = s.front * b.rf;
      const yc = bedTop + 8 + travel * (bedBot - bedTop);
      const half = 5 + travel * 9;
      if (travel >= 0.98 && travel < 1.25) eluting = b.color;
      const gr = g.createLinearGradient(0, yc - half, 0, yc + half);
      gr.addColorStop(0, css(b.color, 0));
      gr.addColorStop(0.5, css(b.color, 0.95));
      gr.addColorStop(1, css(b.color, 0));
      g.fillStyle = gr;
      g.fillRect(-12, yc - half, 24, half * 2);
    }
    g.restore();
    it.eluting = eluting;
    g.strokeStyle = GLASS;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(-16, top - 4);
    g.lineTo(-13, top);
    g.lineTo(-13, bedBot + 8);
    g.lineTo(-3, bedBot + 18);
    g.lineTo(-3, bedBot + 36);
    g.moveTo(16, top - 4);
    g.lineTo(13, top);
    g.lineTo(13, bedBot + 8);
    g.lineTo(3, bedBot + 18);
    g.lineTo(3, bedBot + 36);
    g.stroke();
    g.fillStyle = '#d7e2ea';
    rr(g, -8, bedBot + 18, 16, 8, 3);
    g.fill();
    const open = s.flow > 0.02;
    g.fillStyle = open ? '#58d68d' : '#e36a5c';
    if (open) rr(g, 8, bedBot + 12, 5, 20, 2);
    else rr(g, 8, bedBot + 20, 18, 4.5, 2);
    g.fill();
    drops(g, it, 0, bedBot + 38, 110, eluting || s.color, t);
  },
  update(it, dt) {
    updateDrops(it, dt, it.s.flow, 110);
  },
};

KINDS.paper = {
  name: tr('chromatography paper', '層析濾紙'), w: 70, h: 158, role: 'assembly', movable: true,
  draw(g, it) {
    const s = it.s;
    const plate = !!it.props.plate;
    const w = it.props.width || (plate ? 50 : 66);
    const h = it.props.height || (plate ? 118 : 156);
    const base = 18;
    const run = h - base - 14;
    it.kindH = h;
    if (!plate && it.parent) {
      g.strokeStyle = '#b98b54';
      g.lineWidth = 4;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(-w / 2 - 22, -h + 2);
      g.lineTo(w / 2 + 22, -h + 2);
      g.stroke();
    }
    const uv = s.glow > 0.02;
    g.fillStyle = plate ? (uv ? css(mix('#f4f4f0', '#b8f08a', s.glow)) : '#f4f4f0') : '#f1ecdf';
    g.fillRect(-w / 2, -h, w, h);
    if (plate) {
      g.strokeStyle = 'rgba(214,236,250,0.7)';
      g.lineWidth = 1.5;
      g.strokeRect(-w / 2, -h, w, h);
    }
    const yF = -base - clamp(s.front, 0, 1) * run;
    if (s.front > 0.005) {
      g.fillStyle = 'rgba(120,140,150,0.22)';
      g.fillRect(-w / 2, yF, w, -yF);
      g.strokeStyle = 'rgba(90,110,120,0.55)';
      g.lineWidth = 1;
      g.setLineDash([3, 3]);
      g.beginPath();
      g.moveTo(-w / 2, yF);
      g.lineTo(w / 2, yF);
      g.stroke();
      g.setLineDash([]);
    }
    g.strokeStyle = 'rgba(70,70,76,0.75)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(-w / 2 + 3, -base);
    g.lineTo(w / 2 - 3, -base);
    g.stroke();
    const spots = it.props.spots || [];
    for (const sp of spots) {
      const x = sp.x * (w / 2 - 9);
      const parts = sp.parts || [{ color: sp.color, rf: sp.rf ?? 0 }];
      const hidden = it.props.uv && !uv;
      for (const part of parts) {
        const y = -base - part.rf * clamp(s.front, 0, 1) * run;
        const stretch = 1 + s.front * part.rf * 0.9;
        g.fillStyle = hidden ? css(part.color, 0.06) : css(it.props.uv ? '#2c2c38' : part.color, s.front > 0.02 ? 0.85 : 1 / parts.length + 0.3);
        g.beginPath();
        g.ellipse(x, y, 4.2, 3.6 * stretch, 0, 0, 7);
        g.fill();
      }
      if (sp.label) {
        g.fillStyle = 'rgba(60,60,66,0.9)';
        g.font = `600 8px ${FONT}`;
        g.textAlign = 'center';
        g.fillText(sp.label, x, -base + 11);
      }
    }
  },
};

KINDS.topView = {
  name: tr('view from above', '俯視圖'), w: 96, h: 110, role: 'instrument',
  draw(g, it, t, sc) {
    const of = sc.items.get(it.props.of);
    g.save();
    g.beginPath();
    g.arc(0, -56, 40, 0, 7);
    g.fillStyle = '#f4f2ea';
    g.fill();
    g.clip();
    g.strokeStyle = '#17181c';
    g.lineWidth = 7;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-18, -74);
    g.lineTo(18, -38);
    g.moveTo(18, -74);
    g.lineTo(-18, -38);
    g.stroke();
    if (of) {
      const s = of.s;
      if (s.level > 0.02) {
        g.fillStyle = css(s.color, 0.8);
        g.fillRect(-44, -100, 88, 88);
        const tc = parseColor(s.turbidityColor)[3] > 0 ? s.turbidityColor : s.pptColor;
        g.fillStyle = cssA(tc, Math.min(1, Math.pow(s.turbidity, 0.75) * 1.02));
        g.fillRect(-44, -100, 88, 88);
      }
    }
    g.restore();
    g.strokeStyle = GLASS;
    g.lineWidth = 2.5;
    g.beginPath();
    g.arc(0, -56, 40, 0, 7);
    g.stroke();
    g.strokeStyle = 'rgba(214,236,250,0.4)';
    g.setLineDash([3, 4]);
    g.lineWidth = 1;
    g.beginPath();
    g.arc(0, -56, 46, 0, 7);
    g.stroke();
    g.setLineDash([]);
  },
};

/* ------------------------------------------------------------------ gases */

KINDS.gasSyringe = {
  name: tr('gas syringe', '氣體針筒'), w: 330, h: 260, box: [-130, -250, 200, -180], role: 'assembly',
  // most gases collected in a syringe are colourless; set gasColor for a coloured one
  defaults: { gasColor: 'rgba(196,226,244,0.3)' },
  draw(g, it) {
    const s = it.s;
    const cap = it.props.capacity || 100;
    const y = -215;
    g.fillStyle = '#39434e';
    rr(g, -60, -7, 120, 7, 3);
    g.fill();
    g.fillStyle = metal(g, -3.5, 3.5);
    g.fillRect(-3.5, y + 20, 7, -y - 26);
    g.fillStyle = '#56616d';
    rr(g, -12, y + 14, 24, 12, 3);
    g.fill();
    const x0 = -95;
    const x1 = 55;
    const head = x0 + 6 + clamp(s.plunger, 0, 1) * 130;
    // gas
    if (s.plunger > 0.005) {
      g.fillStyle = css(s.gasColor, parseColor(s.gasColor)[3] > 0.9 ? 0.25 : 0.6);
      g.fillRect(x0, y - 15, head - x0, 30);
    }
    // plunger
    g.fillStyle = 'rgba(214,236,250,0.35)';
    g.fillRect(head, y - 9, 150, 18);
    g.strokeStyle = GLASS;
    g.lineWidth = 1.2;
    g.strokeRect(head, y - 9, 150, 18);
    g.fillStyle = '#c5d2dc';
    rr(g, head - 5, y - 15, 10, 30, 2);
    g.fill();
    rr(g, head + 148, y - 20, 7, 40, 3);
    g.fill();
    // barrel
    g.fillStyle = GLASS_FILL;
    g.strokeStyle = GLASS;
    g.lineWidth = 1.7;
    rr(g, x0, y - 17, x1 - x0, 34, 5);
    g.fill();
    g.stroke();
    g.fillStyle = GLASS_FILL;
    g.fillRect(x0 - 26, y - 4, 26, 8);
    g.strokeRect(x0 - 26, y - 4, 26, 8);
    g.strokeStyle = 'rgba(255,255,255,0.45)';
    g.fillStyle = 'rgba(255,255,255,0.6)';
    g.font = `500 8px ${MONO}`;
    g.textAlign = 'center';
    g.lineWidth = 0.8;
    for (let i = 0; i <= 10; i++) {
      const x = x0 + 6 + i * 13;
      g.beginPath();
      g.moveTo(x, y + 17);
      g.lineTo(x, y + (i % 5 ? 11 : 7));
      g.stroke();
      if (i % 5 === 0) g.fillText(String((i * cap) / 10), x, y + 28);
    }
    tag(g, x0 + 20, y - 32, `${(s.plunger * cap).toFixed(0)} mL`, { size: 11 });
  },
  port: (it, n) => (n === 'inlet' ? { x: -121, y: -215, dir: 'side' } : null),
};

KINDS.gasCollect = {
  name: tr('gas collection trough', '排水集氣裝置'), w: 226, h: 200, role: 'assembly', defaults: { level: 0.7 },
  draw(g, it, t) {
    const s = it.s;
    const cap = it.props.capacity || 100;
    const tr = sub({ level: s.level, color: s.color });
    it.fx2 ||= makeFx();
    vesselBack(g, VESSELS.trough, tr);
    // inverted measuring cylinder
    const cx = 24;
    const top = -196;
    const bottom = -18;
    const gap = clamp(s.collected, 0, 1) * 150;
    g.fillStyle = GLASS_FILL;
    g.fillRect(cx - 15, top, 30, bottom - top);
    g.fillStyle = cssA(s.color, Math.max(0.3, parseColor(s.color)[3]));
    g.fillRect(cx - 14, top + 3 + gap, 28, bottom - top - 3 - gap);
    if (gap > 1 && parseColor(s.gasColor)[3] > 0 && it.props.tint) {
      g.fillStyle = css(s.gasColor, 0.6);
      g.fillRect(cx - 14, top + 3, 28, gap);
    }
    g.strokeStyle = 'rgba(255,255,255,0.8)';
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.lineWidth = 0.9;
    for (const b of it.fx.bubbles) {
      g.beginPath();
      g.arc(b.x, b.y, b.r, 0, 7);
      g.fill();
      g.stroke();
    }
    g.strokeStyle = GLASS;
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(cx - 15, bottom);
    g.lineTo(cx - 15, top + 4);
    g.quadraticCurveTo(cx - 15, top, cx - 11, top);
    g.lineTo(cx + 11, top);
    g.quadraticCurveTo(cx + 15, top, cx + 15, top + 4);
    g.lineTo(cx + 15, bottom);
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.4)';
    g.lineWidth = 0.8;
    for (let i = 0; i <= 10; i++) {
      const y = top + 3 + i * 15;
      g.beginPath();
      g.moveTo(cx + 15, y);
      g.lineTo(cx + (i % 5 ? 9 : 5), y);
      g.stroke();
    }
    // beehive shelf
    g.fillStyle = 'rgba(236,240,243,0.85)';
    rr(g, cx - 26, -18, 52, 14, 3);
    g.fill();
    vesselFront(g, VESSELS.trough, tr, it.fx2, t, it.seed);
    if (s.collected > 0.004) tag(g, cx + 22, top + 3 + gap, `${(s.collected * cap).toFixed(0)} mL`, { size: 11 });
  },
  update(it, dt, t) {
    const fx = it.fx;
    const s = it.s;
    fx.ab += s.bubbles * 26 * dt;
    while (fx.ab >= 1) {
      fx.ab -= 1;
      if (fx.bubbles.length < 60) fx.bubbles.push({ x: 24 + (Math.random() - 0.5) * 12, y: -24, r: 1.4 + Math.random() * 2.4, v: 60 + Math.random() * 50, ph: Math.random() * 6 });
    }
    for (let i = fx.bubbles.length - 1; i >= 0; i--) {
      const b = fx.bubbles[i];
      b.y -= b.v * dt;
      b.x = clamp(b.x + Math.sin(t * 8 + b.ph) * 8 * dt, 13, 35);
      if (b.y < -190 + clamp(s.collected, 0, 1) * 150) fx.bubbles.splice(i, 1);
    }
  },
  port: (it, n) => (n === 'inlet' ? { x: 24, y: -14, dir: 'under' } : null),
};

KINDS.piston = {
  name: tr('gas cylinder with piston', '附活塞的汽缸'), w: 150, h: 300, role: 'assembly', defaults: { plunger: 0.6, temp: 21, gasColor: 'rgba(160,220,255,0.9)' },
  draw(g, it, t) {
    const s = it.s;
    const floor = -24;
    const head = floor - (34 + clamp(s.plunger, 0, 1) * 190);
    g.fillStyle = '#313c47';
    rr(g, -68, -24, 136, 24, 6);
    g.fill();
    if (s.on > 0.02) glow(g, 0, -24, 80, '#ff6a2e', 0.4 * s.on);
    g.fillStyle = 'rgba(170,210,235,0.06)';
    g.fillRect(-52, -262, 104, 238);
    g.fillStyle = css(s.gasColor, 0.1);
    g.fillRect(-51, head, 102, floor - head);
    g.fillStyle = css(s.gasColor);
    for (const p of it.fx.gasP || []) {
      g.beginPath();
      g.arc(p.x, floor - p.h, 3.3, 0, 7);
      g.fill();
    }
    g.fillStyle = metal(g, -51, 51, '#7f8a96');
    g.fillRect(-51, head - 14, 102, 14);
    g.fillStyle = metal(g, -5, 5);
    g.fillRect(-5, head - 60, 10, 46);
    g.fillStyle = '#56616d';
    rr(g, -30, head - 68, 60, 10, 3);
    g.fill();
    if (it.props.weights) {
      g.fillStyle = '#c9a06a';
      for (let i = 0; i < Math.round((1 - s.plunger) * 4); i++) {
        rr(g, -24, head - 80 - i * 11, 48, 10, 2);
        g.fill();
      }
    }
    g.strokeStyle = GLASS;
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(-52, -262);
    g.lineTo(-52, -24);
    g.moveTo(52, -262);
    g.lineTo(52, -24);
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.4)';
    g.lineWidth = 0.8;
    for (let i = 0; i <= 10; i++) {
      const y = floor - 34 - i * 19;
      g.beginPath();
      g.moveTo(52, y);
      g.lineTo(i % 5 ? 46 : 42, y);
      g.stroke();
    }
    void t;
  },
  update(it, dt) {
    const s = it.s;
    const fx = it.fx;
    const n = it.props.n || 26;
    const H = 34 + clamp(s.plunger, 0, 1) * 190 - 16;
    fx.gasP ||= [];
    while (fx.gasP.length < n) {
      const a = Math.random() * 6.28;
      fx.gasP.push({ x: (Math.random() * 2 - 1) * 44, h: Math.random() * H, vx: Math.cos(a), vy: Math.sin(a) });
    }
    const speed = 150 * Math.sqrt((s.temp + 273.15) / 294);
    for (const p of fx.gasP) {
      p.x += p.vx * speed * dt;
      p.h += p.vy * speed * dt;
      if (p.x > 46) { p.x = 46; p.vx = -Math.abs(p.vx); }
      if (p.x < -46) { p.x = -46; p.vx = Math.abs(p.vx); }
      if (p.h < 4) { p.h = 4; p.vy = Math.abs(p.vy); }
      if (p.h > H) { p.h = H; p.vy = -Math.abs(p.vy); }
    }
  },
};

/** Display name for an item kind. */
/* ------------------------------------------------------------------ biology */

/**
 * A compound light microscope, seen from the side. A slide rests on its stage; clicking it puts the
 * student's eye to the eyepiece (see src/ui/scope.js). `on` is the lamp.
 */
KINDS.microscope = {
  name: tr('microscope', '顯微鏡'), w: 176, h: 262, box: [-84, -262, 84, 0], role: 'instrument', wrap: true,
  defaults: { on: 0 },
  back(g, it) {
    const lit = clamp(it.s.on, 0, 1);
    // horseshoe base and the pillar that carries the arm
    g.fillStyle = '#2b343d';
    rr(g, -78, -18, 156, 18, 6);
    g.fill();
    g.fillStyle = '#3a4550';
    rr(g, -70, -24, 140, 9, 4);
    g.fill();
    g.fillStyle = metal(g, 34, 62, '#4a5663');
    g.beginPath();
    g.moveTo(34, -22);
    g.lineTo(62, -22);
    g.lineTo(58, -150);
    g.quadraticCurveTo(56, -214, 6, -226);
    g.lineTo(6, -204);
    g.quadraticCurveTo(36, -196, 36, -150);
    g.closePath();
    g.fill();
    // lamp housing in the base, and the cone of light it sends up through the stage
    g.fillStyle = '#1c232a';
    rr(g, -38, -40, 44, 18, 4);
    g.fill();
    g.fillStyle = css(mix('#39434e', '#fff3c4', lit));
    g.beginPath();
    g.ellipse(-16, -40, 15, 3.5, 0, 0, 7);
    g.fill();
    if (lit > 0.02) {
      const gr = g.createLinearGradient(0, -40, 0, -104);
      gr.addColorStop(0, `rgba(255,240,190,${0.5 * lit})`);
      gr.addColorStop(1, `rgba(255,240,190,${0.12 * lit})`);
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(-30, -41);
      g.lineTo(-2, -41);
      g.lineTo(-10, -104);
      g.lineTo(-22, -104);
      g.closePath();
      g.fill();
      glow(g, -16, -42, 34, '#ffe9a8', 0.5 * lit);
    }
    // condenser under the stage
    g.fillStyle = metal(g, -30, -2, '#6c7885');
    rr(g, -29, -100, 26, 14, 3);
    g.fill();
    g.fillStyle = '#20272e';
    rr(g, -24, -88, 16, 5, 2);
    g.fill();
    // stage
    g.fillStyle = '#161c22';
    rr(g, -66, -112, 108, 9, 2);
    g.fill();
    g.fillStyle = '#2a333c';
    g.fillRect(-66, -112, 108, 2);
  },
  draw(g, it) {
    // body tube, inclined eyepiece, nosepiece and three objectives
    g.fillStyle = metal(g, -34, 6, '#3d4853');
    rr(g, -32, -222, 36, 52, 5);
    g.fill();
    g.save();
    g.translate(-22, -220);
    g.rotate(-0.62);
    g.fillStyle = metal(g, -10, 10, '#39434e');
    rr(g, -10, -52, 20, 56, 3);
    g.fill();
    g.fillStyle = '#12171c';
    rr(g, -12, -62, 24, 12, 3);
    g.fill();
    g.restore();
    g.fillStyle = '#566270';
    g.beginPath();
    g.ellipse(-14, -168, 25, 7, -0.12, 0, 7);
    g.fill();
    const objs = /** @type {[number, number, number, string][]} */ ([[-30, 20, 0.2, '#d8362f'], [-14, 30, 0, '#e8c21e'], [3, 38, -0.2, '#3c9be4']]);
    for (const [x, len, tilt, band] of objs) {
      g.save();
      g.translate(x, -164);
      g.rotate(tilt);
      g.fillStyle = metal(g, -6, 6, '#c9d1d9');
      rr(g, -6, 0, 12, len, 2);
      g.fill();
      g.fillStyle = band;
      g.fillRect(-6, len * 0.45, 12, 3);
      g.fillStyle = '#8c98a4';
      rr(g, -3.5, len, 7, 4, 1.5);
      g.fill();
      g.restore();
    }
    // focus knobs on the arm: the big coarse one with the small fine one on its hub
    g.fillStyle = metal(g, 34, 70, '#59646f');
    g.beginPath();
    g.arc(52, -72, 17, 0, 7);
    g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.lineWidth = 1;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.283;
      g.beginPath();
      g.moveTo(52 + Math.cos(a) * 13, -72 + Math.sin(a) * 13);
      g.lineTo(52 + Math.cos(a) * 17, -72 + Math.sin(a) * 17);
      g.stroke();
    }
    g.fillStyle = metal(g, 44, 60, '#aab4be');
    g.beginPath();
    g.arc(52, -72, 8, 0, 7);
    g.fill();
  },
  slot: (it) => ({ x: -14 * it.sc, y: -112 * it.sc }),
  mouth: () => ({ x: -14, y: -122, w: 60 }),
};

/** A white tile: slides are laid out on it, and specimens are cut on it. `props.slots` places across it. */
KINDS.tile = {
  name: tr('white tile', '白瓷磚'), w: 250, h: 12, role: 'support', wrap: true,
  back(g, it) {
    const w = (it.props.slots || 2) * 112 + 16;
    it.kindW = w;
    g.fillStyle = '#cfd6dc';
    rr(g, -w / 2, -6, w, 6, 2);
    g.fill();
    g.fillStyle = '#f4f6f7';
    g.beginPath();
    g.moveTo(-w / 2, -6);
    g.lineTo(w / 2, -6);
    g.lineTo(w / 2 + 10, -22);
    g.lineTo(-w / 2 + 10, -22);
    g.closePath();
    g.fill();
  },
  draw() {},
  slot(it, child) {
    const n = it.props.slots || 2;
    const kids = it.kids || [];
    const idx = child.props.slot ?? Math.max(0, kids.indexOf(child));
    return { x: ((idx - (n - 1) / 2) * 112 + 4) * it.sc, y: -9 * it.sc };
  },
};

/**
 * A microscope slide lying on the bench, seen from a little above so that what is on it shows.
 * level + color: the drop of mounting liquid; solid + solidColor: the specimen;
 * lid: the coverslip (0 = none, 1 = down); blush + blushColor: stain drawn under the coverslip.
 */
KINDS.slide = {
  name: tr('slide', '載玻片'), w: 104, h: 22, box: [-52, -24, 52, 2], role: 'vessel', movable: true,
  mouth: () => ({ x: 4, y: -16, w: 30 }),
  draw(g, it) {
    const s = it.s;
    const flat = it.parent && it.how !== 'in';
    const d = flat ? 5 : 15; // how much of the top face shows
    const sk = flat ? 3 : 9;
    const quad = (x0, x1, y0, y1) => {
      g.beginPath();
      g.moveTo(x0 + sk * (-(y0) / d), y0);
      g.lineTo(x1 + sk * (-(y0) / d), y0);
      g.lineTo(x1 + sk * (-(y1) / d), y1);
      g.lineTo(x0 + sk * (-(y1) / d), y1);
      g.closePath();
    };
    // the glass
    quad(-48, 44, -1, -d);
    g.fillStyle = 'rgba(196,228,240,0.22)';
    g.fill();
    g.strokeStyle = 'rgba(224,242,250,0.75)';
    g.lineWidth = 1.2;
    g.stroke();
    g.fillStyle = 'rgba(150,190,205,0.5)';
    g.fillRect(-48, -1, 92, 2);
    // frosted end for the label
    quad(-48, -30, -1, -d);
    g.fillStyle = 'rgba(240,244,244,0.5)';
    g.fill();
    const cx = 6, cy = -d / 2 - 0.5;
    const drop = clamp(s.level, 0, 1);
    const cover = clamp(s.lid, 0, 1);
    if (drop > 0.01) {
      // under a coverslip the drop spreads into a thin square film
      const spread = cover > 0.5 ? 1 : 0;
      g.fillStyle = css(s.color, spread ? 0.75 : 1);
      g.beginPath();
      if (spread) quad(cx - 15, cx + 15, cy + d * 0.36, cy - d * 0.36);
      else g.ellipse(cx + sk * 0.5, cy, 6 + drop * 9, (2 + drop * 3) * (flat ? 0.5 : 1), 0, 0, 7);
      g.fill();
      if (!spread && !flat) {
        g.fillStyle = 'rgba(255,255,255,0.5)';
        g.beginPath();
        g.ellipse(cx + sk * 0.5 - 3 - drop * 3, cy - 1 - drop, 2.2, 1, -0.4, 0, 7);
        g.fill();
      }
    }
    if (s.solid > 0.01) {
      g.fillStyle = css(s.solidColor, 0.5 + 0.45 * clamp(s.solid, 0, 1));
      g.beginPath();
      g.ellipse(cx + sk * 0.5, cy, 8, flat ? 1.4 : 3.2, 0.1, 0, 7);
      g.fill();
    }
    if (s.blush > 0.01) {
      g.fillStyle = css(s.blushColor, 0.7 * clamp(s.blush, 0, 1));
      quad(cx - 15, cx - 15 + 30 * clamp(s.blush, 0, 1), cy + d * 0.36, cy - d * 0.36);
      g.fill();
    }
    if (cover > 0.01) {
      // the coverslip comes down from one edge
      g.save();
      g.translate(cx - 16 + sk * 0.5, cy + d * 0.38);
      g.rotate(-(1 - cover) * 0.7);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(32, 0);
      g.lineTo(32 + sk * 0.76, -d * 0.76);
      g.lineTo(sk * 0.76, -d * 0.76);
      g.closePath();
      g.fillStyle = 'rgba(220,240,250,0.16)';
      g.fill();
      g.strokeStyle = 'rgba(236,248,255,0.9)';
      g.lineWidth = 1;
      g.stroke();
      g.restore();
    }
  },
};

export const kindName = (k) => (KINDS[k] ? KINDS[k].name : k);
