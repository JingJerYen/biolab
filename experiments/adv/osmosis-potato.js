// @ts-check
import { defineExperiment, C, tr } from '../../src/define.js';

/**
 * One potato cylinder and the tube it soaks in. Masses in g, before and after 40 minutes.
 * `at` is where the cylinder stands on the tile, `grow` how full its outline is after soaking (it starts at FRESH),
 * `soln` names what is in the tube and `feel` is what the fingers notice when the cylinder comes out.
 */
const RUNS = [
  {
    k: 'A', conc: 0.0, m0: 2.71, m1: 2.87, color: C.water, at: -34, grow: 1.15,
    soln: tr('distilled water (0.0 M)', '蒸餾水（0.0 M）'),
    feel: tr('The cylinder feels firm and stiff.', '這根馬鈴薯條摸起來又硬又挺。'),
  },
  {
    k: 'B', conc: 0.3, m0: 2.68, m1: 2.67, color: C.sucrose, at: 0, grow: 1.11,
    soln: tr('0.3 M sucrose solution', '0.3 M 蔗糖溶液'),
    feel: tr('The cylinder feels much as it did at the start.', '這根馬鈴薯條摸起來和一開始差不多。'),
  },
  {
    k: 'C', conc: 0.6, m0: 2.74, m1: 2.53, color: C.sucrose, at: 34, grow: 1.04,
    soln: tr('0.6 M sucrose solution', '0.6 M 蔗糖溶液'),
    feel: tr('The cylinder is limp and bends easily.', '這根馬鈴薯條變軟了，很容易彎曲。'),
  },
];

const TILE_X = 230;
const BALANCE_X = 395;
const RACK_X = 615;
/** Height of the tile's top face above the bench, and of the balance pan. */
const TILE_Y = 9;
const PAN_Y = 52;
/** A cylinder is drawn as a narrow straight-sided vessel filled to this level with opaque potato. */
const FRESH = 1.11;
/** 20 mL of solution in a boiling tube; a cylinder dropped in raises it a little. */
const LEVEL = 0.48;

const g2 = (/** @type {number} */ m) => m.toFixed(2);
const r1 = (/** @type {number} */ x) => Math.round(x * 10) / 10;
const pct = (/** @type {number} */ m0, /** @type {number} */ m1) => ((m1 - m0) / m0) * 100;
/** +5.9 or −7.7, with a real minus sign, for the texts. */
const signed = (/** @type {number} */ x) => `${x < 0 ? '−' : '+'}${Math.abs(x).toFixed(1)}`;

/** Least-squares line through the points: gradient m and intercept c. @param {number[][]} pts */
function fit(pts) {
  const n = pts.length;
  const sx = pts.reduce((a, p) => a + p[0], 0);
  const sy = pts.reduce((a, p) => a + p[1], 0);
  const sxx = pts.reduce((a, p) => a + p[0] * p[0], 0);
  const sxy = pts.reduce((a, p) => a + p[0] * p[1], 0);
  const m = (n * sxy - sx * sy) / (n * sxx - sx * sx);
  return { m, c: (sy - m * sx) / n };
}

/** Where the best-fit line through the recorded percentage changes crosses zero. @param {Record<string, number>} d */
function isotonic(d) {
  const { m, c } = fit(RUNS.map((r) => [r.conc, d[`Change in mass, ${r.k}`]]));
  return -c / m;
}

// the numbers the texts quote, worked out the way the student works them out
const CHANGE = Object.fromEntries(RUNS.map((r) => [r.k, r1(pct(r.m0, r.m1))]));
const POINTS = /** @type {[number, number][]} */ (RUNS.map((r) => [r.conc, CHANGE[r.k]]));
const LINE = fit(POINTS);
const ISO = (-LINE.c / LINE.m).toFixed(2);
/** Water potential of a sucrose solution of that concentration at 20 °C, in kPa, to the nearest 10. */
const PSI = Math.round((Number(ISO) * 8.314 * 293) / 10) * 10;
const [, , RUN_C] = RUNS;

