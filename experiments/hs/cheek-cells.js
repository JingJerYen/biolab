// @ts-check
import { defineExperiment, C, tr } from '../../src/define.js';

const scope = (task) => ({ type: /** @type {'scope'} */ ('scope'), item: 'scope', slide: 'cheek-cells', task });

export default defineExperiment({
  id: 'cheek-cells',
  title: tr('Human cheek cells', '人類口腔上皮細胞'),
  subtitle: tr('Stain your own cells with methylene blue and compare them with a plant cell.', '用亞甲藍液染自己的細胞，並和植物細胞比較。'),
  level: 'hs', field: 'cell', topics: ['microscopy', 'cell-structure', 'staining', 'animals'], minutes: 25, difficulty: 1, symbol: 'Ch',
  objective: tr(
    'Collect cheek epithelial cells safely, stain them with methylene blue, find them at low power and describe how an animal cell differs from a plant cell.',
    '安全地採集口腔上皮細胞，用亞甲藍液染色，在低倍下找到它們，並說明動物細胞和植物細胞的差異。'),
  theory: [
    tr('The inside of the cheek is lined with **squamous epithelium**: thin, flat cells that are shed all the time. A gentle rub with a swab collects hundreds.',
      '口腔內側覆蓋著**鱗狀上皮**：又薄又扁的細胞，會不斷脫落。用棉花棒輕輕一刮就能採到幾百個。'),
    tr('**Methylene blue** is a basic (positively charged) dye. It binds to acidic, negatively charged molecules, above all the DNA and RNA of the nucleus, which therefore stains darkest.',
      '**亞甲藍**是鹼性（帶正電）染劑，會與酸性、帶負電的分子結合，尤其是細胞核中的 DNA 和 RNA，所以細胞核染得最深。'),
    tr('An animal cell has **no cell wall**, so its outline is irregular and easily folded, and it has no large central vacuole.',
      '動物細胞**沒有細胞壁**，所以外形不規則、容易摺疊，也沒有中央大液胞。'),
  ],
  safety: [
    tr('Use only your own cells, and a fresh swab straight from its wrapper.', '只能採自己的細胞，並使用剛拆封的新棉花棒。'),
    tr('Saliva can carry infection: the used swab, and afterwards the slide and coverslip, go straight into disinfectant.', '唾液可能帶有病原體：用過的棉花棒以及觀察完的載玻片和蓋玻片，都要直接放進消毒液。'),
    tr('Methylene blue is harmful and stains skin and clothes.', '亞甲藍液有害，且會染色皮膚和衣物。'),
  ],
  reagents: [
    { id: 'mb', name: tr('Methylene blue', '亞甲藍液'), conc: '0.1 %', color: C.methyleneBlue, form: 'drops', hazards: ['harmful'] },
    { id: 'iodine', name: tr('Iodine solution', '碘液'), formula: 'I2/KI', color: C.iodineSoln, form: 'drops', hazards: ['harmful'] },
  ],
  tools: ['swab', 'coverslip', 'filter-paper', 'tweezers'],
  scene: [
    { id: 'scope', kind: 'microscope', x: 290, label: tr('Microscope', '顯微鏡') },
    { id: 'tile', kind: 'tile', x: 600, props: { slots: 1 } },
    { id: 'slide', kind: 'slide', on: 'tile', label: tr('Slide', '載玻片') },
    { id: 'bin', kind: 'beaker', x: 820, scale: 0.85, label: tr('Disinfectant', '消毒液'), state: { level: 0.55, color: 'rgba(250,226,236,0.55)' } },
  ],
  steps: [
    {
      title: tr('Rub the inside of your cheek with a swab and smear it on the slide', '用棉花棒輕刮口腔內側，再塗在載玻片上'),
      detail: tr('Rub gently for ten seconds, then roll the swab over the middle of the slide in a streak about 2 cm long.', '輕刮約十秒，然後在載玻片中央滾動棉花棒，塗出約 2 cm 長的一道。'),
      action: { type: 'use', tool: 'swab', on: 'slide' },
      effects: [{ on: 'slide', set: { level: 0.18, color: 'rgba(236,240,240,0.5)' }, over: 0.5 }],
      observe: tr('A faint cloudy streak is left on the glass.', '玻片上留下一道淡淡的混濁痕跡。'),
    },
    {
      title: tr('Drop the used swab into the disinfectant', '把用過的棉花棒丟進消毒液'),
      detail: tr('At once, before it touches the bench.', '立刻丟，不要讓它碰到桌面。'),
      action: { type: 'use', tool: 'swab', on: 'bin' },
      effects: [{ on: 'bin', set: { solid: 0.12, solidColor: '#f3f0e6', solidKind: 'strip' }, over: 0.4 }],
      observe: tr('The swab sinks into the disinfectant.', '棉花棒沉入消毒液中。'),
    },
    {
      title: tr('Add one drop of methylene blue to the smear', '在抹片上滴 1 滴亞甲藍液'),
      action: { type: 'add', reagent: 'mb', to: 'slide', amount: tr('1 drop', '1 滴') },
      effects: [{ on: 'slide', set: { level: 0.5, color: C.methyleneBlue }, over: 0.5 }],
      observe: tr('The drop covers the smear.', '染液蓋住了抹片。'),
      wrong: [{ if: 'add:iodine>slide', say: tr('Iodine would show the cells faintly, but methylene blue picks out the nucleus far better.', '碘液也能讓細胞稍微顯現，但亞甲藍液更能突顯細胞核。') }],
    },
    {
      title: tr('Lower a coverslip from one edge', '從一側放下蓋玻片'),
      action: { type: 'use', tool: 'coverslip', on: 'slide' },
      effects: [{ on: 'slide', set: { lid: 1 }, over: 1.2 }],
      observe: tr('The stain spreads out under the coverslip.', '染液在蓋玻片下擴散開來。'),
    },
    {
      title: tr('Blot away the extra stain', '吸去多餘的染液'),
      detail: tr('Touch filter paper to the edge of the coverslip. Stain on top of the coverslip would end up on the objective.', '用濾紙輕觸蓋玻片邊緣。蓋玻片上面若有染液，會沾到物鏡。'),
      action: { type: 'use', tool: 'filter-paper', on: 'slide' },
      effects: [{ on: 'slide', set: { level: 0.3 }, over: 0.8 }],
      observe: tr('The paper turns blue and the slide is dry around the coverslip.', '濾紙變藍，蓋玻片周圍的玻片也乾了。'),
    },
    {
      title: tr('Put the slide on the stage', '把玻片放上載物台'),
      action: { type: 'place', item: 'slide', at: 'scope' },
      effects: [{ on: 'scope', set: { on: 1 } }],
      observe: tr('A pale blue smear lies over the light.', '淡藍色的抹片正對著光源。'),
    },
    {
      title: tr('Find a group of cells on 4×, then turn to 10×', '用 4× 找到一群細胞，再換到 10×'),
      detail: tr('On 4× the cells are only specks. Look for a cluster of blue dots and centre it.', '在 4× 下細胞只是小點。找一群藍色小點，把它移到中央。'),
      hints: [tr('The cells are scattered thinly along the streak. The stage map shows where the streak lies.', '細胞沿著塗抹的痕跡稀疏分布。載物台小地圖會顯示痕跡的位置。')],
      action: scope({ kind: 'view', objective: 10, at: 'cells' }),
      observe: tr('Pale blue flakes, some single and some overlapping in clumps, each with one dark dot.', '淡藍色的薄片，有的單獨、有的重疊成團，每一片都有一個深色小點。'),
    },
    {
      title: tr('Turn to 40× and focus on the cells', '換到 40× 並對焦在細胞上'),
      action: scope({ kind: 'view', objective: 40, at: 'cells' }),
      observe: tr('Each cell is a thin, irregular plate with a small, oval, dark blue **nucleus** and grainy cytoplasm. Some have an edge folded over. Tiny dark rods on and around them are mouth bacteria.', '每個細胞都是不規則的薄片，有一個小而橢圓、深藍色的**細胞核**和帶顆粒的細胞質。有些細胞的邊緣摺了起來。細胞上和周圍的深色小桿是口腔細菌。'),
    },
    {
      title: tr('Explain the dark nucleus', '解釋細胞核為什麼染得深'),
      action: {
        type: 'choose',
        prompt: tr('Why does the nucleus take up more methylene blue than the cytoplasm?', '為什麼細胞核吸收的亞甲藍比細胞質多？'),
        options: [
          tr('The dye is positively charged and binds to the negatively charged DNA', '染劑帶正電，會與帶負電的 DNA 結合'),
          tr('The nucleus is thicker than the rest of the cell', '細胞核比細胞其他部分厚'),
          tr('The nuclear envelope is blue', '核膜本身是藍色的'),
          tr('The nucleus is full of starch', '細胞核裡充滿澱粉'),
        ],
        answer: 0,
      },
      explain: tr('Dyes of this kind are called basic dyes, and structures that take them up (nuclei, ribosome-rich cytoplasm) are called basophilic.', '這類染劑稱為鹼性染劑，容易被它染色的構造（細胞核、富含核糖體的細胞質）稱為嗜鹼性。'),
    },
    {
      title: tr('Estimate the width of a cheek cell', '估計口腔上皮細胞的寬度'),
      action: {
        type: 'input',
        prompt: tr('On 40× the field is 400 µm across, and about 6 cells would fit side by side across it. How wide is one cell, in µm?', '40× 的視野直徑是 400 µm，大約可以並排 6 個細胞。一個細胞寬多少 µm？'),
        answer: 400 / 6, unit: 'µm', tolerance: 0.06,
        solution: tr('400 µm ÷ 6 ≈ **67 µm**. Cheek cells are 50 to 80 µm across, much smaller than an onion epidermal cell.', '400 µm ÷ 6 ≈ **67 µm**。口腔上皮細胞寬約 50 至 80 µm，比洋蔥表皮細胞小得多。'),
      },
    },
    {
      title: tr('Compare with the onion cell', '和洋蔥細胞比較'),
      action: {
        type: 'choose',
        prompt: tr('Which pair of structures does the onion epidermal cell have that the cheek cell lacks?', '洋蔥表皮細胞有、而口腔上皮細胞沒有的是哪兩種構造？'),
        options: [
          tr('Nucleus and cytoplasm', '細胞核和細胞質'),
          tr('Cell membrane and mitochondria', '細胞膜和粒線體'),
          tr('Nucleus and cell membrane', '細胞核和細胞膜'),
          tr('Cell wall and large central vacuole', '細胞壁和中央大液胞'),
        ],
        answer: 3,
      },
      explain: tr('Without a wall the cheek cell has no fixed shape: it folds and wrinkles, where onion cells keep their brick-like outline.', '沒有細胞壁，口腔上皮細胞就沒有固定形狀，會摺疊起皺；洋蔥細胞則維持磚塊般的輪廓。'),
    },
    {
      title: tr('Dispose of the slide', '處理用過的玻片'),
      action: {
        type: 'choose',
        prompt: tr('Where do the slide and coverslip go when you have finished?', '觀察完後，載玻片和蓋玻片要放到哪裡？'),
        options: [
          tr('Back in the slide box', '放回玻片盒'),
          tr('Into the beaker of disinfectant', '放進裝消毒液的燒杯'),
          tr('Rinsed under the tap and left to dry', '用自來水沖一沖後晾乾'),
          tr('Into the paper bin', '丟進廢紙簍'),
        ],
        answer: 1,
      },
      explain: tr('Anything that has touched saliva is treated as a possible source of infection and disinfected before it is washed.', '凡是接觸過唾液的物品都要視為可能的感染源，先消毒再清洗。'),
    },
  ],
  summary: [
    tr('Cheek cells are collected with a clean swab, stained with methylene blue, and everything that touched saliva is disinfected.', '用乾淨的棉花棒採集口腔上皮細胞，以亞甲藍液染色；凡接觸過唾液的物品都要消毒。'),
    tr('Methylene blue is a basic dye that binds to nucleic acids, so the nucleus stains darkest.', '亞甲藍是鹼性染劑，會與核酸結合，所以細胞核染得最深。'),
    tr('An animal cell has a membrane, cytoplasm and nucleus, but no cell wall and no large vacuole, so its shape is irregular.', '動物細胞有細胞膜、細胞質和細胞核，但沒有細胞壁和大液胞，所以形狀不規則。'),
  ],
});
