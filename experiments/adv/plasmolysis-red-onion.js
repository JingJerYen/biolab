// @ts-check
import { defineExperiment, C, tr } from '../../src/define.js';

/** The same piece of epidermis, bathed in sucrose solution of concentration `conc` (mol/L). */
const scope = (task, conc) => ({ type: /** @type {'scope'} */ ('scope'), item: 'scope', slide: 'red-onion', opts: { conc }, keep: true, task });

const irrigate = (reagent, n, color, text) => [
  {
    title: text.addTitle,
    detail: tr('The slide stays on the stage. Put the drop against one edge of the coverslip.', '玻片留在載物台上，把溶液滴在蓋玻片的一側邊緣。'),
    action: { type: /** @type {'add'} */ ('add'), reagent, to: 'slide', amount: tr('2 drops', '2 滴') },
    effects: [{ on: 'slide', set: { blush: 0.3, blushColor: color }, over: 0.6 }],
    observe: tr('The drops sit against the edge of the coverslip.', '溶液貼著蓋玻片邊緣。'),
  },
  {
    title: text.drawTitle,
    detail: tr('Hold filter paper against the opposite edge until the new solution has been pulled right across. Do it twice so that the old liquid is fully replaced.', '把濾紙貼在另一側邊緣，直到新溶液完全被拉過去。重複兩次，把原來的液體徹底換掉。'),
    action: { type: /** @type {'use'} */ ('use'), tool: 'filter-paper', on: 'slide' },
    effects: [{ on: 'slide', set: { blush: 1 }, over: 1.4 }, { on: 'slide', set: { blush: 0 }, over: 0.3, delay: 1.6 }],
    observe: text.drawn,
  },
];

