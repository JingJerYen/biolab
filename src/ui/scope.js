// @ts-check
// The microscope screen. The round field is in the middle; the left thumb has the two focus knobs,
// the right thumb has the stage. That is how a microscope is worked: one hand keeps the image sharp
// while the other moves the slide.
import { LANG, setLang, tr } from '../lang.js';
import { h, mount } from './dom.js';
import { Scope, OBJECTIVES, KNOB, EYEPIECE } from '../scope/optics.js';
import { Field } from '../scope/render.js';
import { drawSide } from '../scope/sideview.js';
import { wheel, pad, lever } from '../scope/controls.js';
import { SLIDES, slideById } from '../slides/index.js';
import { COVER, cracks } from '../slides/common.js';
import { examples, inFrame, judgeCount, pick, targetOf, viewChecks } from '../scope/tasks.js';
import { store } from './store.js';

const ICON = {
  slides: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="9" width="18" height="6" rx="1"/><rect x="9" y="9" width="6" height="6" fill="currentColor" fill-opacity=".35"/><path d="M5 5h14M5 19h14" stroke-linecap="round" opacity=".5"/></svg>',
  lamp: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/></svg>',
  iris: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3l4.5 7.8M21 12h-9M16.5 19.8l-4.5-7.8M12 21l-4.5-7.8M3 12h9M7.5 4.2l4.5 7.8"/></svg>',
  oil: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3.5c3 4 5.5 6.8 5.5 10a5.5 5.5 0 0 1-11 0c0-3.2 2.500-6 5.500-10z"/></svg>',
  wipe: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M5 4h11l3 3v13H5z"/><path d="M9 10h6M9 14h6"/></svg>',
  bench: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 6l-6 6 6 6M4 12h16"/></svg>',
};

/**
 * One microscope with one slide on its stage. A lab keeps this between visits to the eyepiece, so the
 * objective, the focus and the place on the slide are as the student left them.
 * @typedef {object} Bench
 * @property {Scope} scope
 * @property {any} def    the kind of slide (see src/slides)
 * @property {number} seed
 * @property {any} [opts] how this slide was prepared
 * @property {any} prep
 */

/** @returns {Bench} */
export function makeBench(def, seed, opts, scope = new Scope()) {
  const prep = def.make(seed, opts || {});
  scope.newSlide(prep.tilt);
  return { scope, def, seed, opts, prep };
}

/**
 * @param {HTMLElement} root  the screen is added to it, on top of whatever is there
 * @param {any} [saved]  state kept across a reload
 * @param {{bench?: Bench, onExit?: () => void, onMistake?: (kind: string, text: string) => void, onHint?: () => void}} [host]
 *   a lab passes its own bench; without one the microscope stands alone with a box of slides
 */
