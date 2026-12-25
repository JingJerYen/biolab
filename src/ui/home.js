// @ts-check
// Catalog: a live bench in the hero, then every experiment as a filterable grid.
import { LANG, setLang, tr } from '../lang.js';
import { h, mount } from './dom.js';
import { Scene } from '../engine/scene.js';
import { Runner } from '../engine/runner.js';
import { C, zh } from '../engine/chem.js';
import { icon, LOGO } from './icons.js';
import { store } from './store.js';
import { install, installMode, IOS_STEPS, onInstallChange } from './install.js';
import { FIELD_NAMES, LEVEL_LONG, LEVEL_NAMES } from '../registry.js';

/** Draw an experiment's bench, part-way through, into a small canvas. */
function renderThumb(canvas, exp) {
  const sc = new Scene(canvas, { interactive: false, headroom: 26 });
  sc.showLabels = false;
  try {
    const r = new Runner(exp, sc, null);
    const at = Math.min(exp.steps.length - 1, exp.cover ?? Math.round(exp.steps.length * 0.6));
    r.start(at);
    sc.draw();
  } catch (err) {
    console.error(`Thumbnail failed for ${exp.id}`, err);
  }
  sc.destroy();
}

/** A looping demo for the hero: a microscope with its lamp on, and a rack of food tests changing colour. */
function heroScene(canvas) {
  const sc = new Scene(canvas, { interactive: false, headroom: 30 });
  sc.showLabels = false;
  sc.load([
    { id: 'scope', kind: 'microscope', x: 230, state: { on: 1 } },
    { id: 'slide', kind: 'slide', on: 'scope', state: { level: 0.4, color: C.iodineSoln, lid: 1, solid: 0.6, solidColor: C.onion } },
    { id: 'bath', kind: 'waterBath', x: 520, state: { temp: 80 } },
    { id: 'hot', kind: 'boilingTube', in: 'bath', state: { level: 0.5, color: C.benedict } },
    { id: 'rack', kind: 'rack', x: 800, props: { slots: 4 } },
    { id: 't1', kind: 'testTube', on: 'rack', state: { level: 0.55, color: C.iodineSoln } },
    { id: 't2', kind: 'testTube', on: 'rack', state: { level: 0.55, color: C.biuret } },
    { id: 't3', kind: 'testTube', on: 'rack', state: { level: 0.55, color: C.methyleneBlue } },
    { id: 't4', kind: 'testTube', on: 'rack', state: { level: 0.55, color: C.chlorophyll } },
  ]);
  let n = 0;
  const cycle = () => {
    const k = n++ % 4;
    if (k === 0) {
      sc.set('hot', { color: C.benedictGreen }, 1.2);
      sc.set('hot', { color: C.benedictRed, ppt: 0.3, pptColor: C.benedictRed }, 1.6, 1.3);
      sc.set('t1', { color: C.blueBlack }, 1.4);
    } else if (k === 1) {
      sc.set('t2', { color: C.biuretPurple }, 1.6);
    } else if (k === 2) {
      sc.set('hot', { color: C.benedict, ppt: 0 }, 1.4);
      sc.set('t1', { color: C.iodineSoln }, 1.4);
      sc.set('t3', { color: C.water }, 1.8);
    } else {
      sc.set('t2', { color: C.biuret }, 1.4);
      sc.set('t3', { color: C.methyleneBlue }, 1.4);
    }
  };
  cycle();
  const timer = setInterval(cycle, 2600);
  sc.start();
  return () => {
    clearInterval(timer);
    sc.destroy();
  };
}

/**
 * @param {HTMLElement} root
 * @param {import('../types').Experiment[]} exps
 * @param {{onOpen: (id: string) => void}} opts
 */
