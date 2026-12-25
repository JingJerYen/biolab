// @ts-check
// Dock controls for the hands-on operations in src/engine/skills.js.
import { tr } from '../lang.js';
import { STIR } from '../engine/skills.js';
import { unlock } from '../engine/audio.js';
import { css } from '../engine/color.js';
import { $, h } from './dom.js';

/** Press-and-hold behaviour for a button (pointer, touch and keyboard). */
export function holdable(down, up) {
  // a button only lets go of what it is holding itself: pressing the next button blurs this one,
  // and that must not release the new press
  let held = false;
  const press = () => {
    held = true;
    unlock();
    down();
  };
  const release = () => {
    if (!held) return;
    held = false;
    up();
  };
  return {
    onpointerdown: (e) => {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      press();
    },
    onpointerup: release,
    onpointercancel: release,
    onlostpointercapture: release,
    onkeydown: (e) => {
      if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
        e.preventDefault();
        press();
      }
    },
    onkeyup: (e) => {
      if (e.key === ' ' || e.key === 'Enter') release();
    },
    onblur: release,
    oncontextmenu: (e) => e.preventDefault(),
  };
}

/** A bar with a target band; the fill is moved by `updateSkill`. */
function gauge(id, lo, hi, label) {
  return h('div.gauge', { role: 'img', 'aria-label': label },
    h('i.gauge-band', { style: { left: `${lo * 100}%`, width: `${(hi - lo) * 100}%` } }),
    h('i.gauge-fill', { id }));
}

const readout = (label, id, value = '') => h('div.readout', null, h('span', null, label), h('strong', { id }, value));

/**
 * A lever that springs back: drag it to tilt, let go to stand the bottle upright again.
 * @param {(x: number) => void} set
 * @param {string} label
 */
function tiltPad(set, label) {
  const knob = h('i.tilt-knob');
  const fill = h('i.tilt-fill');
  let key = 0;
  const show = (x) => {
    knob.style.left = `calc(${x} * (100% - 48px))`;
    fill.style.width = x > 0 ? `calc(${x} * (100% - 48px) + 48px)` : '0';
    pad.setAttribute('aria-valuenow', String(Math.round(x * 100)));
    set(x);
  };
  const at = (e) => {
    const b = pad.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - b.left - 24) / (b.width - 48)));
  };
  let dragging = false;
  const pad = h('div.tilt', {
    role: 'slider', tabindex: '0', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0',
    onpointerdown: (e) => {
      unlock();
      dragging = true;
      pad.setPointerCapture?.(e.pointerId);
      pad.classList.add('held');
      show(at(e));
    },
    onpointermove: (e) => dragging && show(at(e)),
    onpointerup: () => end(),
    onpointercancel: () => end(),
    onlostpointercapture: () => end(),
    onkeydown: (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === ' ') {
        e.preventDefault();
        unlock();
        key = Math.min(1, key + (e.key === ' ' ? (e.repeat ? 0 : 0.55) : 0.07));
        show(key);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
        e.preventDefault();
        key = Math.max(0, key - 0.07);
        show(key);
      }
    },
    onkeyup: (e) => {
      if (e.key === ' ' || e.key.startsWith('Arrow')) {
        key = 0;
        show(0);
      }
    },
    onblur: () => end(),
  }, h('span.tilt-scale', null, h('em', null, tr('upright', '直立')), h('em', null, tr('tilted right over', '完全傾斜'))), fill, knob);
  function end() {
    if (!dragging && !key) return;
    dragging = false;
    key = 0;
    pad.classList.remove('held');
    show(0);
  }
  return pad;
}

