// @ts-check
import { defineExperiment, C, tr } from '../../src/define.js';

const VMAX = 100; // mL of oxygen that 10 mL of 10 volume hydrogen peroxide can give in the end
const RUN = 60; // seconds logged in each run
const REAL = 7.5; // seconds a run takes on screen
const T_RATE = 30; // the initial rate is taken over the first 30 s

const EXTRACT = 'rgba(233,223,174,0.5)'; // potato extract diluted in buffer
const FROTH = '#f6f1dc';

/**
 * Oxygen collected against time. The substrate is used up at a rate proportional to what is left, so the
 * curve is steepest at the start; `v30` is the volume it passes through at 30 s.
 * @param {number} v30
 */
const curve = (v30) => {
  const k = -Math.log(1 - v30 / VMAX) / T_RATE;
  return (/** @type {number} */ t) => VMAX * (1 - Math.exp(-k * t));
};

/**
 * `during` effects that make one number follow fn(t) through a timed run.
 * Every effect of a run lasts until the run ends and a later one takes over from an earlier one,
 * so each target is the value its straight line would reach if nothing replaced it.
 * @param {string} on
 * @param {(v: number) => Partial<import('../../src/types').ItemState>} set
 * @param {(t: number) => number} fn
 * @param {number[]} times knots in simulated seconds, from 0 to RUN
 * @returns {import('../../src/types').Effect[]}
 */
function follow(on, set, fn, times) {
  /** @type {import('../../src/types').Effect[]} */
  const out = [];
  for (let i = 0; i < times.length - 1; i++) {
    const t0 = times[i];
    const t1 = times[i + 1];
    const target = fn(t0) + ((fn(t1) - fn(t0)) * (RUN - t0)) / (t1 - t0);
    out.push({ on, set: set(Number(target.toFixed(4))), delay: (t0 / RUN) * REAL, ease: 'linear' });
  }
  return out;
}

const SPECIES = {
  s: { label: 'H2O2', color: '#5fb6f2', r: 12 },
  w: { label: 'H2O', color: '#dfefff', r: 8 },
  o2: { label: 'O2', color: '#ff6b5e', r: 10 },
  e: { label: tr('enzyme', '酵素'), color: '#2f9e62', r: 19 },
  ex: { label: tr('inactive', '失活'), color: '#8b929c', r: 19 },
};
/** Two hydrogen peroxide molecules are dealt with at one active site; the enzyme comes out unchanged. */
const RULES = [{ a: 's', b: 'e', also: 's', out: ['e', 'w', 'w', 'o2'] }];
/** @param {string} caption @param {Record<string, number>} init @returns {import('../../src/types').MicroDef} */
const view = (caption, init) => ({ caption, species: SPECIES, init, rules: RULES, rise: ['o2'] });

/**
 * @typedef {object} Run
 * @property {number} pH
 * @property {string} flask scene id of its flask
 * @property {string} tube scene id of the delivery tube from that flask
 * @property {string} buffer reagent id
 * @property {number} v30 mL of oxygen in the first 30 s
 * @property {string} color colour of its trace
 * @property {number} fizz bubbling at the start, 0..1
 * @property {[number, number]} froth foam when the bung goes in and at the end of the run
 * @property {Record<string, number>} enzymes what the particle view shows of the enzyme at this pH
 * @property {string} bufferDetail
 * @property {string} enzymeCaption
 * @property {string} mixObserve
 * @property {string} logPrompt
 * @property {string} logObserve
 * @property {string} logExplain
 */