export function openScope(root, saved = {}, host = {}) {
  const lab = !!host.bench;
  const bench = host.bench || makeBench(slideById(saved.slide), saved.seed || 1 + Math.floor(Math.random() * 1e6));
  const scope = bench.scope;
  /** @type {any} */
  let prep = bench.prep;
  let d = 300;

  /** @type {any} what the experiment asks for at the eyepiece now */
  let task = null;
  /** @type {{title: string, onDone: (result: any) => void} | null} */
  let job = null;
  /** @type {Map<number, {cls: string, ok: boolean}>} cells the student has pointed at */
  const marks = new Map();
  /** @type {Set<string>} */
  const found = new Set();
  /** @type {any} the cell waiting for a name */
  let selected = null;
  /** @type {{x: number, y: number, r?: number}[]} */
  let hints = [];
  let finished = false;
  let fails = 0;

  /* ------------------------------------------------------------ the parts */

  const knob = (cls, period, label) => h(`div.wheel.${cls}`, { dataset: { period }, role: 'img', 'aria-label': label },
    h('div.ribs'), h('span.cap', null, label));
  const fine = knob('fine', 5, tr('Fine', '細調'));
  const coarse = knob('coarse', 9, tr('Coarse', '粗調'));

  const side = /** @type {HTMLCanvasElement} */ (h('canvas.side', { 'aria-label': tr('Side view of the objective and the slide', '物鏡與玻片的側面') }));
  const lampEl = h('div.lever', { 'aria-label': tr('Lamp brightness', '光源亮度') }, h('div.track', null, h('div.fill')), h('div.knob'), h('span.glyph', { html: ICON.lamp }));
  const irisEl = h('div.lever', { 'aria-label': tr('Iris diaphragm', '光圈') }, h('div.track', null, h('div.fill')), h('div.knob'), h('span.glyph', { html: ICON.iris }));
  const menuBtn = lab
    ? h('button.slide-btn', { type: 'button', onclick: () => host.onExit && host.onExit() }, h('span', { html: ICON.bench }), h('b', null, tr('Bench', '實驗桌')))
    : h('button.slide-btn', { type: 'button', onclick: () => openBox() }, h('span', { html: ICON.slides }), h('b', null, tr('Slides', '玻片')));

  const left = h('aside.panel.left', null,
    h('div.knobs', null, fine, coarse),
    h('div.col', null, menuBtn, side, h('div.levers', null, lampEl, irisEl)));

  const turret = h('div.turret', { role: 'group', 'aria-label': tr('Objectives', '物鏡') },
    OBJECTIVES.map((o, i) => h('button.obj', { type: 'button', style: `--band:${o.band}`, dataset: { obj: i }, onclick: () => swing(i) }, `${o.mag}×`)));
  const tip = h('p.tip', { role: 'status' });
  const oilBtn = h('button.tool', { type: 'button', title: tr('Immersion oil', '滴鏡油'), onclick: () => addOil() }, h('span', { html: ICON.oil }), h('span.lbl', null, tr('Oil', '滴鏡油')));
  const wipeBtn = h('button.tool', { type: 'button', title: tr('Lens paper', '拭鏡紙'), onclick: () => wipe() }, h('span', { html: ICON.wipe }), h('span.lbl', null, tr('Lens paper', '拭鏡紙')));
  const map = /** @type {HTMLCanvasElement} */ (h('canvas'));
  const stage = h('div.pad', { role: 'img', 'aria-label': tr('Stage: drag to move the slide', '載物台：拖曳來移動玻片') }, map, h('span.cap', null, tr('Stage', '載物台')));

  const chips = h('div.chips', { hidden: true });
  const hintBtn = h('button.tool.hint', { type: 'button', hidden: true, title: tr('Hint', '提示'), onclick: () => host.onHint && host.onHint() }, '?');
  const doneBtn = h('button.tool.done', { type: 'button', hidden: true, onclick: () => finishCount() });
  const tools = h('div.tools', null, oilBtn, wipeBtn, doneBtn, hintBtn);
  const chooser = h('div.chooser', { hidden: true });
  const right = h('aside.panel.right', null, turret, tip, chips, tools, chooser, stage);

  const fieldEl = h('div.field');
  const marksCv = /** @type {HTMLCanvasElement} */ (h('canvas.marks'));
  const magEl = h('div.mag');
  const toastEl = h('div.toast', { role: 'alert', hidden: true });
  const eyepiece = h('main.eyepiece', null, fieldEl, magEl, toastEl);

  const overlay = h('div.overlay', { hidden: true });
  const rotate = h('div.rotate', null,
    h('h2', null, tr('Turn your phone sideways', '請把手機轉成橫向')),
    h('p', null, tr('The microscope is worked with both thumbs: focus on the left, stage on the right.', '顯微鏡要用兩隻拇指操作：左手對焦，右手移動載物台。')),
    h('button.btn.primary', { type: 'button', onclick: () => fullscreen() }, tr('Go full screen, sideways', '全螢幕並轉成橫向')));

  const screen = h('div.scope', null, left, eyepiece, right, overlay, rotate);
  root.append(screen);
  screen.classList.toggle('mirror', !!store.mirror);
  screen.classList.toggle('in-lab', lab);

  const field = new Field(fieldEl);
  // the marks are drawn sharp on top of the image, inside the round window
  fieldEl.insertBefore(marksCv, fieldEl.lastElementChild);

  /* ------------------------------------------------------------ drawing */

  let queued = false;
  const invalidate = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      update();
    });
  };

  let tipNow = '';
  function update() {
    const look = scope.look(d);
    field.render(scope, look);
    drawSide(side, scope);
    drawMap();
    let [level, text] = advice(look);
    // in a lab the line is the instruction, unless something needs putting right first
    if (job && level !== 'bad' && level !== 'warn') [level, text] = [finished ? 'ok' : 'task', job.title];
    if (text !== tipNow) {
      tipNow = text;
      tip.textContent = text;
      tip.dataset.level = level;
    }
    magEl.replaceChildren(h('b', null, `${scope.magnification}×`), h('span', null, `${EYEPIECE}×${scope.objective.mag}`));
    for (const b of turret.children) b.classList.toggle('on', Number(/** @type {HTMLElement} */ (b).dataset.obj) === scope.obj);
    oilBtn.toggleAttribute('disabled', scope.oil || !!scope.broken);
    wipeBtn.toggleAttribute('disabled', !scope.dirty);
    wipeBtn.classList.toggle('wanted', scope.dirty);
    oilBtn.classList.toggle('wanted', look.dryOil);
    judge();
    drawMarks();
  }

  /* ------------------------------------------------------------ what the experiment asks for */

  let holdTimer = 0;
  /** @type {import('../scope/tasks.js').Check[]} */
  let checks = [];
  let chipsNow = '';
  const ready = () => checks.every((c) => c.ok);

  /** Look at the view the way the experiment will, and show the row of lights. */
  function judge() {
    if (!task) return;
    checks = viewChecks(task, scope, prep, d);
    /** @type {{text: string, ok: boolean}[]} */
    const row = checks.map((c) => ({ text: c.text, ok: c.ok }));
    if (task.kind === 'label') for (const id of task.need) row.push({ text: nameOf(id), ok: found.has(id) });
    if (task.kind === 'count') {
      const n = inFrame(task, scope, prep).want.length;
      row.push({ text: tr('In frame', '框內有目標'), ok: n >= (task.min ?? 3) });
      checks.push({ id: 'enough', text: '', ok: n >= (task.min ?? 3) });
    }
    const key = row.map((c) => `${c.text}${c.ok ? 1 : 0}`).join('|') + (task.kind === 'count' ? `#${marks.size}` : '');
    if (key !== chipsNow) {
      chipsNow = key;
      mount(chips, row.map((c) => h('span.chk', { class: c.ok ? 'ok' : '' }, c.text)));
      if (task.kind === 'count') doneBtn.textContent = tr(`Counted: ${marks.size}`, `數完了：${marks.size}`);
    }
    if (task.kind === 'count') doneBtn.toggleAttribute('disabled', finished || !ready());
    if (task.kind !== 'view' || finished) return;
    // a view has to be held for a moment: passing through focus is not focusing
    if (!ready()) { clearTimeout(holdTimer); holdTimer = 0; return; }
    if (!holdTimer) holdTimer = window.setTimeout(() => { holdTimer = 0; if (task && task.kind === 'view' && !finished && viewChecks(task, scope, prep, d).every((c) => c.ok)) complete({}); }, 700);
  }

  const nameOf = (cls) => (task.classes || []).find((c) => c.id === cls)?.name || cls;

  function complete(result) {
    if (finished || !job) return;
    finished = true;
    selected = null;
    chooser.hidden = true;
    stage.hidden = false;
    hints = [];
    toast('ok', tr('Done.', '完成。'));
    const done = job.onDone;
    invalidate();
    done(result);
  }

  /**
   * Give the student something to do at the eyepiece, or (null) leave them free to look.
   * @param {any} t
   * @param {{title: string, onDone: (result: any) => void} | null} j
   */
  function setTask(t, j) {
    clearTimeout(holdTimer);
    holdTimer = 0;
    task = t;
    job = t ? j : null;
    marks.clear();
    found.clear();
    selected = null;
    hints = [];
    finished = false;
    fails = 0;
    chipsNow = '';
    tipNow = '';
    chips.hidden = !t;
    chips.replaceChildren();
    chooser.hidden = true;
    stage.hidden = false;
    doneBtn.hidden = !t || t.kind !== 'count';
    tools.classList.toggle('tight', !doneBtn.hidden);
    hintBtn.hidden = !t || !host.onHint;
    screen.classList.toggle('tasked', !!t);
    invalidate();
  }

  /** Where a point of the slide is in the round window, in pixels from its top left. */
  const toField = (x, y) => [d / 2 - (x - scope.x) * (d / scope.fov), d / 2 - (y - scope.y) * (d / scope.fov)];

  function drawMarks() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const px = Math.round(d * dpr);
    if (marksCv.width !== px) { marksCv.width = marksCv.height = px; marksCv.style.width = marksCv.style.height = `${d}px`; }
    const ctx = /** @type {CanvasRenderingContext2D} */ (marksCv.getContext('2d'));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, d, d);
    if (!task) return;
    const k = d / scope.fov;
    ctx.lineWidth = 2;
    ctx.font = '600 11px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    if (task.kind === 'count') {
      // a square ruled in the eyepiece: it stays put while the slide moves under it
      const side = task.frame * k;
      ctx.strokeStyle = 'rgba(10,20,24,0.85)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(d / 2 - side / 2, d / 2 - side / 2, side, side);
    }
    for (const [id, m] of marks) {
      const t = byId(id);
      if (!t) continue;
      const [sx, sy] = toField(t.x, t.y);
      if (Math.hypot(sx - d / 2, sy - d / 2) > d / 2 + 20) continue;
      const rad = Math.max(9, t.r * k + 3);
      ctx.strokeStyle = m.ok ? '#0c8f6f' : '#d8362f';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sx, sy, rad, 0, 6.283);
      ctx.stroke();
      if (task.kind === 'label' && m.ok) label(ctx, nameOf(m.cls), sx, sy - rad - 5, '#0c8f6f');
    }
    if (selected) {
      const [sx, sy] = toField(selected.x, selected.y);
      ctx.strokeStyle = '#0b1216';
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(11, selected.r * k + 5), 0, 6.283);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    for (const p of hints) {
      const [sx, sy] = toField(p.x, p.y);
      const off = Math.hypot(sx - d / 2, sy - d / 2);
      ctx.strokeStyle = '#e07b00';
      ctx.fillStyle = '#e07b00';
      ctx.lineWidth = 3;
      if (off < d / 2 - 8) {
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(13, (p.r || 0) * k + 7), 0, 6.283);
        ctx.stroke();
      } else {
        // out of the field: an arrowhead at the rim shows which way the image has to come
        const a = Math.atan2(sy - d / 2, sx - d / 2);
        const ex = d / 2 + Math.cos(a) * (d / 2 - 16), ey = d / 2 + Math.sin(a) * (d / 2 - 16);
        ctx.beginPath();
        ctx.moveTo(ex + Math.cos(a) * 9, ey + Math.sin(a) * 9);
        ctx.lineTo(ex + Math.cos(a + 2.5) * 9, ey + Math.sin(a + 2.5) * 9);
        ctx.lineTo(ex + Math.cos(a - 2.5) * 9, ey + Math.sin(a - 2.5) * 9);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  function label(ctx, text, x, y, color) {
    const w = ctx.measureText(text).width + 8;
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fillRect(x - w / 2, y - 11, w, 14);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  /** @type {Map<number, any> | null} */
  let index = null;
  const byId = (id) => {
    if (!index) index = new Map((prep.things || []).map((t) => [t.id, t]));
    return index.get(id);
  };

  /** A tap in the round window, dx and dy pixels from its centre. */
  function tapField(dx, dy) {
    if (!task || finished || task.kind === 'view') return;
    if (!checks.filter((c) => c.id !== 'enough').every((c) => c.ok)) return toast('warn', tr('Get the view right first: the lights under the instruction show what is missing.', '先把視野調好：指示下面那排燈號會告訴你還缺什麼。'));
    const k = d / scope.fov;
    const x = scope.x - dx / k, y = scope.y - dy / k;
    const t = pick(prep, x, y, 10 / k);
    if (!t || (task.of && ![].concat(task.of).includes(t.cls))) return toast('info', tr('Tap on a cell.', '請點在一個細胞上。'));
    hints = [];
    if (task.kind === 'count') {
      if (Math.abs(t.x - scope.x) > task.frame / 2 || Math.abs(t.y - scope.y) > task.frame / 2) return toast('info', tr('Only count what is inside the square.', '只數方框裡面的。'));
      if (marks.has(t.id)) marks.delete(t.id);
      else marks.set(t.id, { cls: t.cls, ok: true });
      return invalidate();
    }
    const m = marks.get(t.id);
    if (m && m.ok) return;
    selected = t;
    mount(chooser,
      h('p', null, tr('What is this cell?', '這個細胞是什麼？')),
      h('div.pick', null,
        task.classes.map((c) => h('button.tool', { type: 'button', onclick: () => name(c) }, c.name)),
        h('button.tool.cancel', { type: 'button', onclick: () => { selected = null; chooser.hidden = true; stage.hidden = false; invalidate(); } }, tr('Cancel', '取消'))));
    chooser.hidden = false;
    stage.hidden = true;
    invalidate();
  }

  /** The student names the selected cell. */
  function name(c) {
    const t = selected;
    if (!t) return;
    selected = null;
    chooser.hidden = true;
    stage.hidden = false;
    if (t.cls === c.id) {
      marks.set(t.id, { cls: c.id, ok: true });
      if (task.need.includes(c.id)) found.add(c.id);
      toast('ok', c.tell ? `${c.name}: ${c.tell}` : c.name);
      if (task.need.every((id) => found.has(id))) window.setTimeout(() => complete({}), 500);
    } else {
      marks.set(t.id, { cls: c.id, ok: false });
      window.setTimeout(() => { const now = marks.get(t.id); if (now && !now.ok) { marks.delete(t.id); invalidate(); } }, 1800);
      const text = tr(`Not ${c.name.toLowerCase()}.${c.tell ? ` ${c.name}: ${c.tell}` : ''} Look at this cell again.`, `不是${c.name}。${c.tell ? `${c.name}：${c.tell}` : ''}再看一次這個細胞。`);
      toast('bad', text);
      host.onMistake && host.onMistake('wrong', text);
    }
    invalidate();
  }

  function finishCount() {
    if (!task || task.kind !== 'count' || finished || !ready()) return;
    const res = judgeCount(task, scope, prep, new Set(marks.keys()));
    if (res.ok) return complete({ count: res.count, total: res.total });
    fails++;
    const parts = [];
    if (res.missed.length) parts.push(tr(`${res.missed.length} not marked`, `有 ${res.missed.length} 個沒標到`));
    if (res.extra) parts.push(tr(`${res.extra} marked that should not be`, `有 ${res.extra} 個不該標`));
    const text = tr(`Not yet: ${parts.join(', ')}. Go over the square again, row by row.`, `還不對：${parts.join('，')}。一排一排地再看一次方框。`);
    toast('bad', text);
    host.onMistake && host.onMistake('wrong', text);
    // after two tries the ones that were missed are pointed out
    if (fails >= 2) hints = res.missed.map((t) => ({ x: t.x, y: t.y, r: t.r }));
    invalidate();
  }

  /** Point at what the task is about: on the stage map, and in the field when it is in view. */
  function showHint() {
    if (!task) return;
    if (task.at) hints = [targetOf(prep, task.at)];
    else if (task.kind === 'label') hints = Object.entries(examples(task, scope, prep)).filter(([cls]) => !found.has(cls)).map(([, t]) => ({ x: t.x, y: t.y, r: t.r })).slice(0, 1);
    else if (task.kind === 'count') {
      const res = judgeCount(task, scope, prep, new Set(marks.keys()));
      hints = res.missed.length ? res.missed.map((t) => ({ x: t.x, y: t.y, r: t.r })) : prep.targets && prep.targets.count ? [prep.targets.count] : [];
    }
    invalidate();
  }

  /** The slide and the stage as the naked eye sees them from above. */
  function drawMap() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = map.clientWidth, hh = map.clientHeight;
    if (!w || !hh) return;
    if (map.width !== Math.round(w * dpr) || map.height !== Math.round(hh * dpr)) {
      map.width = Math.round(w * dpr);
      map.height = Math.round(hh * dpr);
    }
    const ctx = /** @type {CanvasRenderingContext2D} */ (map.getContext('2d'));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, hh);
    const m = Math.max(w, hh) / 46000; // 46 mm of stage across the pad
    ctx.save();
    ctx.translate(w / 2 - scope.x * m, hh / 2 - scope.y * m);
    ctx.scale(m, m);
    // a 76 x 26 mm slide, its frosted label end to the left
    ctx.fillStyle = 'rgba(176,220,232,0.16)';
    ctx.fillRect(-44000, -13000, 76000, 26000);
    ctx.fillStyle = 'rgba(236,240,238,0.34)';
    ctx.fillRect(-44000, -13000, 17000, 26000);
    ctx.strokeStyle = 'rgba(214,238,244,0.6)';
    ctx.lineWidth = 1 / m;
    ctx.strokeRect(-44000, -13000, 76000, 26000);
    prep.map(ctx);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.strokeRect(-COVER, -COVER, COVER * 2, COVER * 2);
    if (scope.broken) {
      ctx.strokeStyle = '#ff7a70';
      ctx.lineWidth = 2 / m;
      ctx.beginPath();
      const { x, y } = scope.broken;
      ctx.moveTo(x - 2500, y - 2500); ctx.lineTo(x + 2500, y + 2500);
      ctx.moveTo(x + 2500, y - 2500); ctx.lineTo(x - 2500, y + 2500);
      ctx.stroke();
    }
    ctx.fillStyle = '#ff9d2e';
    for (const p of hints) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(3.5 / m, p.r || 0), 0, 6.283);
      ctx.fill();
    }
    ctx.restore();
    // where the objective is looking
    const spot = Math.max(3.5, (scope.fov * m) / 2);
    ctx.fillStyle = 'rgba(255,244,200,0.28)';
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(w / 2, hh / 2, spot, 0, 6.283);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      ctx.moveTo(w / 2 + ax * (spot + 3), hh / 2 + ay * (spot + 3));
      ctx.lineTo(w / 2 + ax * (spot + 9), hh / 2 + ay * (spot + 9));
    }
    ctx.stroke();
  }

  /**
   * What a demonstrator looking over the student's shoulder would say now.
   * @param {import('../scope/optics.js').Look} look
   * @returns {[string, string]}
   */
  function advice(look) {
    if (scope.touching) return ['bad', tr('The objective is on the coverslip. Roll the coarse knob down now.', '物鏡壓到蓋玻片了，馬上把粗調節輪往下轉。')];
    if (look.dryOil) return ['warn', tr('100× is an oil lens. Put a drop of oil on the slide, or the view stays hazy.', '100× 是油鏡：先滴一滴鏡油，否則怎麼調都是霧的。')];
    if (look.smeared) return ['warn', tr('Oil got onto the 40× lens. Wipe it with lens paper.', '40× 鏡頭沾到鏡油了，用拭鏡紙擦乾淨。')];
    if (look.exposure < 0.45) return ['warn', tr('Too dark. Turn the lamp up or open the iris.', '視野太暗：把光源調亮，或把光圈開大。')];
    if (look.exposure > 1.5) return ['warn', tr('Too bright. Turn the lamp down or close the iris a little.', '視野太亮：把光源調暗，或把光圈關小一點。')];
    const b = scope.blur(look, prep.focusZ);
    const off = scope.z - scope.focusFor(prep.focusZ);
    if (scope.obj === 0) {
      if (off < -1500) return ['', tr('Start on 4×. Roll the coarse knob up until something appears.', '從 4× 開始：把粗調節輪往上轉，直到看到影像。')];
      if (off > 1500) return ['', tr('You have gone past the focus. Roll the coarse knob back down.', '已經轉過頭了，把粗調節輪往下轉回來。')];
      if (b > 2) return ['', tr('Nearly there. Roll the coarse knob slowly until it is sharp.', '快到了，慢慢轉粗調節輪，讓影像變清楚。')];
      return ['ok', tr('Move the stage until what you want is in the middle, then switch to 10×.', '移動載物台，把要看的地方放到正中央，再換 10×。')];
    }
    if (scope.obj === 1) {
      if (b > 1.5) return ['', tr('Sharpen it with the fine knob.', '用細調節輪把影像調清楚。')];
      return ['ok', tr('Centre it again, then switch to 40×.', '再把目標移到正中央，然後換 40×。')];
    }
    if (b > 1.5) {
      return scope.obj === 2
        ? ['', tr('On 40× use only the fine knob: the lens is 0.6 mm from the glass.', '40× 只用細調節輪：鏡頭離玻片只有 0.6 mm。')]
        : ['', tr('Fine knob only, a hair at a time.', '只用細調節輪，一點一點轉。')];
    }
    return ['ok', tr('Keep one thumb on the fine knob while the other moves the stage.', '一手移動載物台，另一手隨時用細調節輪補焦。')];
  }

  /* ------------------------------------------------------------ messages */

  let toastTimer = 0;
  function toast(level, text) {
    toastEl.textContent = text;
    toastEl.dataset.level = level;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    // two seconds, a little longer for a sentence that explains a mistake
    toastTimer = window.setTimeout(() => { toastEl.hidden = true; }, Math.max(2000, Math.min(4500, 1200 + String(text).length * (/[\u4e00-\u9fff]/.test(text) ? 110 : 45))));
  }
  const buzz = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch { /* no vibration here */ } };

  /* ------------------------------------------------------------ the controls */

  /** Turn a focus knob by px pixels of thumb travel. */
  function turn(px, perPx) {
    const ev = scope.focus(px * perPx);
    if (ev === 'broken' || ev === 'stop') return false;
    if (ev === 'contact') {
      buzz(60);
      const text = tr('The objective touched the coverslip.', '物鏡碰到蓋玻片了。');
      toast('bad', text);
      host.onMistake && host.onMistake('contact', text);
    } else if (ev === 'crack') {
      buzz([120, 60, 200]);
      crush();
    }
    invalidate();
    return true;
  }
  wheel(coarse, (px) => turn(px, KNOB.coarse));
  wheel(fine, (px) => turn(px, KNOB.fine));

  pad(stage, (dx, dy) => {
    // pushing the slide right brings what was on its left under the lens
    const g = scope.panGain(d);
    if (scope.move(-dx * g, -dy * g)) invalidate();
  });

  const lamp = lever(lampEl, { value: scope.lamp, vertical: true, onInput: (v) => { scope.lamp = v; invalidate(); } });
  const iris = lever(irisEl, { value: scope.iris, vertical: true, onInput: (v) => { scope.iris = v; invalidate(); } });

  function swing(i) {
    const res = scope.setObjective(i);
    if (res === 'same' || res === 'broken') return;
    if (res === 'blocked') {
      buzz(60);
      toast('bad', tr(`The ${OBJECTIVES[i].mag}× objective would hit the slide. Lower the stage first.`, `${OBJECTIVES[i].mag}× 物鏡會撞到玻片，先把載物台降下來。`));
      return;
    }
    if (res === 'smeared') {
      const text = tr('The dry 40× lens went through the oil on the slide.', '40× 乾物鏡沾到玻片上的鏡油了。');
      toast('warn', text);
      host.onMistake && host.onMistake('smear', text);
    }
    // the nosepiece clicks round: the light is cut off for a moment
    fieldEl.classList.remove('swing');
    void fieldEl.offsetWidth;
    fieldEl.classList.add('swing');
    invalidate();
  }

  function addOil() {
    if (scope.oil) return;
    scope.addOil();
    toast('info', tr('A drop of immersion oil is on the coverslip.', '在蓋玻片上滴了一滴鏡油。'));
    invalidate();
  }

  function wipe() {
    if (!scope.dirty) return;
    scope.cleanLens();
    toast('info', tr('The 40× lens is clean again.', '40× 鏡頭擦乾淨了。'));
    invalidate();
  }

  /* ------------------------------------------------------------ slides */

  /** Put a slide on the stage. */
  function load(def, newSeed, opts = bench.opts) {
    bench.def = def;
    bench.seed = newSeed;
    bench.opts = opts;
    prep = bench.prep = def.make(newSeed, opts || {});
    scope.newSlide(prep.tilt);
    index = null;
    marks.clear();
    selected = null;
    hints = [];
    field.setLayers(prep.layers);
    invalidate();
  }

  function crush() {
    const at = /** @type {{x: number, y: number}} */ (scope.broken);
    const layers = prep.layers.slice();
    layers.splice(layers.length - 1, 0, cracks(at.x, at.y, bench.seed));
    field.setLayers(layers);
    host.onMistake && host.onMistake('crack', tr('The objective was driven into the slide and the coverslip cracked.', '物鏡壓到玻片，蓋玻片破了。'));
    fieldEl.classList.add('shake');
    window.setTimeout(() => {
      fieldEl.classList.remove('shake');
      sheet(h('div.card.narrow', null,
        h('h2', null, tr('The coverslip is cracked', '蓋玻片壓破了')),
        h('p', null, scope.objective.mag >= 100
          ? tr('The 100× lens sits 0.13 mm above the glass. The coarse knob moves the stage that far in a few millimetres of thumb travel, so on 100× only the fine knob is used.', '100× 鏡頭離蓋玻片只有 0.13 mm，粗調節輪輕輕一轉就超過這個距離。所以在 100× 只能用細調節輪。')
          : tr('The 40× lens sits 0.6 mm above the glass. The coarse knob crosses that in a moment, so on 40× and 100× only the fine knob is used.', '40× 鏡頭離蓋玻片只有 0.6 mm，粗調節輪一下子就轉過頭。所以在 40× 和 100× 只能用細調節輪。')),
        h('button.btn.primary', { type: 'button', onclick: () => { closeSheet(); load(bench.def, bench.seed + 1); } }, tr('Mount a new slide', '換一片新的玻片'))), false);
    }, 900);
  }

  /* ------------------------------------------------------------ sheets */

  function sheet(card, dismissable = true) {
    mount(overlay, card);
    overlay.hidden = false;
    overlay.onclick = dismissable ? (e) => { if (e.target === overlay) closeSheet(); } : null;
  }
  function closeSheet() {
    overlay.hidden = true;
    overlay.replaceChildren();
  }

  function openBox() {
    sheet(h('div.card', null,
      h('h2', null, tr('Slide box', '玻片盒')),
      h('div.box', null, SLIDES.map((s) => h('button.slide', { type: 'button', class: s === bench.def ? 'on' : '', onclick: () => { closeSheet(); load(s, 1 + Math.floor(Math.random() * 1e6), null); } },
        h('span.glass', null, h('i', { style: `background:${s.swatch}` })),
        h('b', null, s.name),
        h('small', null, s.note)))),
      h('div.opts', null,
        h('button.btn', { type: 'button', onclick: () => { store.mirror = !store.mirror; screen.classList.toggle('mirror', store.mirror); closeSheet(); invalidate(); } }, tr('Swap hands', '左右手對調')),
        h('button.btn', { type: 'button', onclick: () => { closeSheet(); fullscreen(); } }, tr('Full screen', '全螢幕')),
        h('button.btn', { type: 'button', onclick: () => setLang(LANG === 'zh' ? 'en' : 'zh') }, LANG === 'zh' ? 'English' : '中文'),
        host.onExit ? h('button.btn', { type: 'button', onclick: () => host.onExit && host.onExit() }, tr('Back to the catalog', '返回實驗目錄')) : null,
        h('button.btn.ghost', { type: 'button', onclick: closeSheet }, tr('Close', '關閉')))));
  }

  async function fullscreen() {
    try {
      await document.documentElement.requestFullscreen();
      await /** @type {any} */ (window.screen.orientation).lock('landscape');
    } catch {
      toast('info', tr('This browser cannot do that. Turn the phone by hand.', '這個瀏覽器做不到，請直接把手機轉成橫向。'));
    }
  }

  /* ------------------------------------------------------------ buttons under a second finger */

  // A browser makes no click out of a tap while another finger is down, and swallows one that comes
  // just after a flick. Both happen all the time here: one thumb is on a knob while the other reaches
  // for an objective. So a button answers the finger lifting off it, and the click that may follow is dropped.
  /** @type {Map<number, Element | null>} */
  const pressed = new Map();
  let answered = 0;
  const buttonAt = (e) => { const el = document.elementFromPoint(e.clientX, e.clientY); return el ? el.closest('button') : null; };
  screen.addEventListener('pointerdown', (e) => { pressed.set(e.pointerId, buttonAt(e)); });
  screen.addEventListener('pointerup', (e) => {
    const b = pressed.get(e.pointerId);
    pressed.delete(e.pointerId);
    if (!b || b !== buttonAt(e) || /** @type {HTMLButtonElement} */ (b).disabled) return;
    answered = performance.now();
    /** @type {HTMLButtonElement} */ (b).click();
  });
  screen.addEventListener('pointercancel', (e) => { pressed.delete(e.pointerId); });
  screen.addEventListener('click', (e) => {
    if (e.isTrusted && e.detail > 0 && performance.now() - answered < 700) { e.stopPropagation(); e.preventDefault(); }
  }, true);

  /* ------------------------------------------------------------ pointing at a cell */

  /** @type {{id: number, x: number, y: number, t: number} | null} */
  let press = null;
  fieldEl.addEventListener('pointerdown', (e) => { press = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() }; });
  fieldEl.addEventListener('pointerup', (e) => {
    const p = press;
    press = null;
    if (!p || p.id !== e.pointerId || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10 || performance.now() - p.t > 600) return;
    const box = fieldEl.getBoundingClientRect();
    tapField(e.clientX - (box.left + box.width / 2), e.clientY - (box.top + box.height / 2));
  });

  /* ------------------------------------------------------------ keys, for a desktop */

  const onKey = (e) => {
    if (e.target instanceof HTMLElement && e.target.closest('.lever, .overlay, input, textarea')) return;
    if (e.key === 'Escape' && lab && host.onExit) return void host.onExit();
    const k = e.key;
    const g = scope.panGain(d) * 14;
    if (k === 'ArrowLeft') scope.move(g, 0);
    else if (k === 'ArrowRight') scope.move(-g, 0);
    else if (k === 'ArrowUp') scope.move(0, g);
    else if (k === 'ArrowDown') scope.move(0, -g);
    else if (k === 'w' || k === 's') turn(k === 'w' ? 4 : -4, KNOB.coarse);
    else if (k === 'e' || k === 'd') turn(k === 'e' ? 4 : -4, KNOB.fine);
    else if (k >= '1' && k <= '4') swing(Number(k) - 1);
    else return;
    e.preventDefault();
    invalidate();
  };
  window.addEventListener('keydown', onKey);
  fieldEl.addEventListener('wheel', (e) => {
    e.preventDefault();
    turn(Math.max(-30, Math.min(30, -e.deltaY * 0.25)), e.shiftKey ? KNOB.coarse : KNOB.fine);
  }, { passive: false });

  /* ------------------------------------------------------------ size */

  const fit = () => {
    const w = screen.clientWidth, hh = screen.clientHeight;
    if (!w || !hh) return;
    const sideW = Math.min(300, Math.max(168, w * 0.26));
    d = Math.max(140, Math.floor(Math.min(hh - 8, w - sideW * 2)));
    screen.style.setProperty('--d', `${d}px`);
    field.resize(d);
    invalidate();
  };
  const ro = new ResizeObserver(fit);
  ro.observe(screen);

  /* ------------------------------------------------------------ start */

  field.setLayers(prep.layers);
  if (saved.scope && !lab) {
    // a reload puts everything back where it was
    Object.assign(scope, saved.scope);
    if (scope.broken) scope.broken = null;
  }
  lamp.set(scope.lamp);
  iris.set(scope.iris);
  fit();

  return {
    scope,
    field,
    bench,
    get prep() { return prep; },
    get slide() { return bench.def; },
    get d() { return d; },
    get task() { return task; },
    get checks() { return checks; },
    get marks() { return marks; },
    load: (id, s, o) => load(slideById(id), s, o),
    /** The bench changed under the eyepiece (the lab mounted another slide). */
    refresh() {
      prep = bench.prep;
      index = null;
      field.setLayers(prep.layers);
      lamp.set(scope.lamp);
      iris.set(scope.iris);
      invalidate();
    },
    setTask,
    showHint,
    toast,
    tapField,
    finishCount,
    name: (id) => name((task.classes || []).find((c) => c.id === id)),
    invalidate,
    snapshot: () => ({ slide: bench.def.id, seed: bench.seed, scope: { obj: scope.obj, z: scope.z, x: scope.x, y: scope.y, lamp: scope.lamp, iris: scope.iris, oil: scope.oil, dirty: scope.dirty } }),
    destroy() {
      ro.disconnect();
      window.removeEventListener('keydown', onKey);
      clearTimeout(toastTimer);
      clearTimeout(holdTimer);
      screen.remove();
    },
  };
}
