// @ts-check
import { defineExperiment, C, tr } from '../../src/define.js';

/** Fill heights of a test tube: 2 mL of sample, 4 mL once an equal volume of reagent is in, 5 drops in a dry tube. */
const TWO_ML = 0.2;
const FOUR_ML = 0.4;
const FIVE_DROPS = 0.06;

const ALBUMEN = 'rgba(238,234,206,0.42)';
const ALBUMEN_BLUE = 'rgba(150,188,232,0.5)';
const BRICK = '#b0452a';
const IN_ETHANOL = 'rgba(240,234,190,0.26)';
const CURD = '#f2f0e6';
// Food X is opaque and white, so every test colour on it is seen mixed with white.
const X_IODINE = 'rgba(240,226,176,0.94)';
const X_BLUE = 'rgba(156,198,232,0.95)';
const X_GREEN = 'rgba(176,200,150,0.95)';
const X_YELLOW = 'rgba(228,204,116,0.96)';
const X_ORANGE = 'rgba(226,146,66,0.97)';
const X_ALKALI = 'rgba(244,242,230,0.9)';
const X_LILAC = 'rgba(190,164,222,0.95)';

const TUBES = ['tS', 'tG', 'tW', 'tP', 'tO', 'tWa', 'tX1', 'tX2', 'tX3', 'tX4', 'tWb'];
/** The three tubes of the Benedict's test, the only ones that go into the water bath. */
const HEATED = ['tG', 'tW', 'tX2'];

/**
 * A test tube in a rack. `tag` is the short caption drawn under it, `label` its name in hints and feedback.
 * `of` says where it stands once it is in the water bath: (slot - (of - 1) / 2) × 46 units from the middle.
 * @param {string} id @param {string} rack @param {number} slot @param {string} label @param {string} tag
 * @param {Partial<import('../../src/types').ItemState>} state @param {number} [of]
 * @returns {import('../../src/types').ItemDef}
 */
const tube = (id, rack, slot, label, tag, state, of) => ({
  id, kind: 'testTube', on: rack, label, props: of ? { slot, of } : { slot }, state: { label: tag, ...state },
});

/**
 * A flick of the base of the tube to mix what has just gone in.
 * @param {string} id @param {number} [delay]
 * @returns {import('../../src/types').Effect[]}
 */
const flick = (id, delay = 0.7) => [
  { on: id, set: { stir: 0.8 }, over: 0.25, delay },
  { on: id, set: { stir: 0 }, over: 0.6, delay: delay + 0.7 },
];

/**
 * Benedict's solution goes into a tube, 2 mL to the 2 mL of sample.
 * @param {string} id @param {string} title @param {string} mixed colour of the mixture
 * @param {Partial<import('../../src/types').Step>} rest
 * @returns {import('../../src/types').Step}
 */
const addBenedict = (id, title, mixed, rest) => ({
  title,
  action: { type: 'add', reagent: 'benedict', to: id, amount: '2 mL' },
  effects: [{ on: id, set: { level: FOUR_ML, color: mixed }, over: 0.9 }, ...flick(id, 1)],
  wrong: HEATED.map((tubeId) => ({ if: `drag:${tubeId}>bath`, say: tr("Add Benedict's solution to all three tubes first. They go into the bath together, so that each is heated for the same time.", '先把本氏液加進三支試管。它們要一起放入水浴，這樣每支試管的加熱時間才會相同。') })),
  ...rest,
});

/**
 * A tube is stood in the water bath.
 * @param {string} id @param {string} title @param {Partial<import('../../src/types').Step>} rest
 * @returns {import('../../src/types').Step}
 */
const toBath = (id, title, rest) => ({
  title,
  action: { type: 'place', item: id, at: 'bath' },
  effects: [{ on: id, set: { temp: 80 }, over: 1.6 }],
  settle: 1,
  ...rest,
});

/**
 * Particle view of Benedict's test: a reducing sugar turns two copper(II) ions into copper(I) oxide.
 * @param {string} caption @param {number} p @param {number} speed
 * @returns {import('../../src/types').MicroDef}
 */
const benedictView = (caption, p, speed) => ({
  caption,
  speed,
  species: {
    cu: { label: 'Cu^2+', color: '#3f8cff', r: 10 },
    rs: { label: tr('glucose', '葡萄糖'), color: '#f2d27a', r: 15 },
    ox: { label: tr('oxidised', '已氧化'), color: '#ff9d8a', r: 15 },
    cu2o: { label: 'Cu2O', color: BRICK, r: 13 },
  },
  init: { cu: 12, rs: 7 },
  rules: [{ a: 'rs', b: 'cu', also: 'cu', out: ['ox', 'cu2o'], p }],
  sink: ['cu2o'],
});

// Which tubes each reagent belongs in. Anything else is a mix-up worth a specific message.
const USES = [
  { reagent: 'iodine', tubes: ['tS', 'tX1'], say: tr('Iodine solution is the test for starch. It belongs in the starch tube and in tube 1 of food X, nowhere else.', '碘液是用來檢測澱粉的，只加在澱粉試管和 X1 試管，不加在別處。') },
  { reagent: 'benedict', tubes: HEATED, say: tr("Benedict's solution is the test for reducing sugars. It belongs in the glucose tube, the control tube and tube 2 of food X.", '本氏液是用來檢測還原糖的，只加在葡萄糖試管、對照試管和 X2 試管。') },
  { reagent: 'naoh', tubes: ['tP', 'tX3'], say: tr('Sodium hydroxide is the first half of the biuret test for protein. It belongs in the albumen tube and in tube 3 of food X.', '氫氧化鈉是檢測蛋白質的雙縮脲試驗的第一步，只加在蛋白液試管和 X3 試管。') },
  { reagent: 'cuso4', tubes: ['tP', 'tX3'], say: tr('Copper(II) sulfate is the second half of the biuret test. It belongs in the albumen tube and in tube 3 of food X, after the sodium hydroxide.', '硫酸銅是雙縮脲試驗的第二步，要在加過氫氧化鈉之後，才加進蛋白液試管和 X3 試管。') },
  { reagent: 'ethanol', tubes: ['tO', 'tX4'], say: tr('Ethanol is for the emulsion test for lipids. It belongs in the oil tube and in tube 4 of food X, the two that hold only a few drops of sample.', '乙醇是用來做檢測脂質的乳化試驗的，只加在油試管和 X4 試管，也就是只裝了幾滴樣品的那兩支。') },
];
/** @type {import('../../src/types').WrongRule[]} */
const mixUps = [
  ...USES.flatMap(({ reagent, tubes, say }) => TUBES.filter((id) => !tubes.includes(id)).map((id) => ({ if: `add:${reagent}>${id}`, say }))),
  ...TUBES.filter((id) => !HEATED.includes(id)).map((id) => ({
    if: `drag:${id}>bath`,
    say: tr("Only the Benedict's test needs heat. The iodine, biuret and emulsion tests are all done cold.", '只有本氏液的檢測需要加熱。碘液、雙縮脲和乳化這三項檢測都在室溫下進行。'),
  })),
];