/** Zoomed view of a meniscus against its graduation mark. */
function drawMeniscus(cv, s) {
  const k = Math.min(2, window.devicePixelRatio || 1);
  const W = 200;
  const H = 132;
  if (cv.width !== W * k) {
    cv.width = W * k;
    cv.height = H * k;
  }
  const g = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d'));
  g.setTransform(k, 0, 0, k, 0, 0);
  g.clearRect(0, 0, W, H);
  g.fillStyle = '#0e171e';
  g.fillRect(0, 0, W, H);
  const x0 = 62;
  const x1 = 138;
  const mm = 5.2; // pixels per millimetre
  const yMark = H / 2;
  const y = yMark - s.h * mm;
  // liquid, with the surface curving up where it meets the glass
  g.fillStyle = css(s.color, 0.55);
  g.beginPath();
  g.moveTo(x0, H);
  g.lineTo(x0, y - 7);
  g.bezierCurveTo(x0 + 10, y + 1, x1 - 10, y + 1, x1, y - 7);
  g.lineTo(x1, H);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.75)';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(x0, y - 7);
  g.bezierCurveTo(x0 + 10, y + 1, x1 - 10, y + 1, x1, y - 7);
  g.stroke();
  // glass walls
  g.strokeStyle = 'rgba(214,236,250,0.85)';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(x0, 0);
  g.lineTo(x0, H);
  g.moveTo(x1, 0);
  g.lineTo(x1, H);
  g.stroke();
  // the graduation mark goes right round the glass
  g.strokeStyle = '#ffd166';
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(x0 - 16, yMark);
  g.lineTo(x1 + 16, yMark);
  g.stroke();
  g.fillStyle = '#ffd166';
  g.font = '500 11px "IBM Plex Mono", "Noto Sans TC", monospace';
  g.textAlign = 'left';
  g.fillText(tr('mark', '刻度線'), x1 + 20, yMark + 4);
  g.strokeStyle = 'rgba(214,236,250,0.35)';
  g.lineWidth = 1;
  for (let i = -10; i <= 10; i += 2) {
    if (!i) continue;
    g.beginPath();
    g.moveTo(x0 - 8, yMark - i * mm);
    g.lineTo(x0 - 2, yMark - i * mm);
    g.stroke();
  }
}

/**
 * A round pad to stir on: the rod on the bench goes where the pointer goes, and how fast the pointer
 * travels is how hard the liquid is stirred.
 * @param {any} s the stirring skill
 */
function stirPad(s) {
  const dot = h('i.stir-dot');
  /** @type {{x: number, y: number, t: number} | null} */
  let last = null;
  const at = (e) => {
    const b = pad.getBoundingClientRect();
    const r = b.width / 2;
    return { x: (e.clientX - b.left - r) / r, y: (e.clientY - b.top - r) / r, t: e.timeStamp };
  };
  const place = (p) => {
    const k = Math.min(1, 1 / Math.max(0.001, Math.hypot(p.x, p.y)));
    dot.style.left = `${50 + p.x * k * 38}%`;
    dot.style.top = `${50 + p.y * k * 38}%`;
  };
  const end = () => {
    last = null;
    pad.classList.remove('held');
  };
  const pad = h('div.stir-pad', {
    role: 'button', tabindex: '0', 'aria-label': tr('Stir: drag round and round, or press the space bar steadily', '攪拌：繞圈拖曳，或有節奏地按空白鍵'),
    onpointerdown: (e) => {
      unlock();
      pad.setPointerCapture?.(e.pointerId);
      pad.classList.add('held');
      last = at(e);
      place(last);
    },
    onpointermove: (e) => {
      if (!last) return;
      const p = at(e);
      const dt = Math.max(0.008, (p.t - last.t) / 1000);
      s.move(p.x, p.y, Math.hypot(p.x - last.x, p.y - last.y) / dt);
      place(p);
      last = p;
    },
    onpointerup: end,
    onpointercancel: end,
    onlostpointercapture: end,
    onkeydown: (e) => {
      if (e.key !== ' ' && e.key !== 'Enter' && !e.key.startsWith('Arrow')) return;
      e.preventDefault();
      if (e.repeat) return;
      unlock();
      s.stroke();
      place({ x: s.live.x, y: 0 });
    },
  }, h('i.stir-ring'), dot);
  return pad;
}

