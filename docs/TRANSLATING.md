# Translating BioLab

BioLab is written in English and translated into Traditional Chinese as used in Taiwan (台灣繁體中文,
with the biology and chemistry vocabulary of Taiwan's high-school and university courses).

Both languages live side by side in the source. Every piece of text a student reads is written as

```js
tr('English text', '中文')
```

`tr` comes from `src/lang.js` (experiment files import it from `src/define.js`). It returns one of the two
strings. The page language is fixed when the page loads, so `tr` can be called anywhere: at the top of a
module, inside a helper, inside a function that builds a sentence from data.

`experiments/hs/onion-epidermis.js` is the reference translation.

## The tool

Wrapping strings by hand is slow and easy to get wrong. `scripts/tr-tool.mjs` does the mechanical part.

```bash
node scripts/tr-tool.mjs extract experiments/hs/food-tests.js
```

writes `shots/tr/food-tests.strings.json`: a numbered list of every string in the file that might be
prose, with its line and the field it belongs to.

```json
{ "n": 3, "line": 16, "key": "title", "en": "Add 2 mL of Benedict's solution to the tube" }
{ "n": 5, "line": 24, "key": "observe", "en": "The mixture turns **{0}**.", "exprs": ["colourName"] }
```

Write the translations to `shots/tr/food-tests.zh.json`, as one object from number to Chinese text:

```json
{ "3": "在試管中加入 2 mL 本氏液", "5": "混合液變成**{0}**。", "6": null }
```

- A template literal shows each `${...}` as `{0}`, `{1}`, ... Use the same placeholders in the Chinese,
  every one of them, in whatever order the sentence needs.
- Leave a number out, or give `null`, when the string is not prose: an id, a formula, a unit, a key.
- The list is generous. When in doubt whether something is shown to the student, look at the line.

```bash
node scripts/tr-tool.mjs apply experiments/hs/food-tests.js
```

rewrites each translated string in place as `tr(<the original literal>, '<中文>')` and adds the import. The
file must not have changed since `extract`. Strings already inside a `tr(...)` are not listed again, so
you can run the pair a second time to pick up what the first pass missed. Then run the checks at the end
of this page; whatever they still report (a word equation, a sentence built from English fragments) you
fix by hand.

## What to wrap

Everything the student can read:

- `title`, `subtitle`, `objective`, every string in `theory`, `safety` and `summary`
- reagent `name` and worded `conc` values (`tr('unknown', '濃度未知')`); a custom tool's `name`
- scene `label`s, and `label` values set through `state` or `effects`
- in steps: `title`, `detail`, every hint, `observe`, `explain`, `safety`, worded `amount`s
  (`tr('3 drops', '3 滴')`), a `tap` or `wait` action's `label`
- questions: `prompt`, every option, every feedback string, `solution`
- recorded data: `label`, `recordAs`, and worded values (`value: tr('stays orange', '仍為橙色')`)
- graphs and traces: `title`, `xLabel`, `yLabel`, series `name`
- `micro.caption`, slider `label`s, `wrong[].say`
- word equations and words inside equations
- text built by helper functions and template literals

```js
title: tr(`Add 2 drops of iodine solution to the ${food}`, `在${food}中加 2 滴碘液`),
solution: (d) => tr(`Moles = ${n(d)} mol.`, `莫耳數 = ${n(d)} mol。`),
```

## What to leave alone

- The English text. Do not edit, shorten or reflow it. Only wrap it.
- `id`s, `kind`s, `symbol`, `topics`, `hazards`, `ppe`, `form`, colours, positions, numbers
- formulae and symbolic equations: `'NaOH'`, `'Cu^2+(aq) + 2OH^-(aq) -> Cu(OH)2(s)'`
- everything inside backticks in prose (`` `H^+` ``) and the `**bold**` markers themselves
- units and plain quantities: `'mL'`, `'g'`, `'°C'`, `'mol dm^-3'`, `'25.0 mL'`, `'0.100 M'`
- `if:` rules, `action` targets, `indicator: { name }`
- **data lookups.** `d['Mass of crucible']` in an `answer` or `solution` function stays in English.
  Recorded values are filed under their English label in every language.

If a short label really is the same in both languages, say so, so the checker knows it was deliberate:
`tr('pH', 'pH')`.

## Rules that keep the two languages in step

1. Both strings of a `tr` must interpolate the same values.
2. Every distinct English data label needs a distinct Chinese label within the file. Two labels that
   collapse into one Chinese string overwrite each other's data.
3. English-only grammar must not leak into the Chinese: lower-casing a name, adding a plural `s`,
   choosing `a` or `an`. Build the Chinese sentence separately.
4. Do not change the structure of the experiment: same steps, same actions, same effects.
5. A string that is both shown and used as a lookup key stays in English where it is the key. When a
   helper builds a data label from a name (`` `pH of ${name}` ``, read back as `d['pH of vinegar']`), keep
   `name` English and pass the Chinese name alongside it, to be used only in the Chinese half of the `tr`.
6. The tool and the checker skip text with no lower-case word in it. A title in capitals that is drawn on
   an instrument (`title: 'PRESSURE'`) has to be wrapped by hand.

## Style

- Traditional characters and Taiwan usage throughout. 莫耳, not 摩爾. 過錳酸鉀, not 高錳酸鉀. 層析, not 色譜.
  滴定管, 錐形瓶, 燒杯, 本生燈. Write 質量 for mass.
- Write the way a good Taiwanese lab manual does: short, direct, natural. Translate the meaning, not the
  word order. Step titles are instructions (「加入 3 滴酚酞指示劑」). Address the student as 你.
- Full-width punctuation: ，。：；？！「」（）. Use 「」 for quotation.
- A half-width space between Chinese and Latin letters or digits: 「加入 25.0 mL 鹽酸」, 「pH 約為 8」.
- Numbers, units, formulae and variable names as in the English.
- Bench labels are drawn small under the apparatus. Keep them short: six characters or fewer where possible.
- Particle labels sit inside small circles. Formulae stay; a worded label gets one to three characters.
- Safety text must be unambiguous. Never soften a warning.

## Checks

```bash
node scripts/i18n.mjs <id> ...
```

lists every text that still has no Chinese version, any Simplified character, and any data label collision.
It also compares each translation with its English: the same `` `formula` `` spans must be in both, and
every number in the English must be in the Chinese (a small whole number may be a Chinese numeral, as in
第一族 for Group 1). A report here usually means a quantity was dropped or two translations were swapped.

```bash
BIOLAB_LANG=zh node scripts/validate.mjs <id> ...
```

```bash
BIOLAB_LANG=zh node scripts/playthrough.mjs <id> ...
```

run the validator and the full play-through in Chinese. Run both again without `BIOLAB_LANG` to confirm
the English is unchanged.

```bash
BIOLAB_LANG=zh node scripts/shot.mjs <id> <step> --play 1 --out shots/zh-<id>.png
```

takes a screenshot in Chinese. Look at it: labels must fit, and nothing may show as empty boxes.

## Glossary

Use these terms so the whole catalog reads as one book.

### Biology

| English | 中文 |
|---|---|
| light microscope | 光學顯微鏡 |
| eyepiece / objective | 目鏡 / 物鏡 |
| nosepiece | 轉盤 |
| coarse / fine focus | 粗調節輪 / 細調節輪 |
| stage / stage clips | 載物台 / 玻片夾 |
| iris diaphragm | 光圈 |
| field of view / depth of field | 視野 / 景深 |
| working distance | 工作距離 |
| parfocal | 齊焦 |
| immersion oil / lens tissue | 鏡油 / 拭鏡紙 |
| slide / coverslip | 載玻片 / 蓋玻片 |
| wet mount | 水埋玻片 |
| smear / squash | 抹片 / 壓片 |
| to draw a liquid under the coverslip (irrigate) | 引流 |
| mounted needle / scalpel / tweezers | 解剖針 / 解剖刀 / 鑷子 |
| stain | 染劑（名詞）、染色（動詞） |
| iodine solution | 碘液 |
| methylene blue | 亞甲藍液 |
| aceto-carmine | 醋酸洋紅液 |
| Benedict's solution | 本氏液 |
| biuret reagent | 雙縮脲試劑 |
| reducing sugar | 還原糖 |
| starch / protein / lipid | 澱粉 / 蛋白質 / 脂質 |
| emulsion | 乳化（乳濁液） |
| cell wall / cell membrane | 細胞壁 / 細胞膜 |
| cytoplasm / nucleus / nucleolus | 細胞質 / 細胞核 / 核仁 |
| vacuole / cell sap | 液胞 / 細胞液 |
| chloroplast / mitochondrion | 葉綠體 / 粒線體 |
| epidermis / epithelium | 表皮 / 上皮 |
| meristem | 分生組織（根尖：分生區） |
| mitosis / mitotic index | 有絲分裂 / 有絲分裂指數 |
| interphase, prophase, metaphase, anaphase, telophase | 間期、前期、中期、後期、末期 |
| chromosome / chromatid | 染色體 / 染色分體 |
| osmosis | 滲透作用 |
| water potential / solute potential / pressure potential | 水勢 / 溶質勢 / 壓力勢 |
| turgid / plasmolysis / deplasmolysis | 膨脹 / 質壁分離 / 質壁分離復原 |
| protoplast | 原生質體 |
| partially permeable | 選擇性通透 |
| enzyme / substrate / active site | 酵素 / 受質 / 活化位 |
| catalase / hydrogen peroxide | 過氧化氫酶 / 過氧化氫 |
| denature | 變性 |
| buffer | 緩衝溶液 |
| water bath | 水浴 |

### Apparatus

| English | 中文 |
|---|---|
| beaker | 燒杯 |
| conical flask | 錐形瓶 |
| round-bottom flask | 圓底燒瓶 |
| volumetric flask | 容量瓶 |
| burette | 滴定管 |
| pipette, volumetric pipette | 吸量管, 球形吸量管 |
| teat pipette, dropper | 滴管 |
| measuring cylinder | 量筒 |
| test tube, boiling tube | 試管, 大試管 |
| test-tube rack | 試管架 |
| funnel, filter funnel | 漏斗 |
| filter paper | 濾紙 |
| Büchner funnel, filter flask | 布氏漏斗, 抽濾瓶 |
| separating funnel | 分液漏斗 |
| evaporating dish | 蒸發皿 |
| crucible, lid | 坩堝, 坩堝蓋 |
| pipeclay triangle | 泥三角 |
| tripod, gauze | 三腳架, 陶瓷纖維網 |
| Bunsen burner | 本生燈 |
| spirit burner | 酒精燈 |
| hotplate, stirrer hotplate | 加熱板, 加熱攪拌器 |
| stirrer bar | 攪拌子 |
| water bath, ice bath | 水浴, 冰浴 |
| clamp stand, clamp | 鐵架, 鐵夾 |
| condenser | 冷凝管 |
| fractionating column | 分餾管 |
| thermometer | 溫度計 |
| balance, analytical balance | 天平, 分析天平 |
| weighing boat, weighing bottle | 秤量盤, 秤量瓶 |
| watch glass | 錶玻璃 |
| spatula | 刮勺 |
| glass rod | 玻璃棒 |
| wash bottle | 洗瓶 |
| stopwatch | 碼錶 |
| gas syringe | 氣體針筒 |
| delivery tube | 導管 |
| bung, stopper | 橡皮塞, 瓶塞 |
| splint (glowing, lit) | 木條（餘燼木條、點燃的木條） |
| litmus paper | 石蕊試紙 |
| pH meter | pH 計 |
| colorimeter | 比色計 |
| spectrophotometer | 分光光度計 |
| cuvette | 比色槽 |
| conductivity meter | 電導度計 |
| voltmeter, ammeter | 伏特計, 安培計 |
| power supply | 直流電源供應器 |
| electrode | 電極 |
| salt bridge | 鹽橋 |
| mortar and pestle | 研缽與杵 |
| capillary tube | 毛細管 |
| melting point apparatus | 熔點測定儀 |
| TLC plate | TLC 片 |
| chromatography column | 層析管柱 |
| nichrome wire loop | 鎳鉻絲 |
| tongs | 坩堝鉗 |
| heatproof mat | 隔熱墊 |
| data logger | 數據記錄器 |
| polystyrene cup | 保麗龍杯 |
| Hofmann voltameter | 霍夫曼電解裝置 |
| petri dish | 培養皿 |
| fume cupboard | 抽氣櫃 |
| goggles, lab coat, gloves | 護目鏡, 實驗衣, 手套 |

### Ideas and operations

| English | 中文 |
|---|---|
| mole, molar mass | 莫耳, 莫耳質量 |
| concentration | 濃度 |
| standard solution | 標準溶液 |
| titration, titre | 滴定, 滴定體積 |
| endpoint, equivalence point | 滴定終點, 當量點 |
| indicator | 指示劑 |
| acid, base or alkali, neutralisation | 酸, 鹼, 中和 |
| precipitate | 沉澱 |
| solute, solvent, saturated | 溶質, 溶劑, 飽和 |
| filtrate, residue | 濾液, 濾渣 |
| crystallisation, recrystallisation | 結晶, 再結晶 |
| swirl | 搖晃 |
| oxidation, reduction, redox | 氧化, 還原, 氧化還原 |
| oxidising agent, reducing agent | 氧化劑, 還原劑 |
| oxidation state | 氧化數 |
| electrolysis, electrolyte | 電解, 電解質 |
| anode, cathode | 陽極, 陰極 |
| half-cell, cell potential | 半電池, 電池電位 |
| standard electrode potential | 標準還原電位 |
| enthalpy change | 焓變化 |
| exothermic, endothermic | 放熱, 吸熱 |
| specific heat capacity | 比熱 |
| rate of reaction | 反應速率 |
| catalyst | 催化劑 |
| activation energy | 活化能 |
| order of reaction, rate constant | 反應級數, 速率常數 |
| rate equation | 速率定律式 |
| half-life | 半生期 |
| equilibrium, equilibrium constant | 平衡, 平衡常數 |
| Le Chatelier's principle | 勒沙特列原理 |
| acid dissociation constant | 酸解離常數 |
| buffer solution | 緩衝溶液 |
| solubility product | 溶度積 |
| complex ion, ligand | 錯離子, 配位基 |
| transition metal | 過渡金屬 |
| displacement reaction | 置換反應 |
| reactivity series | 金屬活性順序 |
| thermal decomposition | 熱分解 |
| hydrate, water of crystallisation, anhydrous | 水合物, 結晶水, 無水 |
| empirical formula | 實驗式 |
| flame test | 焰色試驗 |
| halogen, halide | 鹵素, 鹵化物 |
| ester, esterification | 酯, 酯化 |
| saponification, hydrolysis | 皂化, 水解 |
| alcohol, aldehyde, ketone, carboxylic acid | 醇, 醛, 酮, 羧酸 |
| alkane, alkene, halogenoalkane | 烷, 烯, 鹵烷 |
| nucleophilic substitution, carbocation | 親核取代, 碳陽離子 |
| nitration, aldol condensation | 硝化, 醛醇縮合 |
| reflux, distillation, fractional distillation | 迴流, 蒸餾, 分餾 |
| extraction, partition coefficient | 萃取, 分配係數 |
| chromatography, thin-layer chromatography | 層析, 薄層層析 |
| mobile phase, stationary phase | 移動相, 固定相 |
| absorbance, wavelength | 吸光度, 波長 |
| Beer–Lambert law | 比爾定律 |
| calibration curve | 檢量線 |
| gravimetric analysis | 重量分析 |
| conductivity | 導電度 |
| freezing-point depression | 凝固點下降 |
| adsorption, isotherm | 吸附, 等溫線 |
| Nernst equation | 能士特方程式 |
| Boyle's law, Charles's law | 波以耳定律, 查理定律 |
| molar volume | 莫耳體積 |
| yield, percentage yield | 產量, 產率 |
| melting point, boiling point | 熔點, 沸點 |
| atom, ion, molecule, electron | 原子, 離子, 分子, 電子 |
| mass, volume, temperature, pressure | 質量, 體積, 溫度, 壓力 |

### Chemicals

| English | 中文 |
|---|---|
| sodium hydroxide | 氫氧化鈉 |
| hydrochloric, sulfuric, nitric acid | 鹽酸, 硫酸, 硝酸 |
| ethanoic acid | 乙酸 |
| ammonia solution | 氨水 |
| sodium carbonate, sodium chloride | 碳酸鈉, 氯化鈉 |
| copper(II) sulfate, copper(II) oxide | 硫酸銅, 氧化銅 |
| silver nitrate, barium chloride | 硝酸銀, 氯化鋇 |
| potassium manganate(VII) | 過錳酸鉀 |
| potassium iodide, iodine | 碘化鉀, 碘 |
| sodium thiosulfate | 硫代硫酸鈉 |
| starch | 澱粉 |
| hydrogen peroxide | 過氧化氫 |
| manganese(IV) oxide | 二氧化錳 |
| magnesium, zinc, iron, copper, lead, silver | 鎂, 鋅, 鐵, 銅, 鉛, 銀 |
| calcium carbonate, marble chips | 碳酸鈣, 大理石碎塊 |
| limewater | 澄清石灰水 |
| phenolphthalein, methyl orange | 酚酞, 甲基橙 |
| universal indicator, litmus | 廣用指示劑, 石蕊 |
| bromine water, chlorine | 溴水, 氯 |
| ethanol, propanone | 乙醇, 丙酮 |
| cyclohexane, cyclohexene | 環己烷, 環己烯 |
| aspirin, salicylic acid | 阿斯匹靈, 柳酸 |
| ethanoic anhydride | 乙酐 |
| benzoic acid, methyl benzoate | 苯甲酸, 苯甲酸甲酯 |
| caffeine, dichloromethane | 咖啡因, 二氯甲烷 |
| Eriochrome Black T | 鉻黑 T |
| 1,10-phenanthroline | 1,10-啡啉 |
| potassium chromate | 鉻酸鉀 |
| vitamin C, ascorbic acid | 維生素 C, 抗壞血酸 |
| crystal violet | 結晶紫 |
| alum | 明礬 |
| vanadium, ammonium vanadate(V) | 釩, 偏釩酸銨 |
| Tollens' reagent, Fehling's solution | 多侖試劑, 斐林試劑 |
| deionised water | 去離子水 |

### Settled while translating the catalog

| English | 中文 |
|---|---|
| ionic equation | 離子反應式 |
| spectator ion | 旁觀離子 |
| limiting reagent | 限量試劑 |
| particle view | 粒子示意圖 |
| click | 點一下 |
| pipette filler | 安全吸球 |
| meniscus | 彎月面 |
| graduation mark | 標線 |
| weighing by difference | 差重法 |
| anti-bumping granules, bumping | 沸石, 突沸 |
| receiver (distillation) | 接收瓶 |
| to vent a separating funnel | 洩壓 |
| cuvette | 比色槽 |
| best-fit line, gradient | 最適直線, 斜率 |
| halide ion | 鹵素離子 |
| silver bromide's "cream" | 淡黃色 |
| formula unit | 化學式單位 |
| baseline (chromatography) | 起始線 |
| e.m.f., electrode potential | 電動勢, 電極電位 |
| Group 7, Group 2 | 第 17 族, 第 2 族 |
| Henderson-Hasselbalch equation | 韓德森–哈塞巴赫方程式 |
| Freundlich, Langmuir | kept in Latin letters |
