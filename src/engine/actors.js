// @ts-check
// Short-lived animations layered over the bench: pouring a reagent, using a tool, tipping one vessel into another.
import { clamp, css, cssA, parseColor, shade } from './color.js';
import { fmtText } from './chem.js';
import { drawFlame, FONT, GLASS, glow, MONO, rr, tag } from './draw-util.js';
import { portOf } from './kinds.js';
import { tr } from '../lang.js';

/** Height of the bench top, as in scene.js (which imports this file). */
const BENCH = 525;
const lerp = (a, b, t) => a + (b - a) * t;

/**
 * How far a pipette or dropper has to lean to reach a mouth that something else stands over (a flask
 * under a burette): it comes in from the side with its tip in the neck, as a hand would bring it.
 */
function leanOver(sc, targetId, m) {
  for (const it of sc.items.values()) {
    if (it.id === targetId || it.kind.role === 'link' || it.s.visible < 0.5) continue;
    const b = sc.bbox(it);
    if (b[0] < m.x + 12 && b[2] > m.x - 12 && b[1] < m.y - 40 && b[3] > m.y - 150 && b[3] < m.y + 40) return 0.5;
  }
  return 0;
}

/** A burette or a volumetric flask is filled through a small funnel standing in its mouth. */
function funnelFor(sc, targetId) {
  const it = sc.item(targetId);
  return !!it && (it.def.kind === 'burette' || it.def.kind === 'volumetric');
}

/** @param {CanvasRenderingContext2D} g */
function funnel(g, x, y) {
  g.save();
  g.strokeStyle = GLASS;
  g.fillStyle = 'rgba(170,210,235,0.16)';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(x - 15, y - 22);
  g.lineTo(x - 2.5, y - 6);
  g.lineTo(x - 2.5, y + 10);
  g.lineTo(x + 2.5, y + 10);
  g.lineTo(x + 2.5, y - 6);
  g.lineTo(x + 15, y - 22);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}

/** Draw something long about its tip, leaning by an angle. */
function leaning(g, x, y, angle, fn) {
  if (!angle) return void fn(x, y);
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  fn(0, 0);
  g.restore();
}

const WIDE = /[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]/;
/** The start of a label, cut to the room n Latin characters take. A Chinese character is nearly twice as wide. */
function clip(text, n) {
  if (!WIDE.test(text)) return text.slice(0, n);
  let out = '';
  let w = 0;
  for (const ch of text) {
    w += WIDE.test(ch) ? 1.8 : 1;
    if (w > n) break;
    out += ch;
  }
  return out;
}

const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
const ramp = (u, a, b) => clamp((u - a) / (b - a));

/** Where to aim: the mouth of an item, in world coordinates. */
function mouthOf(sc, id) {
  const p = portOf(sc, id, 'mouth');
  const it = p.item;
  const m = it && it.kind.mouth ? it.kind.mouth(it) : { w: 30 };
  return { x: p.x, y: p.y, w: (m.w || 30) * (it ? it.sc : 1), it };
}

/** How far a stream falls inside the target. */
function depthOf(m) {
  const it = m.it;
  if (!it) return 30;
  if (it.kind.vessel) return Math.max(14, it.kind.h * it.sc * 0.55);
  return 26;
}

/** @param {CanvasRenderingContext2D} g */
function stream(g, x0, y0, x1, y1, color, width, t) {
  const c = parseColor(color);
  g.save();
  g.strokeStyle = cssA(c, Math.max(0.62, c[3]));
  g.lineWidth = width;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x0, y0);
  g.quadraticCurveTo(x1 + Math.sin(t * 40) * 0.6, y0 + (y1 - y0) * 0.25, x1, y1);
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.lineWidth = Math.max(0.8, width * 0.3);
  g.stroke();
  g.restore();
}

/**
 * Reagent being added to an item.
 * @param {any} sc
 * @param {string} targetId
 * @param {import('../types').ReagentDef} reagent
 * @param {string} [mode]
 */
