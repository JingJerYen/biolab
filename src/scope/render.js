// @ts-check
// What is seen down the eyepiece. Each layer of the slide has its own canvas, stacked in order of height.
// Moving the stage redraws the canvases; turning a focus knob only changes how blurred each one is, which
// the browser does on the graphics card, so focusing stays smooth however much is on the slide.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => Math.round(a + (b - a) * t);

export class Field {
  /** @param {HTMLElement} host  the round window */
  constructor(host) {
    this.host = host;
    const div = (cls) => {
      const d = document.createElement('div');
      d.className = cls;
      host.append(d);
      return d;
    };
    this.light = div('light');
    this.stack = div('stack');
    this.glare = div('glare');
    this.dark = div('dark');
    div('rim');
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    /** canvases are drawn a little larger than the window, so a blurred edge never shows */
    this.over = 40;
    this.d = 300;
    /** @type {{layer: import('../slides/common.js').Layer, cv: HTMLCanvasElement, ctx: CanvasRenderingContext2D, key: string, sigma: number, op: number}[]} */
    this.items = [];
  }

  /** @param {import('../slides/common.js').Layer[]} layers */
  setLayers(layers) {
    this.stack.replaceChildren();
    this.items = layers.map((layer) => {
      const cv = document.createElement('canvas');
      cv.dataset.layer = layer.id;
      this.stack.append(cv);
      return { layer, cv, ctx: /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d')), key: '', sigma: -1, op: -1 };
    });
    this.size();
  }

  /** @param {number} d  diameter of the window in CSS pixels */
  resize(d) {
    if (d === this.d) return;
    this.d = d;
    this.size();
  }

  size() {
    const css = this.d + this.over * 2;
    const px = Math.round(css * this.dpr);
    for (const it of this.items) {
      it.cv.width = it.cv.height = px;
      it.cv.style.width = it.cv.style.height = `${css}px`;
      it.cv.style.left = it.cv.style.top = `${-this.over}px`;
      it.key = '';
    }
  }

  /**
   * @param {import('./optics.js').Scope} scope
   * @param {import('./optics.js').Look} look
   */
  render(scope, look) {
    const px = Math.round((this.d + this.over * 2) * this.dpr);
    const s = (this.d * this.dpr) / look.fov;
    const v = { x: scope.x, y: scope.y, r: px / 2 / s, k: look.k, s };
    const key = `${scope.x}|${scope.y}|${look.fov}`;
    for (const it of this.items) {
      const b = scope.blur(look, it.layer.z, it.layer.thick || 0);
      // far out of focus a layer is only a faint even shadow, and then nothing
      const op = Math.round(clamp(1 - (b - 30) / 70, 0, 1) * look.contrast * 100) / 100;
      if (op < 0.02) {
        if (it.op !== 0) { it.cv.style.visibility = 'hidden'; it.op = 0; }
        continue;
      }
      if (it.op !== op) {
        if (it.op <= 0) it.cv.style.visibility = 'visible';
        it.cv.style.opacity = String(op);
        it.op = op;
      }
      const sigma = b < 0.7 ? 0 : Math.round(Math.min(26, b * 0.36) * 5) / 5;
      if (sigma !== it.sigma) {
        it.cv.style.filter = sigma ? `blur(${sigma}px)` : 'none';
        it.sigma = sigma;
      }
      if (it.key !== key) {
        const ctx = it.ctx;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, px, px);
        // a compound microscope turns the image half a turn: what is left on the slide is right in the field
        ctx.setTransform(-s, 0, 0, -s, px / 2 + scope.x * s, px / 2 + scope.y * s);
        it.layer.draw(ctx, v);
        it.key = key;
      }
    }
    // a dim filament is orange; turned up it is white
    const w = look.warm;
    this.light.style.backgroundColor = `rgb(${mix(250, 255, w)},${mix(249, 214, w)},${mix(242, 150, w)})`;
    this.dark.style.opacity = look.dark.toFixed(3);
    this.glare.style.opacity = look.glare.toFixed(3);
  }
}
