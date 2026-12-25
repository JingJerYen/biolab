// @ts-check
// The things a thumb holds: a knob edge that rolls up and down, a pad that slides the stage, and a
// lever. Each one keeps hold of the finger that touched it, so two can be worked at the same time.

/**
 * Follow one finger on an element.
 * @param {HTMLElement} el
 * @param {(dx: number, dy: number, e: PointerEvent) => void} onDrag
 * @param {(e: PointerEvent) => void} [onDown]
 */
function hold(el, onDrag, onDown) {
  /** @type {number | null} */
  let id = null;
  let x = 0, y = 0;
  el.addEventListener('pointerdown', (e) => {
    if (id !== null) return;
    id = e.pointerId;
    x = e.clientX;
    y = e.clientY;
    try { el.setPointerCapture(id); } catch { /* the pointer is already gone */ }
    el.classList.add('held');
    e.preventDefault();
    if (onDown) onDown(e);
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    const dx = e.clientX - x, dy = e.clientY - y;
    x = e.clientX;
    y = e.clientY;
    if (dx || dy) onDrag(dx, dy, e);
  });
  const end = (e) => {
    if (e.pointerId !== id) return;
    id = null;
    el.classList.remove('held');
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('lostpointercapture', end);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}

/**
 * The edge of a focus knob. Rolling it upwards turns the knob by a positive amount.
 * @param {HTMLElement} el  holds a .ribs child, which is what moves
 * @param {(px: number) => boolean | void} onTurn  return false when the knob is against a stop
 */
export function wheel(el, onTurn) {
  const ribs = /** @type {HTMLElement} */ (el.querySelector('.ribs'));
  const period = Number(el.dataset.period) || 8;
  let off = 0;
  const turn = (px) => {
    if (onTurn(px) === false) return;
    off = (off - px) % period;
    ribs.style.transform = `translateY(${off}px)`;
  };
  hold(el, (dx, dy) => turn(-dy));
  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    turn(Math.max(-30, Math.min(30, -e.deltaY * 0.25)));
  }, { passive: false });
  return { turn };
}

/**
 * The stage: dragging it slides the slide.
 * @param {HTMLElement} el
 * @param {(dx: number, dy: number) => void} onMove
 */
export function pad(el, onMove) {
  hold(el, (dx, dy) => onMove(dx, dy));
}

/**
 * A lever that runs along a track, from 0 to 1.
 * @param {HTMLElement} el  holds a .knob child
 * @param {{value: number, vertical?: boolean, onInput: (v: number) => void}} opts
 */
export function lever(el, opts) {
  const knob = /** @type {HTMLElement} */ (el.querySelector('.knob'));
  const fill = /** @type {HTMLElement | null} */ (el.querySelector('.fill'));
  let value = opts.value;
  const show = () => {
    const pct = `${(value * 100).toFixed(1)}%`;
    if (opts.vertical) { knob.style.bottom = pct; if (fill) fill.style.height = pct; }
    else { knob.style.left = pct; if (fill) fill.style.width = pct; }
    el.setAttribute('aria-valuenow', String(Math.round(value * 100)));
  };
  const set = (v, tell = true) => {
    v = Math.min(1, Math.max(0, v));
    if (v === value) return;
    value = v;
    show();
    if (tell) opts.onInput(value);
  };
  const at = (e) => {
    const r = el.getBoundingClientRect();
    const m = 12; // the knob's own half-length keeps it inside the track
    set(opts.vertical ? (r.bottom - m - e.clientY) / (r.height - m * 2) : (e.clientX - r.left - m) / (r.width - m * 2));
  };
  hold(el, (dx, dy, e) => at(e), at);
  el.setAttribute('role', 'slider');
  el.setAttribute('aria-valuemin', '0');
  el.setAttribute('aria-valuemax', '100');
  el.tabIndex = 0;
  el.addEventListener('keydown', (e) => {
    const up = e.key === 'ArrowUp' || e.key === 'ArrowRight', down = e.key === 'ArrowDown' || e.key === 'ArrowLeft';
    if (!up && !down) return;
    e.preventDefault();
    set(value + (up ? 0.05 : -0.05));
  });
  show();
  return { set: (v) => set(v, false), get value() { return value; } };
}