export function addActor(sc, targetId, reagent, mode) {
  const m = mouthOf(sc, targetId);
  const from = mode === 'cylinder' ? cylinder : bottle;
  const how = (mode === 'cylinder' ? 'pour' : mode) || { solution: 'pour', liquid: 'pour', drops: 'drops', powder: 'powder', solid: 'solid', gas: 'gas' }[reagent.form] || 'pour';
  const col = reagent.color;
  const label = clip(fmtText(reagent.formula || reagent.name), 9);
  const depth = depthOf(m);
  // a pipette that was filled at a beaker on the bench is carried over from there
  const src = how === 'pipette' && sc.stock ? sc.stock : null;
  const lean = how === 'pipette' || how === 'drops' ? leanOver(sc, targetId, m) : 0;
  const dur = src ? 2.6 : how === 'drops' ? 1.25 : how === 'solid' ? 1.1 : 1.5;
  const grains = Array.from({ length: 26 }, (_, i) => ({ d: i / 26, x: (Math.random() - 0.5) * 12, s: 1 + Math.random() * 1.6 }));
  return {
    dur,
    contact: src ? 0.45 : how === 'solid' ? 0.55 : 0.3,
    /** @param {CanvasRenderingContext2D} g */
    draw(g, u, t) {
      const a = Math.min(ramp(u, 0, 0.15), 1 - ramp(u, 0.88, 1));
      g.save();
      g.globalAlpha = a;
      if (how === 'pour') {
        const tilt = ease(Math.min(ramp(u, 0.02, 0.26), 1 - ramp(u, 0.74, 0.92)));
        const fun = funnelFor(sc, targetId);
        const lipX = m.x + 9;
        const lipY = m.y - (fun ? 34 : 18) - (1 - tilt) * 22;
        if (fun) funnel(g, m.x, m.y);
        if (u > 0.24 && u < 0.78) stream(g, lipX - 2, lipY + 2, m.x, m.y + (fun ? -8 : depth), col, fun ? 3 : 4.2, t);
        if (fun && u > 0.26 && u < 0.82) stream(g, m.x, m.y + 8, m.x, m.y + depth, col, 1.6, t);
        g.translate(lipX, lipY);
        g.rotate(-0.25 - tilt * 1.55);
        from(g, col, label);
      } else if (how === 'pipette' && src) {
        // lifted out of the beaker, carried across, tip lowered into the neck, drained, taken away
        g.globalAlpha = 1 - ramp(u, 0.9, 1);
        const go = ease(ramp(u, 0.04, 0.36));
        const x = lerp(src.x, m.x, go);
        const tipY = lerp(src.tipY, m.y + 4, go) - Math.sin(Math.PI * go) * 70 - ease(ramp(u, 0.86, 1)) * 30;
        const out = ramp(u, 0.42, 0.82);
        if (u > 0.42 && u < 0.84) stream(g, x, tipY, x, m.y + depth, col, 2.2, t);
        leaning(g, x, tipY, lean * go, (px, py) => pipette(g, px, py, col, src.fill * (1 - out)));
      } else if (how === 'pipette') {
        const down = ease(Math.min(ramp(u, 0, 0.2), 1 - ramp(u, 0.82, 1)));
        const tipY = m.y - 26 + down * 20;
        const fillFrac = 1 - ramp(u, 0.22, 0.8);
        if (u > 0.22 && u < 0.8) stream(g, m.x, tipY, m.x, m.y + depth, col, 2.2, t);
        leaning(g, m.x, tipY, lean, (px, py) => pipette(g, px, py, col, fillFrac));
      } else if (how === 'drops') {
        const tipY = m.y - 16;
        leaning(g, m.x, tipY, lean, (px, py) => dropper(g, px, py, col, 1 - ramp(u, 0.2, 0.8) * 0.6));
        for (const d0 of [0.22, 0.42, 0.62]) {
          const q = (u - d0) / 0.2;
          if (q > 0 && q < 1) {
            g.fillStyle = cssA(col, Math.max(0.75, parseColor(col)[3]));
            g.beginPath();
            g.ellipse(m.x, tipY + 3 + q * q * depth, 2.4, 3.6, 0, 0, 7);
            g.fill();
          }
        }
      } else if (how === 'powder') {
        const tilt = ease(ramp(u, 0.1, 0.4));
        g.save();
        g.translate(m.x + 6, m.y - 20);
        g.rotate(-0.15 - tilt * 0.75);
        g.fillStyle = '#b9c2cb';
        rr(g, 0, -3, 74, 6, 3);
        g.fill();
        g.fillStyle = '#d9dee3';
        g.beginPath();
        g.ellipse(4, 0, 15, 7, 0, 0, 7);
        g.fill();
        if (u < 0.5) {
          g.fillStyle = css(col);
          g.beginPath();
          g.ellipse(2, -3, 11 * (1 - ramp(u, 0.25, 0.5)), 5 * (1 - ramp(u, 0.25, 0.5)), 0, Math.PI, 0);
          g.fill();
        }
        g.restore();
        g.fillStyle = css(col);
        for (const gr of grains) {
          const q = (u - 0.24 - gr.d * 0.3) / 0.28;
          if (q > 0 && q < 1) g.fillRect(m.x - 4 + gr.x * (0.4 + q), m.y - 16 + q * q * (depth + 16), gr.s, gr.s);
        }
      } else if (how === 'solid') {
        const drop = ramp(u, 0.36, 0.7);
        const open = ramp(u, 0.3, 0.42);
        const cy = m.y - 34;
        g.strokeStyle = '#aeb9c4';
        g.lineWidth = 3;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(m.x + 46, cy - 46);
        g.lineTo(m.x - 5 - open * 5, cy + 6);
        g.moveTo(m.x + 54, cy - 40);
        g.lineTo(m.x + 5 + open * 5, cy + 8);
        g.stroke();
        const sy = cy + 4 + drop * drop * (depth + 30);
        g.fillStyle = css(col);
        g.strokeStyle = css(shade(col, 0.4), 0.8);
        g.lineWidth = 0.8;
        g.beginPath();
        g.moveTo(m.x - 7, sy + 2);
        g.lineTo(m.x - 3, sy - 6);
        g.lineTo(m.x + 6, sy - 5);
        g.lineTo(m.x + 8, sy + 3);
        g.lineTo(m.x + 1, sy + 6);
        g.closePath();
        g.fill();
        g.stroke();
      } else {
        // gas from a hose
        g.strokeStyle = '#7a3b2e';
        g.lineWidth = 6;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(m.x + 90, m.y - 70);
        g.bezierCurveTo(m.x + 40, m.y - 80, m.x + 4, m.y - 50, m.x, m.y - 6);
        g.stroke();
        for (let i = 0; i < 5; i++) {
          const q = ((t * 1.4 + i / 5) % 1);
          const gr = g.createRadialGradient(m.x, m.y + q * depth, 0, m.x, m.y + q * depth, 5 + q * 9);
          gr.addColorStop(0, css(col, 0.7 * (1 - q)));
          gr.addColorStop(1, css(col, 0));
          g.fillStyle = gr;
          g.fillRect(m.x - 16, m.y + q * depth - 16, 32, 32);
        }
      }
      g.restore();
    },
  };
}