/** Weigh a fresh cylinder and put it into its tube. @param {typeof RUNS[number]} r */
function weighIn(r) {
  const { k } = r;
  const first = k === 'A';
  /** @type {import('../../src/types').Step[]} */
  const steps = [
    {
      title: tr(`Blot cylinder ${k} and put it on the balance`, `把馬鈴薯條 ${k} 吸乾，放到天平上`),
      detail: first
        ? tr('The three cylinders were cut from one potato with the same cork borer and trimmed to 50 mm, so they have the same surface area. Roll each one once on paper towel before it is weighed.',
          '三根馬鈴薯條取自同一顆馬鈴薯，用同一支打孔器切出，再修成 50 mm 長，所以表面積相同。秤重前，每一根都先在紙巾上滾一下。')
        : undefined,
      hints: first ? [tr('Nothing can be said about a change in mass without the mass before soaking.', '沒有浸泡前的質量，就無從談質量的變化。')] : undefined,
      action: { type: 'place', item: `cyl${k}`, at: 'balance', how: 'on' },
      effects: [{ on: 'balance', set: { reading: g2(r.m0) }, over: 0.3 }],
      wrong: [{ if: `drag:cyl${k}>*`, say: tr('Weigh the cylinder first. Without its starting mass the change cannot be worked out.', '先秤馬鈴薯條的質量。沒有初始質量，就算不出質量的變化。') }],
    },
    {
      title: tr(`Record the initial mass of cylinder ${k}`, `記錄馬鈴薯條 ${k} 的初始質量`),
      detail: first ? tr('Click the balance to read it.', '點一下天平讀取數值。') : undefined,
      action: { type: 'measure', item: 'balance' },
      record: [{ label: tr(`Initial mass, ${k}`, `${k} 的初始質量`), value: r.m0, unit: 'g' }],
      observe: tr(`Cylinder ${k} before soaking: ${g2(r.m0)} g.`, `馬鈴薯條 ${k} 浸泡前：${g2(r.m0)} g。`),
      wrong: [{ if: `drag:cyl${k}>*`, say: tr('Read the balance before the cylinder leaves it: click the balance to record the mass.', '馬鈴薯條離開天平前要先讀數：點一下天平，記錄質量。') }],
    },
    {
      title: tr(`Put cylinder ${k} into tube ${k}: ${r.soln}`, `把馬鈴薯條 ${k} 放進試管 ${k}：${r.soln}`),
      detail: first
        ? tr('Each tube holds 20 mL of solution, enough to cover the cylinder completely. Note the time: every cylinder must soak for the same length of time.',
          '每支試管裝有 20 mL 溶液，足以完全蓋過馬鈴薯條。記下時間：每一根的浸泡時間都要相同。')
        : undefined,
      action: { type: 'place', item: `cyl${k}`, at: `tube${k}`, how: 'in' },
      effects: [
        { on: 'balance', set: { reading: '0.00' }, over: 0.2 },
        { on: `tube${k}`, set: { level: LEVEL + 0.06 }, over: 0.5 },
        { sfx: 'plop' },
      ],
      observe: tr('The solution rises a little and covers the whole cylinder.', '液面略微上升，整根馬鈴薯條都浸在溶液裡。'),
      wrong: [{
        if: `drag:cyl${k}>tube*`,
        say: tr(`Cylinder ${k} belongs in tube ${k}. In another tube its masses would be plotted against the wrong concentration.`, `馬鈴薯條 ${k} 要放進試管 ${k}。放到別支試管，它的質量就會對應到錯誤的濃度。`),
      }],
    },
  ];
  return steps;
}

