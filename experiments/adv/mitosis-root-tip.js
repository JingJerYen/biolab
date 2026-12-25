// @ts-check
import { defineExperiment, C, tr } from '../../src/define.js';

const scope = (task) => ({ type: /** @type {'scope'} */ ('scope'), item: 'scope', slide: 'onion-root-tip', task });

const PHASES = [
  { id: 'interphase', name: tr('Interphase', '間期'), tell: tr('interphase: a round nucleus with an intact envelope, evenly grainy, no separate chromosomes', '間期：細胞核圓而完整，顆粒均勻，看不到個別的染色體') },
  { id: 'prophase', name: tr('Prophase', '前期'), tell: tr('prophase: the chromosomes have condensed into a tangle of separate threads, still in the middle of the cell', '前期：染色體濃縮成一團可分辨的絲狀構造，仍在細胞中央') },
  { id: 'metaphase', name: tr('Metaphase', '中期'), tell: tr('metaphase: the chromosomes are lined up in a single band across the equator', '中期：染色體在赤道板上排成一條橫帶') },
  { id: 'anaphase', name: tr('Anaphase', '後期'), tell: tr('anaphase: two V-shaped groups of chromatids are being pulled apart towards the poles', '後期：兩組呈 V 字形的染色分體正被拉向兩極') },
  { id: 'telophase', name: tr('Telophase', '末期'), tell: tr('telophase: two compact clumps at opposite ends, with a new cell plate forming between them', '末期：兩端各有一團緊密的染色體，中間正形成新的細胞板') },
];
const DIVIDING = ['prophase', 'metaphase', 'anaphase', 'telophase'];