/** Reagent bottle, origin at the lip. @param {CanvasRenderingContext2D} g */
function bottle(g, col, label) {
  g.save();
  g.translate(0, 0);
  g.fillStyle = 'rgba(170,210,235,0.16)';
  g.strokeStyle = GLASS;
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(-6, 0);
  g.lineTo(-6, 12);
  g.quadraticCurveTo(-19, 16, -19, 28);
  g.lineTo(-19, 66);
  g.quadraticCurveTo(-19, 70, -15, 70);
  g.lineTo(15, 70);
  g.quadraticCurveTo(19, 70, 19, 66);
  g.lineTo(19, 28);
  g.quadraticCurveTo(19, 16, 6, 12);
  g.lineTo(6, 0);
  g.closePath();
  g.fill();
  g.save();
  g.clip();
  const c = parseColor(col);
  g.fillStyle = cssA(c, Math.max(0.5, c[3]));
  g.fillRect(-20, 26, 40, 46);
  g.restore();
  g.stroke();
  g.fillStyle = '#f4f2ea';
  rr(g, -15, 36, 30, 20, 2);
  g.fill();
  g.fillStyle = '#1c2430';
  g.font = `600 8px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(label, 0, 46.5);
  g.restore();
}

/**
 * A little of the stock, poured out into a clean beaker to pipette from: nothing is drawn up out of thin
 * air, and a pipette never goes into the stock bottle. It stands on the bench where there is room, as near
 * the vessel as it can, and stays until the pipette has been emptied.
 * @param {any} sc
 * @param {string} targetId
 * @param {import('../types').ReagentDef} reagent
 */
export function liveDraw(sc, targetId, reagent) {
  const col = reagent.color;
  const label = clip(fmtText(reagent.formula || reagent.name), 7);
  const born = sc.time;
  const m = mouthOf(sc, targetId);
  const half = 34;
  const boxes = [...sc.items.values()].filter((it) => it.kind.role !== 'link' && it.s.visible >= 0.5).map((it) => sc.bbox(it));
  // the stretches of bench that are taken, left to right, and the gaps between them
  const taken = boxes.filter((b) => b[3] > BENCH - 60).map((b) => [b[0] - 10, b[2] + 10]).sort((a, b) => a[0] - b[0]);
  const gaps = [];
  let edge = sc.view[0] + 12;
  for (const [lo, hi] of [...taken, [sc.view[2] - 12, Infinity]]) {
    if (lo - edge >= 2 * half + 16) gaps.push([edge, lo]);
    edge = Math.max(edge, hi);
  }
  let x = NaN;
  for (const [lo, hi] of gaps) {
    // in the middle of a small gap; in a wide one, a comfortable step from the nearer neighbour
    const c = hi - lo <= 230 ? (lo + hi) / 2 : m.x < lo ? lo + half + 50 : m.x > hi ? hi - half - 50 : clamp(m.x, lo + half + 50, hi - half - 50);
    if (Number.isNaN(x) || Math.abs(c - m.x) < Math.abs(x - m.x)) x = c;
  }
  /** @type {number[] | null} */
  let extent = null;
  if (Number.isNaN(x)) {
    // nowhere in shot: it goes at the end of the row and the camera draws back
    const lo = Math.min(...boxes.map((b) => b[0]));
    x = lo - half - 26;
    extent = [x - half - 10, x + half + 10];
  }
  const st = { x, tipY: BENCH - 12, fill: 0 };
  sc.stock = st;
  const live = {
    extent,
    fill: 0,
    flow: 0,
    /** the pipette is in the beaker (false once it is in the hand) */
    dipped: true,
    gone: 0,
    update(dt) {
      st.fill = this.fill;
      if (this.gone) this.gone += dt;
    },
    /** The pipette comes out, full; the beaker stays where it is. */
    lift() {
      this.dipped = false;
    },
    end() {
      if (sc.stock === st) sc.stock = null;
    },
    /** @param {CanvasRenderingContext2D} g */
    draw(g, t) {
      g.save();
      g.globalAlpha = clamp((sc.time - born) / 0.3);
      // the beaker
      const w = half - 4;
      const hgt = 72;
      const y0 = BENCH - hgt;
      const c = parseColor(col);
      const level = 0.62 - this.fill * 0.2;
      g.fillStyle = cssA(c, Math.max(0.5, c[3]));
      g.fillRect(x - w + 1.5, BENCH - 2 - (hgt - 6) * level, 2 * w - 3, (hgt - 6) * level);
      g.strokeStyle = GLASS;
      g.lineWidth = 1.5;
      g.fillStyle = 'rgba(170,210,235,0.10)';
      g.beginPath();
      g.moveTo(x - w - 3, y0);
      g.lineTo(x - w, y0 + 3);
      g.lineTo(x - w, BENCH - 5);
      g.quadraticCurveTo(x - w, BENCH - 1, x - w + 4, BENCH - 1);
      g.lineTo(x + w - 4, BENCH - 1);
      g.quadraticCurveTo(x + w, BENCH - 1, x + w, BENCH - 5);
      g.lineTo(x + w, y0);
      g.fill();
      g.stroke();
      g.fillStyle = '#f4f2ea';
      rr(g, x - 21, BENCH - 40, 42, 18, 2);
      g.fill();
      g.fillStyle = '#1c2430';
      g.font = `600 10px ${FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(label, x, BENCH - 30.5);
      if (this.dipped) {
        if (this.flow > 0.01) stream(g, x, st.tipY - 2, x, BENCH - 6, col, 1.8, t);
        pipette(g, x, st.tipY, col, this.fill);
      }
      g.restore();
    },
  };
  return live;
}

/** Measuring cylinder holding what was measured out, origin at the lip. @param {CanvasRenderingContext2D} g */
function cylinder(g, col) {
  g.save();
  g.fillStyle = 'rgba(170,210,235,0.16)';
  g.strokeStyle = GLASS;
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(-9, 0);
  g.lineTo(-7, 3);
  g.lineTo(-7, 62);
  g.lineTo(7, 62);
  g.lineTo(7, 0);
  g.closePath();
  g.fill();
  const c = parseColor(col);
  g.fillStyle = cssA(c, Math.max(0.5, c[3]));
  g.fillRect(-6, 22, 12, 39);
  g.stroke();
  g.beginPath();
  for (let y = 12; y < 58; y += 6) {
    g.moveTo(1, y);
    g.lineTo(y % 12 ? 5 : 7, y);
  }
  g.lineWidth = 0.8;
  g.stroke();
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-13, 63);
  g.lineTo(13, 63);
  g.stroke();
  g.restore();
}

/** @param {CanvasRenderingContext2D} g */
function dropper(g, x, tipY, col, fill, squeeze = 0) {
  g.fillStyle = 'rgba(170,210,235,0.14)';
  g.strokeStyle = GLASS;
  g.lineWidth = 1.3;
  g.beginPath();
  g.moveTo(x - 1.6, tipY);
  g.lineTo(x - 4, tipY - 16);
  g.lineTo(x - 4, tipY - 52);
  g.lineTo(x + 4, tipY - 52);
  g.lineTo(x + 4, tipY - 16);
  g.lineTo(x + 1.6, tipY);
  g.closePath();
  g.fill();
  g.save();
  g.clip();
  const c = parseColor(col);
  g.fillStyle = cssA(c, Math.max(0.7, c[3]));
  g.fillRect(x - 5, tipY - 40 * fill, 10, 40 * fill);
  g.restore();
  g.stroke();
  // the teat: pinched flat between finger and thumb while it is squeezed
  g.fillStyle = squeeze > 0.05 ? '#8a2f27' : '#a03a30';
  g.beginPath();
  g.ellipse(x, tipY - 62, 7 - squeeze * 3.2, 12 + squeeze * 1.2, 0, 0, 7);
  g.fill();
}

/**
 * The count beside something held in the hand ("2 / 3"), at a size that reads on a phone.
 * @param {CanvasRenderingContext2D} g @param {any} sc @param {number} x @param {number} y
 * @param {{n: number, of: string, over: boolean}} c
 */
function tally(g, sc, x, y, c) {
  const fs = sc.labelSize() * 1.25;
  const text = `${c.n} / ${c.of}`;
  g.save();
  g.font = `600 ${fs}px ${FONT}`;
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  const w = g.measureText(text).width + fs * 1.1;
  const h = fs * 1.75;
  // on the side of the dropper that has room
  const left = x + w + 6 > sc.view[2];
  const bx = left ? x - w : x;
  rr(g, bx, y - h / 2, w, h, h / 2);
  g.fillStyle = c.over ? 'rgba(150,40,30,0.92)' : 'rgba(10,18,26,0.82)';
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.28)';
  g.lineWidth = Math.max(0.6, fs * 0.07);
  g.stroke();
  g.fillStyle = '#f2f6f9';
  g.fillText(text, bx + fs * 0.55, y + fs * 0.05);
  g.restore();
}

/**
 * How much has gone in, against the target: the figures and a bar with the band to stop in. Drawn beside
 * what is held, at a size that reads on a phone; `side` is -1 to hang it to the left of x.
 * @param {CanvasRenderingContext2D} g @param {any} sc @param {number} x @param {number} y
 * @param {{text: string, frac: number, lo: number, hi: number, over: boolean}} m
 * @param {number} [side]
 */
