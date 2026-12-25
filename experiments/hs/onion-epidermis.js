// @ts-check
import { defineExperiment, C, tr } from '../../src/define.js';

/** @param {any} task @param {'none' | 'iodine'} stain */
const scope = (task, stain) => ({ type: /** @type {'scope'} */ ('scope'), item: 'scope', slide: 'onion-epidermis', opts: { stain }, keep: true, task });

export default defineExperiment({
  id: 'onion-epidermis',
  title: tr('Onion epidermis: a wet mount', '洋蔥表皮細胞：製作水埋玻片'),
  subtitle: tr('Peel, mount and stain one layer of plant cells, and see what iodine adds.', '撕下一層植物細胞，製片、染色，看看碘液讓你多看到什麼。'),
  level: 'hs', field: 'cell', topics: ['microscopy', 'cell-structure', 'staining', 'plants'], minutes: 30, difficulty: 1, symbol: 'On',
  objective: tr(
    'Make a temporary wet mount of onion epidermis without air bubbles, stain it by drawing iodine under the coverslip, and identify the cell wall, cytoplasm and nucleus.',
    '製作沒有氣泡的洋蔥表皮臨時水埋玻片，用引流法讓碘液流入蓋玻片下染色，並辨認細胞壁、細胞質和細胞核。'),
  theory: [
    tr('The inner surface of an onion scale leaf is covered by an **epidermis one cell thick**. It peels off as a transparent sheet, so light passes through a single layer of cells: an ideal first specimen.',
      '洋蔥鱗葉的內側覆蓋著**只有一層細胞厚的表皮**，可以撕成一片透明薄膜，光線只需穿過一層細胞，是最理想的入門標本。'),
    tr('Living cells are almost colourless and bend light only slightly more than water does, so an unstained mount shows little but walls. **Closing the iris diaphragm** raises contrast; a **stain** does more. Iodine solution colours the nucleus and cytoplasm yellow-brown (and any starch blue-black).',
      '活細胞幾乎無色，折射率只比水略高，所以未染色的玻片只看得到細胞壁。**縮小光圈**可以提高對比，**染色**效果更好。碘液把細胞核和細胞質染成黃褐色（遇澱粉則呈藍黑色）。'),
    tr('A specimen is mounted in a drop of water under a **coverslip**, which flattens the drop, stops it drying and protects the objective. Lowering the coverslip from one edge lets the air escape instead of being trapped as bubbles.',
      '標本放在一滴水中，蓋上**蓋玻片**：它把水滴壓平、防止乾掉，也保護物鏡。蓋玻片要從一側慢慢放下，讓空氣跑出去，才不會困住氣泡。'),
  ],
  safety: [
    tr('Iodine solution stains skin and clothes and is harmful if swallowed: wear eye protection and wipe up spills.', '碘液會染黃皮膚和衣物，誤食有害：戴護目鏡，濺出時立即擦拭。'),
    tr('Slides and coverslips are thin glass. Handle them by the edges and put broken glass in the glass bin.', '載玻片和蓋玻片都是薄玻璃，拿取時捏住邊緣，破掉的要丟進碎玻璃回收桶。'),
  ],
  reagents: [
    { id: 'water', name: tr('Distilled water', '蒸餾水'), formula: 'H2O', color: C.water, form: 'drops' },
    { id: 'iodine', name: tr('Iodine solution', '碘液'), formula: 'I2/KI', color: C.iodineSoln, form: 'drops', hazards: ['harmful'] },
    { id: 'mb', name: tr('Methylene blue', '亞甲藍液'), color: C.methyleneBlue, form: 'drops', hazards: ['harmful'] },
  ],
  tools: ['tweezers', 'coverslip', 'filter-paper', 'needle'],
  scene: [
    { id: 'scope', kind: 'microscope', x: 300, label: tr('Microscope', '顯微鏡') },
    { id: 'tile', kind: 'tile', x: 610, props: { slots: 1 } },
    { id: 'slide', kind: 'slide', on: 'tile', label: tr('Slide', '載玻片') },
    { id: 'onion', kind: 'watchGlass', x: 810, label: tr('Onion scale leaf', '洋蔥鱗葉'), state: { solid: 0.5, solidColor: C.onion, solidKind: 'chunks' } },
  ],
  steps: [
    {
      title: tr('Put one drop of water in the middle of the slide', '在載玻片中央滴 1 滴水'),
      detail: tr('One drop is enough. Too much water floats the coverslip and the specimen drifts about.', '一滴就夠了。水太多會讓蓋玻片浮起來，標本也會漂來漂去。'),
      action: { type: 'add', reagent: 'water', to: 'slide', amount: tr('1 drop', '1 滴') },
      effects: [{ on: 'slide', set: { level: 0.5, color: C.water }, over: 0.5 }],
      observe: tr('A domed drop sits on the glass.', '玻片上有一顆鼓起的水滴。'),
      wrong: [{ if: 'add:iodine>slide', say: tr('Mount it in water first, to see what an unstained cell looks like. The iodine comes later.', '先用水製片，看看沒染色的細胞長什麼樣子，碘液等一下再用。') }],
    },
    {
      title: tr('Peel a piece of the inner epidermis with tweezers', '用鑷子撕下一小片內表皮'),
      detail: tr('Snap a scale leaf and pull: the thin skin on its concave side comes away. A piece about 5 mm square is plenty.', '把鱗葉折斷後一拉，內側（凹面）那層薄膜就會撕下來。約 5 mm 見方就夠了。'),
      action: { type: 'use', tool: 'tweezers', on: 'onion' },
      effects: [{ on: 'onion', set: { solid: 0.42 }, over: 0.4 }],
      observe: tr('A sheet as thin and clear as cling film comes away.', '撕下一片像保鮮膜一樣又薄又透明的薄膜。'),
    },
    {
      title: tr('Lay the epidermis flat in the drop', '把表皮平鋪在水滴中'),
      detail: tr('If it folds over, tease it flat with the tweezers: a fold is two or more layers of cells on top of each other.', '如果摺起來了，用鑷子把它撥平：摺疊的地方會有兩層以上的細胞重疊。'),
      action: { type: 'use', tool: 'tweezers', on: 'slide' },
      effects: [{ on: 'slide', set: { solid: 0.3, solidColor: C.onion }, over: 0.4 }],
      observe: tr('The piece floats out flat in the water.', '表皮在水中攤平了。'),
    },
    {
      title: tr('Lower a coverslip onto the drop from one edge', '從一側慢慢放下蓋玻片'),
      detail: tr('Touch one edge of the coverslip to the water at about 45°, support the other edge with a needle, and let it down slowly.', '讓蓋玻片的一邊以大約 45° 先接觸水滴，另一邊用解剖針撐住，再慢慢放下。'),
      hints: [tr('Dropping it flat traps air. Air bubbles look like perfect circles with thick black rims.', '直接平放會困住空氣。氣泡看起來是邊緣又黑又粗的正圓形。')],
      action: { type: 'use', tool: 'coverslip', on: 'slide' },
      effects: [{ on: 'slide', set: { lid: 1 }, over: 1.2 }],
      observe: tr('The water spreads to the edges of the coverslip and pushes the air out ahead of it.', '水沿著蓋玻片擴散到邊緣，把空氣往前推出去。'),
    },
    {
      title: tr('Put the slide on the stage', '把玻片放上載物台'),
      action: { type: 'place', item: 'slide', at: 'scope' },
      effects: [{ on: 'scope', set: { on: 1 } }],
      observe: tr('The specimen is almost invisible to the naked eye.', '用肉眼幾乎看不見標本。'),
    },
    {
      title: tr('Find the cells on 4×, then turn to 10×', '用 4× 找到細胞，再換到 10×'),
      detail: tr('An unstained specimen is hard to find. Focus on the edge of the coverslip or an air bubble first if you have to.', '未染色的標本不容易找。必要時可以先對焦在蓋玻片邊緣或氣泡上。'),
      action: scope({ kind: 'view', objective: 10, at: 'specimen' }, 'none'),
      observe: tr('Rows of long, brick-like cells with faint outlines. Hardly anything shows inside them.', '一排排長磚塊狀的細胞，輪廓很淡，裡面幾乎看不到東西。'),
    },
    {
      title: tr('Close the iris diaphragm until the walls stand out', '縮小光圈，讓細胞壁變明顯'),
      detail: tr('Contrast is controlled with the iris, brightness with the lamp. Do not use one for the other.', '對比用光圈調整，亮度用光源調整，兩者不要混用。'),
      action: scope({ kind: 'view', objective: 10, at: 'specimen', iris: [0.1, 0.45] }, 'none'),
      observe: tr('With a narrower cone of light the walls are much darker and easier to see, though the finest detail is a little coarser.', '光錐變窄後，細胞壁明顯變深、容易看清，但最細微的地方稍微變粗糙。'),
      explain: tr('A small aperture increases contrast and depth of field at the cost of resolution. For transparent, unstained cells that is a good bargain.', '縮小光圈會提高對比和景深，但犧牲解析度。對透明、未染色的細胞來說很划算。'),
    },
    {
      title: tr('Put a drop of iodine solution at one edge of the coverslip', '在蓋玻片的一側邊緣滴 1 滴碘液'),
      detail: tr('The coverslip stays where it is. The drop should touch its edge.', '不必掀開蓋玻片，讓碘液剛好碰到它的邊緣。'),
      action: { type: 'add', reagent: 'iodine', to: 'slide', amount: tr('1 drop', '1 滴') },
      effects: [{ on: 'slide', set: { blush: 0.35, blushColor: C.iodineSoln }, over: 0.6 }],
      observe: tr('A brown drop sits against the edge of the coverslip.', '一滴褐色的碘液貼著蓋玻片邊緣。'),
      wrong: [{ if: 'add:mb>slide', say: tr('Methylene blue is the usual stain for animal cells. For onion, iodine is the classic choice.', '亞甲藍液通常用來染動物細胞。洋蔥表皮的經典染劑是碘液。') }],
    },
    {
      title: tr('Draw the iodine through with filter paper', '用濾紙把碘液引流過去'),
      detail: tr('Hold the paper against the opposite edge of the coverslip. As it soaks up water, iodine is pulled across to replace it.', '把濾紙貼在蓋玻片的另一側邊緣。濾紙吸水時，碘液就會被拉過去補位。'),
      action: { type: 'use', tool: 'filter-paper', on: 'slide' },
      effects: [{ on: 'slide', set: { blush: 1, color: C.iodineSoln }, over: 1.6 }],
      observe: tr('The brown colour creeps under the coverslip from one side to the other.', '褐色從蓋玻片的一側慢慢滲到另一側。'),
      explain: tr('Irrigation changes the liquid around a specimen without moving it, so the same cells can be watched before and after.', '引流法能更換標本周圍的液體而不移動標本，所以可以觀察同一批細胞前後的變化。'),
    },
    {
      title: tr('Look at the stained cells on 10×', '用 10× 觀察染色後的細胞'),
      detail: tr('Open the iris again: a stained specimen has its own contrast.', '把光圈重新打開：染色後的標本本身就有對比。'),
      action: scope({ kind: 'view', objective: 10, at: 'specimen', iris: [0.5, 1] }, 'iodine'),
      observe: tr('Every cell now shows a yellow-brown **nucleus**, and the walls are sharper.', '現在每個細胞都看得到一個黃褐色的**細胞核**，細胞壁也更清楚。'),
    },
    {
      title: tr('Turn to 40× and focus on a nucleus', '換到 40× 並對焦在細胞核上'),
      detail: tr('Fine focus only. The nuclei do not all lie at the same height: some are against the upper wall, some against the lower.', '只用細調節輪。細胞核並不都在同一高度：有的貼著上壁，有的貼著下壁。'),
      action: scope({ kind: 'view', objective: 40, at: 'specimen', layer: ['nuclei-low', 'nuclei-high'] }, 'iodine'),
      observe: tr('The nucleus is a lens-shaped body with one or two darker nucleoli. Thin strands of cytoplasm cross the cell, and the rest is a large clear vacuole.', '細胞核呈扁圓形，裡面有一兩個顏色較深的核仁。細胞質形成細絲橫跨細胞，其餘是一個大而透明的液胞。'),
    },
    {
      title: tr('Explain what is missing', '說明少了什麼'),
      action: {
        type: 'choose',
        prompt: tr('These are plant cells, yet there are no chloroplasts. Why?', '這些是植物細胞，卻沒有葉綠體。為什麼？'),
        options: [
          tr('Iodine destroys chloroplasts', '碘液破壞了葉綠體'),
          tr('Chloroplasts are too small to see at 400×', '葉綠體太小，400× 看不到'),
          tr('The onion bulb grows underground as a storage organ, and its epidermis does not photosynthesise', '洋蔥鱗莖長在地下，是儲存器官，表皮細胞不行光合作用'),
          tr('Only animal cells have chloroplasts', '只有動物細胞才有葉綠體'),
        ],
        answer: 2,
        feedback: [
          tr('Iodine does not remove them: in a moss leaf stained with iodine the chloroplasts are plain to see.', '碘液不會讓葉綠體消失：用碘液染苔蘚葉片，葉綠體仍然清楚可見。'),
          tr('Chloroplasts are about 5 µm long, easily seen at 400×.', '葉綠體長約 5 µm，400× 很容易看到。'),
          null,
          tr('It is the other way round.', '正好相反。'),
        ],
      },
      explain: tr('Not every plant cell has chloroplasts. They develop only in cells exposed to light, such as the mesophyll of a leaf.', '並不是每個植物細胞都有葉綠體，只有照得到光的細胞（例如葉肉細胞）才會發育出來。'),
    },
    {
      title: tr('Estimate the length of a cell', '估計一個細胞的長度'),
      action: {
        type: 'input',
        prompt: tr('On 10× the field is 1.6 mm across, and about 5 cells fit end to end across it. How long is one cell, in µm?', '10× 的視野直徑是 1.6 mm，大約可以首尾相接排下 5 個細胞。一個細胞長多少 µm？'),
        answer: 320, unit: 'µm', tolerance: 0.05,
        solution: tr('1.6 mm = 1600 µm. 1600 µm ÷ 5 = **320 µm**, about a third of a millimetre.', '1.6 mm = 1600 µm。1600 µm ÷ 5 = **320 µm**，約三分之一毫米。'),
      },
    },
  ],
  summary: [
    tr('A wet mount is a specimen in a drop of water under a coverslip lowered from one edge, so that no air is trapped.', '水埋玻片是把標本放在水滴中，再從一側放下蓋玻片，避免困住空氣。'),
    tr('Unstained cells are nearly transparent: close the iris for contrast, or stain them. Iodine drawn under the coverslip shows the nucleus.', '未染色的細胞幾乎透明：可縮小光圈提高對比，或加以染色。用引流法加入碘液後，細胞核就顯現出來。'),
    tr('An onion epidermal cell has a cell wall, a thin layer of cytoplasm, a nucleus and a large vacuole, but no chloroplasts.', '洋蔥表皮細胞有細胞壁、薄薄的細胞質、細胞核和大液胞，但沒有葉綠體。'),
  ],
});
