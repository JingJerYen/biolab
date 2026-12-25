// @ts-check
// What an experiment can ask the student to do at the microscope, and how each is judged.
// Nothing here draws: it reads the state of the microscope and the slide, so it also runs in Node.
import { OBJECTIVES, STAGE } from './optics.js';
import { tr } from '../lang.js';

/**
 * @typedef {object} Thing  Something on a slide that can be pointed at: a cell, a stoma, a bacterium.
 * @property {number} id
 * @property {number} x  slide coordinates, micrometres
 * @property {number} y
 * @property {number} r  how close a tap must be
 * @property {string} cls  what it is ('metaphase', 'plasmolysed', 'stoma' …)
 * @property {number} [z]  height of the layer it lies in
 * @property {number} [hw]  for a long cell: half its length
 * @property {number} [hh]  for a long cell: half its width
 * @property {number} [rot] for a long cell: the way it lies, in radians
 */

/** @typedef {{id: string, text: string, ok: boolean}} Check */

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Which objective has this magnification. */
export const objIndex = (mag) => Math.max(0, OBJECTIVES.findIndex((o) => o.mag === mag));

/**
 * A named place on a slide.
 * @returns {{x: number, y: number, r: number}}
 */
export function targetOf(prep, name) {
  const t = prep.targets && prep.targets[name];
  if (t) return t;
  return { x: prep.spot[0], y: prep.spot[1], r: 0 };
}

/** The heights at which this task counts the image as sharp. */
function planes(task, prep) {
  if (task.layer) {
    const ids = [].concat(task.layer);
    const ls = prep.layers.filter((l) => ids.includes(l.id));
    if (ls.length) return ls.map((l) => ({ z: l.z, thick: l.thick || 0 }));
  }
  return prep.planes || [{ z: prep.focusZ, thick: 0 }];
}

/** Blur, in pixels, of the sharpest plane the task cares about. */
export function sharpness(task, scope, prep, d) {
  const look = scope.look(d);
  return Math.min(...planes(task, prep).map((p) => scope.blur(look, p.z, p.thick)));
}

/**
 * The conditions a view must meet, as the row of lights the student sees.
 * @param {any} task
 * @param {import('./optics.js').Scope} scope
 * @param {any} prep
 * @param {number} d  diameter of the field in pixels
 * @returns {Check[]}
 */
export function viewChecks(task, scope, prep, d) {
  const look = scope.look(d);
  /** @type {Check[]} */
  const out = [];
  if (task.objective) out.push({ id: 'obj', text: `${task.objective}×`, ok: scope.objective.mag === task.objective });
  if (task.at) {
    const t = targetOf(prep, task.at);
    const dist = Math.hypot(scope.x - t.x, scope.y - t.y);
    out.push({ id: 'at', text: tr('In view', '位置'), ok: dist <= t.r + look.fov * 0.28 });
  }
  if (task.sharp !== false) out.push({ id: 'sharp', text: tr('Sharp', '清楚'), ok: sharpness(task, scope, prep, d) < 1.3 && !look.dryOil && !look.smeared });
  if (task.light !== false) out.push({ id: 'light', text: tr('Light', '亮度'), ok: look.exposure >= 0.45 && look.exposure <= 1.5 });
  if (task.iris) out.push({ id: 'iris', text: tr('Iris', '光圈'), ok: scope.iris >= task.iris[0] && scope.iris <= task.iris[1] });
  return out;
}

/* ------------------------------------------------------------------ things on the slide */

/** @type {WeakMap<object, {cell: number, grid: Map<string, Thing[]>}>} */
const grids = new WeakMap();

function gridOf(prep) {
  let g = grids.get(prep);
  if (!g) {
    const cell = 200;
    /** @type {Map<string, Thing[]>} */
    const grid = new Map();
    for (const t of prep.things || []) {
      const k = `${Math.floor(t.x / cell)},${Math.floor(t.y / cell)}`;
      const list = grid.get(k);
      if (list) list.push(t);
      else grid.set(k, [t]);
    }
    g = { cell, grid };
    grids.set(prep, g);
  }
  return g;
}

/**
 * Every thing whose centre lies within the box.
 * @returns {Thing[]}
 */
export function thingsIn(prep, x0, y0, x1, y1) {
  const { cell, grid } = gridOf(prep);
  const out = [];
  for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++) {
    for (let j = Math.floor(y0 / cell); j <= Math.floor(y1 / cell); j++) {
      for (const t of grid.get(`${i},${j}`) || []) if (t.x >= x0 && t.x <= x1 && t.y >= y0 && t.y <= y1) out.push(t);
    }
  }
  return out;
}

/**
 * The thing under a tap at (x, y), if any.
 * @returns {Thing | null}
 */
