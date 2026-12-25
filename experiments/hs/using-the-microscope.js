// @ts-check
import { defineExperiment, tr } from '../../src/define.js';

const scope = (task) => ({ type: /** @type {'scope'} */ ('scope'), item: 'scope', slide: 'letter-e', task });

export default defineExperiment({
  id: 'using-the-microscope',
  title: tr('Using the light microscope', '光學顯微鏡的使用'),
  subtitle: tr('Find, focus and follow a printed letter "e" from 4× up to 40×.', '用印刷字母「e」練習對焦，從 4× 一路換到 40×。'),
  level: 'hs', field: 'cell', topics: ['microscopy', 'measurement'], minutes: 20, difficulty: 1, symbol: 'e',
  objective: tr(
    'Set up a compound microscope, bring a specimen into focus on low power, change objectives without losing it, and explain what the lenses do to the image.',
    '架設複式顯微鏡，先用低倍物鏡對焦，換高倍時不讓標本跑掉，並說明透鏡如何改變影像。'),
  theory: [
    tr('A compound microscope magnifies twice. The **objective** forms an enlarged, inverted image inside the tube, and the **eyepiece** (10×) magnifies that image again. Total magnification = eyepiece × objective.',
      '複式顯微鏡放大兩次。**物鏡**先在鏡筒內形成放大而倒立的像，**目鏡**（10×）再把這個像放大。總放大倍率 = 目鏡倍率 × 物鏡倍率。'),
    tr('The higher the power, the **smaller the field of view**, the **shallower the depth of field** and the **shorter the working distance** between the lens and the slide. On 40× the lens is less than a millimetre from the coverslip.',
      '倍率越高，**視野越小**、**景深越淺**，物鏡與玻片之間的**工作距離也越短**。40× 物鏡離蓋玻片不到 1 毫米。'),
    tr('The objectives are **parfocal**: once the image is sharp on one, it is nearly sharp on the next. So always find and centre the specimen on the lowest power, then go up one objective at a time, touching only the fine focus.',
      '各物鏡是**齊焦**的：在一個物鏡下對清楚，換下一個時幾乎仍然清楚。所以一定先用最低倍找到標本並移到中央，再一次換一個物鏡，只用細調節輪補焦。'),
  ],
  safety: [
    tr('Carry a microscope with two hands: one on the arm, one under the base.', '搬顯微鏡要用雙手：一手握鏡臂，一手托鏡座。'),
    tr('Never use the coarse focus on 40× or 100×: the lens can be driven through the coverslip.', '使用 40× 或 100× 時絕不可轉粗調節輪：物鏡會壓破蓋玻片。'),
    tr('Clean lenses only with lens tissue. Glass slides and coverslips are sharp when broken.', '鏡頭只能用拭鏡紙擦拭。玻片和蓋玻片破掉時很銳利。'),
  ],
  reagents: [],
  scene: [
    { id: 'scope', kind: 'microscope', x: 320, label: tr('Microscope', '顯微鏡') },
    { id: 'tile', kind: 'tile', x: 640, props: { slots: 1 } },
    { id: 'slide', kind: 'slide', on: 'tile', label: tr('Letter "e" slide', '字母 e 玻片'), state: { solid: 0.25, solidColor: '#f1efe4', lid: 1 } },
  ],
  steps: [
    {
      title: tr('Decide which objective to start with', '決定先用哪一個物鏡'),
      action: {
        type: 'choose',
        prompt: tr('The nosepiece carries 4×, 10×, 40× and 100× objectives. Which one should be in place when a new slide goes on the stage?', '轉盤上有 4×、10×、40×、100× 四個物鏡。放上新玻片時，應該用哪一個？'),
        options: [
          tr('40×, to see detail straight away', '40×，馬上就能看到細節'),
          tr('4×, the widest field and the most room under the lens', '4×，視野最大，鏡頭下的空間也最大'),
          tr('100×, the most powerful', '100×，倍率最高'),
          tr('Any of them: they are parfocal', '都可以，反正是齊焦的'),
        ],
        answer: 1,
        feedback: [
          tr('On 40× the field is only 0.4 mm wide and the lens sits under 1 mm from the slide. The specimen is hard to find and easy to hit.', '40× 的視野只有 0.4 mm 寬，物鏡離玻片不到 1 mm，既難找到標本，又容易撞到。'),
          null,
          tr('The 100× objective needs immersion oil and has almost no working distance.', '100× 物鏡要滴鏡油，而且幾乎沒有工作距離。'),
          tr('Parfocal objectives stay in focus when you change them, but you must first be in focus on one of them.', '齊焦是指換物鏡後仍大致清楚，但總得先在其中一個物鏡下對好焦。'),
        ],
      },
      explain: tr('The 4× objective shows a field 4 mm across and stays about 18 mm above the slide, so the specimen is easy to find and the coarse focus is safe to use.', '4× 物鏡的視野直徑約 4 mm，離玻片約 18 mm，容易找到標本，也可以放心使用粗調節輪。'),
    },
    {
      title: tr('Put the slide on the stage', '把玻片放上載物台'),
      detail: tr('Hold the slide by its edges, coverslip uppermost, and slip it under the stage clips. Switch the lamp on.', '捏住玻片邊緣，蓋玻片朝上，夾在載物台的玻片夾下，再打開光源。'),
      action: { type: 'place', item: 'slide', at: 'scope' },
      effects: [{ on: 'scope', set: { on: 1 } }],
      observe: tr('The slide lies flat under the clips with the scrap of newsprint over the hole in the stage.', '玻片平放在夾子下，那一小片報紙正對著載物台的通光孔。'),
    },
    {
      title: tr('Find the paper on 4× and bring it into focus', '用 4× 找到紙片並對焦'),
      detail: tr('Use the coarse focus to bring the stage up until the image appears, then sharpen it with the fine focus. Set the lamp so that the field is bright but not glaring.', '用粗調節輪把載物台升高到影像出現，再用細調節輪調清楚。調整光源，讓視野明亮但不刺眼。'),
      hints: [tr('The stage map shows where the specimen is on the slide. Move the stage until the cross is over it.', '載物台小地圖會顯示標本在玻片上的位置，把十字移到它上面。')],
      action: scope({ kind: 'view', objective: 4, at: 'specimen' }),
      observe: tr('Black print on a mat of paper fibres comes into focus.', '紙纖維上的黑色字跡變清楚了。'),
    },
    {
      title: tr('Centre the letter "e"', '把字母 e 移到視野正中央'),
      detail: tr('Watch which way the image moves when you move the slide.', '留意移動玻片時，影像往哪個方向跑。'),
      action: scope({ kind: 'view', objective: 4, at: 'e' }),
      observe: tr('Pushing the slide to the right sends the image to the left, and pushing it away sends the image towards you.', '玻片往右推，影像往左跑；玻片往前推，影像往自己這邊跑。'),
    },
    {
      title: tr('Describe the image of the letter', '描述字母的影像'),
      action: {
        type: 'choose',
        prompt: tr('The letter was mounted the right way up, as you would read it. How does it look down the microscope?', '字母在玻片上是正著放的，像平常閱讀那樣。從顯微鏡看下去是什麼樣子？'),
        options: [
          tr('Upside down and back to front (turned through 180°)', '上下顛倒、左右相反（轉了 180°）'),
          tr('The right way up, only larger', '和原來一樣，只是變大'),
          tr('Upside down only', '只有上下顛倒'),
          tr('Back to front only, like a mirror', '只有左右相反，像照鏡子'),
        ],
        answer: 0,
        feedback: [null,
          tr('Look again: the open side of the "e" now faces the other way and its bar is below the middle.', '再看一次：e 的開口朝向另一邊，橫線也跑到中線下方了。'),
          tr('It is reversed left to right as well.', '左右也相反了。'),
          tr('It is upside down as well.', '上下也顛倒了。')],
      },
      explain: tr('The objective forms a real, inverted image; the eyepiece magnifies it without turning it back. That is also why the image moves the opposite way to the slide.', '物鏡形成倒立的實像，目鏡只把它放大，不會再轉正。這也是影像移動方向與玻片相反的原因。'),
    },
    {
      title: tr('Turn to the 10× objective and refocus', '換成 10× 物鏡並補焦'),
      detail: tr('Turn the nosepiece until the lens clicks into place. Only the fine focus should be needed.', '轉動轉盤直到物鏡卡入定位。應該只需要用細調節輪。'),
      action: scope({ kind: 'view', objective: 10, at: 'e' }),
      observe: tr('The letter nearly fills the field, a little dimmer, and its edge is a ragged line of ink soaked into the fibres.', '字母幾乎佔滿視野，稍微變暗，邊緣是滲進纖維裡參差不齊的墨跡。'),
    },
    {
      title: tr('Work out the width of the 10× field', '算出 10× 的視野寬度'),
      action: {
        type: 'input',
        prompt: tr('The 4× field is 4.0 mm across. How wide is the field on 10×, in mm?', '4× 的視野直徑是 4.0 mm。10× 的視野直徑是多少 mm？'),
        answer: 1.6, unit: 'mm', tolerance: 0.04,
        solution: tr('Field width is inversely proportional to magnification: 4.0 mm × 4 ÷ 10 = **1.6 mm**.', '視野寬度與放大倍率成反比：4.0 mm × 4 ÷ 10 = **1.6 mm**。'),
      },
    },
    {
      title: tr('Turn to 40× and focus on the ink', '換成 40× 並對焦在墨跡上'),
      detail: tr('Fine focus only. Open the lamp up: a higher power gathers light from a smaller area.', '只用細調節輪。把光源調亮一些：倍率越高，收集光線的面積越小。'),
      hints: [tr('If the image is lost, go back to 10×, centre the letter again and come back.', '如果影像不見了，先回到 10×，重新把字母移到中央再換回來。')],
      action: scope({ kind: 'view', objective: 40, at: 'e', layer: 'ink' }),
      observe: tr('Only part of the letter fits in the field. Fibres above and below the ink go in and out of focus as the fine focus is turned.', '視野只容得下字母的一部分。轉動細調節輪時，墨跡上方和下方的纖維輪流變清楚又變模糊。'),
      explain: tr('The depth of field on 40× is only about a micrometre, so focusing up and down is how the third dimension of a specimen is explored.', '40× 的景深只有約 1 微米，所以上下調焦正是觀察標本立體結構的方法。'),
    },
    {
      title: tr('Give the total magnification', '寫出總放大倍率'),
      action: {
        type: 'input',
        prompt: tr('With the 10× eyepiece and the 40× objective, how many times is the image magnified?', '使用 10× 目鏡和 40× 物鏡時，影像放大多少倍？'),
        answer: 400, unit: '×', tolerance: 0.01,
        solution: tr('Total magnification = eyepiece × objective = 10 × 40 = **400×**.', '總放大倍率 = 目鏡 × 物鏡 = 10 × 40 = **400×**。'),
      },
    },
    {
      title: tr('Explain the rule about the coarse focus', '說明粗調節輪的使用規則'),
      action: {
        type: 'choose',
        prompt: tr('Why must the coarse focus never be used on 40×?', '為什麼使用 40× 時絕對不能轉粗調節輪？'),
        options: [
          tr('It would change the magnification', '會改變放大倍率'),
          tr('It makes the image too bright', '會讓影像太亮'),
          tr('The lens is under 1 mm from the coverslip, and one turn moves the stage several millimetres', '物鏡離蓋玻片不到 1 mm，而粗調節輪轉一圈就讓載物台移動好幾毫米'),
          tr('The coarse focus only works on 4×', '粗調節輪只在 4× 時有作用'),
        ],
        answer: 2,
      },
      explain: tr('A cracked coverslip is the commonest accident at the microscope, and it can scratch the front lens of the objective. In this lab it costs marks too.', '壓破蓋玻片是使用顯微鏡最常見的意外，還可能刮傷物鏡的前透鏡。在這裡也會被扣分。'),
    },
    {
      title: tr('Put the microscope away', '收拾顯微鏡'),
      action: {
        type: 'choose',
        prompt: tr('How should the microscope be left?', '顯微鏡用完後應該如何歸位？'),
        options: [
          tr('40× in place, so that the next user can start at once', '留在 40×，下一位可以直接使用'),
          tr('Lamp on, to keep the lenses dry', '燈開著，保持鏡頭乾燥'),
          tr('Slide left on the stage', '玻片留在載物台上'),
          tr('4× in place, stage lowered, slide removed, lamp off', '轉回 4×，降下載物台，取下玻片，關燈'),
        ],
        answer: 3,
      },
      explain: tr('Leaving the shortest objective in place and the stage down means the next slide cannot hit a lens.', '留下最短的物鏡並降低載物台，下一片玻片就不會撞到鏡頭。'),
    },
  ],
  summary: [
    tr('Start on 4×, find and centre the specimen, then go up one objective at a time using only the fine focus.', '從 4× 開始，找到標本並移到中央，再逐一換高倍，只用細調節輪補焦。'),
    tr('The image is inverted and reversed, and it moves the opposite way to the slide.', '影像上下顛倒、左右相反，移動方向也與玻片相反。'),
    tr('Higher power means a smaller field (4 mm, 1.6 mm, 0.4 mm), a dimmer image, a shallower depth of field and a shorter working distance.', '倍率越高，視野越小（4 mm、1.6 mm、0.4 mm），影像越暗，景深越淺，工作距離越短。'),
  ],
});