export default defineExperiment({
  id: 'food-tests',
  title: tr('Food tests', '食物中養分的檢測'),
  subtitle: tr('Test for starch, reducing sugar, protein and lipid, then find out what an unknown food contains.', '檢測澱粉、還原糖、蛋白質和脂質，再找出未知食物含有哪些養分。'),
  level: 'hs',
  field: 'biochem',
  topics: ['food-tests'],
  minutes: 45,
  difficulty: 2,
  symbol: 'Ft',
  objective: tr('Carry out the standard tests for starch, reducing sugars, protein and lipid on known samples and controls, then use the same four tests to find out which of these nutrients an unknown food contains.', '對已知樣品和對照組進行澱粉、還原糖、蛋白質和脂質的標準檢測，再用同樣的四項檢測找出未知食物含有哪些養分。'),
  theory: [
    tr('Foods are mixtures of **carbohydrates** (starch and sugars), **proteins** and **lipids** (fats and oils). Each of these kinds of biological molecule gives its own colour change with a simple reagent, so a few test-tube tests show which of them a food contains.', '食物是**醣類**（澱粉和糖）、**蛋白質**和**脂質**（脂肪和油）的混合物。這幾類生物分子遇到特定的簡單試劑，各有獨特的顏色變化，所以只要做幾個試管檢測，就能知道食物含有哪幾類。'),
    tr("**Starch** turns iodine solution (iodine dissolved in potassium iodide solution) from yellow-brown to **blue-black**. **Reducing sugars** such as glucose, fructose, maltose and lactose are heated with blue Benedict's solution: they reduce `Cu^2+` to a precipitate of copper(I) oxide, and the mixture goes green, yellow, orange and finally **brick-red** as more of it forms. Sucrose is a **non-reducing** sugar and leaves the solution blue.", '**澱粉**使碘液（碘溶在碘化鉀溶液中）由黃褐色變成**藍黑色**。葡萄糖、果糖、麥芽糖和乳糖等**還原糖**與藍色的本氏液一起加熱時，會把 `Cu^2+` 還原成氧化亞銅沉澱；隨著沉澱增多，混合液依序變成綠色、黃色、橙色，最後是**磚紅色**。蔗糖是**非還原糖**，溶液會維持藍色。'),
    tr('**Proteins** are found with the **biuret test**: sodium hydroxide solution and then a few drops of dilute copper(II) sulfate turn the sample **lilac or purple**, because `Cu^2+` ions form a violet complex with peptide bonds. **Lipids** are found with the **emulsion test**: the sample is shaken with ethanol, which dissolves lipids, and the ethanol is poured into water, where the lipid comes out of solution as a **cloudy white emulsion** of tiny droplets.', '**蛋白質**用**雙縮脲試驗**檢測：先加氫氧化鈉溶液，再滴入數滴稀硫酸銅溶液，樣品會變成**淡紫色或紫色**，因為 `Cu^2+` 與肽鍵形成紫色的錯合物。**脂質**用**乳化試驗**檢測：樣品先與乙醇一起搖晃，乙醇能溶解脂質；再把乙醇倒入水中，脂質就會析出成極小的油滴，形成**白色混濁的乳濁液**。'),
    tr('A result can only be trusted when the test is run beside **controls**: a sample known to contain the substance (a positive control) and one known not to contain it, usually water (a negative control), both treated in exactly the same way as the food.', '檢測要和**對照組**一起做，結果才可信：一份已知含有該物質的樣品（陽性對照組），和一份已知不含該物質的樣品，通常是水（陰性對照組），兩者的處理方式都要和食物樣品完全相同。'),
  ],
  equations: ['RCHO + 2Cu^2+ + 5OH^- -> RCOO^- + Cu2O(s) + 3H2O'],
  safety: [
    tr('Wear eye protection throughout. Sodium hydroxide solution is an irritant and is especially dangerous to eyes: rinse any splash with plenty of water at once.', '全程都要戴護目鏡。氫氧化鈉溶液具刺激性，對眼睛特別危險：被濺到時立刻用大量清水沖洗。'),
    tr('The water bath is at about 80 °C. The water, the tubes and the steam can all scald: lower tubes in and lift them out with a test-tube holder, mouths pointing away from people.', '水浴的溫度約 80 °C。熱水、試管和水蒸氣都可能造成燙傷：放入和取出試管都要用試管夾，管口不可對著人。'),
    tr('Ethanol is highly flammable. No naked flames anywhere on the bench: heat only in the water bath, and keep the bottle stoppered.', '乙醇極易燃。實驗桌上任何地方都不可以有明火：只能用水浴加熱，瓶子要隨時蓋好。'),
    tr("Copper(II) sulfate and Benedict's solution contain copper compounds, which irritate skin and eyes and are harmful to water life: wash splashes off, and put the waste in the container provided, not down the sink.", '硫酸銅溶液和本氏液都含有銅的化合物，會刺激皮膚和眼睛，並對水生生物有害：被濺到時要沖洗乾淨，廢液要倒入指定的廢液桶，不可倒進水槽。'),
    tr('Iodine solution stains skin and clothes. Never taste any food that has been brought into the laboratory.', '碘液會把皮膚和衣服染色。帶進實驗室的食物一律不可以吃。'),
  ],
  ppe: ['goggles', 'coat'],
  reagents: [
    { id: 'iodine', name: tr('Iodine solution', '碘液'), formula: 'I2 / KI', conc: '0.01 M', color: C.iodineSoln, form: 'drops' },
    { id: 'benedict', name: tr("Benedict's solution", '本氏液'), color: C.benedict, form: 'solution', hazards: ['irritant'] },
    { id: 'naoh', name: tr('Sodium hydroxide solution', '氫氧化鈉溶液'), formula: 'NaOH', conc: '0.4 M', color: C.base, form: 'solution', hazards: ['irritant'] },
    { id: 'cuso4', name: tr('Copper(II) sulfate solution', '硫酸銅溶液'), formula: 'CuSO4', conc: '1 %', color: C.cuso4Pale, form: 'drops', hazards: ['irritant', 'environment'] },
    { id: 'ethanol', name: tr('Ethanol', '乙醇'), formula: 'C2H5OH', color: C.water, form: 'liquid', hazards: ['flammable'] },
    { id: 'hcl', name: tr('Dilute hydrochloric acid', '稀鹽酸'), formula: 'HCl', conc: '1 M', color: C.acid, form: 'solution', hazards: ['irritant'] },
    { id: 'water', name: tr('Deionised water', '去離子水'), formula: 'H2O', color: C.water, form: 'liquid' },
  ],
  tools: ['lighter'],
  scene: [
    // The racks come after their tubes so that their captions are laid out last, underneath the tubes' own.
    tube('tS', 'rackK', 0, tr('starch tube', '澱粉試管'), tr('Starch', '澱粉'), { level: TWO_ML, color: C.starch }),
    tube('tG', 'rackK', 1, tr('glucose tube', '葡萄糖試管'), tr('Glucose', '葡萄糖'), { level: TWO_ML, color: C.water }, 5),
    tube('tW', 'rackK', 2, tr('control tube', '對照試管'), tr('Control', '對照'), { level: TWO_ML, color: C.water }, 5),
    tube('tP', 'rackK', 3, tr('albumen tube', '蛋白液試管'), tr('Albumen', '蛋白液'), { level: TWO_ML, color: ALBUMEN }),
    tube('tO', 'rackK', 4, tr('oil tube', '油試管'), tr('Oil', '油'), { level: FIVE_DROPS, color: C.oil }),
    tube('tWa', 'rackK', 5, tr('first water tube', '第一支水試管'), tr('Water', '水'), { level: TWO_ML, color: C.water }),
    { id: 'rackK', kind: 'rack', x: 250, label: tr('Known samples', '已知樣品'), props: { slots: 6, labelRow: 2 } },
    { id: 'bath', kind: 'waterBath', x: 524, label: tr('water bath', '水浴'), state: { label: tr('Water bath, 80 °C', '80 °C 水浴'), temp: 80 } },
    tube('tX1', 'rackX', 0, tr('tube 1', 'X1 試管'), 'X 1', { level: TWO_ML, color: C.milk }),
    tube('tX2', 'rackX', 1, tr('tube 2', 'X2 試管'), 'X 2', { level: TWO_ML, color: C.milk }, 1),
    tube('tX3', 'rackX', 2, tr('tube 3', 'X3 試管'), 'X 3', { level: TWO_ML, color: C.milk }),
    tube('tX4', 'rackX', 3, tr('tube 4', 'X4 試管'), 'X 4', { level: FIVE_DROPS, color: C.milk }),
    tube('tWb', 'rackX', 4, tr('second water tube', '第二支水試管'), tr('Water', '水'), { level: TWO_ML, color: C.water }),
    { id: 'rackX', kind: 'rack', x: 790, label: tr('Food sample X', '食物樣品 X'), props: { slots: 5, labelRow: 2 } },
  ],
  micro: {
    caption: tr('The starch tube: long, coiled starch molecules in water, before any iodine is added.', '澱粉試管：水中有長而捲曲的澱粉分子，還沒有加入碘液。'),
    species: {
      st: { label: tr('starch', '澱粉'), color: '#e6dfc4', r: 17 },
      i3: { label: 'I3^-', color: '#c98a2e', r: 10 },
      cx: { label: tr('complex', '複合物'), color: '#262a5c', r: 18 },
    },
    init: { st: 7 },
    rules: [{ a: 'st', b: 'i3', out: ['cx'] }],
  },
  steps: [
    {
      title: tr('Add 2 drops of iodine solution to the starch tube', '在澱粉試管中滴入 2 滴碘液'),
      detail: tr('The left-hand rack holds the **known** samples, 2 mL of each. Begin with the starch suspension. Two drops are plenty: more only makes results harder to compare.', '左邊試管架上是**已知**的樣品，每支 2 mL。先從澱粉液開始。兩滴就夠了：加得更多只會讓結果更難比較。'),
      hints: [tr('Which reagent is yellow-brown and is used to detect starch?', '哪一種試劑是黃褐色的，可以用來檢測澱粉？')],
      action: { type: 'add', reagent: 'iodine', to: 'tS', amount: tr('2 drops', '2 滴') },
      effects: [{ on: 'tS', set: { level: 0.22, color: C.blueBlack }, over: 1.2 }, ...flick('tS', 0.4)],
      observe: tr('The yellow-brown drops turn **blue-black** the moment they meet the starch.', '黃褐色的碘液一碰到澱粉，立刻變成**藍黑色**。'),
      explain: tr('Iodine solution contains `I3^-` ions. They slip inside the coiled chains of starch (amylose), and the trapped iodine absorbs light so strongly that it looks blue-black.', '碘液含有 `I3^-` 離子。它們會鑽進澱粉（直鏈澱粉）的螺旋鏈內部，被包住的碘強烈吸收光線，看起來就是藍黑色。'),
      microAdd: { i3: 10 },
      record: [{ label: tr('Starch + iodine', '澱粉 + 碘液'), value: tr('blue-black', '藍黑色') }],
    },
    {
      title: tr('Add 2 drops of iodine solution to tube 1 of food X', '在 X1 試管中滴入 2 滴碘液'),
      detail: tr('The right-hand rack holds food sample **X**, a white liquid. A sample that has had one reagent in it cannot be used for another test, so X has been shared out into four tubes, numbered 1 to 4.', '右邊試管架上是食物樣品 **X**，一種白色的液體。加過一種試劑的樣品不能再拿來做別的檢測，所以 X 已分裝成 X1 到 X4 四支試管。'),
      action: { type: 'add', reagent: 'iodine', to: 'tX1', amount: tr('2 drops', '2 滴') },
      effects: [{ on: 'tX1', set: { level: 0.22, color: X_IODINE }, over: 1.2 }, ...flick('tX1', 0.4)],
      observe: tr('X only takes on the pale **yellow-brown** of the iodine itself. There is no blue-black.', 'X 只染上碘液本身淡淡的**黃褐色**，沒有出現藍黑色。'),
      explain: tr('No colour change: no starch can be detected in X. A negative result is still a result, so record it.', '顏色沒有改變：X 中檢測不到澱粉。陰性的結果也是結果，要記錄下來。'),
      record: [{ label: tr('X + iodine', 'X + 碘液'), value: tr('stays yellow-brown (negative)', '仍為黃褐色（陰性）') }],
    },
    addBenedict('tG', tr("Add 2 mL of Benedict's solution to the glucose tube", '在葡萄糖試管中加入 2 mL 本氏液'), C.benedict, {
      detail: tr("Use about the same volume of Benedict's solution as of sample, 2 mL to 2 mL, and flick the base of the tube to mix.", '本氏液的用量大約和樣品相同，2 mL 對 2 mL，再用手指輕彈試管底部使其混合。'),
      hints: [tr('The reagent for reducing sugars is a clear blue solution that contains copper(II) ions.', '檢測還原糖的試劑是含有銅離子的澄清藍色溶液。')],
      observe: tr('A clear **blue** mixture. Nothing more happens in the cold.', '澄清的**藍色**混合液。不加熱時沒有其他變化。'),
      explain: tr('The blue is `Cu^2+`, which citrate ions keep dissolved in the alkaline reagent. Its reaction with a reducing sugar is far too slow to see until the mixture is heated.', '藍色來自 `Cu^2+`，檸檬酸根離子讓它在鹼性的試劑中保持溶解。它與還原糖的反應在不加熱時慢得看不出來。'),
      micro: benedictView(tr('The glucose tube, cold: blue `Cu^2+` ions and glucose molecules collide, but hardly any collision has enough energy to react.', '葡萄糖試管，未加熱：藍色的 `Cu^2+` 與葡萄糖分子互相碰撞，但幾乎沒有一次碰撞的能量足以發生反應。'), 0.003, 0.6),
    }),
    addBenedict('tW', tr("Add 2 mL of Benedict's solution to the control tube", '在對照試管中加入 2 mL 本氏液'), C.benedict, {
      detail: tr('This tube holds 2 mL of deionised water in place of a sample. Treat it **exactly** like the others: the same volume of reagent, the same bath, the same time.', '這支試管裝的是 2 mL 去離子水，不是樣品。它的處理方式要和其他試管**完全相同**：同樣體積的試劑、同一個水浴、同樣的時間。'),
      observe: tr('The same clear blue as in the glucose tube.', '和葡萄糖試管一樣是澄清的藍色。'),
    }),
    addBenedict('tX2', tr("Add 2 mL of Benedict's solution to tube 2 of food X", '在 X2 試管中加入 2 mL 本氏液'), X_BLUE, {
      observe: tr('An opaque **pale blue**: the blue reagent seen in a white liquid.', '不透明的**淡藍色**：這是藍色試劑混在白色液體中的顏色。'),
    }),
    toBath('tG', tr('Stand the glucose tube in the water bath', '將葡萄糖試管放入水浴中'), {
      detail: tr('The bath is held at about 80 °C. Lower the tube in gently with a test-tube holder, its mouth pointing away from you and your neighbours. Hot water heats the tube evenly, so the liquid cannot spit out as it can over a flame.', '水浴維持在約 80 °C。用試管夾把試管輕輕放進去，管口不要對著自己或旁邊的人。熱水能均勻加熱試管，液體不會像直接用火加熱時那樣噴濺出來。'),
      hints: [tr("Benedict's solution only reacts when it is hot. How can three tubes be heated evenly and safely?", '本氏液要加熱才會反應。怎樣才能均勻又安全地加熱三支試管？')],
      safety: tr('The water, the tubes and the steam are hot enough to scald. Never hold a hot tube in your fingers.', '熱水、試管和水蒸氣的溫度都足以燙傷。絕對不要用手指直接拿熱試管。'),
      observe: tr('The tube stands in the hot water with its contents below the water line.', '試管立在熱水中，管內的液面低於水面。'),
    }),
    toBath('tW', tr('Stand the control tube in the water bath as well', '把對照試管也放入水浴中'), {
      observe: tr('The control tube stands beside the glucose tube.', '對照試管立在葡萄糖試管旁邊。'),
      explain: tr('Going in together, the tubes are heated at the same temperature for the same time. That makes the comparison fair.', '一起放進去，各試管的加熱溫度和時間就都相同，這樣的比較才公平。'),
    }),
    toBath('tX2', tr('Stand tube 2 of food X in the water bath as well', '把 X2 試管也放入水浴中'), {
      observe: tr('All three tubes are now heating side by side.', '三支試管現在並排在水浴中加熱。'),
    }),
    {
      title: tr('Heat the three tubes for 5 minutes', '將三支試管加熱 5 分鐘'),
      detail: tr('Leave all three in for the same time and watch the colours develop. Do not take a tube out early: the colour reached depends on the heating time as well as on the amount of sugar.', '三支試管都要加熱同樣久，並觀察顏色的變化。不要提早把試管拿出來：最後的顏色除了和糖的含量有關，也和加熱時間有關。'),
      action: { type: 'wait', label: tr('Wait 5 minutes', '等待 5 分鐘') },
      effects: [
        { on: 'tG', set: { color: C.benedictGreen }, over: 0.7, delay: 0.2 },
        { on: 'tG', set: { color: C.benedictYellow, turbidity: 0.15, turbidityColor: '#a8842a' }, over: 0.7, delay: 0.9 },
        { on: 'tG', set: { color: C.benedictOrange, turbidity: 0.25, turbidityColor: '#a04e22' }, over: 0.7, delay: 1.6 },
        { on: 'tG', set: { color: C.benedictRed, turbidity: 0.35, turbidityColor: '#8f3520', ppt: 0.3, pptColor: BRICK }, over: 0.9, delay: 2.3 },
        { on: 'tX2', set: { color: X_GREEN }, over: 0.9, delay: 0.5 },
        { on: 'tX2', set: { color: X_YELLOW }, over: 0.9, delay: 1.4 },
        { on: 'tX2', set: { color: X_ORANGE, ppt: 0.14, pptColor: '#c8642c' }, over: 0.9, delay: 2.3 },
      ],
      settle: 3.6,
      observe: tr('Glucose: blue, then green, yellow, orange and finally a **brick-red** precipitate. X: opaque green, then yellow, then **orange**. Control: still clear **blue**.', '葡萄糖：由藍色依序變成綠色、黃色、橙色，最後產生**磚紅色**沉澱。X：先變成不透明的綠色，再變黃色，最後是**橙色**。對照組：仍是澄清的**藍色**。'),
      equation: 'RCHO + 2Cu^2+ + 5OH^- -> RCOO^- + Cu2O(s) + 3H2O',
      explain: tr('A reducing sugar has a free aldehyde group (`RCHO`) that reduces blue `Cu^2+` to copper(I), which leaves the solution as insoluble brick-red copper(I) oxide, `Cu2O`. The more reducing sugar there is, the more precipitate forms and the further the colour runs from green towards brick-red. Kept to the same volumes, temperature and time, the test is therefore **semi-quantitative**.', '還原糖具有游離的醛基（`RCHO`），能把藍色的 `Cu^2+` 還原成亞銅，亞銅以不溶於水的磚紅色氧化亞銅 `Cu2O` 沉澱出來。還原糖越多，生成的沉澱就越多，顏色也從綠色一路變向磚紅色。只要體積、溫度和時間都相同，這個檢測就具有**半定量**的意義。'),
      micro: benedictView(tr('The glucose tube, hot: each glucose molecule reduces two `Cu^2+` ions. The copper(I) formed drops out as solid `Cu2O`, and the blue fades as `Cu^2+` is used up.', '葡萄糖試管，加熱：每個葡萄糖分子還原兩個 `Cu^2+`。生成的亞銅以固體 `Cu2O` 析出；`Cu^2+` 被消耗，藍色也隨之消失。'), 0.6, 1.5),
      record: [
        { label: tr("Glucose + Benedict's", '葡萄糖 + 本氏液'), value: tr('brick-red precipitate', '磚紅色沉澱') },
        { label: tr("Water + Benedict's (control)", '水 + 本氏液（對照組）'), value: tr('stays blue', '仍為藍色') },
        { label: tr("X + Benedict's", 'X + 本氏液'), value: tr('orange (positive)', '橙色（陽性）') },
      ],
    },
    {
      title: tr('Explain the control tube', '說明對照試管的作用'),
      action: {
        type: 'choose',
        prompt: tr('The control tube held water instead of a sample, was treated in exactly the same way, and stayed blue. What does it show?', '對照試管裝的是水而不是樣品，處理方式完全相同，結果仍是藍色。它說明了什麼？'),
        options: [
          tr("That the Benedict's solution had gone off", '本氏液已經變質'),
          tr('That heating alone does not change the reagent, so the colours in the other tubes are caused by the samples', '光是加熱並不會使試劑變色，所以其他試管的顏色變化是樣品造成的'),
          tr('That water contains a little reducing sugar', '水中含有少量的還原糖'),
          tr('That the water bath was not hot enough', '水浴的溫度不夠高'),
        ],
        answer: 1,
        feedback: [
          tr('The glucose tube went brick-red in the same bath, so the reagent works.', '同一個水浴中的葡萄糖試管變成了磚紅色，可見試劑是有效的。'),
          null,
          tr('Blue is the colour of the unchanged reagent: it means no reducing sugar was found.', '藍色是試劑原本的顏色，表示沒有檢測到還原糖。'),
          tr('The bath was hot enough to turn the glucose tube brick-red.', '這個水浴的溫度足以讓葡萄糖試管變成磚紅色。'),
        ],
      },
      explain: tr('Water is the **negative control**: it shows what "no reducing sugar" looks like under identical conditions. The glucose tube is the **positive control**: it proves that the reagent and the bath can give a positive result. Only then can the result for X be trusted.', '水是**陰性對照組**：它讓你看到在相同條件下「沒有還原糖」是什麼樣子。葡萄糖試管是**陽性對照組**：它證明試劑和水浴確實能產生陽性結果。有了這兩者，X 的結果才可信。'),
    },
    {
      title: tr('Add 2 mL of sodium hydroxide solution to the albumen tube', '在蛋白液試管中加入 2 mL 氫氧化鈉溶液'),
      detail: tr('The tube holds 2 mL of egg albumen solution (egg white diluted with water). The biuret test starts by making the sample alkaline.', '這支試管裝有 2 mL 蛋白液（用水稀釋的蛋白）。雙縮脲試驗的第一步是讓樣品變成鹼性。'),
      hints: [tr('The test for protein uses two reagents. The alkali goes in first.', '檢測蛋白質要用兩種試劑，先加的是鹼。')],
      action: { type: 'add', reagent: 'naoh', to: 'tP', amount: '2 mL' },
      effects: [{ on: 'tP', set: { level: FOUR_ML }, over: 0.9 }, ...flick('tP', 1)],
      safety: tr('Sodium hydroxide attacks the eyes within seconds. Keep your goggles on and rinse any splash with plenty of water at once.', '氫氧化鈉在幾秒內就會傷害眼睛。護目鏡要一直戴著，被濺到時立刻用大量清水沖洗。'),
      observe: tr('The mixture stays almost colourless and faintly cloudy.', '混合液仍然幾乎無色，略為混濁。'),
      explain: tr('Sodium hydroxide has no colour of its own. In alkali the nitrogen atoms of the peptide bonds are able to bond to copper(II) ions.', '氫氧化鈉本身沒有顏色。在鹼性環境中，肽鍵上的氮原子才能與銅離子結合。'),
    },
    {
      title: tr('Add a few drops of copper(II) sulfate solution to the albumen tube', '在蛋白液試管中滴入數滴硫酸銅溶液'),
      detail: tr('Add the 1 % copper(II) sulfate **a drop at a time**, flicking the tube to mix. Too much hides a pale result under its own blue.', '1 % 硫酸銅溶液要**一滴一滴**地加，邊加邊輕彈試管使其混合。加太多的話，硫酸銅本身的藍色會蓋過較淡的結果。'),
      action: { type: 'add', reagent: 'cuso4', to: 'tP', amount: tr('a few drops', '數滴') },
      effects: [
        { on: 'tP', set: { level: 0.42, color: ALBUMEN_BLUE }, over: 0.6 },
        ...flick('tP', 0.5),
        { on: 'tP', set: { color: C.biuretPurple }, over: 1.4, delay: 0.7 },
      ],
      observe: tr('Each blue drop turns **lilac** as it mixes in, and the tube ends up **purple**.', '每一滴藍色液體混入後都變成**淡紫色**，最後整支試管呈**紫色**。'),
      explain: tr('In alkaline solution `Cu^2+` ions form a violet complex with the nitrogen atoms of neighbouring **peptide bonds**. Every protein gives it. Free amino acids, which have no peptide bond, do not.', '在鹼性溶液中，`Cu^2+` 與相鄰**肽鍵**上的氮原子形成紫色的錯合物。所有蛋白質都有這個反應；游離的胺基酸沒有肽鍵，所以不會變色。'),
      micro: {
        caption: tr('The albumen tube: in alkali each `Cu^2+` ion bonds to nitrogen atoms of the peptide bonds along a protein chain. The complex is violet.', '蛋白液試管：在鹼性環境中，每個 `Cu^2+` 與蛋白質鏈上肽鍵的氮原子結合，形成紫色的錯合物。'),
        species: {
          pr: { label: tr('protein', '蛋白質'), color: '#dccfa6', r: 17 },
          cu: { label: 'Cu^2+', color: '#3f8cff', r: 10 },
          cx: { label: tr('complex', '錯合物'), color: '#8a5cc4', r: 18 },
        },
        init: { pr: 7, cu: 5 },
        rules: [{ a: 'pr', b: 'cu', out: ['cx'] }],
      },
      record: [{ label: tr('Albumen + biuret test', '蛋白液 + 雙縮脲試驗'), value: tr('purple', '紫色') }],
    },
    {
      title: tr('Add 2 mL of sodium hydroxide solution to tube 3 of food X', '在 X3 試管中加入 2 mL 氫氧化鈉溶液'),
      action: { type: 'add', reagent: 'naoh', to: 'tX3', amount: '2 mL' },
      effects: [{ on: 'tX3', set: { level: FOUR_ML, color: X_ALKALI }, over: 0.9 }, ...flick('tX3', 1)],
      observe: tr('The white liquid looks unchanged.', '白色液體看起來沒有變化。'),
    },
    {
      title: tr('Add a few drops of copper(II) sulfate solution to tube 3 of food X', '在 X3 試管中滴入數滴硫酸銅溶液'),
      action: { type: 'add', reagent: 'cuso4', to: 'tX3', amount: tr('a few drops', '數滴') },
      effects: [{ on: 'tX3', set: { level: 0.42 }, over: 0.6 }, ...flick('tX3', 0.5), { on: 'tX3', set: { color: X_LILAC }, over: 1.4, delay: 0.7 }],
      observe: tr('The white liquid turns **lilac**.', '白色液體變成**淡紫色**。'),
      explain: tr('X contains protein. The colour looks paler than in the albumen tube because it is seen in a white, opaque liquid.', 'X 含有蛋白質。顏色看起來比蛋白液試管淡，是因為它混在白色不透明的液體中。'),
      record: [{ label: tr('X + biuret test', 'X + 雙縮脲試驗'), value: tr('lilac (positive)', '淡紫色（陽性）') }],
    },
    {
      title: tr('Add 2 mL of ethanol to the oil tube and shake', '在油試管中加入 2 mL 乙醇並搖晃'),
      detail: tr('This dry tube holds 5 drops of cooking oil. Lipids do not dissolve in water but they do dissolve in ethanol. Close the tube with a bung and shake it hard for a minute.', '這支乾燥的試管裝有 5 滴食用油。脂質不溶於水，但能溶於乙醇。用橡皮塞塞住試管，用力搖晃一分鐘。'),
      hints: [tr('Lipids need a solvent that is less polar than water. Which bottle carries the flammable sign?', '脂質需要極性比水小的溶劑。哪一瓶標有易燃的標誌？')],
      action: { type: 'add', reagent: 'ethanol', to: 'tO', amount: '2 mL' },
      effects: [
        { on: 'tO', set: { level: 0.26, color: IN_ETHANOL, turbidity: 0.5, turbidityColor: '#f0e6b4' }, over: 0.8 },
        { on: 'tO', set: { stir: 1 }, over: 0.3, delay: 0.9 },
        { on: 'tO', set: { turbidity: 0 }, over: 1.2, delay: 1.3 },
        { on: 'tO', set: { stir: 0 }, over: 0.6, delay: 2.4 },
      ],
      safety: tr('Ethanol is highly flammable. There must be no naked flame anywhere on the bench. Put the stopper back in the bottle straight after use.', '乙醇極易燃。實驗桌上任何地方都不可以有明火。用完後立刻把瓶塞蓋回去。'),
      observe: tr('The oil breaks up and dissolves, leaving a **clear** solution.', '油滴散開並溶解，成為**澄清**的溶液。'),
      explain: tr('Ethanol is far less polar than water, so non-polar lipid molecules dissolve in it. Nothing has been proved yet: the result appears when this solution meets water.', '乙醇的極性比水小得多，所以非極性的脂質分子能溶在其中。到這裡還沒有證明任何事：要等這份溶液遇到水，結果才會出現。'),
    },
    {
      title: tr('Pour the ethanol solution into the first water tube', '將乙醇溶液倒入第一支水試管'),
      detail: tr('The first water tube, at the right-hand end of the left rack, holds 2 mL of cold water. Pour the clear ethanol layer into it and leave any undissolved oil behind.', '第一支水試管在左邊試管架的最右端，裝有 2 mL 冷水。把澄清的乙醇層倒進去，沒有溶解的油留在原來的試管裡。'),
      action: { type: 'pour', from: 'tO', to: 'tWa' },
      effects: [
        { on: 'tO', set: { level: 0.02 }, over: 1 },
        { on: 'tWa', set: { level: 0.44, color: C.milky, turbidity: 0.9, turbidityColor: '#f4f6f8' }, over: 1.2 },
      ],
      observe: tr('A **cloudy white emulsion** forms at once.', '立刻形成**白色混濁的乳濁液**。'),
      explain: tr('Ethanol mixes with water, but the lipid cannot stay dissolved once water is there. It comes out as microscopic droplets that scatter light, which is why the liquid looks milky.', '乙醇能與水互溶，但有水存在時脂質就無法繼續溶解，於是析出成極小的油滴。這些油滴會散射光線，所以液體看起來像牛奶一樣白。'),
      micro: {
        caption: tr('The first water tube: once the ethanol is diluted with water, the lipid molecules can no longer stay dissolved. They gather into tiny droplets, which scatter light.', '第一支水試管：乙醇被水稀釋後，脂質分子無法繼續溶解，於是聚集成極小的油滴，油滴會散射光線。'),
        species: {
          lip: { label: tr('lipid', '脂質'), color: '#e8c454', r: 9 },
          drop: { label: tr('droplet', '油滴'), color: '#f3e7b0', r: 19 },
        },
        init: { lip: 27 },
        rules: [{ a: 'lip', b: 'lip', also: 'lip', out: ['drop'], p: 0.5 }],
      },
      record: [{ label: tr('Oil + ethanol, into water', '油 + 乙醇，倒入水中'), value: tr('cloudy white emulsion', '白色混濁的乳濁液') }],
    },
    {
      title: tr('Add 2 mL of ethanol to tube 4 of food X and shake', '在 X4 試管中加入 2 mL 乙醇並搖晃'),
      detail: tr('X is already white, so cloudiness in X itself would prove nothing. Tube 4 holds only 5 drops of X. Shake it with the ethanol, then let it stand for a minute so that the solids settle.', 'X 本來就是白色的，所以 X 本身混濁並不能證明什麼。X4 試管只裝了 5 滴 X。加入乙醇搖晃後，靜置一分鐘，讓固體沉降。'),
      action: { type: 'add', reagent: 'ethanol', to: 'tX4', amount: '2 mL' },
      effects: [
        { on: 'tX4', set: { level: 0.26, color: 'rgba(240,240,232,0.5)', turbidity: 0.8, turbidityColor: CURD }, over: 0.8 },
        { on: 'tX4', set: { stir: 1 }, over: 0.3, delay: 0.9 },
        { on: 'tX4', set: { stir: 0 }, over: 0.5, delay: 1.7 },
        { on: 'tX4', set: { color: IN_ETHANOL, turbidity: 0, ppt: 0.16, pptColor: CURD }, over: 1.3, delay: 2 },
      ],
      observe: tr('White flecks form and sink, leaving a **clear** liquid above them.', '出現白色的絮狀物並往下沉，上層是**澄清**的液體。'),
      explain: tr('Ethanol makes the proteins in X clump together and settle. Any lipid stays dissolved in the clear ethanol above.', '乙醇使 X 中的蛋白質凝聚並沉降。如果有脂質，會留在上層澄清的乙醇中。'),
    },
    {
      title: tr('Pour the clear ethanol layer from tube 4 into the second water tube', '將 X4 試管上層澄清的乙醇倒入第二支水試管'),
      detail: tr('The second water tube stands next to tube 4 and also holds 2 mL of cold water. Pour gently, so that the white solid stays behind in tube 4.', '第二支水試管就在 X4 試管旁邊，同樣裝有 2 mL 冷水。動作要輕，讓白色固體留在 X4 試管裡。'),
      action: { type: 'pour', from: 'tX4', to: 'tWb' },
      effects: [
        { on: 'tX4', set: { level: 0.05 }, over: 1 },
        { on: 'tWb', set: { level: 0.42, color: 'rgba(244,246,248,0.7)', turbidity: 0.65, turbidityColor: '#f4f6f8' }, over: 1.2 },
      ],
      observe: tr('The water turns **cloudy white**.', '水變成**白色混濁**。'),
      explain: tr('A clear ethanol extract has given an emulsion in water, so X contains lipid.', '澄清的乙醇萃取液在水中形成乳濁液，可見 X 含有脂質。'),
      record: [{ label: tr('X + ethanol, into water', 'X + 乙醇，倒入水中'), value: tr('cloudy white (positive)', '白色混濁（陽性）') }],
    },
    {
      title: tr('Decide what food sample X contains', '判斷食物樣品 X 含有哪些養分'),
      action: {
        type: 'choose',
        prompt: tr("Your four results for X: iodine stayed yellow-brown, Benedict's solution turned orange, the biuret test turned lilac, and the ethanol extract gave a cloudy white emulsion. Which conclusion do they support?", '你對 X 做的四項檢測結果：碘液仍為黃褐色，本氏液變成橙色，雙縮脲試驗變成淡紫色，乙醇萃取液形成白色混濁的乳濁液。這些結果支持哪一個結論？'),
        options: [
          tr('X contains starch, protein and lipid, but no reducing sugar', 'X 含有澱粉、蛋白質和脂質，但不含還原糖'),
          tr('X contains reducing sugar only', 'X 只含有還原糖'),
          tr('X contains reducing sugar, protein and lipid, but no starch', 'X 含有還原糖、蛋白質和脂質，但不含澱粉'),
          tr('X contains all four: starch, reducing sugar, protein and lipid', 'X 四種都有：澱粉、還原糖、蛋白質和脂質'),
        ],
        answer: 2,
        feedback: [
          tr("Look at the first two tests again: iodine did not go blue-black, and Benedict's solution did change colour.", '再看一次前兩項檢測：碘液沒有變成藍黑色，而本氏液確實變色了。'),
          tr('The biuret test and the emulsion test were positive as well.', '雙縮脲試驗和乳化試驗也都呈陽性。'),
          null,
          tr('Starch would have turned the iodine blue-black. In tube 1 it stayed yellow-brown.', '如果有澱粉，碘液會變成藍黑色。但 X1 試管中的碘液仍是黃褐色。'),
        ],
      },
      explain: tr('X is whole milk. Its sugar is **lactose**, a reducing sugar; its proteins are casein and the whey proteins; its lipid is butterfat. Milk has no starch, which is a storage carbohydrate of plants.', 'X 是全脂牛奶。它所含的糖是**乳糖**，屬於還原糖；蛋白質是酪蛋白和乳清蛋白；脂質是乳脂。牛奶不含澱粉，澱粉是植物儲存的醣類。'),
      record: [{ label: tr('Food sample X', '食物樣品 X'), value: tr('reducing sugar, protein and lipid; no starch', '含還原糖、蛋白質和脂質；不含澱粉') }],
    },
    {
      title: tr('Judge a result for table sugar', '評估砂糖的檢測結果'),
      action: {
        type: 'choose',
        prompt: tr("A classmate heats a solution of table sugar (sucrose) with Benedict's solution. It stays blue, and she writes \"contains no sugar\". What is the best comment on her conclusion?", '一位同學把砂糖（蔗糖）溶液和本氏液一起加熱，溶液仍是藍色，於是她寫下「不含糖」。對她的結論，下列哪一個評語最恰當？'),
        options: [
          tr("Benedict's solution only detects **reducing** sugars. Sucrose is a non-reducing sugar, so a blue result does not rule it out.", '本氏液只能檢測**還原糖**。蔗糖是非還原糖，所以結果是藍色並不能排除它的存在。'),
          tr("She is right: any sugar would have turned Benedict's solution brick-red.", '她是對的：任何糖都會使本氏液變成磚紅色。'),
          tr('She should have used iodine solution, which turns blue-black with sucrose.', '她應該改用碘液，碘液遇到蔗糖會變成藍黑色。'),
          tr("The bath was too hot: sucrose only reacts with Benedict's solution in the cold.", '水浴太熱了：蔗糖只有在不加熱時才會與本氏液反應。'),
        ],
        answer: 0,
        feedback: [
          null,
          tr('Not every sugar can reduce `Cu^2+`. Think about which group in a sugar molecule does the reducing.', '不是每一種糖都能還原 `Cu^2+`。想想看糖分子中是哪個基團在進行還原。'),
          tr('Iodine solution detects starch only. It does not react with any sugar.', '碘液只能檢測澱粉，與任何糖都不反應。'),
          tr("No sugar reacts with Benedict's solution in the cold, and sucrose does not react when hot either.", '不加熱時，任何糖都不會與本氏液反應；蔗糖即使加熱也不反應。'),
        ],
      },
      explain: tr("In sucrose, glucose and fructose are joined through the very groups that would do the reducing, so none is free. To show that a non-reducing sugar is there, boil a fresh sample with dilute hydrochloric acid to hydrolyse it to glucose and fructose, neutralise it with sodium hydrogencarbonate, then repeat the Benedict's test: now it goes brick-red.", '在蔗糖分子中，葡萄糖和果糖正好是用具有還原力的基團互相連接，所以沒有游離的還原性基團。要證明有非還原糖，可取一份新的樣品與稀鹽酸一起煮沸，使它水解成葡萄糖和果糖，再用碳酸氫鈉中和，然後重做本氏液檢測：這次就會變成磚紅色。'),
    },
  ],
  wrong: [
    { if: 'use:lighter>*', say: tr('Ethanol is highly flammable: no naked flames in this practical. The only heating is done in the water bath.', '乙醇極易燃：這個實驗不可以使用明火。唯一的加熱方式是水浴。') },
    { if: 'add:hcl>*', say: tr("Dilute acid is only used in the extra test for a non-reducing sugar, where it hydrolyses sucrose before Benedict's solution is added. It has no part in these four tests.", '稀酸只用在檢測非還原糖的額外步驟：在加入本氏液之前，先用它把蔗糖水解。這四項檢測都用不到它。') },
    { if: 'add:water>*', say: tr('Water would only dilute the sample. The water these tests need is already in the tubes.', '加水只會稀釋樣品。這些檢測需要的水已經裝在試管裡了。') },
    { if: 'add:*>bath', say: tr('Nothing is added to the water bath itself. Reagents go into the test tubes.', '水浴裡不加任何東西。試劑要加在試管中。') },
    ...mixUps,
  ],
  summary: [
    tr('Starch: iodine solution turns from yellow-brown to blue-black.', '澱粉：碘液由黃褐色變成藍黑色。'),
    tr("Reducing sugars: heated with Benedict's solution at about 80 °C, blue turns green, yellow, orange and then brick-red as more `Cu2O` precipitates. Sucrose, a non-reducing sugar, stays blue unless it is first hydrolysed with acid.", '還原糖：與本氏液一起在約 80 °C 加熱，隨著 `Cu2O` 沉澱增多，藍色依序變成綠色、黃色、橙色，最後是磚紅色。蔗糖是非還原糖，除非先用酸水解，否則會維持藍色。'),
    tr('Protein: sodium hydroxide, then a few drops of copper(II) sulfate (the biuret test), gives lilac or purple.', '蛋白質：先加氫氧化鈉，再滴入數滴硫酸銅（雙縮脲試驗），呈淡紫色或紫色。'),
    tr('Lipid: shake with ethanol, then pour the ethanol into water. A cloudy white emulsion forms.', '脂質：先與乙醇一起搖晃，再把乙醇倒入水中，會形成白色混濁的乳濁液。'),
    tr('Run a positive and a negative control beside every test and treat all the tubes alike. A food is described by its whole pattern of results: whole milk contains a reducing sugar, protein and lipid, but no starch.', '每一項檢測都要同時做陽性和陰性對照組，而且所有試管的處理方式都要相同。要描述一種食物，得看全部檢測結果的組合：全脂牛奶含有還原糖、蛋白質和脂質，但不含澱粉。'),
  ],
  cover: 18,
});
