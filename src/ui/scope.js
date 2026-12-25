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

const PREFS = 'biolab:v1';

const ICON = {
  slides: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="9" width="18" height="6" rx="1"/><rect x="9" y="9" width="6" height="6" fill="currentColor" fill-opacity=".35"/><path d="M5 5h14M5 19h14" stroke-linecap="round" opacity=".5"/></svg>',
  lamp: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/></svg>',
  iris: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3l4.5 7.8M21 12h-9M16.5 19.8l-4.5-7.8M12 21l-4.5-7.8M3 12h9M7.5 4.2l4.5 7.8"/></svg>',
  oil: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3.5c3 4 5.5 6.8 5.5 10a5.5 5.5 0 0 1-11 0c0-3.2 2.500-6 5.500-10z"/></svg>',
  wipe: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M5 4h11l3 3v13H5z"/><path d="M9 10h6M9 14h6"/></svg>',
};

/**
 * @param {HTMLElement} root
 * @param {any} [saved]  state kept across a reload
 */
export function openScope(root, saved = {}) {
  const scope = new Scope();
  /** @type {{mirror?: boolean}} */
  let prefs = {};
  try { prefs = JSON.parse(localStorage.getItem(PREFS) || '{}') || {}; } catch { /* storage unavailable */ }
  const savePrefs = () => { try { localStorage.setItem(PREFS, JSON.stringify(prefs)); } catch { /* storage unavailable */ } };

  let slide = slideById(saved.slide);
  let seed = saved.seed || 1 + Math.floor(Math.random() * 1e6);
  /** @type {import('../slides/common.js').Prepared} */
  let prep;
  let d = 300;

  /* ------------------------------------------------------------ the parts */

  const knob = (cls, period, label) => h(`div.wheel.${cls}`, { dataset: { period }, role: 'img', 'aria-label': label },
    h('div.ribs'), h('span.cap', null, label));
  const fine = knob('fine', 5, tr('Fine', '細調'));
  const coarse = knob('coarse', 9, tr('Coarse', '粗調'));

  const side = /** @type {HTMLCanvasElement} */ (h('canvas.side', { 'aria-label': tr('Side view of the objective and the slide', '物鏡與玻片的側面') }));
  const lampEl = h('div.lever', { 'aria-label': tr('Lamp brightness', '光源亮度') }, h('div.track', null, h('div.fill')), h('div.knob'), h('span.glyph', { html: ICON.lamp }));
  const irisEl = h('div.lever', { 'aria-label': tr('Iris diaphragm', '光圈') }, h('div.track', null, h('div.fill')), h('div.knob'), h('span.glyph', { html: ICON.iris }));
  const menuBtn = h('button.slide-btn', { type: 'button', onclick: () => openBox() }, h('span', { html: ICON.slides }), h('b', null, tr('Slides', '玻片')));

  const left = h('aside.panel.left', null,
    h('div.knobs', null, fine, coarse),
    h('div.col', null, menuBtn, side, h('div.levers', null, lampEl, irisEl)));

  const turret = h('div.turret', { role: 'group', 'aria-label': tr('Objectives', '物鏡') },
    OBJECTIVES.map((o, i) => h('button.obj', { type: 'button', style: `--band:${o.band}`, dataset: { obj: i }, onclick: () => swing(i) }, `${o.mag}×`)));
  const tip = h('p.tip', { role: 'status' });
  const oilBtn = h('button.tool', { type: 'button', onclick: () => addOil() }, h('span', { html: ICON.oil }), tr('Oil', '滴鏡油'));
  const wipeBtn = h('button.tool', { type: 'button', onclick: () => wipe() }, h('span', { html: ICON.wipe }), tr('Lens paper', '拭鏡紙'));
  const map = /** @type {HTMLCanvasElement} */ (h('canvas'));
  const stage = h('div.pad', { role: 'img', 'aria-label': tr('Stage: drag to move the slide', '載物台：拖曳來移動玻片') }, map, h('span.cap', null, tr('Stage', '載物台')));

  const right = h('aside.panel.right', null, turret, tip, h('div.tools', null, oilBtn, wipeBtn), stage);

  const fieldEl = h('div.field');
  const magEl = h('div.mag');
  const toastEl = h('div.toast', { role: 'alert', hidden: true });
  const eyepiece = h('main.eyepiece', null, fieldEl, magEl, toastEl);

  const overlay = h('div.overlay', { hidden: true });
  const rotate = h('div.rotate', null,
    h('h2', null, tr('Turn your phone sideways', '請把手機轉成橫向')),
    h('p', null, tr('The microscope is worked with both thumbs: focus on the left, stage on the right.', '顯微鏡要用兩隻拇指操作：左手對焦，右手移動載物台。')),
    h('button.btn.primary', { type: 'button', onclick: () => fullscreen() }, tr('Go full screen, sideways', '全螢幕並轉成橫向')));

  const screen = h('div.scope', null, left, eyepiece, right, overlay, rotate);
  mount(root, screen);
  screen.classList.toggle('mirror', !!prefs.mirror);

  const field = new Field(fieldEl);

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
    const [level, text] = advice(look);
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
    toastTimer = window.setTimeout(() => { toastEl.hidden = true; }, 3200);
  }
  const buzz = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch { /* no vibration here */ } };

  /* ------------------------------------------------------------ the controls */

  /** Turn a focus knob by px pixels of thumb travel. */
  function turn(px, perPx) {
    const ev = scope.focus(px * perPx);
    if (ev === 'broken' || ev === 'stop') return false;
    if (ev === 'contact') {
      buzz(60);
      toast('bad', tr('The objective touched the coverslip.', '物鏡碰到蓋玻片了。'));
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
    if (res === 'smeared') toast('warn', tr('The dry 40× lens went through the oil on the slide.', '40× 乾物鏡沾到玻片上的鏡油了。'));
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
  function load(def, newSeed, keep = false) {
    slide = def;
    seed = newSeed;
    prep = slide.make(seed);
    if (!keep) scope.newSlide(prep.tilt);
    else scope.tilt = prep.tilt;
    field.setLayers(prep.layers);
    invalidate();
  }

  function crush() {
    const at = /** @type {{x: number, y: number}} */ (scope.broken);
    const layers = prep.layers.slice();
    layers.splice(layers.length - 1, 0, cracks(at.x, at.y, seed));
    field.setLayers(layers);
    fieldEl.classList.add('shake');
    window.setTimeout(() => {
      fieldEl.classList.remove('shake');
      sheet(h('div.card.narrow', null,
        h('h2', null, tr('The coverslip is cracked', '蓋玻片壓破了')),
        h('p', null, scope.objective.mag >= 100
          ? tr('The 100× lens sits 0.13 mm above the glass. The coarse knob moves the stage that far in a few millimetres of thumb travel, so on 100× only the fine knob is used.', '100× 鏡頭離蓋玻片只有 0.13 mm，粗調節輪輕輕一轉就超過這個距離。所以在 100× 只能用細調節輪。')
          : tr('The 40× lens sits 0.6 mm above the glass. The coarse knob crosses that in a moment, so on 40× and 100× only the fine knob is used.', '40× 鏡頭離蓋玻片只有 0.6 mm，粗調節輪一下子就轉過頭。所以在 40× 和 100× 只能用細調節輪。')),
        h('button.btn.primary', { type: 'button', onclick: () => { closeSheet(); load(slide, seed + 1); } }, tr('Mount a new slide', '換一片新的玻片'))), false);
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
      h('div.box', null, SLIDES.map((s) => h('button.slide', { type: 'button', class: s === slide ? 'on' : '', onclick: () => { closeSheet(); load(s, 1 + Math.floor(Math.random() * 1e6)); } },
        h('span.glass', null, h('i', { style: `background:${s.swatch}` })),
        h('b', null, s.name),
        h('small', null, s.note)))),
      h('div.opts', null,
        h('button.btn', { type: 'button', onclick: () => { prefs.mirror = !prefs.mirror; savePrefs(); screen.classList.toggle('mirror', !!prefs.mirror); closeSheet(); invalidate(); } }, tr('Swap hands', '左右手對調')),
        h('button.btn', { type: 'button', onclick: () => { closeSheet(); fullscreen(); } }, tr('Full screen', '全螢幕')),
        h('button.btn', { type: 'button', onclick: () => setLang(LANG === 'zh' ? 'en' : 'zh') }, LANG === 'zh' ? 'English' : '中文'),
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

  /* ------------------------------------------------------------ keys, for a desktop */

  const onKey = (e) => {
    if (e.target instanceof HTMLElement && e.target.closest('.lever, .overlay')) return;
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

  load(slide, seed);
  if (saved.scope) {
    // a reload puts everything back where it was
    Object.assign(scope, saved.scope);
    lamp.set(scope.lamp);
    iris.set(scope.iris);
    if (scope.broken) scope.broken = null;
  }
  fit();

  return {
    scope,
    field,
    get prep() { return prep; },
    get slide() { return slide; },
    get d() { return d; },
    load: (id, s) => load(slideById(id), s),
    invalidate,
    snapshot: () => ({ slide: slide.id, seed, scope: { obj: scope.obj, z: scope.z, x: scope.x, y: scope.y, lamp: scope.lamp, iris: scope.iris, oil: scope.oil, dirty: scope.dirty } }),
    destroy() {
      ro.disconnect();
      window.removeEventListener('keydown', onKey);
      clearTimeout(toastTimer);
    },
  };
}