/**
 * Build the dock for a hands-on operation.
 * @param {any} s one of the skills
 * @returns {HTMLElement}
 */
export function skillDock(s) {
  const target = s.targetText;
  switch (s.kind) {
    case 'pour':
      return h('div.skill', null,
        h('div.skill-top', null,
          h('div.readouts', null, readout(s.how === 'drops' ? tr('Added', '已加入') : tr('Poured', '已倒入'), 'sk-v', s.fmt(0)), readout(tr('Target', '目標'), 'sk-t', target)),
          gauge('sk-g', (1 - s.great) / 1.6, (1 + s.great) / 1.6, tr('Amount poured against the target', '已倒入的量與目標的比較'))),
        tiltPad((x) => s.setTilt(x), s.how === 'drops' ? tr('Squeeze on the dropper', '擠壓滴管的力道') : tr('Tilt of the container', '容器的傾斜程度')),
        h('div.dock-row', null,
          h('button.btn.primary', { type: 'button', onclick: () => s.judge() }, s.how === 'drops' ? tr('That is enough', '加夠了') : tr('That is enough', '倒夠了')),
          h('p.tip', null, s.how === 'drops'
            ? tr('Drag the lever to squeeze the dropper: the harder the squeeze, the faster it runs. Let go to stop.', '拖曳拉桿擠壓滴管：擠得越用力，流得越快。放開就停。')
            : s.how === 'cylinder'
              ? tr('Drag the lever to tilt the measuring cylinder: the further it tilts, the faster it pours. Let go to stand it upright.', '拖曳拉桿讓量筒傾斜：傾斜越多，倒得越快。放開就會扶正。')
              : tr('Drag the lever to tilt the bottle: the further it tilts, the faster it pours. Let go to stand it upright.', '拖曳拉桿讓瓶子傾斜：傾斜越多，倒得越快。放開就會把瓶子扶正。'))));
    case 'transfer':
      return h('div.skill', null,
        h('div.skill-top', null,
          h('div.readouts', null, readout(tr('Transferred', '已倒入'), 'sk-v', '0 %')),
          gauge('sk-g', 0.985, 1, tr('How much has been poured across', '已經倒過去多少'))),
        tiltPad((x) => s.setTilt(x), tr('Tilt of the vessel', '容器的傾斜程度')),
        h('p.tip', null, tr('Drag the lever to tip the vessel and keep a steady stream until it is empty. Too far over and it splashes.', '拖曳拉桿傾斜容器，保持穩定的水流直到倒完。傾斜過頭會濺出來。')));
    case 'stir':
      return h('div.skill.with-view', null,
        stirPad(s),
        h('div.skill-side', null,
          h('div.skill-top', null,
            h('div.readouts', null, readout(tr('Mixed', '已混勻'), 'sk-v', '0 %'), readout(tr('Stroke', '力道'), 'sk-p', tr('still', '靜止'))),
            gauge('sk-g', STIR.lo / STIR.max, STIR.hi / STIR.max, tr('Speed of stirring against the working range', '攪拌速度與適當範圍的比較'))),
          h('p.tip', null, tr('Drag round and round on the pad to stir. Keep the speed in the green band: too slow does nothing, too fast throws liquid out.', '在圓墊上繞圈拖曳來攪拌。把速度保持在綠色範圍內：太慢沒有效果，太快會把液體甩出去。'))));
    case 'count':
      return h('div.skill', null,
        h('div.skill-top', null,
          h('div.readouts', null, readout(s.drops ? tr('Drops added', '已加滴數') : tr('Measures added', '已加匙數'), 'sk-v', '0'), readout(tr('Target', '目標'), 'sk-t', target))),
        h('div.dock-row', null,
          h('button.btn.tap.big', { type: 'button', id: 'sk-press', ...holdable(() => s.press(), () => s.release()) }, s.drops ? tr('Squeeze the teat', '輕壓滴管') : tr('Tip in one measure', '加一匙')),
          h('button.btn.primary', { type: 'button', onclick: () => s.judge() }, tr('Done', '加完了')),
          h('p.tip', null, s.drops
            ? tr('One short squeeze gives one drop. Hold it down and the liquid runs in as a stream.', '輕壓一下就放開，會滴下一滴。壓著不放，溶液會變成一道水流衝進去。')
            : tr('Each press tips in one level spatula measure.', '每按一次，加入一平匙。'))));
    case 'weigh':
      return h('div.skill', null,
        h('div.skill-top', null,
          h('div.readouts', null, readout(tr('Balance', '天平讀數'), 'sk-v', s.fmt(0)), readout(tr('Target', '目標'), 'sk-t', target)),
          gauge('sk-g', (s.target - s.great) / (s.target * 1.5), (s.target + s.great) / (s.target * 1.5), tr('Mass on the balance against the target', '天平上的質量與目標的比較'))),
        h('div.dock-row', null,
          h('button.btn.tap', { type: 'button', ...holdable(() => s.tipping(true), () => s.tipping(false)) }, tr('Hold: tip the spatula', '按住：傾倒藥匙')),
          h('button.btn.tap', { type: 'button', onclick: () => { unlock(); s.tap(); } }, tr('Tap in a few grains', '輕敲加一點')),
          h('button.btn.ghost', { type: 'button', onclick: () => s.remove() }, tr('Take a little out', '取出一些')),
          h('button.btn.primary', { type: 'button', onclick: () => s.judge() }, tr('Record this mass', '記錄這個質量'))),
        h('p.tip', null, tr('Tip most of it in, then tap the spatula to add the last grains.', '先傾倒加入大部分，最後再輕敲藥匙，一點一點補足。')));
    case 'meniscus': {
      const cv = /** @type {HTMLCanvasElement} */ (h('canvas.meniscus', { id: 'sk-cv', role: 'img', 'aria-label': tr('Magnified view of the meniscus and the mark', '彎月面與刻度線的放大圖') }));
      const up = s.pipette ? tr('Hold: draw up', '按住：吸取') : tr('Hold: pour in', '按住：倒入');
      const down = s.pipette ? tr('Hold: let out', '按住：放液') : tr('Hold: open the tap', '按住：打開活栓');
      return h('div.skill.with-view', null,
        cv,
        h('div.skill-side', null,
          h('div.readouts', null, readout(tr('Meniscus', '彎月面'), 'sk-v', ''), readout(tr('Target', '目標'), 'sk-t', target)),
          h('div.dock-row', null,
            h('button.btn.tap', { type: 'button', ...holdable(() => s.move(1), () => s.move(0)) }, up),
            s.lower ? h('button.btn.tap', { type: 'button', ...holdable(() => s.move(-1), () => s.move(0)) }, down) : null,
            h('button.btn.tap', { type: 'button', onclick: () => { unlock(); s.nudge(s.pipette ? -1 : 1); } }, s.pipette ? tr('Touch off a drop', '放掉一滴') : tr('Add one drop', '加一滴')),
            h('button.btn.primary', { type: 'button', onclick: () => s.judge() }, tr('It is on the mark', '對準刻度了'))),
          h('p.tip', null, s.pipette
            ? tr('Draw the liquid up past the mark, then let it down until the bottom of the meniscus sits on the line. Do not draw it into the filler.', '先把溶液吸到刻度線以上，再慢慢放液，讓彎月面的最低點落在線上。不要把溶液吸進吸球。')
            : s.lower
              ? tr('Bring the bottom of the meniscus exactly onto the mark. The level moves faster the longer you hold.', '讓彎月面的最低點正好落在刻度線上。按得越久，液面動得越快。')
              : tr('Bring the bottom of the meniscus exactly onto the mark, finishing drop by drop. Past the mark, the solution is ruined.', '讓彎月面的最低點正好落在刻度線上，最後要一滴一滴地加。一旦超過刻度線，這瓶溶液就報廢了。'))));
    }
    default: {
      const dial = /** @type {HTMLInputElement} */ (h('input', {
        type: 'range', id: 'sk-dial', min: '0', max: '100', step: '1', value: String(Math.round(s.dial * 100)),
        'aria-label': s.flame ? tr('Gas tap', '瓦斯開關') : tr('Hotplate power', '加熱板功率'),
        oninput: () => { unlock(); s.setDial(Number(dial.value) / 100); },
      }));
      return h('div.skill', null,
        h('div.skill-top', null,
          h('div.readouts', null, readout(tr('Heat', '溫度'), 'sk-v', ''), readout(tr('Held steady', '穩定加熱'), 'sk-p', '0 %')),
          gauge('sk-g', s.band[0] / 1.15, s.band[1] / 1.15, tr('Temperature against the working range', '溫度與適當範圍的比較'))),
        h('label.control.heat', { for: 'sk-dial' }, h('span', null, s.flame ? tr('Gas', '瓦斯') : tr('Power', '功率')), dial),
        h('p.tip', null, tr('Bring the temperature into the green band and keep it there. It lags behind the dial, so make small changes and wait.', '把溫度帶進綠色範圍並保持住。溫度的變化比旋鈕慢，所以每次只調一點，然後等一下。')));
    }
  }
}