/** @type {Run[]} */
const RUNS = [
  {
    pH: 4, flask: 'f4', tube: 't4', buffer: 'buf4', v30: 6, color: '#d9534f', fizz: 0.12, froth: [0, 0],
    enzymes: { e: 1, ex: 5 },
    bufferDetail: tr(
      'Read the bottom of the meniscus at eye level. This buffer is a mixture of ethanoic acid and sodium ethanoate: it holds the mixture at pH 4 whatever is added next.',
      '視線與液面齊平，讀取彎月面的最低點。這種緩衝溶液是乙酸和乙酸鈉的混合液：不論接下來加入什麼，它都能讓混合液維持在 pH 4。',
    ),
    enzymeCaption: tr(
      'Catalase at pH 4. The extra `H^+` ions have changed the charges on R groups in the active site of most molecules (grey): hydrogen peroxide can no longer bind to them.',
      'pH 4 時的過氧化氫酶。多出來的 `H^+` 離子改變了大多數分子活化位中 R 基的電荷（灰色）：過氧化氫無法再與它們結合。',
    ),
    mixObserve: tr('Only a few small bubbles appear in the liquid.', '液體中只出現少數幾個小氣泡。'),
    logPrompt: tr('Logging the syringe volume at pH 4. Watch how slowly the plunger moves.', '正在記錄 pH 4 的針筒體積。注意活塞移動得多慢。'),
    logObserve: tr(
      'A thin stream of small bubbles rises and the plunger creeps out: 6 mL after 30 s and 12 mL after 60 s.',
      '細細的一串小氣泡往上冒，活塞緩緩向外移動：30 s 後是 6 mL，60 s 後是 12 mL。',
    ),
    logExplain: tr(
      'Catalase is working, but slowly. At pH 4 few of its active sites are in a state that can bind the substrate.',
      '過氧化氫酶仍在作用，但很慢。在 pH 4 時，只有少數活化位處於能與受質結合的狀態。',
    ),
  },
  {
    pH: 7, flask: 'f7', tube: 't7', buffer: 'buf7', v30: 38, color: '#2e9e5b', fizz: 0.95, froth: [0.25, 0.6],
    enzymes: { e: 6 },
    bufferDetail: tr(
      'A phosphate buffer this time. Use the same measuring cylinder, rinsed, and exactly the same volume as before.',
      '這次用的是磷酸鹽緩衝溶液。使用同一支沖洗過的量筒，體積要和上次完全相同。',
    ),
    enzymeCaption: tr(
      'Catalase at pH 7. The R groups in the active site carry the right charges, so every enzyme molecule (green) can bind hydrogen peroxide.',
      'pH 7 時的過氧化氫酶。活化位中的 R 基帶有正確的電荷，所以每個酵素分子（綠色）都能與過氧化氫結合。',
    ),
    mixObserve: tr('The mixture fizzes at once and a layer of froth starts to build on the liquid.', '混合液立刻冒泡，液面上開始堆起一層泡沫。'),
    logPrompt: tr('Logging the syringe volume at pH 7. Compare the new curve with the first one as it grows.', '正在記錄 pH 7 的針筒體積。新的曲線畫出來時，把它和第一條比較看看。'),
    logObserve: tr(
      'The liquid froths and the plunger moves out quickly at first, then more slowly: 38 mL after 30 s and 62 mL after 60 s.',
      '液體冒出大量泡沫，活塞一開始向外移動得很快，之後變慢：30 s 後是 38 mL，60 s 後是 62 mL。',
    ),
    logExplain: tr(
      'This is more than six times the volume collected at pH 4 in the same time. The curve bends over because hydrogen peroxide is being used up.',
      '相同時間內收集到的體積是 pH 4 時的六倍以上。曲線逐漸變平，是因為過氧化氫不斷被消耗。',
    ),
  },
  {
    pH: 10, flask: 'f10', tube: 't10', buffer: 'buf10', v30: 12, color: '#5b6fd6', fizz: 0.24, froth: [0.03, 0.14],
    enzymes: { e: 2, ex: 4 },
    bufferDetail: tr(
      'The last buffer is a mixture of sodium carbonate and sodium hydrogencarbonate. It is alkaline: rinse any splash off your skin.',
      '最後一種緩衝溶液是碳酸鈉和碳酸氫鈉的混合液。它呈鹼性：皮膚被濺到時要沖洗乾淨。',
    ),
    enzymeCaption: tr(
      'Catalase at pH 10. With so few `H^+` ions, other R groups have lost theirs, and the active site of most molecules (grey) has the wrong charges again.',
      'pH 10 時的過氧化氫酶。`H^+` 離子太少，另一些 R 基因而失去了 `H^+`，大多數分子（灰色）的活化位又帶著錯誤的電荷。',
    ),
    mixObserve: tr('A steady stream of small bubbles rises, with a little froth.', '小氣泡穩定地往上冒，並帶有少許泡沫。'),
    logPrompt: tr('Logging the syringe volume at pH 10. Where does this curve lie compared with the other two?', '正在記錄 pH 10 的針筒體積。這條曲線和另外兩條相比，落在哪裡？'),
    logObserve: tr(
      'Steady, modest bubbling: 12 mL after 30 s and 23 mL after 60 s. The curve lies between the other two, much nearer the pH 4 curve.',
      '冒泡穩定但不劇烈：30 s 後是 12 mL，60 s 後是 23 mL。這條曲線落在另外兩條之間，而且比較靠近 pH 4 的那一條。',
    ),
    logExplain: tr(
      'The rate is low on the alkaline side of pH 7 as well as on the acid side, so the enzyme has an optimum somewhere in between.',
      '在 pH 7 的鹼性那一側和酸性那一側，反應速率都很低，所以這種酵素的最適 pH 就在兩者之間。',
    ),
  },
];

const TRACE = {
  title: tr('Volume of oxygen', '氧氣的體積'),
  xLabel: tr('time / s', '時間 / s'),
  yLabel: tr('volume of O₂ / mL', 'O₂ 的體積 / mL'),
};

/**
 * The four steps of one run: buffer, enzyme, substrate and bung, then a logged minute.
 * @param {Run} r
 * @param {Run | null} prev the run whose flask still carries the bung
 * @returns {import('../../src/types').Step[]}
 */