export function pick(prep, x, y, slack = 6) {
  let best = null, bd = Infinity;
  for (const t of thingsIn(prep, x - 260, y - 260, x + 260, y + 260)) {
    let dist = Math.hypot(t.x - x, t.y - y);
    if (t.hw) {
      // a long cell is a box: anywhere inside it counts, and the nearest centre wins
      const c = Math.cos(-(t.rot || 0)), s = Math.sin(-(t.rot || 0));
      const lx = (x - t.x) * c - (y - t.y) * s, ly = (x - t.x) * s + (y - t.y) * c;
      if (Math.abs(lx) > t.hw + slack || Math.abs(ly) > (t.hh || t.r) + slack) continue;
      dist = Math.hypot(lx / t.hw, ly / (t.hh || t.r));
    } else if (dist > t.r + slack) continue;
    if (dist < bd) { best = t; bd = dist; }
  }
  return best;
}

const has = (list, cls) => !list || [].concat(list).includes(cls);

/**
 * What lies inside the counting frame: the ones to count, and everything countable.
 * @param {any} task  {frame, cls, of}
 * @returns {{want: Thing[], all: Thing[]}}
 */
export function inFrame(task, scope, prep) {
  const h = task.frame / 2;
  const all = thingsIn(prep, scope.x - h, scope.y - h, scope.x + h, scope.y + h).filter((t) => has(task.of, t.cls));
  return { want: all.filter((t) => has(task.cls, t.cls)), all };
}

/**
 * Compare the cells a student marked with what is really in the frame.
 * @param {Set<number>} marked
 * @returns {{ok: boolean, count: number, total: number, missed: Thing[], extra: number}}
 */
export function judgeCount(task, scope, prep, marked) {
  const { want, all } = inFrame(task, scope, prep);
  const ids = new Set(want.map((t) => t.id));
  const missed = want.filter((t) => !marked.has(t.id));
  let extra = 0;
  for (const id of marked) if (!ids.has(id)) extra++;
  const tol = task.tolerance ?? Math.max(1, Math.round(want.length * 0.12));
  return { ok: missed.length + extra <= tol, count: marked.size, total: all.length, missed, extra };
}

/* ------------------------------------------------------------------ doing it perfectly */

/**
 * Leave the microscope as a careful student would for this task: the right objective, the target
 * centred, in focus, well lit. Used by the automatic playthrough and when a lab is resumed part-way.
 * @param {any} task
 * @param {import('./optics.js').Scope} scope
 */
export function autoView(task, scope, prep) {
  const i = task.objective ? objIndex(task.objective) : scope.obj;
  let t = task.at ? targetOf(prep, task.at) : null;
  if (!t && (task.kind === 'count' || task.kind === 'label')) t = bestPlace(task, prep);
  scope.broken = null;
  scope.touching = false;
  scope.dirty = false;
  scope.z = STAGE.zMin / 2;
  scope.obj = i;
  scope.oil = !!scope.objective.oil;
  if (t) {
    scope.x = clamp(t.x, -STAGE.xMax, STAGE.xMax);
    scope.y = clamp(t.y, -STAGE.yMax, STAGE.yMax);
  }
  const p = planes(task, prep)[0];
  scope.z = scope.focusFor(p.z);
  if (task.iris) scope.iris = (task.iris[0] + task.iris[1]) / 2;
  else if (scope.iris < 0.3) scope.iris = 0.6;
  const gain = scope.objective.gain;
  let lamp = 0.95 / ((0.3 + 0.7 * scope.iris) * gain);
  if (lamp > 1 && !task.iris) { scope.iris = 1; lamp = 0.95 / gain; }
  scope.lamp = clamp(lamp, 0.05, 1);
}

/** Somewhere worth counting or labelling: the place the slide names, or wherever the wanted cells are densest. */
function bestPlace(task, prep) {
  if (prep.targets && prep.targets.count) return prep.targets.count;
  const want = (prep.things || []).filter((t) => has(task.cls || task.need, t.cls));
  if (!want.length) return { x: prep.spot[0], y: prep.spot[1], r: 0 };
  const frame = task.frame || 160;
  let best = want[0], n = -1;
  for (let i = 0; i < want.length; i += Math.max(1, Math.floor(want.length / 60))) {
    const c = want[i];
    const m = thingsIn(prep, c.x - frame / 2, c.y - frame / 2, c.x + frame / 2, c.y + frame / 2).filter((t) => has(task.cls || task.need, t.cls)).length;
    if (m > n) { n = m; best = c; }
  }
  return { x: best.x, y: best.y, r: 0 };
}

/**
 * For a labelling task, one example of each wanted class, the nearest to where the stage is.
 * @returns {Record<string, Thing>}
 */
export function examples(task, scope, prep) {
  /** @type {Record<string, Thing>} */
  const out = {};
  for (const cls of task.need) {
    let best = null, bd = Infinity;
    for (const t of prep.things || []) {
      if (t.cls !== cls) continue;
      const dist = Math.hypot(t.x - scope.x, t.y - scope.y);
      if (dist < bd) { best = t; bd = dist; }
    }
    if (best) out[cls] = best;
  }
  return out;
}