export default defineExperiment({
  id: 'mitosis-root-tip',
  title: tr('Mitosis in an onion root tip', '洋蔥根尖的有絲分裂'),
  subtitle: tr('Make a root tip squash, find every stage of mitosis and measure the mitotic index.', '製作根尖壓片，找出有絲分裂的每個時期，並測量有絲分裂指數。'),
  level: 'adv', field: 'cell', topics: ['cell-division', 'microscopy', 'staining', 'counting', 'plants'], minutes: 50, difficulty: 3, symbol: 'Mi',
  objective: tr(
    'Prepare a stained squash of a root tip meristem, identify cells in interphase and in each stage of mitosis, and calculate a mitotic index from a count.',
    '製作染色的根尖分生組織壓片，辨認間期與有絲分裂各時期的細胞，並由計數算出有絲分裂指數。'),
  theory: [
    tr('Growth in length of a root comes from the **apical meristem**, a zone about 1 mm long just behind the root cap, where cells divide by mitosis. Further back the cells only elongate.',
      '根的伸長來自**頂端分生組織**：位於根冠後方、長約 1 mm 的區域，細胞在此進行有絲分裂。再往後的細胞只會伸長。'),
    tr('To see chromosomes the tissue must be one cell thick. Warm **hydrochloric acid** dissolves the middle lamella that glues the walls together, a stain such as **aceto-carmine** colours the chromosomes, and a firm **squash** spreads the softened cells into a single layer.',
      '要看到染色體，組織必須攤成一層細胞。溫熱的**鹽酸**能溶解黏合細胞壁的中膠層，**醋酸洋紅**等染劑把染色體染色，再用力**壓片**，把軟化的細胞壓散成單層。'),
    tr('A squash is a snapshot: each cell is caught wherever it was in the cell cycle. The **mitotic index** is the fraction of cells in mitosis, and the fraction of cells in any stage is proportional to how long that stage lasts.',
      '壓片就像一張快照：每個細胞都停在它當時所處的細胞週期階段。**有絲分裂指數**是正在分裂的細胞所佔的比例，而處於某一時期的細胞比例與該時期的長短成正比。'),
  ],
  safety: [
    tr('1 M hydrochloric acid is an irritant, and it is used warm: wear eye protection and handle the root tips with tweezers.', '1 M 鹽酸有刺激性，而且是溫熱使用：戴護目鏡，用鑷子夾取根尖。'),
    tr('Aceto-carmine contains ethanoic acid and stains skin and clothes: wear gloves.', '醋酸洋紅含有醋酸，會染色皮膚和衣物：戴手套。'),
    tr('Press on the coverslip straight down through a folded paper towel. Thin glass breaks if it is twisted.', '隔著摺疊的擦手紙垂直往下壓蓋玻片。薄玻璃一扭就會破。'),
  ],
  reagents: [
    { id: 'carmine', name: tr('Aceto-carmine stain', '醋酸洋紅液'), color: C.carmine, form: 'drops', hazards: ['irritant'] },
    { id: 'water', name: tr('Distilled water', '蒸餾水'), formula: 'H2O', color: C.water, form: 'drops' },
    { id: 'iodine', name: tr('Iodine solution', '碘液'), formula: 'I2/KI', color: C.iodineSoln, form: 'drops', hazards: ['harmful'] },
  ],
  tools: ['tweezers', 'scalpel', 'needle', 'coverslip', 'thumb', 'filter-paper'],
  scene: [
    { id: 'scope', kind: 'microscope', x: 280, label: tr('Microscope', '顯微鏡') },
    { id: 'tile', kind: 'tile', x: 580, props: { slots: 1 } },
    { id: 'slide', kind: 'slide', on: 'tile', label: tr('Slide', '載玻片') },
    { id: 'bath', kind: 'waterBath', x: 850, label: tr('Water bath, 60 °C', '60 °C 水浴'), state: { level: 0.6, color: C.water, temp: 60 } },
    { id: 'acid', kind: 'boilingTube', in: 'bath', label: tr('Root tips in 1 M HCl', '浸在 1 M 鹽酸中的根尖'), state: { level: 0.3, color: C.acid, solid: 0.12, solidColor: '#f4efe0', solidKind: 'strip' } },
  ],
  steps: [
    {
      title: tr('Explain the acid treatment', '說明酸處理的目的'),
      action: {
        type: 'choose',
        prompt: tr('The root tips have been in 1 M hydrochloric acid at 60 °C for 5 minutes. What is that for?', '根尖已在 60 °C 的 1 M 鹽酸中浸泡 5 分鐘。目的是什麼？'),
        options: [
          tr('To make the cells divide faster', '讓細胞分裂得更快'),
          tr('To stain the chromosomes', '把染色體染色'),
          tr('To dissolve the middle lamella so that the cells can be spread apart', '溶解中膠層，使細胞可以被壓散'),
          tr('To remove the root cap', '去除根冠'),
        ],
        answer: 2,
        feedback: [
          tr('The acid kills and fixes the cells at once: every one stops where it was in the cycle.', '酸會立刻殺死並固定細胞：每個細胞都停在當時的週期階段。'),
          tr('Hydrochloric acid has no colour. The stain comes next.', '鹽酸沒有顏色，染色是下一步。'),
          null,
          tr('The root cap stays on. It is cut away or simply ignored under the microscope.', '根冠還在，之後切掉或在顯微鏡下略過即可。'),
        ],
      },
      explain: tr('The acid hydrolyses the pectin that holds neighbouring walls together. Without it, squashing would leave thick lumps with the chromosomes hidden.', '酸會水解黏合相鄰細胞壁的果膠。少了這一步，壓片後仍是厚厚一團，看不到染色體。'),
    },
    {
      title: tr('Lift a root tip out of the acid with tweezers', '用鑷子把一條根尖從鹽酸中夾出來'),
      detail: tr('Hold it by the cut end, not the tip, and touch it on paper to drain the acid.', '夾住切口那一端，不要夾尖端，並在紙上輕點一下瀝乾酸液。'),
      action: { type: 'use', tool: 'tweezers', on: 'acid' },
      effects: [{ on: 'acid', set: { solid: 0.08 }, over: 0.4 }],
      observe: tr('The root is soft and white, with an opaque, slightly yellow tip.', '根變得柔軟而潔白，尖端不透明、略帶黃色。'),
    },
    {
      title: tr('Lay the root on the slide', '把根放在載玻片上'),
      action: { type: 'use', tool: 'tweezers', on: 'slide' },
      effects: [{ on: 'slide', set: { solid: 0.4, solidColor: '#f4efe0' }, over: 0.4 }],
      observe: tr('About 1 cm of root lies on the glass.', '約 1 cm 長的根躺在玻片上。'),
    },
    {
      title: tr('Cut off the last 2 mm and discard the rest', '切下最末端 2 mm，其餘丟棄'),
      detail: tr('Keep the pointed end. The meristem is in the opaque tip; everything behind it has stopped dividing.', '保留尖的那一端。分生組織就在不透明的尖端，後面的細胞已經停止分裂。'),
      action: { type: 'use', tool: 'scalpel', on: 'slide' },
      effects: [{ on: 'slide', set: { solid: 0.15 }, over: 0.4 }],
      observe: tr('Only the tip, the size of a pinhead, is left on the slide.', '玻片上只剩下針頭大小的尖端。'),
    },
    {
      title: tr('Cover the tip with a drop of aceto-carmine', '在根尖上滴 1 滴醋酸洋紅液'),
      action: { type: 'add', reagent: 'carmine', to: 'slide', amount: tr('1 drop', '1 滴') },
      effects: [{ on: 'slide', set: { level: 0.5, color: C.carmine }, over: 0.5 }],
      observe: tr('The tip sits in a drop of deep red stain.', '根尖浸在一滴深紅色的染液中。'),
      wrong: [{ if: 'add:iodine>slide', say: tr('Iodine stains starch and cytoplasm. Chromosomes need a stain that binds to DNA, such as aceto-carmine.', '碘液染的是澱粉和細胞質。染色體需要能與 DNA 結合的染劑，例如醋酸洋紅。') }],
    },
    {
      title: tr('Tease the tip apart with a mounted needle', '用解剖針把根尖撥散'),
      detail: tr('Break it into the smallest fragments you can, so that the stain reaches every cell.', '盡量撥成最小的碎塊，讓染液能接觸到每個細胞。'),
      action: { type: 'use', tool: 'needle', on: 'slide' },
      effects: [{ on: 'slide', set: { solid: 0.22, solidColor: C.carmine }, over: 0.8 }],
      observe: tr('The tip falls apart into a cloudy smear in the stain.', '根尖在染液中散成一片混濁。'),
    },
    {
      title: tr('Leave it to stain for 3 minutes', '染色 3 分鐘'),
      action: { type: 'wait', label: tr('Wait 3 minutes', '等待 3 分鐘') },
      observe: tr('The fragments have turned deep red.', '碎塊染成了深紅色。'),
    },
    {
      title: tr('Lower a coverslip over the stain', '蓋上蓋玻片'),
      action: { type: 'use', tool: 'coverslip', on: 'slide' },
      effects: [{ on: 'slide', set: { lid: 1 }, over: 1.2 }],
      observe: tr('The coverslip rests on the fragments.', '蓋玻片壓在碎塊上。'),
    },
    {
      title: tr('Squash: press straight down through a paper towel', '壓片：隔著擦手紙垂直往下壓'),
      detail: tr('Fold the towel over the slide and press firmly with your thumb. Do not let the coverslip slide sideways: that rolls the cells up and tears the chromosomes.', '把擦手紙摺好蓋在玻片上，用拇指用力往下壓。不要讓蓋玻片橫向滑動，否則細胞會捲起來，染色體也會被扯斷。'),
      action: { type: 'use', tool: 'thumb', on: 'slide' },
      effects: [{ on: 'slide', set: { solid: 0.08, level: 0.3 }, over: 0.8 }],
      observe: tr('The fragments spread into a pale pink film, and the towel soaks up the extra stain.', '碎塊被壓成一層淡粉紅色的薄膜，多餘的染液被擦手紙吸走。'),
    },
    {
      title: tr('Put the slide on the stage', '把玻片放上載物台'),
      action: { type: 'place', item: 'slide', at: 'scope' },
      effects: [{ on: 'scope', set: { on: 1 } }],
      observe: tr('A pink smear lies over the light.', '粉紅色的壓片正對著光源。'),
    },
    {
      title: tr('Find the root tip on 4×', '用 4× 找到根尖'),
      action: scope({ kind: 'view', objective: 4, at: 'tip' }),
      observe: tr('The squash keeps the outline of the root: a rounded cap at one end and files of cells running back from it.', '壓片仍保有根的輪廓：一端是圓鈍的根冠，細胞一列列向後延伸。'),
    },
    {
      title: tr('Turn to 10× and centre the meristem', '換到 10×，把分生區移到中央'),
      detail: tr('Look just behind the cap for small, square cells with large, darkly stained nuclei.', '在根冠後方尋找小而方正、細胞核大且染色深的細胞。'),
      hints: [tr('Long, pale cells with small nuclei belong to the zone of elongation: you have gone too far from the tip.', '細長、顏色淡、細胞核小的細胞屬於伸長區：表示離尖端太遠了。')],
      action: scope({ kind: 'view', objective: 10, at: 'meristem' }),
      observe: tr('The meristem is a dense band of small cells. Here and there a nucleus is replaced by dark threads or bars.', '分生區是一片密集的小細胞。有些細胞的細胞核被深色的絲狀或棒狀構造取代。'),
    },
    {
      title: tr('On 40×, find one cell in each stage of mitosis', '在 40× 下，找出有絲分裂每個時期各一個細胞'),
      detail: tr('Tap a cell, then name its stage. Use the fine focus all the time: the cells lie at slightly different heights.', '點一下細胞，再選出它的時期。隨時用細調節輪補焦：細胞的高度略有不同。'),
      hints: [tr('Metaphase and anaphase are the shortest stages, so they are the rarest. Search the whole meristem.', '中期和後期最短，所以最少見。要把整個分生區都找一遍。')],
      action: scope({ kind: 'label', objective: 40, classes: PHASES, need: DIVIDING }),
      observe: tr('Prophase, metaphase, anaphase and telophase are all there, scattered among many more cells in interphase.', '前期、中期、後期和末期都找到了，散布在數量多得多的間期細胞之間。'),
    },
    {
      title: tr('Mark every cell in mitosis inside the square', '把方框內所有正在分裂的細胞標出來'),
      detail: tr('Any stage from prophase to telophase counts. Cells in interphase are counted for you to give the total.', '從前期到末期都算。間期細胞會自動計入總數。'),
      action: scope({ kind: 'count', objective: 40, frame: 160, cls: DIVIDING, recordAs: tr('Cells in mitosis', '分裂中的細胞'), totalAs: tr('Cells in the square', '方框內的細胞') }),
      observe: tr('Only a minority of the cells in the square are dividing.', '方框內只有少數細胞正在分裂。'),
    },
    {
      title: tr('Calculate the mitotic index', '計算有絲分裂指數'),
      action: {
        type: 'input',
        prompt: tr('What is the mitotic index of this field, in %?', '這個視野的有絲分裂指數是多少 %？'),
        answer: (d) => (d['Cells in mitosis'] / d['Cells in the square']) * 100, unit: '%', tolerance: 0.03,
        solution: tr('Mitotic index = cells in mitosis ÷ total cells × 100.', '有絲分裂指數 = 分裂中的細胞數 ÷ 細胞總數 × 100。'),
      },
    },
    {
      title: tr('Explain why most cells are in interphase', '解釋為什麼大多數細胞處於間期'),
      action: {
        type: 'choose',
        prompt: tr('Even in the meristem, most cells are in interphase. Why?', '即使在分生區，大多數細胞仍處於間期。為什麼？'),
        options: [
          tr('Interphase takes up most of the cell cycle', '間期佔了細胞週期的大部分時間'),
          tr('Most of the cells have stopped dividing for good', '大多數細胞已經永久停止分裂'),
          tr('The stain does not work on dividing cells', '染劑對分裂中的細胞沒有作用'),
          tr('The acid destroyed the dividing cells', '鹽酸破壞了分裂中的細胞'),
        ],
        answer: 0,
      },
      explain: tr('During interphase the cell grows and copies its DNA, which takes most of the cycle. Mitosis is the shorter part.', '間期中細胞要生長並複製 DNA，佔去週期的大部分時間；有絲分裂只是較短的一段。'),
    },
    {
      title: tr('Estimate how long mitosis lasts', '估計有絲分裂持續多久'),
      action: {
        type: 'input',
        prompt: tr('The cell cycle in an onion root tip takes about 20 hours. From your mitotic index, how many hours does mitosis last?', '洋蔥根尖的細胞週期約 20 小時。根據你的有絲分裂指數，有絲分裂持續幾小時？'),
        answer: (d) => (d['Cells in mitosis'] / d['Cells in the square']) * 20, unit: 'h', tolerance: 0.05,
        solution: tr('Time in a stage = fraction of cells in that stage × length of the cycle = mitotic index ÷ 100 × 20 h.', '某時期的長度 = 處於該時期的細胞比例 × 週期長度 = 有絲分裂指數 ÷ 100 × 20 小時。'),
      },
      explain: tr('One field is a small sample. Real estimates pool several hundred cells from several fields.', '一個視野只是很小的樣本。實際估算會合計好幾個視野、數百個細胞。'),
    },
  ],
  summary: [
    tr('Acid softens the tissue, aceto-carmine stains the chromosomes and a firm squash spreads the cells into one layer.', '鹽酸軟化組織，醋酸洋紅把染色體染色，用力壓片則把細胞壓散成一層。'),
    tr('Prophase: threads. Metaphase: a band across the equator. Anaphase: two Vs moving apart. Telophase: two clumps and a new cell plate.', '前期：絲狀。中期：赤道板上的一條帶。後期：兩組 V 字形分開。末期：兩團染色體與新的細胞板。'),
    tr('Mitotic index = dividing cells ÷ all cells. The proportion of cells in a stage shows how long that stage lasts.', '有絲分裂指數 = 分裂中的細胞 ÷ 全部細胞。處於某時期的細胞比例反映該時期的長短。'),
  ],
});