function meter(g, sc, x, y, m, side = 1) {
  const fs = sc.labelSize() * 1.2;
  g.save();
  g.font = `600 ${fs}px ${FONT}`;
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  const w = Math.max(g.measureText(m.text).width + fs * 1.2, fs * 7);
  const h = fs * 2.75;
  if (side < 0 ? x - w < sc.view[0] + 4 : x + w > sc.view[2] - 4) side = -side;
  const bx = side < 0 ? x - w : x;
  const by = Math.max(y - h / 2, sc.view[1] + 4);
  rr(g, bx, by, w, h, fs * 0.6);
  g.fillStyle = 'rgba(10,18,26,0.86)';
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.28)';
  g.lineWidth = Math.max(0.6, fs * 0.07);
  g.stroke();
  g.fillStyle = m.over ? '#ff9a8a' : '#f2f6f9';
  g.fillText(m.text, bx + fs * 0.6, by + fs * 0.95);
  // the bar: a band to stop in, and how far it has got
  const px = bx + fs * 0.6;
  const pw = w - fs * 1.2;
  const py = by + fs * 1.75;
  const ph = fs * 0.5;
  rr(g, px, py, pw, ph, ph / 2);
  g.fillStyle = 'rgba(255,255,255,0.16)';
  g.fill();
  g.fillStyle = 'rgba(70,200,140,0.55)';
  g.fillRect(px + pw * clamp(m.lo), py, pw * (clamp(m.hi) - clamp(m.lo)), ph);
  if (m.frac > 0.004) {
    rr(g, px, py, Math.max(ph, pw * clamp(m.frac)), ph, ph / 2);
    g.fillStyle = m.over ? '#e8644f' : '#f2f6f9';
    g.fill();
  }
  g.restore();
}

/**
 * One line that says what to do with what is in the hand, until it has been done once.
 * @param {CanvasRenderingContext2D} g @param {any} sc @param {number} x @param {number} y @param {string} text
 * @param {number} [align] -1: ends at x, 0: centred on x, 1: starts at x
 */
function cue(g, sc, x, y, text, align = 0) {
  const fs = sc.labelSize() * 1.05;
  g.save();
  g.font = `500 ${fs}px ${FONT}`;
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  const w = g.measureText(text).width + fs * 1.3;
  const h = fs * 1.8;
  const cx = clamp(x + (align * w) / 2, sc.view[0] + w / 2 + 4, Math.max(sc.view[0] + w / 2 + 4, sc.view[2] - w / 2 - 4));
  const cy = Math.max(y, sc.view[1] + h / 2 + 4);
  rr(g, cx - w / 2, cy - h / 2, w, h, h / 2);
  g.fillStyle = 'rgba(194,24,91,0.92)';
  g.fill();
  g.fillStyle = '#fff';
  g.fillText(text, cx, cy + fs * 0.04);
  g.restore();
}

/** A ring that beats round the part to press, until it has been pressed once. */
function beckon(g, x, y, r, t) {
  const u = (t * 1.1) % 1;
  g.save();
  g.lineWidth = 1.6;
  g.strokeStyle = `rgba(255,255,255,${0.85 - u * 0.75})`;
  g.beginPath();
  g.arc(x, y, r + u * 9, 0, 7);
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.8)';
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.stroke();
  g.restore();
}

/** @param {CanvasRenderingContext2D} g */
function pipette(g, x, tipY, col, fill) {
  const c = parseColor(col);
  g.fillStyle = 'rgba(170,210,235,0.14)';
  g.strokeStyle = GLASS;
  g.lineWidth = 1.3;
  g.beginPath();
  g.moveTo(x - 1.5, tipY);
  g.lineTo(x - 3, tipY - 50);
  g.quadraticCurveTo(x - 10, tipY - 62, x - 10, tipY - 82);
  g.quadraticCurveTo(x - 10, tipY - 102, x - 3, tipY - 114);
  g.lineTo(x - 3, tipY - 176);
  g.lineTo(x + 3, tipY - 176);
  g.lineTo(x + 3, tipY - 114);
  g.quadraticCurveTo(x + 10, tipY - 102, x + 10, tipY - 82);
  g.quadraticCurveTo(x + 10, tipY - 62, x + 3, tipY - 50);
  g.lineTo(x + 1.5, tipY);
  g.closePath();
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = cssA(c, Math.max(0.6, c[3]));
  g.fillRect(x - 12, tipY - 150 * fill, 24, 150 * fill);
  g.restore();
  g.stroke();
  g.fillStyle = '#c9423a';
  g.beginPath();
  g.ellipse(x, tipY - 190, 10, 14, 0, 0, 7);
  g.fill();
}

/**
 * A tool applied to an item.
 * @param {any} sc
 * @param {string} targetId
 * @param {string} tool icon/tool id
 * @param {{color?: string, name?: string}} [o]
 */