/** Take a soaked cylinder out, weigh it again and put it back on the tile. @param {typeof RUNS[number]} r */
function weighOut(r) {
  const { k } = r;
  // from the balance pan back to the cylinder's own place on the tile
  const dx = TILE_X + r.at - BALANCE_X;
  /** @type {import('../../src/types').Step[]} */
  const steps = [
    {
      title: tr(`Lift cylinder ${k} out, blot it and put it on the balance`, `取出馬鈴薯條 ${k}，吸乾後放到天平上`),
      detail: k === 'A'
        ? tr('Use forceps, and roll the cylinder once on paper towel exactly as you did before the first weighing.', '用鑷子夾出，在紙巾上滾一下，做法要和第一次秤重前完全一樣。')
        : undefined,
      action: { type: 'place', item: `cyl${k}`, at: 'balance', how: 'on' },
      effects: [
        { on: 'balance', set: { reading: g2(r.m1) }, over: 0.3 },
        { on: `tube${k}`, set: { level: LEVEL }, over: 0.4 },
      ],
      observe: r.feel,
    },
    {
      title: tr(`Record the final mass of cylinder ${k}`, `記錄馬鈴薯條 ${k} 的最終質量`),
      detail: tr('Once the mass is written down the cylinder goes back on the tile.', '記下質量後，把馬鈴薯條放回白瓷磚上。'),
      action: { type: 'measure', item: 'balance' },
      effects: [
        { on: `cyl${k}`, set: { dy: -34 }, over: 0.25, delay: 0.5 },
        { on: `cyl${k}`, set: { dx }, over: 0.45, delay: 0.75 },
        { on: `cyl${k}`, set: { dy: PAN_Y - TILE_Y }, over: 0.25, delay: 1.2 },
        { on: 'balance', set: { reading: '0.00' }, over: 0.2, delay: 0.7 },
      ],
      record: [{ label: tr(`Final mass, ${k}`, `${k} 的最終質量`), value: r.m1, unit: 'g' }],
      observe: tr(`Cylinder ${k} after soaking: ${g2(r.m1)} g. Before, it was ${g2(r.m0)} g.`, `馬鈴薯條 ${k} 浸泡後：${g2(r.m1)} g。浸泡前是 ${g2(r.m0)} g。`),
    },
  ];
  return steps;
}