function run(r, prev) {
  const { pH, flask, tube } = r;
  const fn = curve(r.v30);
  const v60 = Math.round(fn(RUN));
  const others = RUNS.filter((o) => o !== r);
  return [
    {
      title: tr(`Measure 10 mL of pH ${pH} buffer into the pH ${pH} flask`, `量取 10 mL 的 pH ${pH} 緩衝溶液，倒入 pH ${pH} 錐形瓶`),
      detail: r.bufferDetail,
      hints: [tr('Each flask is labelled with the pH of the buffer it takes.', '每個錐形瓶上都標有它該裝的緩衝溶液的 pH。')],
      action: { type: 'add', reagent: r.buffer, to: flask, amount: '10 mL' },
      effects: [{ on: flask, set: { level: 0.12, color: C.water }, over: 0.9 }],
      observe: tr(`The pH ${pH} flask holds 10 mL of colourless buffer.`, `pH ${pH} 錐形瓶中有 10 mL 無色的緩衝溶液。`),
      micro: view(tr(`The pH ${pH} flask: buffer only, waiting for the enzyme.`, `pH ${pH} 錐形瓶：只有緩衝溶液，等著加入酵素。`), {}),
      wrong: [
        ...others.map((o) => ({ if: `add:${o.buffer}>${flask}`, say: tr(`This flask is labelled pH ${pH}. It takes the buffer of the same pH.`, `這個錐形瓶標的是 pH ${pH}，要裝相同 pH 的緩衝溶液。`) })),
        { if: `add:${r.buffer}>*`, say: tr(`Put the pH ${pH} buffer in the flask labelled pH ${pH}.`, `pH ${pH} 緩衝溶液要倒進標著 pH ${pH} 的錐形瓶。`) },
        { if: 'add:extract>*', say: tr('Buffer first, so that the enzyme meets the right pH from the moment it goes in.', '先加緩衝溶液，酵素一加進去就處在正確的 pH。') },
        { if: 'add:h2o2>*', say: tr('Hydrogen peroxide goes in last. The buffer comes first.', '過氧化氫要最後才加。先加緩衝溶液。') },
      ],
    },
    {
      title: tr(`Add 2.0 mL of potato extract to the pH ${pH} flask and swirl`, `在 pH ${pH} 錐形瓶中加入 2.0 mL 馬鈴薯萃取液，搖晃均勻`),
      detail: prev
        ? tr(
            'Stir the extract, then take exactly 2.0 mL from the same batch as before: the amount of enzyme must not change from run to run.',
            '先把萃取液攪勻，再從同一批萃取液中準確吸取 2.0 mL：每次實驗的酵素量都不能改變。',
          )
        : tr(
            'Stir the extract before you take any, because it settles. Measure exactly 2.0 mL, swirl it into the buffer and leave it for a minute so that the enzyme takes up the pH of the buffer.',
            '萃取液會沉澱，吸取前要先攪勻。準確量取 2.0 mL，搖晃使它與緩衝溶液混合，再靜置一分鐘，讓酵素處在緩衝溶液的 pH 之下。',
          ),
      hints: [tr('The enzyme goes in before the substrate.', '酵素要比受質先加入。')],
      action: { type: 'add', reagent: 'extract', to: flask, amount: '2.0 mL' },
      effects: [
        { on: flask, set: { level: 0.15, color: EXTRACT, turbidity: 0.22, turbidityColor: C.potato }, over: 0.8 },
        { on: flask, set: { stir: 0.6 }, over: 0.3, delay: 0.7 },
        { on: flask, set: { stir: 0 }, over: 0.5, delay: 1.6 },
      ],
      observe: tr('The buffer turns faintly cloudy and cream-coloured. Nothing else happens yet.', '緩衝溶液變得略微混濁，呈淡乳黃色。目前沒有其他變化。'),
      micro: view(r.enzymeCaption, r.enzymes),
      wrong: [
        { if: 'add:h2o2>*', say: tr('Not yet. The moment hydrogen peroxide meets the enzyme the reaction starts, so it goes in last, when everything else is ready.', '還不行。過氧化氫一碰到酵素，反應就開始了，所以要等其他東西都準備好，最後才加。') },
        { if: 'add:extract>*', say: tr(`The extract goes into the pH ${pH} flask, the one that already holds its buffer.`, `萃取液要加進 pH ${pH} 錐形瓶，也就是已經裝好緩衝溶液的那一個。`) },
      ],
    },
    {
      title: tr(`Add 10 mL of hydrogen peroxide to the pH ${pH} flask and fit the bung at once`, `在 pH ${pH} 錐形瓶中加入 10 mL 過氧化氫，並立刻塞上瓶塞`),
      detail: prev
        ? tr(
            `First take the bung out of the pH ${prev.pH} flask and push the plunger back to 0 mL. Then pour in the hydrogen peroxide and push the bung in within a second or two.`,
            `先把瓶塞從 pH ${prev.pH} 錐形瓶上取下，並把活塞推回 0 mL。然後倒入過氧化氫，在一兩秒內把瓶塞塞緊。`,
          )
        : tr(
            'Check that the syringe reads 0 mL and that its plunger slides freely. Pour in the hydrogen peroxide and push the bung in within a second or two: oxygen made before the flask is sealed escapes and is not measured.',
            '先確認針筒的讀數是 0 mL，而且活塞能自由滑動。倒入過氧化氫，在一兩秒內把瓶塞塞緊：錐形瓶密封前產生的氧氣會逸散，無法被測量到。',
          ),
      hints: [tr('The substrate is the last thing to go in: it starts the reaction.', '受質是最後才加入的：它一加入，反應就開始。')],
      action: { type: 'add', reagent: 'h2o2', to: flask, amount: '10 mL' },
      effects: [
        ...(prev
          ? /** @type {import('../../src/types').Effect[]} */ ([
              { on: prev.tube, set: { visible: 0 }, over: 0.25 },
              { on: prev.flask, set: { stopper: 0, bubbles: prev.fizz * 0.3, foam: prev.froth[1] * 0.6 }, over: 0.4 },
              { on: 'syringe', set: { plunger: 0 }, over: 0.5 },
            ])
          : []),
        { on: flask, set: { level: 0.27, bubbles: r.fizz, foam: r.froth[0], foamColor: FROTH }, over: 0.7 },
        { on: flask, set: { stopper: 1 }, over: 0.2, delay: 0.7 },
        { on: tube, set: { visible: 1 }, over: 0.4, delay: 0.8 },
        { sfx: 'fizz', delay: 0.5 },
      ],
      observe: r.mixObserve,
      equation: '2H2O2(aq) -> 2H2O(l) + O2(g)',
      microAdd: { s: 16 },
      settle: 1.3,
      wrong: [{ if: 'add:h2o2>*', say: tr(`The hydrogen peroxide goes into the pH ${pH} flask, the one that holds buffer and extract.`, `過氧化氫要加進 pH ${pH} 錐形瓶，也就是已經裝有緩衝溶液和萃取液的那一個。`) }],
    },
    {
      title: tr(`Log the volume of oxygen at pH ${pH} for 60 s`, `記錄 pH ${pH} 時的氧氣體積 60 s`),
      detail: prev
        ? tr('The new curve is drawn on the same axes as the earlier ones, so you can compare them directly.', '新的曲線和之前的畫在同一組座標軸上，可以直接比較。')
        : tr('The data logger reads the syringe continuously. Watch the flask, the plunger and the curve in the **Graph** tab.', '數據記錄器會持續讀取針筒的體積。觀察錐形瓶、活塞，以及**圖表**分頁中的曲線。'),
      action: {
        type: 'timing',
        prompt: r.logPrompt,
        seconds: RUN,
        realSeconds: REAL,
        auto: true,
        recordAs: tr(`Time logged, pH ${pH}`, `pH ${pH} 的記錄時間`),
        during: [
          ...follow('syringe', (v) => ({ plunger: v }), (t) => fn(t) / VMAX, [0, 10, 20, 30, 45, RUN]),
          { on: flask, set: { bubbles: Number((r.fizz * (1 - fn(RUN) / VMAX)).toFixed(3)), foam: r.froth[1] }, ease: 'linear' },
        ],
        trace: { ...TRACE, name: `pH ${pH}`, color: r.color, fn, yRange: [0, 70], append: !!prev },
      },
      observe: r.logObserve,
      explain: r.logExplain,
      record: [
        { label: tr(`Oxygen in first 30 s, pH ${pH}`, `pH ${pH}：前 30 s 的氧氣體積`), value: r.v30, unit: 'mL' },
        { label: tr(`Oxygen after 60 s, pH ${pH}`, `pH ${pH}：60 s 後的氧氣體積`), value: v60, unit: 'mL' },
      ],
    },
  ];
}