export function toolActor(sc, targetId, tool, o = {}) {
  const m = mouthOf(sc, targetId);
  const it = m.it;
  const depth = depthOf(m);
  const isBurner = it && (it.def.kind === 'burner' || it.def.kind === 'spiritBurner');
  const base = { dur: 1.7, contact: 0.45 };
  const approach = (u) => ease(Math.min(ramp(u, 0, 0.28), 1 - ramp(u, 0.8, 1)));
  const alpha = (u) => Math.min(ramp(u, 0, 0.12), 1 - ramp(u, 0.9, 1));

  switch (tool) {
    case 'stirrer':
    case 'glass-rod':
      return {
        ...base,
        dur: 1.9,
        contact: 0.25,
        start() { if (it && it.kind.vessel) sc.set(targetId, { stir: 1 }, 0.3); },
        end() { if (it && it.kind.vessel) sc.set(targetId, { stir: 0 }, 0.8); },
        draw(g, u, t) {
          const a = approach(u);
          g.globalAlpha = alpha(u);
          const cx = m.x + Math.cos(t * 9) * m.w * 0.22;
          const tipY = m.y - 30 + a * (depth + 20) + Math.sin(t * 9) * 2;
          g.strokeStyle = 'rgba(226,240,250,0.9)';
          g.lineWidth = 3.4;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(cx + 24, tipY - 150);
          g.lineTo(cx, tipY);
          g.stroke();
          g.strokeStyle = 'rgba(255,255,255,0.6)';
          g.lineWidth = 1;
          g.stroke();
          g.globalAlpha = 1;
        },
      };
    case 'splint-lit':
    case 'splint-glow':
      return {
        ...base,
        dur: 2.0,
        contact: 0.42,
        draw(g, u, t) {
          const a = approach(u);
          g.globalAlpha = alpha(u);
          const tx = m.x + 3 + (1 - a) * 70;
          const ty = m.y - 6 - (1 - a) * 46;
          g.strokeStyle = '#c9a06a';
          g.lineWidth = 4;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(tx + 86, ty - 44);
          g.lineTo(tx, ty);
          g.stroke();
          g.strokeStyle = '#2c2420';
          g.beginPath();
          g.moveTo(tx + 9, ty - 4.6);
          g.lineTo(tx, ty);
          g.stroke();
          if (tool === 'splint-lit') drawFlame(g, tx, ty, 26, '#ffb030', t, { inner: '#fff0b0', cone: false, wide: 0.3 });
          else glow(g, tx, ty, 13 + Math.sin(t * 9) * 2, '#ff5a1e', 0.95);
          g.globalAlpha = 1;
        },
      };
    case 'lighter':
      return {
        ...base,
        dur: 1.2,
        contact: 0.5,
        draw(g, u, t) {
          const a = approach(u);
          g.globalAlpha = alpha(u);
          const tx = m.x + 16 + (1 - a) * 50;
          const ty = (isBurner ? m.y + 30 * (it.s.on || 0) : m.y) - 2;
          g.fillStyle = '#d2483e';
          rr(g, tx, ty - 6, 20, 44, 4);
          g.fill();
          g.fillStyle = '#b9c2cb';
          rr(g, tx - 2, ty - 14, 16, 10, 2);
          g.fill();
          if (u > 0.3 && u < 0.8) {
            drawFlame(g, tx + 2, ty - 14, 18, '#ffb030', t, { cone: false });
            g.strokeStyle = 'rgba(255,240,180,0.9)';
            g.lineWidth = 1;
            for (let i = 0; i < 4; i++) {
              const an = t * 20 + i * 1.7;
              g.beginPath();
              g.moveTo(tx - 4, ty - 14);
              g.lineTo(tx - 4 + Math.cos(an) * 9, ty - 14 + Math.sin(an) * 9);
              g.stroke();
            }
          }
          g.globalAlpha = 1;
        },
      };
    case 'loop':
      return {
        ...base,
        dur: 2.2,
        contact: 0.38,
        draw(g, u) {
          const a = approach(u);
          g.globalAlpha = alpha(u);
          const tx = m.x + (1 - a) * 90;
          const ty = (isBurner ? m.y - 14 : m.y - 8) - (1 - a) * 30;
          g.strokeStyle = '#c5ccd4';
          g.lineWidth = 1.6;
          g.beginPath();
          g.moveTo(tx + 6, ty);
          g.lineTo(tx + 70, ty - 10);
          g.stroke();
          g.beginPath();
          g.arc(tx, ty, 5, 0, 7);
          g.stroke();
          g.fillStyle = '#39434e';
          rr(g, tx + 68, ty - 16, 40, 9, 4);
          g.fill();
          if (a > 0.9) glow(g, tx, ty, 10, '#ff8a3c', 0.7);
          g.globalAlpha = 1;
        },
      };
    case 'litmus-red':
    case 'litmus-blue':
    case 'ph-paper': {
      const from = tool === 'litmus-red' ? '#e2607a' : tool === 'litmus-blue' ? '#5b7bd6' : '#e8c95a';
      return {
        ...base,
        dur: 2.1,
        contact: 0.5,
        draw(g, u) {
          const a = approach(u);
          g.globalAlpha = alpha(u);
          const tx = m.x + (1 - a) * 60;
          const ty = m.y - 6 - (1 - a) * 44 + (it && it.kind.vessel && it.s.level > 0.05 && !isGasTest(it) ? a * depth * 0.5 : 0);
          g.strokeStyle = '#aeb9c4';
          g.lineWidth = 2.4;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(tx + 52, ty - 66);
          g.lineTo(tx + 6, ty - 26);
          g.moveTo(tx + 58, ty - 60);
          g.lineTo(tx + 8, ty - 24);
          g.stroke();
          const k = ramp(u, 0.42, 0.62);
          const c = o.color ? [0, 1, 2].map((i) => parseColor(from)[i] + (parseColor(o.color)[i] - parseColor(from)[i]) * k) : parseColor(from);
          g.save();
          g.translate(tx, ty);
          g.rotate(0.5);
          g.fillStyle = css(from);
          g.fillRect(-4, -36, 8, 36);
          g.fillStyle = `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
          g.fillRect(-4, -18, 8, 18);
          g.restore();
          g.globalAlpha = 1;
        },
      };
    }
    case 'stopper':
    case 'lid':
      return {
        ...base,
        dur: 0.9,
        contact: 0.75,
        draw(g, u) {
          const a = ease(ramp(u, 0, 0.75));
          g.globalAlpha = 1 - ramp(u, 0.75, 1);
          const y = m.y - 60 + a * 54;
          g.fillStyle = tool === 'lid' ? '#e6eaee' : '#8a4a32';
          if (tool === 'lid') rr(g, m.x - m.w / 2 - 6, y, m.w + 12, 5, 2);
          else {
            g.beginPath();
            g.moveTo(m.x - m.w / 2 - 2, y - 8);
            g.lineTo(m.x + m.w / 2 + 2, y - 8);
            g.lineTo(m.x + m.w / 2 - 2, y + 8);
            g.lineTo(m.x - m.w / 2 + 2, y + 8);
            g.closePath();
          }
          g.fill();
          g.globalAlpha = 1;
        },
      };
    case 'thermometer':
      return {
        ...base,
        dur: 2.0,
        draw(g, u) {
          const a = approach(u);
          g.globalAlpha = alpha(u);
          const y = m.y - 40 + a * (depth + 26);
          g.fillStyle = 'rgba(226,240,250,0.35)';
          g.strokeStyle = GLASS;
          g.lineWidth = 1.2;
          rr(g, m.x - 3, y - 170, 6, 168, 3);
          g.fill();
          g.stroke();
          g.fillStyle = '#e8453c';
          g.fillRect(m.x - 1, y - 60 - a * 40, 2, 58 + a * 40);
          g.beginPath();
          g.arc(m.x, y - 3, 4.4, 0, 7);
          g.fill();
          g.globalAlpha = 1;
        },
      };
    case 'dropper':
    case 'pipette':
    case 'syringe':
    case 'capillary':
      return {
        ...base,
        dur: 1.8,
        draw(g, u) {
          const a = approach(u);
          g.globalAlpha = alpha(u);
          const tipY = m.y - 30 + a * (depth * 0.8 + 24);
          const col = (it && it.s && it.s.color) || 'rgba(186,222,244,0.5)';
          if (tool === 'pipette') pipette(g, m.x, tipY, col, ramp(u, 0.35, 0.7));
          else dropper(g, m.x, tipY, col, ramp(u, 0.35, 0.7));
          g.globalAlpha = 1;
        },
      };
    default:
      return {
        ...base,
        dur: 1.5,
        draw(g, u, t) {
          const a = approach(u);
          g.globalAlpha = alpha(u);
          const tx = m.x + (1 - a) * 60 + Math.sin(t * 16) * 2 * a;
          const ty = m.y - 20 - (1 - a) * 50;
          toolGlyph(g, tool, tx, ty);
          tag(g, tx + 16, ty - 22, o.name || tool, { size: 10 });
          g.globalAlpha = 1;
        },
      };
  }
}

const isGasTest = (it) => it.s.gas > 0.05 || it.s.vapor > 0.05 || it.s.bubbles > 0.05;

/** Simple pictures for tools without a bespoke animation. @param {CanvasRenderingContext2D} g */
function toolGlyph(g, tool, x, y) {
  g.save();
  g.translate(x, y);
  g.lineCap = 'round';
  switch (tool) {
    case 'tongs':
      g.strokeStyle = '#aeb9c4';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(40, -44);
      g.lineTo(-4, 4);
      g.moveTo(48, -38);
      g.lineTo(4, 6);
      g.stroke();
      break;
    case 'ice':
      g.fillStyle = 'rgba(226,242,252,0.7)';
      g.strokeStyle = '#fff';
      for (const [dx, dy] of [[-8, 0], [6, -3], [0, -12]]) {
        g.fillRect(dx - 6, dy - 6, 12, 12);
        g.strokeRect(dx - 6, dy - 6, 12, 12);
      }
      break;
    case 'coverslip':
      // a thin square of glass held by its edges, tilted as it is lowered
      g.rotate(-0.45);
      g.fillStyle = 'rgba(214,236,250,0.28)';
      g.strokeStyle = 'rgba(236,248,255,0.95)';
      g.lineWidth = 1.4;
      g.fillRect(-16, -3, 32, 5);
      g.strokeRect(-16, -3, 32, 5);
      break;
    case 'needle':
      g.strokeStyle = '#c9a06a';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(46, -50);
      g.lineTo(16, -18);
      g.stroke();
      g.strokeStyle = '#d7e0e8';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(16, -18);
      g.lineTo(0, 0);
      g.stroke();
      break;
    case 'scalpel':
      g.strokeStyle = '#8e99a6';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(44, -48);
      g.lineTo(14, -16);
      g.stroke();
      g.fillStyle = '#dfe7ee';
      g.beginPath();
      g.moveTo(16, -18);
      g.lineTo(-2, 2);
      g.lineTo(8, -4);
      g.closePath();
      g.fill();
      break;
    case 'swab':
      g.strokeStyle = '#e9e2d0';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(42, -46);
      g.lineTo(4, -4);
      g.stroke();
      g.fillStyle = '#fbfbf6';
      g.beginPath();
      g.ellipse(2, -2, 6, 4.5, -0.8, 0, 7);
      g.fill();
      break;
    case 'thumb':
      // a folded paper towel pressed down on the coverslip
      g.fillStyle = '#f1efe6';
      rr(g, -22, -8, 44, 10, 3);
      g.fill();
      g.fillStyle = '#e7c3a6';
      rr(g, -9, -30, 18, 24, 8);
      g.fill();
      break;
    case 'filter-paper':
      g.fillStyle = '#f4f2ea';
      g.beginPath();
      g.moveTo(-16, -14);
      g.lineTo(16, -14);
      g.lineTo(0, 12);
      g.closePath();
      g.fill();
      break;
    case 'uv-lamp':
      g.fillStyle = '#313c47';
      rr(g, -18, -18, 36, 14, 4);
      g.fill();
      glow(g, 0, 6, 34, '#8a5cff', 0.8);
      break;
    case 'magnet':
      g.strokeStyle = '#d2483e';
      g.lineWidth = 7;
      g.beginPath();
      g.arc(0, -6, 10, Math.PI, 0);
      g.lineTo(10, 8);
      g.moveTo(-10, -6);
      g.lineTo(-10, 8);
      g.stroke();
      break;
    case 'wash-bottle':
      g.fillStyle = 'rgba(214,236,250,0.5)';
      rr(g, -10, -24, 20, 34, 5);
      g.fill();
      g.strokeStyle = '#d2483e';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, -24);
      g.lineTo(0, -34);
      g.lineTo(-16, -30);
      g.stroke();
      break;
    case 'hairdryer':
      g.fillStyle = '#56616d';
      rr(g, -14, -20, 34, 16, 6);
      g.fill();
      g.fillRect(8, -8, 8, 22);
      break;
    default:
      g.strokeStyle = '#c9d4de';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(36, -36);
      g.lineTo(0, 0);
      g.stroke();
      g.fillStyle = '#c9d4de';
      g.beginPath();
      g.arc(0, 0, 4, 0, 7);
      g.fill();
  }
  g.restore();
}

/**
 * Tip one vessel into another. The item itself moves; this actor draws the stream.
 * @param {any} sc
 * @param {string} fromId
 * @param {string} toId
 */
export function pourActor(sc, fromId, toId) {
  const src = sc.items.get(fromId);
  const m = mouthOf(sc, toId);
  const depth = depthOf(m);
  const k = src.kind;
  const rTop = k.vessel ? k.vessel.rTop : k.w / 2;
  const h = k.h;
  const home = { x: src.wx, y: src.wy };
  const col = src.s.level2 > 0.05 && src.s.level < 0.05 ? src.s.color2 : src.s.color;
  // Pivot at the left rim of the pouring vessel; park it just above and to the right of the target mouth.
  const lip = { x: m.x + 6, y: m.y - 16 };
  const dx = lip.x - (home.x - rTop * src.sc);
  const dy = lip.y - (home.y - h * src.sc);
  const empty = src.s.level + src.s.level2 < 0.02 && src.s.solid + src.s.ppt > 0.02;
  return {
    dur: 2.1,
    contact: 0.36,
    start() {
      src.pivot = { x: -rTop, y: -h };
      src.lifted = true;
    },
    end() {
      src.rot = 0;
      src.ax = 0;
      src.ay = 0;
      src.lifted = false;
    },
    draw(g, u, t) {
      const move = ease(Math.min(ramp(u, 0, 0.24), 1 - ramp(u, 0.78, 1)));
      const tilt = ease(Math.min(ramp(u, 0.2, 0.4), 1 - ramp(u, 0.64, 0.8)));
      src.ax = dx * move;
      src.ay = dy * move;
      src.rot = -tilt * 1.75;
      if (u > 0.33 && u < 0.7 && !empty) stream(g, lip.x - 2, lip.y + 3, m.x, m.y + depth, col, 4.4, t);
      if (u > 0.33 && u < 0.7 && empty) {
        g.fillStyle = css(src.s.solidColor);
        for (let i = 0; i < 8; i++) {
          const q = (t * 2.4 + i / 8) % 1;
          g.fillRect(m.x - 4 + Math.sin(i * 7) * 5, lip.y + q * (depth + 16), 2.4, 2.4);
        }
      }
    },
  };
}

/** Clock overlay for time-lapse waits. */
export function clockActor(label, sc) {
  return {
    dur: 1.6,
    contact: 0.1,
    /** @param {CanvasRenderingContext2D} g */
    draw(g, u, t) {
      const a = Math.min(ramp(u, 0, 0.15), 1 - ramp(u, 0.85, 1));
      g.save();
      g.globalAlpha = a;
      const v = sc ? sc.view : [0, 0, 1000, 620];
      const x = (v[0] + v[2]) / 2;
      const y = v[1] + 64;
      rr(g, x - 110, y - 40, 220, 80, 14);
      g.fillStyle = 'rgba(8,16,24,0.86)';
      g.fill();
      g.strokeStyle = 'rgba(140,200,230,0.35)';
      g.lineWidth = 1;
      g.stroke();
      g.strokeStyle = '#bfe9ff';
      g.lineWidth = 2.4;
      g.beginPath();
      g.arc(x - 70, y, 22, 0, 7);
      g.stroke();
      g.lineCap = 'round';
      const a1 = u * Math.PI * 10 - Math.PI / 2;
      const a2 = u * Math.PI * 1.6 - Math.PI / 2;
      g.beginPath();
      g.moveTo(x - 70, y);
      g.lineTo(x - 70 + Math.cos(a1) * 17, y + Math.sin(a1) * 17);
      g.moveTo(x - 70, y);
      g.lineTo(x - 70 + Math.cos(a2) * 11, y + Math.sin(a2) * 11);
      g.stroke();
      g.fillStyle = '#bfe9ff';
      g.font = `600 13px ${FONT}`;
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText(tr('Time-lapse', '縮時'), x - 34, y - 9);
      g.fillStyle = 'rgba(191,233,255,0.75)';
      g.font = `500 12px ${MONO}`;
      g.fillText(clip(String(label), 22), x - 34, y + 10);
      g.restore();
      void t;
    },
  };
}

/* ------------------------------------------------------------------ held by the student */

/**
 * A reagent container the student holds over a vessel for as long as they like: the session that owns
 * it sets `tilt`, `flow` and `fill`, and calls `drop()` or `scatter()`.
 * @param {any} sc
 * @param {string} targetId
 * @param {import('../types').ReagentDef} reagent
 * @param {'pour' | 'pipette' | 'drops' | 'powder' | 'cylinder'} how
 */
export function liveAdd(sc, targetId, reagent, how) {
  const from = how === 'cylinder' ? cylinder : bottle;
  if (how === 'cylinder') how = 'pour';
  const col = reagent.color;
  const label = clip(fmtText(reagent.formula || reagent.name), 9);
  const born = sc.time;
  return {
    how,
    tilt: 0,
    /** 0–1, how hard it is running */
    flow: 0,
    fill: 1,
    /** @type {{age: number}[]} */
    drops: [],
    /** @type {{age: number, x: number, s: number}[]} */
    grains: [],
    /** 0–1: the teat is pinched. */
    squeeze: 0,
    pressed: false,
    /** Drops or measures counted so far, when the student works it by pressing it on the bench. @type {{n: number, of: string, over: boolean} | null} */
    count: null,
    /** Amount against a target, when the student pours by pressing this on the bench. @type {{text: string, frac: number, lo: number, hi: number, over: boolean} | null} */
    meter: null,
    /** What to do with it, shown until it has been done once. */
    cue: '',
    /** Set by the skill that is worked by pressing this on the bench. @type {null | (() => void)} */
    press: null,
    /** The finger has moved (CSS pixels from where it came down). @type {null | ((dx: number, dy: number) => void)} */
    drag: null,
    /** @type {null | (() => void)} */
    release: null,
    /** Is this bench point on the dropper or spatula (with room for a thumb), or on the vessel under it? */
    hit(x, y) {
      const m = mouthOf(sc, targetId);
      const it = sc.item(targetId);
      const b = it ? sc.bbox(it) : [m.x - 30, m.y, m.x + 30, m.y + 60];
      const r = 34;
      if (how === 'drops' || how === 'pipette') return x > m.x - r - 14 && x < m.x + r + 14 && y > m.y - 130 && y < Math.max(b[3], m.y + 40);
      // a bottle or a cylinder, held to the right of the mouth and tipped over it
      if (how === 'pour') return x > m.x - 60 && x < m.x + 130 && y > m.y - 170 && y < Math.max(b[3], m.y + 40);
      return x > m.x - r && x < m.x + 96 && y > m.y - 80 && y < Math.max(b[3], m.y + 40);
    },
    drop() {
      this.drops.push({ age: 0 });
    },
    scatter(n = 8) {
      for (let i = 0; i < n; i++) this.grains.push({ age: -Math.random() * 0.12, x: (Math.random() - 0.5) * 12, s: 1 + Math.random() * 1.6 });
    },
    update(dt) {
      for (const d of this.drops) d.age += dt;
      for (const d of this.grains) d.age += dt;
      this.squeeze += ((this.pressed ? 1 : 0) - this.squeeze) * Math.min(1, dt * (this.pressed ? 30 : 12));
      this.drops = this.drops.filter((d) => d.age < 0.42);
      this.grains = this.grains.filter((d) => d.age < 0.5);
    },
    /** @param {CanvasRenderingContext2D} g */
    draw(g, t) {
      const m = mouthOf(sc, targetId);
      const depth = depthOf(m);
      g.globalAlpha = clamp((sc.time - born) / 0.22);
      if (how === 'pour') {
        const lipX = m.x + 9;
        const lipY = m.y - 18 - (1 - this.tilt) * 20;
        if (this.flow > 0.01) stream(g, lipX - 2, lipY + 2, m.x, m.y + depth, col, 1.6 + this.flow * 4.4, t);
        g.save();
        g.translate(lipX, lipY);
        g.rotate(-0.25 - this.tilt * 1.5);
        from(g, col, label);
        g.restore();
        if (this.meter) {
          // the container hangs from its lip until it is tipped
          if (this.cue && !this.pressed) beckon(g, lipX + 20, lipY + 46, 30, t);
          meter(g, sc, m.x - 34, m.y - 74, this.meter, -1);
          if (this.cue) cue(g, sc, lipX + 58, lipY + 46, this.cue, 1);
        }
      } else if (how === 'pipette') {
        const tipY = m.y - 10;
        if (this.flow > 0.01) stream(g, m.x, tipY, m.x, m.y + depth, col, 2.2, t);
        leaning(g, m.x, tipY, leanOver(sc, targetId, m), (px, py) => pipette(g, px, py, col, this.fill));
        if (this.meter) meter(g, sc, m.x + 22, tipY - 70, this.meter);
        if (this.cue) cue(g, sc, m.x, tipY - 130, this.cue);
      } else if (how === 'drops') {
        const tipY = m.y - 16;
        if (this.flow > 0.01) stream(g, m.x, tipY + 2, m.x, m.y + depth, col, 2.4, t);
        const lean = leanOver(sc, targetId, m);
        leaning(g, m.x, tipY, lean, (px, py) => dropper(g, px, py, col, this.fill, this.squeeze));
        g.fillStyle = cssA(col, Math.max(0.75, parseColor(col)[3]));
        for (const d of this.drops) {
          const q = d.age / 0.42;
          g.beginPath();
          g.ellipse(m.x, tipY + 3 + q * q * depth, 2.4, 3.6, 0, 0, 7);
          g.fill();
        }
        // the teat, where the leaning dropper has carried it
        const tx = m.x + Math.sin(lean) * 62;
        const ty = tipY - Math.cos(lean) * 62;
        if (this.count) {
          if (!this.count.n && !this.pressed) beckon(g, tx, ty, 16, t);
          tally(g, sc, tx + 20, ty, this.count);
        }
        if (this.meter) {
          if (this.cue && !this.pressed) beckon(g, tx, ty, 16, t);
          meter(g, sc, tx + 20, ty + 6, this.meter);
        }
        if (this.cue) cue(g, sc, tx - 22, ty, this.cue, -1);
      } else {
        g.save();
        g.translate(m.x + 6, m.y - 20);
        g.rotate(-0.15 - this.tilt * 0.75);
        g.fillStyle = '#b9c2cb';
        rr(g, 0, -3, 74, 6, 3);
        g.fill();
        g.fillStyle = '#d9dee3';
        g.beginPath();
        g.ellipse(4, 0, 15, 7, 0, 0, 7);
        g.fill();
        g.fillStyle = css(col);
        g.beginPath();
        g.ellipse(2, -3, 10 * this.fill, 4.6 * this.fill, 0, Math.PI, 0);
        g.fill();
        g.restore();
        g.fillStyle = css(col);
        for (const gr of this.grains) {
          if (gr.age < 0) continue;
          const q = gr.age / 0.5;
          g.fillRect(m.x - 4 + gr.x * (0.4 + q), m.y - 16 + q * q * (depth + 16), gr.s, gr.s);
        }
        if (this.count) {
          if (!this.count.n && !this.pressed) beckon(g, m.x + 12, m.y - 22, 18, t);
          tally(g, sc, m.x + 40, m.y - 46, this.count);
        }
        if (this.cue) cue(g, sc, m.x + 20, m.y - 78, this.cue);
      }
    },
  };
}

/**
 * One vessel held over another, tilted as far as the student chooses.
 * @param {any} sc
 * @param {string} fromId
 * @param {string} toId
 */
export function livePour(sc, fromId, toId) {
  const src = sc.items.get(fromId);
  const k = src.kind;
  const rTop = k.vessel ? k.vessel.rTop : k.w / 2;
  const born = sc.time;
  const m0 = mouthOf(sc, toId);
  const lip = { x: m0.x + 6, y: m0.y - 16 };
  const dx = lip.x - (src.wx - rTop * src.sc);
  const dy = lip.y - (src.wy - k.h * src.sc);
  const col = src.s.level2 > 0.05 && src.s.level < 0.05 ? src.s.color2 : src.s.color;
  const dry = src.s.level + src.s.level2 < 0.02 && src.s.solid + src.s.ppt > 0.02;
  src.pivot = { x: -rTop, y: -k.h };
  src.lifted = true;
  return {
    tilt: 0,
    flow: 0,
    lip,
    pressed: false,
    /** @type {{text: string, frac: number, lo: number, hi: number, over: boolean} | null} */
    meter: null,
    cue: '',
    /** @type {null | (() => void)} */
    press: null,
    /** @type {null | ((dx: number, dy: number) => void)} */
    drag: null,
    /** @type {null | (() => void)} */
    release: null,
    /** On the vessel being tipped, or the one under it. */
    hit(x, y) {
      const b = sc.bbox(src, 24);
      if (x > b[0] && x < b[2] && y > b[1] && y < b[3]) return true;
      const to = sc.item(toId);
      const c = to ? sc.bbox(to, 10) : null;
      return !!c && x > c[0] && x < c[2] && y > c[1] && y < c[3];
    },
    update() {
      const move = ease(clamp((sc.time - born) / 0.4));
      src.ax = dx * move;
      src.ay = dy * move;
      src.rot = -(0.12 + this.tilt * 1.6) * move;
    },
    /** Put the vessel back on the bench. */
    end() {
      src.rot = 0;
      src.lifted = false;
      src.mv = { x: src.ax, y: src.ay, t0: sc.time, dur: 0.45 };
    },
    /** @param {CanvasRenderingContext2D} g */
    draw(g, t) {
      if (this.meter) {
        const b = sc.bbox(src);
        if (this.cue && !this.pressed) beckon(g, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 26, t);
        meter(g, sc, m0.x - 30, lip.y - 40, this.meter, -1);
        if (this.cue) cue(g, sc, (b[0] + b[2]) / 2, b[1] - 22, this.cue);
      }
      if (this.flow <= 0.01) return;
      const depth = depthOf(m0);
      if (!dry) stream(g, lip.x - 2, lip.y + 3, m0.x, m0.y + depth, col, 1.8 + this.flow * 4.2, t);
      else {
        g.fillStyle = css(src.s.solidColor);
        for (let i = 0; i < 8; i++) {
          const q = (t * 2.4 + i / 8) % 1;
          g.fillRect(m0.x - 4 + Math.sin(i * 7) * 5, lip.y + q * (depth + 16), 2.4, 2.4);
        }
      }
    },
  };
}

/**
 * A stirring rod held in a vessel: it goes where the hand takes it.
 * @param {import('./scene.js').Scene} sc
 * @param {string} targetId
 */
export function liveStir(sc, targetId) {
  const m = mouthOf(sc, targetId);
  const depth = depthOf(m);
  const born = sc.time;
  return {
    /** Across the vessel, −1 … 1. */
    x: 0,
    /** Up and down in the liquid, −1 … 1. */
    y: 0,
    /** @param {CanvasRenderingContext2D} g */
    draw(g) {
      const a = ease(clamp((sc.time - born) / 0.3));
      const cx = m.x + this.x * m.w * 0.3;
      const tipY = m.y - 30 + a * (depth + 20) + this.y * 4;
      g.save();
      g.globalAlpha = a;
      g.strokeStyle = 'rgba(226,240,250,0.9)';
      g.lineWidth = 3.4;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(cx + 24 - this.x * 10, tipY - 150);
      g.lineTo(cx, tipY);
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.55)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(cx + 23 - this.x * 10, tipY - 148);
      g.lineTo(cx - 1, tipY - 2);
      g.stroke();
      g.restore();
    },
  };
}