/**
 * Refresh the readouts of the dock built by `skillDock`.
 * @param {any} s
 * @param {HTMLElement} dock
 */
export function updateSkill(s, dock) {
  const v = $('#sk-v', dock);
  const g = $('#sk-g', dock);
  const set = (frac, bad) => {
    if (!g) return;
    g.style.width = `${Math.max(0, Math.min(1, frac)) * 100}%`;
    g.classList.toggle('over', !!bad);
  };
  if (!v) return;
  switch (s.kind) {
    case 'pour':
      v.textContent = s.fmt(s.v);
      set(s.v / s.target / 1.6, s.v > s.target * (1 + s.great));
      break;
    case 'transfer':
      v.textContent = `${Math.round(s.p * 100)} %`;
      set(s.p, false);
      break;
    case 'stir': {
      v.textContent = `${Math.round(s.p * 100)} %`;
      set(s.speed / STIR.max, s.speed > STIR.hi);
      const p = $('#sk-p', dock);
      if (p) {
        p.textContent = s.speed < 0.4 ? tr('still', '靜止') : s.speed < STIR.lo ? tr('too slow', '太慢') : s.speed > STIR.hi ? tr('too hard', '太猛') : tr('steady', '穩定');
        p.classList.toggle('over', s.speed > STIR.hi);
      }
      break;
    }
    case 'count':
      v.textContent = String(s.n);
      v.classList.toggle('over', s.n > s.hi);
      break;
    case 'weigh':
      v.textContent = s.fmt(s.m);
      set(s.m / (s.target * 1.5), s.m > s.target + s.great);
      break;
    case 'meniscus': {
      const cv = /** @type {HTMLCanvasElement | null} */ ($('#sk-cv', dock));
      if (cv) drawMeniscus(cv, s);
      v.textContent = s.h < -12 ? tr('far below', '遠低於刻度') : `${s.h > 0 ? '+' : s.h < 0 ? '−' : ''}${Math.abs(s.h).toFixed(1)} mm`;
      v.classList.toggle('over', s.h > 0.6);
      break;
    }
    default: {
      const [lo, hi] = s.band;
      v.textContent = s.temp < lo ? tr('too cool', '太低') : s.temp > hi ? tr('too hot', '太高') : tr('in range', '適當');
      v.classList.toggle('over', s.temp > hi);
      set(s.temp / 1.15, s.temp > hi);
      const p = $('#sk-p', dock);
      if (p) p.textContent = `${Math.round(s.p * 100)} %`;
    }
  }
}