const [ACID, NEUTRAL, ALKALINE] = RUNS;
const rate = (/** @type {Run} */ r) => r.v30 / T_RATE;
const f2 = (/** @type {number} */ x) => x.toFixed(2);

/** Results of the other groups in the class, who used the same extract with buffers in between: [pH, mL of oxygen in 30 s]. */
const CLASS = [[5, 25], [6, 36], [8, 37], [9, 31]];
/**
 * A smooth curve through all the points: the enzyme works only while one group in the active site has lost its
 * `H^+` (pK 4.7) and another still holds its own (pK 9.65).
 * @param {number} pH
 */
const smooth = (pH) => (38.3 / T_RATE) / (1 + 10 ** (4.7 - pH) + 10 ** (pH - 9.65));

export default defineExperiment({
  id: 'catalase-ph',
  title: tr('The effect of pH on the activity of catalase', 'pH 對過氧化氫酶活性的影響'),
  subtitle: tr('Collect the oxygen that potato catalase makes at pH 4, 7 and 10 and find the pH at which the enzyme works fastest.', '收集馬鈴薯的過氧化氫酶在 pH 4、7 和 10 時產生的氧氣，找出這種酵素作用最快的 pH。'),
  level: 'adv',
  field: 'biochem',
  topics: ['enzymes', 'kinetics', 'measurement'],
  minutes: 50,
  difficulty: 2,
  symbol: 'pH',
  objective: tr(
    'Measure the initial rate at which catalase in potato extract breaks down hydrogen peroxide in buffers of pH 4, 7 and 10, by collecting the oxygen in a gas syringe, and use a graph of rate against pH to find the optimum pH and explain it.',
    '用氣體針筒收集氧氣，測量馬鈴薯萃取液中的過氧化氫酶在 pH 4、7 和 10 的緩衝溶液中分解過氧化氫的初速率，再由反應速率對 pH 的關係圖找出最適 pH，並加以解釋。',
  ),
  theory: [
    tr(
      'Hydrogen peroxide is a toxic by-product of metabolism. Almost every cell that uses oxygen contains the enzyme **catalase**, which breaks it down to water and oxygen: `2H2O2 -> 2H2O + O2`. Potato tuber, liver and yeast are all rich sources. Catalase is one of the fastest enzymes known: a single molecule can break down millions of hydrogen peroxide molecules every second.',
      '過氧化氫是代謝產生的有毒副產物。幾乎所有利用氧氣的細胞都含有**過氧化氫酶**這種酵素，能把過氧化氫分解成水和氧氣：`2H2O2 -> 2H2O + O2`。馬鈴薯塊莖、肝臟和酵母菌都含有大量的過氧化氫酶。它是已知作用最快的酵素之一：單一個分子每秒就能分解數百萬個過氧化氫分子。',
    ),
    tr(
      'The oxygen is collected in a **gas syringe**, so the volume of gas made in a fixed time measures the rate. Here the rate is taken from the first 30 s of each run: **initial rate ≈ volume of oxygen in 30 s ÷ 30 s**, in mL s⁻¹ (1 mL = 1 cm³). The initial rate is used because only at the start is the substrate concentration known, and the same in every run.',
      '產生的氧氣用**氣體針筒**收集，所以固定時間內產生的氣體體積就代表反應速率。本實驗取每次反應最初的 30 s 來計算：**初速率 ≈ 30 s 內的氧氣體積 ÷ 30 s**，單位是 mL s⁻¹（1 mL = 1 cm³）。採用初速率，是因為只有在反應剛開始時，受質濃度才是已知的，而且每次實驗都相同。',
    ),
    tr(
      'An enzyme is a protein. The shape of its **active site**, and the charges inside it, depend on ionic bonds and hydrogen bonds between the R groups of its amino acids. Changing the pH changes the concentration of `H^+` ions, and with it which R groups are ionised (`-COO^-` or `-COOH`, `-NH3^+` or `-NH2`). The substrate then binds less well and fewer enzyme–substrate complexes form. Far from the optimum so many of these bonds are broken that the tertiary structure unfolds: the enzyme is **denatured**.',
      '酵素是蛋白質。**活化位**的形狀和其中的電荷，取決於胺基酸 R 基之間的離子鍵和氫鍵。pH 改變時，`H^+` 離子的濃度隨之改變，R 基的解離狀態（`-COO^-` 或 `-COOH`、`-NH3^+` 或 `-NH2`）也跟著改變。於是受質較難與活化位結合，形成的酵素–受質複合體變少。pH 偏離最適值太遠時，被破壞的鍵太多，三級結構因而瓦解：酵素**變性**了。',
    ),
    tr(
      'Every enzyme therefore has an **optimum pH** at which its rate is highest. To find it, the same reaction is run in **buffer solutions** of different pH. A buffer keeps the pH of a mixture almost constant when small amounts of acid or alkali are added. pH is the independent variable; the temperature and the volumes and concentrations of enzyme and substrate are kept the same.',
      '因此每種酵素都有一個反應速率最大的**最適 pH**。要找出它，就讓同一個反應在不同 pH 的**緩衝溶液**中進行。緩衝溶液在加入少量的酸或鹼時，能使混合液的 pH 幾乎保持不變。pH 是操縱變因；溫度以及酵素和受質的體積與濃度都要保持相同。',
    ),
  ],
  equations: ['2H2O2(aq) -> 2H2O(l) + O2(g)'],
  safety: [
    tr(
      'Hydrogen peroxide solution (10 volume, about 3 %) irritates the eyes and skin and bleaches clothing. Wear eye protection for the whole practical and rinse any splash off with plenty of water at once.',
      '過氧化氫溶液（10 體積，約 3 %）會刺激眼睛和皮膚，也會使衣物褪色。整個實驗過程都要戴護目鏡，被濺到時立刻用大量清水沖洗。',
    ),
    tr(
      'More concentrated hydrogen peroxide (20 volume and above) is an oxidiser and can burn the skin and eyes. Use only the diluted solution you are given; never take it from the stock bottle.',
      '濃度較高的過氧化氫（20 體積以上）是氧化劑，會灼傷皮膚和眼睛。只能使用發給你的稀釋溶液，絕對不可自行從原液瓶取用。',
    ),
    tr(
      'Oxygen builds up pressure in a sealed flask. Never put a bung in a flask of decomposing hydrogen peroxide unless its delivery tube leads to a gas syringe whose plunger moves freely, and use no more than 10 mL of 10 volume solution, so that the gas cannot overfill the 100 mL syringe.',
      '氧氣會使密閉錐形瓶內的壓力升高。裝著正在分解的過氧化氫的錐形瓶，除非瓶塞上的導管已接到活塞能自由滑動的氣體針筒，否則絕對不可塞上瓶塞；10 體積的溶液用量不可超過 10 mL，以免氣體超出 100 mL 針筒的容量。',
    ),
    tr(
      'The pH 4 buffer is acidic and the pH 10 buffer is alkaline: both irritate the eyes and skin. Rinse splashes off with water.',
      'pH 4 緩衝溶液呈酸性，pH 10 緩衝溶液呈鹼性：兩者都會刺激眼睛和皮膚。被濺到時用水沖洗。',
    ),
    tr(
      'Clamp the glass syringe horizontally so that the plunger cannot slide out and break. Plant extracts contain enzymes that can cause allergies: wipe up spills, taste nothing, and wash your hands at the end. Wash the used mixtures down the sink with plenty of water.',
      '玻璃針筒要水平夾好，以免活塞滑出摔破。植物萃取液含有可能引起過敏的酵素：濺出時要擦乾淨，任何東西都不可入口，實驗結束後要洗手。用過的混合液要用大量的水沖入水槽。',
    ),
  ],
  ppe: ['goggles', 'coat'],
  reagents: [
    { id: 'buf4', name: tr('Buffer solution, pH 4', 'pH 4 緩衝溶液'), color: C.water, form: 'solution', hazards: ['irritant'] },
    { id: 'buf7', name: tr('Buffer solution, pH 7', 'pH 7 緩衝溶液'), color: C.water, form: 'solution' },
    { id: 'buf10', name: tr('Buffer solution, pH 10', 'pH 10 緩衝溶液'), color: C.water, form: 'solution', hazards: ['irritant'] },
    { id: 'extract', name: tr('Potato extract (catalase)', '馬鈴薯萃取液（過氧化氫酶）'), color: 'rgba(233,223,174,0.8)', form: 'solution' },
    { id: 'h2o2', name: tr('Hydrogen peroxide', '過氧化氫'), formula: 'H2O2', conc: tr('10 vol (3 %)', '10 體積（3 %）'), color: C.water, form: 'solution', hazards: ['irritant'] },
    { id: 'water', name: tr('Deionised water', '去離子水'), formula: 'H2O', color: C.water, form: 'liquid' },
  ],
  scene: [
    { id: 'f4', kind: 'flask', x: 150, scale: 0.75, label: tr('pH 4 flask', 'pH 4 錐形瓶') },
    { id: 'f7', kind: 'flask', x: 275, scale: 0.75, label: tr('pH 7 flask', 'pH 7 錐形瓶') },
    { id: 'f10', kind: 'flask', x: 400, scale: 0.75, label: tr('pH 10 flask', 'pH 10 錐形瓶') },
    { id: 'syringe', kind: 'gasSyringe', x: 610, label: tr('Gas syringe', '氣體針筒'), props: { capacity: 100 } },
    { id: 't4', kind: 'tube', props: { from: 'f4', to: 'syringe' }, state: { visible: 0 } },
    { id: 't7', kind: 'tube', props: { from: 'f7', to: 'syringe' }, state: { visible: 0 } },
    { id: 't10', kind: 'tube', props: { from: 'f10', to: 'syringe' }, state: { visible: 0 } },
  ],
  micro: view(tr('The particle view follows the mixture in the flask you are working on.', '粒子示意圖顯示的是你正在操作的錐形瓶中的混合液。'), {}),
  steps: [
    ...run(ACID, null),
    {
      title: tr('Plan a fair comparison', '規劃公平的比較'),
      action: {
        type: 'choose',
        prompt: tr(
          'The next run is at pH 7. Which of these must be the same as in the pH 4 run, so that a change in rate can only be due to pH?',
          '下一次實驗在 pH 7 進行。下列哪些條件必須和 pH 4 那次相同，才能確定反應速率的改變只是 pH 造成的？',
        ),
        options: [
          tr('Only the volume of hydrogen peroxide', '只有過氧化氫的體積'),
          tr('The temperature, and the volume and concentration of both the potato extract and the hydrogen peroxide', '溫度，以及馬鈴薯萃取液和過氧化氫兩者的體積與濃度'),
          tr('The pH of the buffer', '緩衝溶液的 pH'),
          tr('The volume of oxygen collected', '收集到的氧氣體積'),
        ],
        answer: 1,
        feedback: [
          tr('That is one of them. What else changes how fast an enzyme works?', '這是其中之一。還有什麼會改變酵素作用的快慢？'),
          null,
          tr('pH is the one thing you change on purpose: the independent variable.', 'pH 正是你刻意改變的那一項：操縱變因。'),
          tr('The volume of oxygen is what you measure: the dependent variable.', '氧氣體積是你要測量的結果：應變變因。'),
        ],
      },
      explain: tr(
        'A higher temperature, more enzyme or more substrate would each raise the rate by itself. So every run uses 2.0 mL of the same batch of extract and 10 mL of the same hydrogen peroxide, all standing at the same room temperature.',
        '溫度較高、酵素較多或受質較多，各自都會使反應速率變大。所以每次實驗都使用同一批萃取液 2.0 mL 和同一瓶過氧化氫 10 mL，而且全都放在相同的室溫下。',
      ),
    },
    ...run(NEUTRAL, ACID),
    {
      title: tr('Decide which part of the curve to use', '決定要用曲線的哪一段'),
      detail: tr('Look at the pH 7 curve in the **Graph** tab.', '看看**圖表**分頁中 pH 7 的曲線。'),
      action: {
        type: 'choose',
        prompt: tr(
          'At pH 7 the syringe gained 38 mL in the first 30 s but only 24 mL in the next 30 s. Why is the rate worked out from the first 30 s?',
          '在 pH 7 時，針筒在最初 30 s 增加了 38 mL，接下來的 30 s 卻只增加 24 mL。為什麼要用最初的 30 s 來計算反應速率？',
        ),
        options: [
          tr('The gas syringe reads more accurately when it is nearly empty', '氣體針筒在幾乎全空時讀數比較準確'),
          tr('The enzyme is used up as the reaction goes on', '酵素會隨著反應進行而被消耗'),
          tr('Only at the start is the hydrogen peroxide concentration the same in every run; later it has fallen by a different amount in each flask', '只有在剛開始時，每次實驗的過氧化氫濃度才相同；之後各個錐形瓶中濃度下降的幅度並不一樣'),
          tr('The buffer stops working after 30 s', '緩衝溶液在 30 s 後就失去作用'),
        ],
        answer: 2,
        feedback: [
          tr('The scale of the syringe is equally good along its whole length.', '針筒上的刻度從頭到尾一樣準確。'),
          tr('An enzyme is a catalyst: it is not used up. Something else in the flask is.', '酵素是催化劑，不會被消耗。錐形瓶中被消耗的是另一種物質。'),
          null,
          tr('A buffer goes on working for as long as its two components are there.', '只要緩衝溶液的兩種成分都還在，它就能持續發揮作用。'),
        ],
      },
      explain: tr(
        'As substrate is used up, collisions with active sites become less frequent and the rate falls. A fast run loses its substrate sooner than a slow one, so later readings would compare flasks with different substrate concentrations as well as different pH.',
        '受質被消耗後，與活化位碰撞的頻率下降，反應速率也跟著變小。反應快的那一瓶，受質減少得比反應慢的那一瓶快，所以若用後段的讀數來比較，各瓶之間除了 pH 不同，受質濃度也不同。',
      ),
    },
    ...run(ALKALINE, NEUTRAL),
    {
      title: tr('Work out the initial rate at pH 7', '算出 pH 7 時的初速率'),
      hints: [tr('Use the volume of oxygen collected in the first 30 s at pH 7, from your data table.', '使用數據表中 pH 7 時最初 30 s 收集到的氧氣體積。')],
      action: {
        type: 'input',
        prompt: tr('Initial rate ≈ volume of oxygen in the first 30 s ÷ 30 s. What was the initial rate at pH 7, in mL per second?', '初速率 ≈ 最初 30 s 的氧氣體積 ÷ 30 s。pH 7 時的初速率是每秒多少 mL？'),
        answer: (d) => d['Oxygen in first 30 s, pH 7'] / T_RATE,
        tolerance: 0.03,
        unit: 'mL s^-1',
        solution: tr(
          `Initial rate = ${NEUTRAL.v30} mL ÷ 30 s = ${f2(rate(NEUTRAL))} mL s⁻¹. Strictly this is the mean rate over the first 30 s, a little below the rate at the very start, but it is measured in the same way at every pH.`,
          `初速率 = ${NEUTRAL.v30} mL ÷ 30 s = ${f2(rate(NEUTRAL))} mL s⁻¹。嚴格來說，這是最初 30 s 的平均速率，比反應一開始的速率略小，但每個 pH 都用相同的方法測量。`,
        ),
      },
      effects: [
        { on: 'f7', set: { bubbles: 0.08, foam: 0.2 }, over: 1.5 },
        { on: 'f10', set: { bubbles: 0.1 }, over: 1.5 },
      ],
      settle: 0.3,
    },
    {
      title: tr('Work out the initial rate at pH 10', '算出 pH 10 時的初速率'),
      action: {
        type: 'input',
        prompt: tr('In the same way, what was the initial rate at pH 10, in mL per second?', '用同樣的方法，pH 10 時的初速率是每秒多少 mL？'),
        answer: (d) => d['Oxygen in first 30 s, pH 10'] / T_RATE,
        tolerance: 0.03,
        unit: 'mL s^-1',
        solution: tr(
          `Initial rate = ${ALKALINE.v30} mL ÷ 30 s = ${f2(rate(ALKALINE))} mL s⁻¹, about a third of the rate at pH 7. At pH 4 it is ${ACID.v30} ÷ 30 = ${f2(rate(ACID))} mL s⁻¹.`,
          `初速率 = ${ALKALINE.v30} mL ÷ 30 s = ${f2(rate(ALKALINE))} mL s⁻¹，大約是 pH 7 時的三分之一。pH 4 時則是 ${ACID.v30} ÷ 30 = ${f2(rate(ACID))} mL s⁻¹。`,
        ),
      },
      explain: tr(
        'The **Graph** tab now shows initial rate against pH: your three runs, together with the results of other groups who used the same extract at pH 5, 6, 8 and 9.',
        '**圖表**分頁現在顯示初速率對 pH 的關係圖：包括你的三次實驗，以及其他組用同一批萃取液在 pH 5、6、8 和 9 測得的結果。',
      ),
      graph: {
        title: tr('Initial rate against pH', '初速率對 pH 的關係'),
        xLabel: tr('pH', 'pH'),
        yLabel: tr('initial rate / mL s⁻¹', '初速率 / mL s⁻¹'),
        xRange: [3, 11],
        yRange: [0, 1.5],
        series: [
          { name: tr('Smooth curve', '平滑曲線'), color: '#9aa5b1', mode: 'line', points: Array.from({ length: 71 }, (_, i) => /** @type {[number, number]} */ ([3.5 + i * 0.1, smooth(3.5 + i * 0.1)])) },
          { name: tr('Other groups', '其他組'), color: '#e08a1e', mode: 'points', points: CLASS.map(([pH, v]) => /** @type {[number, number]} */ ([pH, v / T_RATE])) },
          { name: tr('Your runs', '你的實驗'), color: '#1f7fd1', mode: 'points', points: RUNS.map((r) => /** @type {[number, number]} */ ([r.pH, rate(r)])) },
        ],
      },
    },
    {
      title: tr('Read the optimum pH from the graph', '從圖表讀出最適 pH'),
      detail: tr('Open the **Graph** tab.', '打開**圖表**分頁。'),
      action: {
        type: 'choose',
        prompt: tr('What does the graph of initial rate against pH show about catalase from potato?', '關於馬鈴薯的過氧化氫酶，初速率對 pH 的關係圖顯示了什麼？'),
        options: [
          tr('The rate keeps rising as the pH rises', 'pH 越高，反應速率一直增加'),
          tr('pH has no effect on the rate', 'pH 對反應速率沒有影響'),
          tr('The rate is highest at pH 4, where there are most `H^+` ions', 'pH 4 時 `H^+` 離子最多，反應速率也最大'),
          tr('The rate is highest at about pH 7 and falls away on both sides', '反應速率在 pH 7 左右最大，往兩側都下降'),
        ],
        answer: 3,
        feedback: [
          tr('Compare pH 7 with pH 10: the rate falls again on the alkaline side.', '比較 pH 7 和 pH 10：到了鹼性那一側，反應速率又下降了。'),
          tr('The rate at pH 7 is more than six times the rate at pH 4.', 'pH 7 時的反應速率是 pH 4 時的六倍以上。'),
          tr('The lowest rate of all was measured at pH 4.', '所有測得的反應速率中，pH 4 的最小。'),
          null,
        ],
      },
      explain: tr(
        'The optimum pH of potato catalase is about 7, with a broad top between pH 6 and 8, which matches the near-neutral conditions inside the cell where it works. Three points alone cannot place the peak exactly: that takes buffers at closer intervals and repeats at each pH.',
        '馬鈴薯過氧化氫酶的最適 pH 約為 7，在 pH 6 到 8 之間有一段寬而平的高峰，這與它在細胞內作用時接近中性的環境相符。只靠三個點無法準確定出高峰的位置：那需要間隔更小的緩衝溶液，而且每個 pH 都要重複實驗。',
      ),
    },
    {
      title: tr('Explain why a buffer was used', '解釋為什麼要用緩衝溶液'),
      action: {
        type: 'choose',
        prompt: tr('Each flask was given 10 mL of buffer rather than a few drops of acid or alkali. What does the buffer do?', '每個錐形瓶都加了 10 mL 緩衝溶液，而不是只滴幾滴酸或鹼。緩衝溶液的作用是什麼？'),
        options: [
          tr('It holds the mixture at the chosen pH throughout the run, even though other solutions are added to it', '即使加入了其他溶液，它也能讓混合液在整個實驗過程中維持在選定的 pH'),
          tr('It supplies extra substrate for the enzyme', '它為酵素提供額外的受質'),
          tr('It keeps the temperature of the mixture constant', '它使混合液的溫度保持不變'),
          tr('It speeds the reaction up so that the run can be short', '它使反應加快，讓實驗時間可以縮短'),
        ],
        answer: 0,
        feedback: [
          null,
          tr('The only substrate is hydrogen peroxide, and every flask had the same 10 mL of it.', '受質只有過氧化氫，而且每個錐形瓶中都是相同的 10 mL。'),
          tr('Temperature was controlled by keeping every solution at room temperature. A buffer controls something else.', '溫度是靠著讓所有溶液都處於室溫來控制的。緩衝溶液控制的是另一項條件。'),
          tr('At pH 4 and pH 10 the buffered runs were slow. Speed is not what a buffer is for.', '在 pH 4 和 pH 10 時，加了緩衝溶液的反應都很慢。緩衝溶液的用途並不是加快反應。'),
        ],
      },
      explain: tr(
        'A buffer contains a weak acid and its salt, which take up added `H^+` or `OH^-` ions. Potato extract and hydrogen peroxide solution are both slightly acidic: without a buffer they would shift the pH, and you would not know the pH at which each rate was measured.',
        '緩衝溶液含有弱酸和它的鹽類，能吸收外加的 `H^+` 或 `OH^-` 離子。馬鈴薯萃取液和過氧化氫溶液都略呈酸性：沒有緩衝溶液的話，它們會使 pH 偏移，你就無法確定每個反應速率是在什麼 pH 下測得的。',
      ),
    },
    {
      title: tr('Explain the shape of the graph', '解釋圖形的形狀'),
      action: {
        type: 'choose',
        prompt: tr('Why is catalase much less active at pH 4 and at pH 10 than at pH 7?', '為什麼過氧化氫酶在 pH 4 和 pH 10 時的活性比 pH 7 時低得多？'),
        options: [
          tr('The acidic and alkaline flasks contained less hydrogen peroxide', '酸性和鹼性的錐形瓶中，過氧化氫比較少'),
          tr('The changed `H^+` concentration alters the charges on R groups in the active site, so the substrate binds less well; at extreme pH the bonds that hold the tertiary structure break and the enzyme is denatured', '`H^+` 濃度改變，使活化位中 R 基的電荷跟著改變，受質因而較難結合；在極端的 pH 下，維持三級結構的鍵斷裂，酵素就變性了'),
          tr('Acid and alkali kill the enzyme, because enzymes are living things', '酸和鹼會殺死酵素，因為酵素是生物'),
          tr('`H^+` and `OH^-` ions react with the oxygen, so less gas reaches the syringe', '`H^+` 和 `OH^-` 離子會與氧氣反應，所以到達針筒的氣體變少'),
        ],
        answer: 1,
        feedback: [
          tr('Every flask received the same 10 mL of the same solution.', '每個錐形瓶加入的都是同一種溶液，而且同樣是 10 mL。'),
          null,
          tr('Enzymes are protein molecules, not organisms. They can be denatured, but they were never alive.', '酵素是蛋白質分子，不是生物。它們會變性，但從來就不是活的。'),
          tr('Oxygen does not react with dilute acid or alkali. Less gas was made in the first place.', '氧氣不會與稀酸或稀鹼反應。是一開始產生的氣體就比較少。'),
        ],
      },
      explain: tr(
        'Catalysis needs the ionisable groups in the active site in exactly the right state. Too many `H^+` ions and groups such as `-COO^-` gain one; too few and groups such as `-NH3^+` lose one. Either way fewer enzyme–substrate complexes form. A small shift is reversible, but at extreme pH ionic and hydrogen bonds throughout the protein break and the active site loses its shape for good.',
        '催化作用需要活化位中可解離的基團處於恰好正確的狀態。`H^+` 離子太多，`-COO^-` 這類基團會得到一個 `H^+`；太少，`-NH3^+` 這類基團會失去一個 `H^+`。兩種情況下形成的酵素–受質複合體都會變少。pH 稍微偏移造成的改變是可逆的，但在極端的 pH 下，整個蛋白質中的離子鍵和氫鍵都會斷裂，活化位的形狀就再也無法恢復。',
      ),
    },
  ],
  wrong: [
    { if: 'add:water>*', say: tr('Water cannot hold the pH of the mixture. Each flask takes 10 mL of its own buffer instead.', '水無法維持混合液的 pH。每個錐形瓶要加的是 10 mL 各自的緩衝溶液。') },
    { if: 'drag:*>*', say: tr('Nothing is poured from one flask into another here: each pH has its own flask.', '這個實驗不需要把一個錐形瓶的內容物倒進另一個：每個 pH 都有自己的錐形瓶。') },
    { if: 'tap:syringe', say: tr('Leave the plunger alone while gas is being collected: pushing or pulling it changes the reading.', '收集氣體時不要碰活塞：推它或拉它都會改變讀數。') },
  ],
  summary: [
    tr(
      'Catalase breaks hydrogen peroxide down to water and oxygen: `2H2O2 -> 2H2O + O2`. The volume of oxygen collected in the first 30 s gives the initial rate.',
      '過氧化氫酶把過氧化氫分解成水和氧氣：`2H2O2 -> 2H2O + O2`。由最初 30 s 收集到的氧氣體積，可以求出初速率。',
    ),
    tr(
      `Potato catalase worked fastest at about pH 7, its optimum pH: ${f2(rate(NEUTRAL))} mL s⁻¹, against ${f2(rate(ACID))} mL s⁻¹ at pH 4 and ${f2(rate(ALKALINE))} mL s⁻¹ at pH 10.`,
      `馬鈴薯的過氧化氫酶在 pH 7 左右作用最快，這就是它的最適 pH：初速率為 ${f2(rate(NEUTRAL))} mL s⁻¹，而 pH 4 時只有 ${f2(rate(ACID))} mL s⁻¹，pH 10 時只有 ${f2(rate(ALKALINE))} mL s⁻¹。`,
    ),
    tr(
      'Away from the optimum, the changed `H^+` concentration alters the ionisation of R groups in the active site, so fewer enzyme–substrate complexes form. At extreme pH the enzyme is denatured.',
      '偏離最適 pH 時，`H^+` 濃度的改變使活化位中 R 基的解離狀態改變，形成的酵素–受質複合體因而變少。在極端的 pH 下，酵素會變性。',
    ),
    tr(
      'A buffer held each mixture at its pH. Temperature and the volumes and concentrations of enzyme and substrate were kept the same, so that only the pH differed.',
      '緩衝溶液使每一瓶混合液維持在各自的 pH。溫度以及酵素和受質的體積與濃度都保持相同，所以各瓶之間只有 pH 不同。',
    ),
    tr(
      'Initial rates are compared because only at the start is the substrate concentration the same in every run.',
      '比較的是初速率，因為只有在反應剛開始時，每次實驗的受質濃度才相同。',
    ),
  ],
  cover: 8,
});
