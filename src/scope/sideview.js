// @ts-check
// The microscope seen from the side: the objective above, the slide on the stage below, and the gap
// between them. This is the glance a student takes away from the eyepiece before racking the stage up.
import { OBJECTIVES, STAGE } from './optics.js';

/** Millimetres of height shown. */
const SPAN = 46;

/**
 * @param {HTMLCanvasElement} cv
 * @param {import('./optics.js').Scope} scope
 */
export function drawSide(cv, scope) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = cv.clientWidth, h = cv.clientHeight;
  if (!w || !h) return;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
  }
  const ctx = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d'));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const mm = h / SPAN;
  const cx = w / 2;
  const yF = h * 0.47; // the focal plane stays where it is; the stage comes to it
  const ySlide = yF - (scope.z / 1000) * mm; // top of the coverslip
  const o = scope.objective;
  const yLens = yF - (o.wd / 1000) * mm;

  // light coming up through the hole in the stage
  const beam = ctx.createLinearGradient(0, ySlide, 0, h);
  const glow = 0.1 + scope.lamp * 0.5;
  beam.addColorStop(0, `rgba(255,236,190,${glow})`);
  beam.addColorStop(1, `rgba(255,236,190,${glow * 0.25})`);
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(cx - 3, ySlide + 2);
  ctx.lineTo(cx + 3, ySlide + 2);
  ctx.lineTo(cx + 12, h);
  ctx.lineTo(cx - 12, h);
  ctx.closePath();
  ctx.fill();

  // stage, with its hole
  const stageTop = ySlide + 1.2 * mm;
  ctx.fillStyle = '#2b3840';
  ctx.fillRect(0, stageTop, cx - 7, 5 * mm);
  ctx.fillRect(cx + 7, stageTop, w - cx - 7, 5 * mm);
  ctx.fillStyle = '#3c4c56';
  ctx.fillRect(0, stageTop, cx - 7, 1.2);
  ctx.fillRect(cx + 7, stageTop, w - cx - 7, 1.2);
  // slide and coverslip
  const sw = Math.min(w * 0.86, 76 * mm);
  ctx.fillStyle = 'rgba(170,214,226,0.9)';
  ctx.fillRect(cx - sw / 2, ySlide, sw, Math.max(1.6, 1.2 * mm));
  ctx.fillStyle = '#e9f6fa';
  ctx.fillRect(cx - (9 * mm), ySlide - 1, 18 * mm, 1.2);
  if (scope.oil) {
    ctx.fillStyle = 'rgba(240,200,90,0.9)';
    ctx.beginPath();
    ctx.ellipse(cx, ySlide - 1, 5, 2.2, 0, Math.PI, 0);
    ctx.fill();
  }

  // the objective in use: a barrel that narrows to the front lens, with its colour ring
  const bw = Math.min(w * 0.36, 30), tip = o.mag >= 40 ? 6 : 10, taper = Math.min(12, Math.max(6, yLens * 0.3));
  ctx.fillStyle = scope.touching ? '#ff7a70' : '#c8d2d8';
  ctx.beginPath();
  ctx.moveTo(cx - bw / 2, -2);
  ctx.lineTo(cx - bw / 2, yLens - taper);
  ctx.lineTo(cx - tip / 2, yLens);
  ctx.lineTo(cx + tip / 2, yLens);
  ctx.lineTo(cx + bw / 2, yLens - taper);
  ctx.lineTo(cx + bw / 2, -2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(cx + bw * 0.18, -2, bw * 0.32, Math.max(0, yLens - taper + 2));
  if (yLens - taper - 7 > 0) {
    ctx.fillStyle = o.band;
    ctx.fillRect(cx - bw / 2, yLens - taper - 7, bw, 3.5);
  }
  // the neighbours on the nosepiece, swung out of the way
  ctx.fillStyle = 'rgba(200,210,216,0.25)';
  for (const sgn of [-1, 1]) {
    const n = OBJECTIVES[(scope.obj + (sgn > 0 ? 1 : OBJECTIVES.length - 1)) % OBJECTIVES.length];
    const len = Math.max(6, yF - (n.wd / 1000) * mm - 9);
    ctx.save();
    ctx.translate(cx + sgn * bw * 1.05, -2);
    ctx.rotate(-sgn * 0.42);
    ctx.fillRect(-bw * 0.36, 0, bw * 0.72, len);
    ctx.restore();
  }

  // how much room is left
  if (scope.z > STAGE.zMin + 100) {
    ctx.strokeStyle = scope.touching ? '#ff7a70' : 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(4, yF);
    ctx.lineTo(w - 4, yF);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}