export default defineExperiment({
  id: 'osmosis-potato',
  title: tr('Osmosis in potato tissue', '馬鈴薯組織的滲透作用'),
  subtitle: tr('Weigh potato cylinders before and after soaking in sucrose solutions and find the concentration at which there is no net movement of water.', '把馬鈴薯條泡在不同濃度的蔗糖溶液中，比較浸泡前後的質量，找出水分沒有淨移動的濃度。'),
  level: 'adv',
  field: 'physiology',
  topics: ['osmosis', 'transport', 'measurement', 'plants'],
  minutes: 60,
  difficulty: 2,
  symbol: 'Os',
  objective: tr(
    'Measure the percentage change in mass of potato cylinders soaked in 0.0, 0.3 and 0.6 mol/L sucrose, find the concentration that is isotonic with the tissue, and relate it to the water potential of the potato cells.',
    '測量馬鈴薯條浸泡在 0.0、0.3 和 0.6 mol/L 蔗糖溶液後的質量變化百分率，找出與組織等張的濃度，並說明它與馬鈴薯細胞水勢的關係。'),
  theory: [
    tr('**Osmosis** is the net movement of water molecules through a partially permeable membrane, from a region of higher **water potential** to a region of lower water potential. Pure water has the highest water potential, 0 kPa. Dissolving a solute such as sucrose makes it more negative.',
      '**滲透作用**是水分子通過選擇性通透膜的淨移動，方向是從**水勢**（水分潛勢）高的一側移向水勢低的一側。純水的水勢最高，為 0 kPa。溶入蔗糖等溶質後，水勢會變得更負。'),
    tr('Every potato cell is enclosed by such a membrane. In a solution more dilute than the cell contents (**hypotonic**) water enters, the cell presses against its wall and becomes **turgid**, and the tissue gains mass. In a more concentrated solution (**hypertonic**) water leaves, the cell becomes **flaccid** and may **plasmolyse**, and the tissue loses mass.',
      '每個馬鈴薯細胞都被這樣的膜包住。在比細胞內液稀的溶液（**低張溶液**）中，水進入細胞，細胞膨脹並頂住細胞壁，變得**堅挺**，組織的質量增加。在較濃的溶液（**高張溶液**）中，水離開細胞，細胞變得**萎軟**，甚至發生**質壁分離**，組織的質量減少。'),
    tr('At one concentration there is no net movement of water. That solution is **isotonic** with the tissue: its water potential equals that of the potato cells. On a graph of percentage change in mass against concentration it is where the best-fit line crosses zero.',
      '在某一個濃度下，水分沒有淨移動。這個溶液與組織**等張**：它的水勢等於馬鈴薯細胞的水勢。在質量變化百分率對濃度的圖上，它就是最適直線通過零的位置。'),
    tr('No two cylinders start with exactly the same mass, so the results are compared as **percentage change in mass** = (final mass − initial mass) ÷ initial mass × 100. Concentrations are in mol/L, written M on the tube labels.',
      '沒有兩根馬鈴薯條的初始質量完全相同，所以用**質量變化百分率**來比較結果：質量變化百分率 = （最終質量 − 初始質量）÷ 初始質量 × 100。濃度的單位是 mol/L，在試管標籤上寫成 M。'),
  ],
  safety: [
    tr('The cork borer and the scalpel are sharp. Cut on a white tile: press the borer straight down onto the tile, never towards the hand that holds the potato, and cut away from your fingers.',
      '打孔器和解剖刀都很鋒利。要在白瓷磚上切：打孔器垂直往下壓向瓷磚，絕不可朝向扶著馬鈴薯的手；下刀方向要遠離手指。'),
    tr('Push the cylinder out of the borer with the rod supplied, not with a finger. Never leave a scalpel loose on the bench: hand it back as soon as the cylinders are trimmed.',
      '用附的推桿把馬鈴薯條從打孔器中推出，不要用手指。解剖刀不可隨手放在桌上：修好馬鈴薯條後立刻交回。'),
    tr('Do not eat or taste the potato or the solutions. Wipe up spilt sucrose solution at once: it leaves the bench and the floor sticky and slippery.',
      '不可食用或品嚐馬鈴薯和溶液。蔗糖溶液灑出來要立刻擦乾：它會讓桌面和地板又黏又滑。'),
    tr('Keep the boiling tubes in the rack so that they cannot roll off the bench, and report any broken glass.', '大試管要放在試管架上，以免滾落桌面；玻璃破裂時要立刻報告。'),
  ],
  ppe: ['coat'],
  reagents: [],
  scene: [
    { id: 'tile', kind: 'tile', x: TILE_X, label: tr('White tile', '白瓷磚'), props: { slots: 1 } },
    { id: 'balance', kind: 'balance', x: BALANCE_X, label: tr('Balance', '天平'), state: { reading: '0.00', unit: 'g' } },
    { id: 'rack', kind: 'rack', x: RACK_X, props: { slots: 5 } },
    ...RUNS.map((r, i) => ({
      id: `tube${r.k}`, kind: /** @type {'boilingTube'} */ ('boilingTube'), on: 'rack', label: tr(`Tube ${r.k}`, `試管 ${r.k}`),
      props: { slot: i * 2 }, state: { level: LEVEL, color: r.color, label: `${r.k}: ${r.conc.toFixed(1)} M` },
    })),
    // the cylinders stand on the tile; their short caption (A, B, C) always takes the second row
    ...RUNS.map((r) => ({
      id: `cyl${r.k}`, kind: /** @type {'cuvette'} */ ('cuvette'), x: TILE_X + r.at, y: TILE_Y, label: tr(`Cylinder ${r.k}`, `馬鈴薯條 ${r.k}`),
      props: { labelRow: 1 }, state: { level: FRESH, color: C.potato, label: r.k },
    })),
  ],
  steps: [
    ...RUNS.flatMap(weighIn),
    {
      title: tr('Leave the cylinders in the solutions for 40 minutes', '讓馬鈴薯條在溶液中浸泡 40 分鐘'),
      detail: tr('Osmosis is slow. The cylinders need long enough for a change in mass that the balance can measure, and the same time in every tube.', '滲透作用進行得很慢。浸泡時間要夠長，質量的變化才大到天平量得出來；而且每支試管的時間都要一樣。'),
      action: { type: 'wait', label: tr('Wait 40 minutes', '等待 40 分鐘') },
      effects: RUNS.filter((r) => r.grow !== FRESH).map((r) => ({ on: `cyl${r.k}`, set: { level: r.grow }, over: 2.4 })),
      observe: tr('Through the glass very little seems to have changed. The balance will show what has happened.', '隔著玻璃看，幾乎看不出什麼變化。發生了什麼事，要靠天平來告訴你。'),
    },
    {
      title: tr('Decide how to treat the cylinders before reweighing', '想一想：重新秤重前要怎麼處理馬鈴薯條'),
      action: {
        type: 'choose',
        prompt: tr('Each cylinder is rolled gently on paper towel before it goes back on the balance. Why?', '每根馬鈴薯條放回天平前，都要先在紙巾上輕輕滾一下。為什麼？'),
        options: [
          tr('To squeeze out the water that entered the cells', '把進入細胞的水擠出來'),
          tr('To remove the solution clinging to its surface, which would otherwise be weighed as part of the cylinder', '去掉附著在表面的溶液，否則這些溶液會被當成馬鈴薯條的一部分一起秤進去'),
          tr('To stop osmosis, so that the mass no longer changes', '讓滲透作用停止，質量就不會再改變'),
          tr('To bring the cylinder back to room temperature', '讓馬鈴薯條回到室溫'),
        ],
        answer: 1,
        feedback: [
          tr('Squeezing would force water out of the tissue and make the result too low. Blot gently, and the same way every time.', '用力擠會把組織裡的水壓出來，使結果偏低。要輕輕吸乾，而且每次的做法都一樣。'),
          null,
          tr('Osmosis stops because the cylinder is out of the solution, not because it is blotted.', '滲透作用停止，是因為馬鈴薯條已經離開溶液，不是因為吸乾。'),
          tr('The tubes stood at room temperature all the time. Think about what is still on the surface of the cylinder.', '試管一直放在室溫下。想想馬鈴薯條的表面還留著什麼。'),
        ],
      },
      explain: tr('Liquid on the surface is not part of the tissue: left on, it makes the final mass too high. Pressing hard squeezes water out of the cells and makes it too low. Blot every cylinder gently and for the same time.',
        '表面的液體不屬於組織：留著它，最終質量會偏高。用力壓又會把細胞裡的水擠出來，使質量偏低。每一根都要輕輕吸乾，而且時間相同。'),
    },
    ...RUNS.flatMap(weighOut),
    {
      title: tr('Explain what happened to cylinder C', '解釋馬鈴薯條 C 發生了什麼事'),
      action: {
        type: 'choose',
        prompt: tr(`In 0.6 M sucrose cylinder C went from ${g2(RUN_C.m0)} g to ${g2(RUN_C.m1)} g and became limp. Why?`, `在 0.6 M 蔗糖溶液中，馬鈴薯條 C 從 ${g2(RUN_C.m0)} g 變成 ${g2(RUN_C.m1)} g，而且變軟了。為什麼？`),
        options: [
          tr('Sucrose diffused out of the potato cells into the solution', '蔗糖從馬鈴薯細胞擴散到溶液中'),
          tr('Water entered the cells by osmosis until they burst and their contents leaked out', '水藉由滲透作用進入細胞，直到細胞脹破、內容物流出'),
          tr('Water left the cells by osmosis, because the solution outside had a lower water potential than the cell contents', '水藉由滲透作用離開細胞，因為外面溶液的水勢比細胞內液低'),
          tr('The cells used up their stored starch in respiration', '細胞行呼吸作用，把儲存的澱粉用掉了'),
        ],
        answer: 2,
        feedback: [
          tr('The solution outside holds far more sucrose than the cells do, and sucrose does not cross the cell membrane freely. What can cross it?', '外面溶液的蔗糖比細胞內多得多，而且蔗糖無法自由通過細胞膜。什麼物質可以通過？'),
          tr('A cell wall keeps a plant cell from bursting, and taking in water would have made the cylinder heavier, not lighter.', '植物細胞有細胞壁，不會脹破；而且吸水應該使馬鈴薯條變重，而不是變輕。'),
          null,
          tr('Forty minutes of respiration uses far too little starch for this balance to detect, and it would not explain why cylinder A gained mass.', '40 分鐘的呼吸作用消耗的澱粉極少，這台天平量不出來；而且這也無法解釋馬鈴薯條 A 為什麼變重。'),
        ],
      },
      explain: tr('0.6 M sucrose has a lower (more negative) water potential than the cell contents, so there was a net movement of water out of the cells. They lost turgor: the cylinder went limp and its mass fell. In distilled water the gradient runs the other way, and cylinder A gained mass and became stiff.',
        '0.6 M 蔗糖溶液的水勢比細胞內液低（更負），所以水有淨移動，離開細胞。細胞失去膨壓：馬鈴薯條變軟，質量減少。在蒸餾水中，水勢梯度的方向相反，所以馬鈴薯條 A 質量增加，並變得堅挺。'),
    },
    {
      title: tr('Calculate the percentage change in mass of cylinder C', '計算馬鈴薯條 C 的質量變化百分率'),
      hints: [tr('Divide the change by the initial mass, not by the final mass. A loss must come out negative.', '要把質量的變化除以初始質量，不是除以最終質量。質量減少時，結果應該是負數。')],
      action: {
        type: 'input',
        prompt: tr('Percentage change in mass = (final mass − initial mass) ÷ initial mass × 100. Work it out for cylinder C from the Data tab. Enter a loss as a negative number.',
          '質量變化百分率 = （最終質量 − 初始質量）÷ 初始質量 × 100。用「數據」分頁中的數值算出馬鈴薯條 C 的結果。質量減少時請輸入負數。'),
        answer: (d) => pct(d['Initial mass, C'], d['Final mass, C']),
        unit: '%',
        solution: tr(
          `(${g2(RUN_C.m1)} − ${g2(RUN_C.m0)}) ÷ ${g2(RUN_C.m0)} × 100 = ${signed(CHANGE.C)} %. In the same way cylinder A changed by ${signed(CHANGE.A)} % and cylinder B by ${signed(CHANGE.B)} %.`,
          `（${g2(RUN_C.m1)} − ${g2(RUN_C.m0)}）÷ ${g2(RUN_C.m0)} × 100 = ${signed(CHANGE.C)} %。用同樣的方法，馬鈴薯條 A 的變化是 ${signed(CHANGE.A)} %，馬鈴薯條 B 是 ${signed(CHANGE.B)} %。`),
      },
      record: RUNS.map((r) => ({
        label: tr(`Change in mass, ${r.k}`, `${r.k} 的質量變化百分率`),
        value: (/** @type {Record<string, any>} */ v, /** @type {Record<string, number>} */ d) => r1(pct(d[`Initial mass, ${r.k}`], d[`Final mass, ${r.k}`])),
        unit: '%',
      })),
      graph: {
        title: tr('Mass change against concentration', '質量變化與濃度的關係'),
        xLabel: tr('Sucrose concentration / mol/L', '蔗糖濃度 / mol/L'),
        yLabel: tr('Change in mass / %', '質量變化 / %'),
        xRange: [-0.04, 0.7],
        yRange: [-10, 10],
        series: [
          { points: [[-0.1, 0], [0.8, 0]], mode: 'line', color: '#7d8a96' },
          { points: POINTS, mode: 'points', fit: true, color: '#d81b78' },
        ],
      },
    },
    {
      title: tr('Read the isotonic concentration off the graph', '從圖上讀出等張濃度'),
      detail: tr('Open the **Graph** tab: percentage change in mass is plotted against sucrose concentration, with a best-fit line through the three points.', '打開**圖表**分頁：圖中是質量變化百分率對蔗糖濃度的關係，並畫出通過三個點的最適直線。'),
      hints: [tr('Find where the dashed best-fit line meets the horizontal line at 0 %, then read straight down to the concentration axis.', '找出虛線（最適直線）與 0 % 水平線的交點，再垂直往下讀出濃度軸上的數值。')],
      action: {
        type: 'input',
        prompt: tr('At what sucrose concentration does the best-fit line cross 0 % change in mass?', '最適直線在哪一個蔗糖濃度通過質量變化 0 % 的位置？'),
        answer: isotonic,
        tolerance: 0.1,
        unit: 'mol/L',
        solution: tr(
          `The line falls from about ${signed(LINE.c)} % at 0.0 mol/L to about ${signed(LINE.m * 0.6 + LINE.c)} % at 0.6 mol/L and crosses zero at about ${ISO} mol/L. A cylinder in that solution would neither gain nor lose mass.`,
          `直線從 0.0 mol/L 時的約 ${signed(LINE.c)} % 下降到 0.6 mol/L 時的約 ${signed(LINE.m * 0.6 + LINE.c)} %，在大約 ${ISO} mol/L 處通過零。泡在這種溶液裡的馬鈴薯條，質量不增也不減。`),
      },
      record: [{ label: tr('Isotonic concentration', '等張濃度'), value: (v, d) => Number(isotonic(d).toFixed(2)), unit: 'mol/L' }],
    },
    {
      title: tr('Say what the isotonic concentration tells you', '說明等張濃度代表的意義'),
      action: {
        type: 'choose',
        prompt: tr(`In about ${ISO} mol/L sucrose the potato tissue would neither gain nor lose mass. What does that tell you?`, `在大約 ${ISO} mol/L 的蔗糖溶液中，馬鈴薯組織的質量不增也不減。這說明了什麼？`),
        options: [
          tr('The water potential of the potato cells equals the water potential of that sucrose solution', '馬鈴薯細胞的水勢等於該蔗糖溶液的水勢'),
          tr('No water molecules cross the cell membranes at that concentration', '在這個濃度下，沒有水分子通過細胞膜'),
          tr('The cell sap contains exactly that concentration of sucrose', '細胞液中的蔗糖濃度恰好就是這個數值'),
          tr('Every cell in the tissue is plasmolysed', '組織中的每個細胞都發生了質壁分離'),
        ],
        answer: 0,
        feedback: [
          null,
          tr('Water molecules still cross in both directions. The two rates are equal, so there is no net movement.', '水分子仍然雙向通過細胞膜。兩個方向的速率相等，所以沒有淨移動。'),
          tr('The cells hold many solutes, most of them not sucrose, and the cell wall also presses on the contents. Only the overall water potential has to match.', '細胞裡有許多種溶質，大部分不是蔗糖；細胞壁對內容物也有壓力。需要相等的只是整體的水勢。'),
          tr('Plasmolysis needs a solution more concentrated than this one. Here the cells have neither gained nor lost water.', '要發生質壁分離，溶液必須比這個濃度更濃。在這裡，細胞既沒有吸水也沒有失水。'),
        ],
      },
      explain: tr(
        `No net osmosis means no water potential gradient, so the tissue has the same water potential as ${ISO} mol/L sucrose: about −${PSI} kPa at 20 °C. Water molecules still cross the membranes, in both directions at the same rate.`,
        `沒有淨滲透，表示沒有水勢梯度，所以組織的水勢與 ${ISO} mol/L 蔗糖溶液相同：在 20 °C 時約為 −${PSI} kPa。水分子仍然通過細胞膜，只是兩個方向的速率相同。`),
    },
    {
      title: tr('Justify comparing percentage changes', '說明為什麼用百分率來比較'),
      action: {
        type: 'choose',
        prompt: tr('Why are the results compared as percentage change in mass rather than as change in grams?', '為什麼用質量變化百分率來比較結果，而不直接用質量變化的克數？'),
        options: [
          tr('A percentage has no unit, so the error of the balance cancels out', '百分率沒有單位，所以天平的誤差會互相抵消'),
          tr('It turns every change into a positive number', '這樣每個變化量都會變成正數'),
          tr('It corrects for a cylinder that was not blotted', '這樣可以修正沒有吸乾的馬鈴薯條'),
          tr('The cylinders did not start with the same mass, and a larger cylinder gains or loses more grams in the same solution', '各根馬鈴薯條的初始質量並不相同；在同一種溶液中，較大的一根增加或減少的克數也較多'),
        ],
        answer: 3,
        feedback: [
          tr('The uncertainty of each weighing is still there. Think about what differs between the cylinders before they are soaked.', '每次秤重的不確定度仍然存在。想想這些馬鈴薯條在浸泡前有什麼不同。'),
          tr('Cylinder C still comes out negative. The sign is what shows which way the water moved.', '馬鈴薯條 C 的結果仍然是負數。正負號正好顯示水往哪個方向移動。'),
          tr('No calculation can remove liquid that was weighed by mistake. Think about what differs between the cylinders before they are soaked.', '被誤秤進去的液體，用什麼算法都去不掉。想想這些馬鈴薯條在浸泡前有什麼不同。'),
          null,
        ],
      },
      explain: tr(
        `Cylinder C started ${g2(RUN_C.m0 - RUNS[1].m0)} g heavier than cylinder B. Dividing each change by the starting mass puts all three on the same scale, so they can be plotted on one graph.`,
        `馬鈴薯條 C 一開始就比馬鈴薯條 B 重 ${g2(RUN_C.m0 - RUNS[1].m0)} g。把每個變化量除以初始質量，三根馬鈴薯條就有了相同的比較基準，可以畫在同一張圖上。`),
    },
  ],
  wrong: [
    { if: 'drag:tube*>*', say: tr('Leave the boiling tubes in the rack. Only the potato cylinders are moved.', '大試管留在試管架上。要移動的只有馬鈴薯條。') },
  ],
  summary: [
    tr('Water moves by osmosis from a higher to a lower water potential: into the tissue in a dilute solution (mass rises, cells turgid) and out of it in a concentrated one (mass falls, cells flaccid).',
      '水藉由滲透作用從水勢高處移向水勢低處：在稀溶液中進入組織（質量增加，細胞膨脹堅挺），在濃溶液中離開組織（質量減少，細胞萎軟）。'),
    tr(`The best-fit line of percentage change in mass against concentration crosses zero at the isotonic concentration, here about ${ISO} mol/L. There the water potential of the solution equals that of the potato cells.`,
      `質量變化百分率對濃度的最適直線，在等張濃度處通過零，這次大約是 ${ISO} mol/L。此時溶液的水勢等於馬鈴薯細胞的水勢。`),
    tr('Blot gently and in the same way before every weighing, and compare percentage changes so that cylinders of different starting mass can share one graph.',
      '每次秤重前都要用同樣的方式輕輕吸乾；用質量變化百分率來比較，初始質量不同的馬鈴薯條才能畫在同一張圖上。'),
    tr('Keep everything else the same: one potato, one borer and one length, the same volume of solution, time and temperature. More concentrations and repeats at each one make the intercept more reliable.',
      '其他條件都要保持相同：同一顆馬鈴薯、同一支打孔器、同樣的長度，以及相同的溶液體積、時間和溫度。增加濃度的組數，並在每個濃度重複實驗，求出的交點會更可靠。'),
  ],
  cover: 9,
});