export default defineExperiment({
  id: 'plasmolysis-red-onion',
  title: tr('Plasmolysis in red onion cells', '紫洋蔥表皮細胞的質壁分離'),
  subtitle: tr('Watch the same cells lose water in sucrose solution, count them, and bring them back.', '觀察同一批細胞在蔗糖溶液中失水，數一數，再讓它們復原。'),
  level: 'adv', field: 'cell', topics: ['osmosis', 'microscopy', 'counting', 'transport', 'plants'], minutes: 40, difficulty: 2, symbol: 'Pl',
  objective: tr(
    'Change the solution around living epidermal cells without disturbing them, recognise turgid and plasmolysed cells, find the percentage plasmolysed in 0.5 mol/L sucrose, and relate it to the water potential of the cell sap.',
    '在不擾動細胞的情況下更換活表皮細胞周圍的溶液，辨認膨脹與質壁分離的細胞，求出在 0.5 mol/L 蔗糖溶液中質壁分離的百分率，並與細胞液的水勢連結。'),
  theory: [
    tr('The outer epidermis of a red onion scale has **anthocyanin** dissolved in its vacuoles, so the living protoplast is coloured purple without any stain, while the wall stays colourless.',
      '紫洋蔥鱗葉外表皮的液胞中溶有**花青素**，所以不必染色，活的原生質體本身就是紫色，細胞壁則是無色的。'),
    tr('Water moves by **osmosis** from a higher to a lower water potential through the partially permeable cell membrane. In a solution more concentrated than the cell sap, the vacuole loses water and shrinks, and the membrane pulls away from the wall: **plasmolysis**. The wall itself is fully permeable and hardly shrinks.',
      '水藉由**滲透作用**，通過選擇性通透的細胞膜，從水勢高處移向水勢低處。在比細胞液更濃的溶液中，液胞失水縮小，細胞膜與細胞壁分離，這就是**質壁分離**。細胞壁本身是全通透的，幾乎不會收縮。'),
    tr('Cells differ a little in their sap, so they do not all plasmolyse at the same concentration. The concentration at which **50 %** are plasmolysed is **incipient plasmolysis**: there the pressure potential is zero, and the water potential of the solution equals the solute potential of the average cell.',
      '各細胞的細胞液濃度略有不同，所以不會在同一濃度同時發生質壁分離。**50 %** 細胞發生質壁分離時的濃度稱為**初始質壁分離**：此時壓力勢為零，溶液的水勢等於細胞的平均溶質勢。'),
  ],
  safety: [
    tr('Sucrose solution is harmless but sticky: wipe the stage if any runs off the slide, or the next slide will stick.', '蔗糖溶液無害但很黏：若流到載物台上要擦乾淨，否則下一片玻片會黏住。'),
    tr('Take care with the scalpel and with thin glass. Keep liquid off the objectives.', '小心使用解剖刀和薄玻璃。不要讓液體沾到物鏡。'),
  ],
  reagents: [
    { id: 'water', name: tr('Distilled water', '蒸餾水'), formula: 'H2O', color: C.water, form: 'drops' },
    { id: 's05', name: tr('Sucrose solution', '蔗糖溶液'), conc: '0.5 M', color: C.sucrose, form: 'drops' },
    { id: 's10', name: tr('Sucrose solution', '蔗糖溶液'), conc: '1.0 M', color: C.sucrose, form: 'drops' },
  ],
  tools: ['tweezers', 'coverslip', 'filter-paper', 'scalpel'],
  scene: [
    { id: 'scope', kind: 'microscope', x: 300, label: tr('Microscope', '顯微鏡') },
    { id: 'tile', kind: 'tile', x: 610, props: { slots: 1 } },
    { id: 'slide', kind: 'slide', on: 'tile', label: tr('Slide', '載玻片') },
    { id: 'onion', kind: 'watchGlass', x: 810, label: tr('Red onion scale', '紫洋蔥鱗葉'), state: { solid: 0.5, solidColor: C.redOnion, solidKind: 'chunks' } },
  ],
  steps: [
    {
      title: tr('Put a drop of distilled water on the slide', '在載玻片上滴 1 滴蒸餾水'),
      action: { type: 'add', reagent: 'water', to: 'slide', amount: tr('1 drop', '1 滴') },
      effects: [{ on: 'slide', set: { level: 0.5, color: C.water }, over: 0.5 }],
      observe: tr('A drop of water sits on the glass.', '玻片上有一滴水。'),
      wrong: [{ if: 'add:s05>slide', say: tr('Start in water, to see what fully turgid cells look like. The sucrose comes later.', '先用水製片，看看完全膨脹的細胞長什麼樣子，蔗糖溶液稍後再加。') }],
    },
    {
      title: tr('Score the purple outer surface with the scalpel', '用解剖刀在紫色外表皮上劃出小方格'),
      detail: tr('Cut a 5 mm square just through the coloured skin on the convex side of the scale. Only the outermost layer is purple.', '在鱗葉外側（凸面）的有色表皮上輕輕劃出 5 mm 見方，只要劃破表皮即可。只有最外面那一層是紫色的。'),
      action: { type: 'use', tool: 'scalpel', on: 'onion' },
      observe: tr('A small square is marked out in the purple skin.', '紫色表皮上劃出了一個小方格。'),
    },
    {
      title: tr('Peel the square off with tweezers and lay it in the drop', '用鑷子撕下方格，平鋪在水滴中'),
      detail: tr('It must be a single layer: thick pieces with white flesh attached are useless.', '一定要是單層細胞；帶著白色果肉的厚片沒有用。'),
      action: { type: 'use', tool: 'tweezers', on: 'slide' },
      effects: [{ on: 'slide', set: { solid: 0.3, solidColor: C.redOnion }, over: 0.4 }, { on: 'onion', set: { solid: 0.42 }, over: 0.4 }],
      observe: tr('A thin purple film floats flat in the water.', '一片紫色薄膜平攤在水中。'),
    },
    {
      title: tr('Lower a coverslip from one edge', '從一側放下蓋玻片'),
      action: { type: 'use', tool: 'coverslip', on: 'slide' },
      effects: [{ on: 'slide', set: { lid: 1 }, over: 1.2 }],
      observe: tr('The film is held flat under the coverslip.', '薄膜被蓋玻片壓平。'),
    },
    {
      title: tr('Put the slide on the stage', '把玻片放上載物台'),
      action: { type: 'place', item: 'slide', at: 'scope' },
      effects: [{ on: 'scope', set: { on: 1 } }],
      observe: tr('A purple speck lies over the light.', '一小片紫色正對著光源。'),
    },
    {
      title: tr('Look at the cells in water on 10×', '用 10× 觀察水中的細胞'),
      detail: tr('Find the specimen on 4× first.', '先用 4× 找到標本。'),
      action: scope({ kind: 'view', objective: 10, at: 'specimen' }, 0),
      observe: tr('Every cell is filled edge to edge with purple sap: the protoplast presses against the wall on all sides. The cells are **turgid**.', '每個細胞都被紫色細胞液填滿到邊緣，原生質體緊貼著四周的細胞壁。細胞處於**膨脹**狀態。'),
    },
    ...irrigate('s05', 2, C.sucrose, {
      addTitle: tr('Put 2 drops of 0.5 M sucrose at one edge of the coverslip', '在蓋玻片一側邊緣滴 2 滴 0.5 M 蔗糖溶液'),
      drawTitle: tr('Draw the sucrose solution under the coverslip', '把蔗糖溶液引流到蓋玻片下'),
      drawn: tr('The cells are now bathed in 0.5 M sucrose.', '細胞現在浸在 0.5 M 蔗糖溶液中。'),
    }),
    {
      title: tr('Leave the cells for 5 minutes', '靜置 5 分鐘'),
      detail: tr('Osmosis takes a few minutes to reach equilibrium.', '滲透作用需要幾分鐘才會達到平衡。'),
      action: { type: 'wait', label: tr('Wait 5 minutes', '等待 5 分鐘') },
      observe: tr('Five minutes pass.', '五分鐘過去了。'),
    },
    {
      title: tr('Mark every plasmolysed cell in the square', '把方框內發生質壁分離的細胞都標出來'),
      detail: tr('A cell counts as plasmolysed if the purple protoplast has pulled away from the wall anywhere, leaving a clear gap. Count a cell if more than half of it lies inside the square.', '只要紫色原生質體有任何一處離開細胞壁、露出透明空隙，就算質壁分離。細胞有一半以上在方框內才計入。'),
      hints: [tr('Look at the ends of each cell: the protoplast leaves the short end walls first.', '看每個細胞的兩端：原生質體最先離開較短的端壁。')],
      action: scope({ kind: 'count', objective: 10, frame: 620, cls: 'plasmolysed', tolerance: 2, recordAs: tr('Plasmolysed cells', '質壁分離的細胞'), totalAs: tr('Cells in the square', '方框內的細胞') }, 0.5),
      observe: tr('In some cells the protoplast has shrunk to a darker purple body with clear space at the ends; in others it still fills the cell.', '有些細胞的原生質體縮成顏色較深的紫色團塊，兩端露出透明空隙；有些則仍然填滿細胞。'),
    },
    {
      title: tr('Calculate the percentage of cells plasmolysed', '計算質壁分離的百分率'),
      action: {
        type: 'input',
        prompt: tr('What percentage of the cells in the square are plasmolysed?', '方框內的細胞有百分之多少發生質壁分離？'),
        answer: (d) => (d['Plasmolysed cells'] / d['Cells in the square']) * 100, unit: '%', tolerance: 0.03,
        solution: tr('Percentage = plasmolysed cells ÷ all cells in the square × 100.', '百分率 = 質壁分離的細胞數 ÷ 方框內的細胞總數 × 100。'),
      },
    },
    {
      title: tr('Interpret the percentage', '解讀這個百分率'),
      action: {
        type: 'choose',
        prompt: tr('More than half the cells are plasmolysed in 0.5 M sucrose. What does that say about the concentration at incipient plasmolysis (50 %)?', '在 0.5 M 蔗糖溶液中有超過一半的細胞質壁分離。這表示初始質壁分離（50 %）的濃度如何？'),
        options: [
          tr('It is exactly 0.5 M', '正好是 0.5 M'),
          tr('It is above 0.5 M', '高於 0.5 M'),
          tr('It cannot be estimated', '無法估計'),
          tr('It is a little below 0.5 M', '略低於 0.5 M'),
        ],
        answer: 3,
        feedback: [
          tr('At incipient plasmolysis only half the cells are plasmolysed. Here it is more than half.', '初始質壁分離時只有一半的細胞質壁分離，這裡超過一半了。'),
          tr('A stronger solution would plasmolyse even more cells, not fewer.', '更濃的溶液會讓更多細胞質壁分離，不會更少。'),
          tr('It can: more than 50 % means this solution is stronger than the average cell sap.', '可以估計：超過 50 % 表示這個溶液比平均的細胞液還濃。'),
          null,
        ],
      },
      explain: tr('Repeating the count in 0.3, 0.4, 0.6 M and plotting percentage against concentration gives the 50 % point, here about 0.47 M. That solution has the same water potential as the average cell sap has solute potential: about -1300 kPa.', '若再以 0.3、0.4、0.6 M 重複計數，畫出百分率對濃度的圖，就能讀出 50 % 的位置，這裡約為 0.47 M。該溶液的水勢等於細胞液的平均溶質勢，約 -1300 kPa。'),
    },
    ...irrigate('s10', 2, C.sucrose, {
      addTitle: tr('Put 2 drops of 1.0 M sucrose at the edge of the coverslip', '在蓋玻片邊緣滴 2 滴 1.0 M 蔗糖溶液'),
      drawTitle: tr('Draw the 1.0 M sucrose under the coverslip', '把 1.0 M 蔗糖溶液引流到蓋玻片下'),
      drawn: tr('The cells are now bathed in 1.0 M sucrose.', '細胞現在浸在 1.0 M 蔗糖溶液中。'),
    }),
    {
      title: tr('Turn to 40× and look at a fully plasmolysed cell', '換到 40×，觀察完全質壁分離的細胞'),
      action: scope({ kind: 'view', objective: 40, at: 'specimen' }, 1),
      observe: tr('In every cell the protoplast is a dark purple, rounded body, sometimes split in two, lying free inside the colourless box of the wall.', '每個細胞的原生質體都縮成深紫色的圓團，有時分成兩團，懸在無色的細胞壁框裡。'),
    },
    {
      title: tr('Say what fills the gap', '說明空隙裡是什麼'),
      action: {
        type: 'choose',
        prompt: tr('What is in the clear space between the cell wall and the shrunken protoplast?', '細胞壁和縮小的原生質體之間的透明空隙裡是什麼？'),
        options: [
          tr('Air', '空氣'),
          tr('Sucrose solution', '蔗糖溶液'),
          tr('Cell sap', '細胞液'),
          tr('A vacuum', '真空'),
        ],
        answer: 1,
        feedback: [
          tr('The cells are under water, and air would show as a dark-rimmed bubble.', '細胞浸在水溶液中，空氣會呈現邊緣很黑的氣泡。'),
          null,
          tr('The sap is still inside the vacuole: that is why the protoplast is a darker purple than before.', '細胞液仍在液胞內，所以原生質體的紫色比原來更深。'),
          tr('The wall is freely permeable, so the outside solution simply flows in.', '細胞壁是全通透的，外面的溶液會直接流進來。'),
        ],
      },
      explain: tr('The cellulose wall lets water and sucrose through freely. Only the cell membrane is partially permeable, so only the protoplast behaves as an osmometer.', '纖維素細胞壁可讓水和蔗糖自由通過。只有細胞膜是選擇性通透的，所以只有原生質體表現得像滲透計。'),
    },
    ...irrigate('water', 2, C.water, {
      addTitle: tr('Put 2 drops of distilled water at the edge of the coverslip', '在蓋玻片邊緣滴 2 滴蒸餾水'),
      drawTitle: tr('Draw water under the coverslip to wash the sucrose out', '把水引流到蓋玻片下，洗去蔗糖溶液'),
      drawn: tr('The cells are back in water.', '細胞又回到水中。'),
    }),
    {
      title: tr('Watch the cells recover', '觀察細胞復原'),
      action: scope({ kind: 'view', objective: 40, at: 'specimen' }, 0.02),
      observe: tr('The protoplasts swell until they fill their walls again: **deplasmolysis**.', '原生質體逐漸脹大，重新填滿細胞壁：這是**質壁分離復原**。'),
      explain: tr('Recovery shows that the cells were alive and their membranes intact throughout. A dead cell does not plasmolyse or recover, because its membrane no longer holds solutes in.', '能夠復原，表示細胞一直是活的，細胞膜也完好。死細胞不會質壁分離也不會復原，因為它的膜已經留不住溶質。'),
    },
  ],
  summary: [
    tr('In a solution of lower water potential than the cell sap, water leaves by osmosis and the protoplast pulls away from the wall (plasmolysis). In water it is reversed.', '在水勢低於細胞液的溶液中，水因滲透作用離開細胞，原生質體與細胞壁分離（質壁分離）；放回水中則會復原。'),
    tr('The wall is fully permeable, so the gap fills with the outside solution.', '細胞壁是全通透的，所以空隙裡充滿外界的溶液。'),
    tr('The concentration that plasmolyses half the cells has the same water potential as the cell sap: for red onion, a little under 0.5 M sucrose.', '使半數細胞質壁分離的濃度，其水勢與細胞液相同：紫洋蔥約略低於 0.5 M 蔗糖。'),
  ],
});
