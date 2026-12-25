// @ts-check
import { defineExperiment, C, tr } from '../../src/define.js';

export default defineExperiment({
  id: 'smoke-test',
  title: tr('Smoke test', '測試'),
  subtitle: tr('Temporary.', '暫時的。'),
  level: 'hs', field: 'biochem', topics: ['food-tests'], minutes: 5, difficulty: 1, symbol: 'St',
  objective: tr('Test.', '測試。'),
  theory: [tr('Test.', '測試。')],
  safety: [tr('Test.', '測試。')],
  reagents: [{ id: 'iodine', name: tr('Iodine solution', '碘液'), color: C.iodineSoln, form: 'drops' }],
  scene: [
    { id: 'scope', kind: 'microscope', x: 330, label: tr('Microscope', '顯微鏡') },
    { id: 'slide', kind: 'slide', x: 560, label: tr('Slide', '載玻片') },
    { id: 'tube', kind: 'testTube', x: 700, label: tr('Starch', '澱粉液'), state: { level: 0.5, color: C.starch } },
  ],
  steps: [
    { title: tr('Add 2 drops of iodine to the starch', '在澱粉液中加 2 滴碘液'), action: { type: 'add', reagent: 'iodine', to: 'tube', amount: '2 drops' }, effects: [{ on: 'tube', set: { color: C.blueBlack } }], observe: tr('Blue-black.', '藍黑色。') },
    { title: tr('Put a drop of iodine on the slide', '在載玻片上滴 1 滴碘液'), action: { type: 'add', reagent: 'iodine', to: 'slide', amount: '1 drop' }, effects: [{ on: 'slide', set: { level: 0.5, color: C.iodineSoln } }], observe: tr('A drop.', '一滴。') },
    { title: tr('Put the slide on the stage', '把玻片放上載物台'), action: { type: 'place', item: 'slide', at: 'scope' }, effects: [{ on: 'scope', set: { on: 1 } }], observe: tr('On the stage.', '放好了。') },
    { title: tr('Find the root tip on 4× and bring the meristem into view', '用 4× 找到根尖，把分生區移進視野'), action: { type: 'scope', item: 'scope', slide: 'onion-root-tip', task: { kind: 'view', objective: 4, at: 'meristem' } }, observe: tr('A dark band.', '一條深色帶。') },
    { title: tr('Go to 40× and find one cell in metaphase and one in anaphase', '換到 40×，找出一個中期和一個後期的細胞'), action: { type: 'scope', item: 'scope', slide: 'onion-root-tip', task: { kind: 'label', objective: 40, need: ['metaphase', 'anaphase'], classes: [
      { id: 'interphase', name: tr('Interphase', '間期') }, { id: 'prophase', name: tr('Prophase', '前期') }, { id: 'metaphase', name: tr('Metaphase', '中期'), tell: tr('chromosomes lined up across the middle', '染色體排在細胞中央') }, { id: 'anaphase', name: tr('Anaphase', '後期') }, { id: 'telophase', name: tr('Telophase', '末期') }] } }, observe: tr('Found.', '找到了。') },
    { title: tr('Mark every dividing cell in the square', '把方框內正在分裂的細胞都標出來'), action: { type: 'scope', item: 'scope', slide: 'onion-root-tip', task: { kind: 'count', objective: 40, frame: 160, cls: ['prophase', 'metaphase', 'anaphase', 'telophase'], recordAs: tr('Cells in mitosis', '分裂中的細胞'), totalAs: tr('Cells in the square', '方框內的細胞') } }, observe: tr('Counted.', '數好了。') },
    { title: tr('Mitotic index', '有絲分裂指數'), action: { type: 'input', prompt: tr('Mitotic index in %?', '有絲分裂指數（%）？'), answer: (d) => (d['Cells in mitosis'] / d['Cells in the square']) * 100, unit: '%', solution: tr('Divide.', '相除。') } },
  ],
  summary: [tr('Done.', '完成。'), tr('Done again.', '又完成。')],
});