export function openHome(root, exps, opts) {
  const f = { level: 'all', field: 'all', q: '' };
  const heroCv = /** @type {HTMLCanvasElement} */ (h('canvas.hero-bench', { 'aria-label': tr('Animated lab bench', '實驗桌動畫') }));
  const grid = h('div.grid');
  const count = h('p.count', { role: 'status' });
  const levelSeg = h('div.seg.wide', { role: 'group', 'aria-label': tr('Level', '程度') });
  const fieldRow = h('div.filter-chips', { role: 'group', 'aria-label': tr('Field', '領域') });
  const search = /** @type {HTMLInputElement} */ (h('input', { type: 'search', id: 'search', placeholder: tr('Search: mitosis, osmosis, enzymes…', '搜尋：有絲分裂、滲透、酵素…'), 'aria-label': tr('Search experiments', '搜尋實驗'), oninput: () => { f.q = search.value.trim().toLowerCase(); renderGrid(); } }));
  const featured = exps.find((e) => e.id === 'using-the-microscope') || exps[0];
  const doneCount = exps.filter((e) => store.done[e.id]).length;

  const hero = h('section.hero', null,
    h('div.hero-text', null,
      h('p.eyebrow', null, tr(`${exps.length} experiments · high school to university`, `${exps.length} 個實驗 · 從高中到大學`)),
      h('h1', null, tr('Run the practical before you pick up a slide.', '拿起玻片之前，先把實驗做一遍。')),
      h('p.lede', null, tr('BioLab is a practice bench for school and university biology. Make a wet mount, stain it, then find it under a microscope that has to be focused with both hands, like a real one. Ask for a hint whenever you are stuck.', 'BioLab 是給高中與大學生物課用的練習實驗室。做水埋玻片、染色，再到顯微鏡下把它找出來：這台顯微鏡和真的一樣，要兩隻手一起對焦。卡住的時候，隨時可以要提示。')),
      h('div.hero-actions', null,
        featured ? h('button.btn.primary.big', { type: 'button', onclick: () => opts.onOpen(featured.id) }, tr(`Start with ${featured.title.toLowerCase()}`, zh`從${featured.title}開始`)) : null,
        h('a.btn.ghost.big', { href: '#microscope' }, tr('Just the microscope', '只用顯微鏡'))),
      h('ul.hero-points', null,
        h('li', { html: `${icon('drop', 16)}<span>${tr('A microscope with real optics: depth of field, oil immersion, a coverslip that cracks', '光學逼真的顯微鏡：景深、油鏡、會被壓破的蓋玻片')}</span>` }),
        h('li', { html: `${icon('atom', 16)}<span>${tr('Slides that are different every time, and that know what is on them', '每次都不一樣的玻片，而且程式知道上面有什麼')}</span>` }),
        h('li', { html: `${icon('bulb', 16)}<span>${tr('Step-by-step hints, safety checks and worked answers', '逐步提示、安全檢查與計算詳解')}</span>` }))),
    h('div.hero-stage', null, heroCv));

  // installing: the browser's own dialog where there is one, directions where there is not (Safari on iOS)
  const installTip = h('p.install-tip', { hidden: true, role: 'status' }, IOS_STEPS);
  const installBtn = h('button.btn.ghost.install-btn', {
    type: 'button',
    hidden: true,
    html: `${icon('download', 15)}<span>${tr('Install app', '安裝 App')}</span>`,
    onclick: () => {
      if (installMode() === 'prompt') install();
      else installTip.hidden = !installTip.hidden;
    },
  });
  const showInstall = () => {
    installBtn.hidden = installMode() === 'none';
    if (installBtn.hidden) installTip.hidden = true;
  };
  showInstall();
  const stopInstall = onInstallChange(showInstall);

  const head = h('header.topbar.home-bar', null,
    h('a.brand', { href: '#home', html: `${LOGO}<span>BioLab</span>` }),
    h('div.top-actions', null,
      doneCount ? h('span.done-count', null, tr(`${doneCount} of ${exps.length} completed`, `已完成 ${doneCount}／${exps.length}`)) : null,
      installBtn,
      // the button names the language it switches to, in that language
      h('button.btn.ghost.lang-btn', { type: 'button', lang: LANG === 'zh' ? 'en' : 'zh-Hant', title: LANG === 'zh' ? 'Switch to English' : '切換為中文', onclick: () => setLang(LANG === 'zh' ? 'en' : 'zh') },
        LANG === 'zh' ? 'English' : '中文')));

  const catalog = h('section.catalog', { id: 'catalog' },
    h('div.catalog-head', null, h('h2', null, tr('Experiments', '實驗目錄')), count),
    h('div.filters', null, levelSeg, h('label.search', { for: 'search', html: icon('search', 16) }, search)),
    fieldRow,
    grid);

  const foot = h('footer.foot', null,
    h('p', null, tr('A simulation is practice, not a substitute for supervised lab work. Always follow your institution’s risk assessment and your instructor.', '模擬實驗只是練習，不能取代有老師指導的實際實驗。務必遵守學校的風險評估與老師的指示。')));

  mount(root, head, installTip, h('main.home', null, hero, catalog), foot);
  root.className = 'app home-screen';

  function renderFilters() {
    mount(levelSeg, ...[['all', tr('All levels', '所有程度')], ...Object.entries(LEVEL_LONG)].map(([id, label]) =>
      h('button', { type: 'button', class: f.level === id ? 'on' : '', 'aria-pressed': String(f.level === id), onclick: () => { f.level = id; renderFilters(); renderGrid(); } }, label)));
    mount(fieldRow, ...[['all', tr('All fields', '所有領域')], ...Object.entries(FIELD_NAMES)].map(([id, label]) => {
      const n = id === 'all' ? exps.length : exps.filter((e) => e.field === id).length;
      return n ? h('button.fchip', { type: 'button', class: f.field === id ? 'on' : '', 'aria-pressed': String(f.field === id), onclick: () => { f.field = id; renderFilters(); renderGrid(); } }, label, h('small', null, String(n))) : null;
    }));
  }

  /** @type {IntersectionObserver | null} */
  let io = null;

  function renderGrid() {
    io && io.disconnect();
    io = typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver((entries) => {
          for (const en of entries) {
            if (!en.isIntersecting) continue;
            const cv = /** @type {any} */ (en.target);
            io && io.unobserve(cv);
            renderThumb(cv, cv._exp);
          }
        }, { rootMargin: '300px' })
      : null;
    const list = exps.filter((e) =>
      (f.level === 'all' || e.level === f.level) &&
      (f.field === 'all' || e.field === f.field) &&
      (!f.q || [e.title, e.subtitle, e.topics.join(' '), e.field, FIELD_NAMES[e.field], LEVEL_NAMES[e.level], e.objective].join(' ').toLowerCase().includes(f.q)));
    count.textContent = list.length === exps.length ? tr(`${exps.length} experiments`, `共 ${exps.length} 個實驗`) : tr(`${list.length} of ${exps.length} experiments`, `符合 ${list.length} 個，共 ${exps.length} 個實驗`);
    let lastLevel = '';
    mount(grid, list.length ? list.flatMap((e) => {
      const cv = /** @type {any} */ (h('canvas', { 'aria-hidden': 'true' }));
      cv._exp = e;
      const done = store.done[e.id];
      const card = h('a.card', { href: `#${e.id}`, 'aria-label': tr(`${e.title}. ${e.subtitle}`, `${e.title}：${e.subtitle}`) },
        h('div.thumb', null, cv, h('span.tile', null, e.symbol),
          done ? h('span.badge', { title: tr(`Best score ${done.score}`, `最高分 ${done.score}`), html: `${icon('star', 13).repeat(done.stars)}<b>${done.score}</b>` }) : null),
        h('div.card-body', null,
          h('h3', null, e.title),
          h('p', null, e.subtitle),
          h('div.meta', null,
            h('span.lvl', { class: e.level }, LEVEL_NAMES[e.level]),
            h('span', null, FIELD_NAMES[e.field]),
            h('span', null, tr(`${e.minutes} min`, `${e.minutes} 分鐘`)),
            h('span.diff', { title: tr(`Difficulty ${e.difficulty} of 3`, `難度 ${e.difficulty}（最高 3）`), 'aria-label': tr(`Difficulty ${e.difficulty} of 3`, `難度 ${e.difficulty}（最高 3）`) }, '●'.repeat(e.difficulty) + '○'.repeat(3 - e.difficulty)))));
      if (io) io.observe(cv);
      else requestAnimationFrame(() => renderThumb(cv, e));
      // a heading at the start of each level when several levels are listed together
      if (f.level === 'all' && e.level !== lastLevel) {
        lastLevel = e.level;
        const n = list.filter((x) => x.level === e.level).length;
        return [h('h3.grid-head', null, LEVEL_LONG[e.level], h('small', null, tr(`${n} experiment${n === 1 ? '' : 's'}`, `${n} 個實驗`))), card];
      }
      return [card];
    }) : h('p.empty', null, tr('No experiment matches those filters. Clear the search or pick another level.', '沒有符合這些條件的實驗。請清除搜尋文字，或改選其他程度。')));
  }

  renderFilters();
  renderGrid();
  const stopHero = heroScene(heroCv);

  return {
    snapshot: () => null,
    destroy() {
      stopHero();
      io && io.disconnect();
      stopInstall();
    },
  };
}
