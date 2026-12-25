# Writing a BioLab experiment

An experiment is one JavaScript module in `experiments/<level>/<id>.js` that exports a plain description of a
practical: what is on the bench, which steps the student performs, and what each step looks like. The engine does
the rest (drawing, animation, validation of actions, hints, scoring, notebook).

BioLab runs on the engine of its sister project ChemLab, with a microscope added. Everything ChemLab's bench can
do (pour, heat, weigh, filter, time, titrate, read a colorimeter) is available here, and one more kind of step
puts the student at the eyepiece: see [At the microscope](#at-the-microscope).

The full schema with comments is `src/types.d.ts`. Working examples:

| File | Shows |
|---|---|
| `experiments/hs/using-the-microscope.js` | `place` a slide on the stage, `scope` steps with a `view` task, questions between looks |
| `experiments/hs/onion-epidermis.js` | making a wet mount on a `slide`, staining it, how the preparation changes what is seen |
| `experiments/adv/mitosis-root-tip.js` | `scope` steps with `label` and `count` tasks, a calculation from the count |
| `experiments/adv/plasmolysis-red-onion.js` | the same slide in three solutions (`opts` + `keep`), a helper that generates repeated steps |
| `experiments/hs/food-tests.js` | a bench practical: test tubes, a water bath, colour changes |
| `experiments/adv/osmosis-potato.js` | weighing, a table of results, a graph with a fitted line |
| `experiments/adv/catalase-ph.js` | a gas syringe, timed runs with a live trace, a particle view |

After adding a file run:

```bash
npm run index        # regenerate experiments/index.js
npm run check        # type-check against the schema
npm run validate     # static checks: ids, references, colours, answers, microscope tasks
node scripts/playthrough.mjs <id>          # plays it start to finish in a headless browser
node scripts/shot.mjs <id> <step> --play 1 --bench   # picture of the bench after fast-forwarding to step N (0-based) and playing one step
```

## Skeleton

```js
// @ts-check
import { defineExperiment, C } from '../../src/define.js';

export default defineExperiment({
  id: 'my-experiment',            // kebab-case, same as the file name; it is also the URL hash
  title: 'Short title',
  subtitle: 'One line for the catalog card.',
  level: 'hs',                    // 'hs' | 'adv' | 'uni'  (must match the folder)
  field: 'cell',                  // cell | biochem | physiology | microbiology | molecular
  topics: ['microscopy'],         // see Topic in src/types.d.ts
  minutes: 40, difficulty: 2, symbol: 'Xy',   // symbol: 1-2 letters for the catalog tile
  objective: '…',
  theory: ['paragraph', 'paragraph'],
  equations: ['2H2O2(aq) -> 2H2O(l) + O2(g)'],   // optional
  safety: ['…'],
  ppe: ['goggles', 'coat'],       // what the student must pick in the pre-lab briefing
  reagents: [ … ], tools: [ … ], scene: [ … ],
  micro: { … },                   // particle view (optional: leave it out when particles explain nothing)
  steps: [ … ],
  wrong: [ … ],                   // feedback for predictable mistakes, any step
  summary: ['takeaway', 'takeaway'],
  cover: 5,                       // step index used for the catalog thumbnail
});
```

### Text markup

* Prose fields (`theory`, `detail`, `observe`, `explain`, `hints`, prompts, options, `summary`, `safety`) accept
  `**bold**` and `` `formula` `` (formula syntax in backticks).
* Formula syntax is plain ASCII: `Cu^2+(aq) + 2OH^-(aq) -> Cu(OH)2(s)`, `N2O4(g) <=> 2NO2(g)`, `CuSO4.5H2O`.
  Digits after a letter or bracket become subscripts, `^` starts a superscript. Use it in `equations`,
  `step.equation`, `reagent.formula`, species labels and units (`'mol dm^-3'`).
* Outside backticks write Unicode directly if you need it (`25.0 cm³`, `ΔH`, `°C`, `×`, `÷`).
* Do not use emoji. Write instructions the way a lab script does: imperative, specific, with amounts.

## The bench

The bench is 1000 units wide; `x` is the horizontal centre of an item and items stand on the bench unless `y`
lifts them. **The camera zooms to fit whatever is on the bench**, so keep scenes compact (place items 110 to 180
units apart, not spread across the full 1000) and they will be drawn large. Tall assemblies (burette, reflux,
column, Hofmann) are about 400 to 470 units high.

```js
scene: [
  { id: 'beaker', kind: 'beaker', x: 400, label: 'Beaker', state: { level: 0.5, color: C.cuso4 } },
  { id: 'thermo', kind: 'thermometer', in: 'beaker' },             // inside another item
  { id: 'hotplate', kind: 'hotplate', x: 600 },
  { id: 'flask', kind: 'flask', on: 'hotplate', scale: 0.9 },      // resting on another item
],
```

`label` is shown under the item and is the name used in hints and feedback, so give one to everything the
student interacts with. Items are drawn in array order (later = in front).

### Vessels (hold liquids, solids, gases; can be dragged and poured)

`beaker`, `flask` (conical), `roundFlask`, `testTube`, `boilingTube`, `cylinder` (measuring cylinder),
`volumetric`, `crucible`, `dish` (evaporating dish), `watchGlass`, `petri`, `cuvette`, `gasJar`, `bottle`, `vial`,
`calorimeter` (polystyrene cup in a beaker), `sepFunnel` (on its own ring stand; not draggable),
`trough`, `waterBath`, `iceBath` (large; put tubes or flasks `in` them; not draggable).

Every vessel understands the whole `ItemState` (see below). Sizes in units (width × height): beaker 104×122,
flask 118×139, roundFlask 100×140, testTube 37×131, boilingTube 47×153, cylinder 44×180, gasJar 82×153,
waterBath 228×100. Use `scale` for a smaller or larger version (a 100 mL beaker next to a 250 mL one).

### Heating and support

| kind | notes |
|---|---|
| `burner` | Bunsen burner. `on` 0..1 flame height, `air` 0 = yellow safety flame, 1 = blue, `flameColor` tints it (flame tests). Something placed `on` a burner is held in the flame. |
| `spiritBurner` | `on` 0..1 |
| `tripod` | Put a vessel `on` it and a `burner` at the same `x`. `props: { triangle: true }` draws a pipeclay triangle for crucibles. |
| `hotplate` | `on` (heat), `stir` (stirrer). Vessels go `on` it. |
| `mantle` | Heating mantle for a `roundFlask` (`on`). |
| `stand` | Clamp stand. `props: { side: 'left'|'right', clampY: 260, reach: 72 }`. A vessel placed `on` it hangs in the clamp. |
| `rack` | Test-tube rack. `props: { slots: 4 }`. Tubes with `on: 'rack'` fill the slots in order (or set `props: { slot: 2 }` on the tube). |

### Instruments

| kind | notes |
|---|---|
| `thermometer` | Put it `in` a vessel: it shows that vessel's `temp`. Animate the vessel's `temp`, not the thermometer. |
| `meter` | Generic digital meter. `props: { title: 'pH', probe: '<vessel id>' }` draws a probe dipping into that vessel. State `reading`, `unit`. |
| `balance` | State `reading`, `unit`. Place a vessel `on` it and set the reading with an effect. |
| `spec` | Spectrophotometer/colorimeter. `props: { wavelength: 620 }`. State `reading`, `unit`. Place a `cuvette` `in` it. |
| `powerSupply` | State `on`, `reading`, `unit`. Wire ports `pos` and `neg`. |
| `meltingPoint` | Melting-point apparatus. State `temp`, `on`, `front` (0 = solid, 1 = fully melted). |
| `topView` | A circle showing what you see looking down through a vessel onto a cross: `props: { of: '<vessel id>' }`, usually with `y: 190` above it. |

### Electrochemistry and plumbing

| kind | notes |
|---|---|
| `electrode` | `in` a vessel. `props: { side: 'left'|'right', metal: 'copper', sign: '+' }`. Metals: graphite, platinum, copper, zinc, silver, iron, magnesium, lead, aluminium, nickel, tin, gold, steel (or any colour). State `bubbles`, `deposit` + `depositColor`, `erode`. |
| `wire` | `props: { from, to, fromPort?, toPort?, color }`. Ports on meters and power supplies are `pos`/`neg`. State `on: 1` shows current flowing. |
| `saltBridge` | `props: { from, to }` between two vessels. |
| `tube` | Delivery tube from a vessel's mouth to another vessel, a `gasSyringe` or a `gasCollect`: `props: { from, to }`. State `gas`, `gasColor` to show coloured gas passing. |

### Assemblies (one item that draws a whole set-up)

| kind | state you animate |
|---|---|
| `burette` | On its own stand with a white tile; put the receiving `flask` at the **same x**. `level` 1 = full (reads 0.00 mL), `color`, `flow`. `props: { capacity: 50 }`. Titration steps drive it for you. A flask can also be moved under it with a `place` step (`at: 'burette'`). |
| `distillation` | Flask on a mantle, still head with thermometer, condenser, receiver. `level`, `color`, `boil`, `temp`, `flow` (drips), `receiverLevel`, `receiverColor`, `on`. `props: { column: true }` adds a fractionating column. About 410 wide: its `x` is roughly the middle. |
| `reflux` | Flask on a mantle with a vertical condenser. `level`, `color`, `boil`, `on`, `level2`/`color2` (second layer), `turbidity`, `solid`. |
| `filtration` | Funnel with filter paper over a flask. `pour` + `pourColor` (liquid in the funnel), `residue` + `residueColor` (solid on the paper), `level` + `color` (filtrate), `flow`. |
| `buchner` | Vacuum filtration. Same keys as `filtration`, plus `on` (vacuum). |
| `hofmann` | Hofmann voltameter with two electrodes. `gasL`, `gasR` 0..1, `bubbles`, `level`, `color`. `props: { capacity: 40 }` (mL shown at full). |
| `column` | Chromatography column on a stand; put a beaker or flask at the same x to collect. `props: { bands: [{ color, rf }] }`, state `front` 0..1 (how far the bands have run), `flow`, `level`. |
| `paper` | Chromatography paper or TLC plate. `props: { spots: [{ x: -0.6, color, rf }, { x: 0, parts: [{ color, rf }, { color, rf }], label: 'M' }] }` with `x` from -1 to 1 across the sheet; `plate: true` for a TLC plate; `uv: true` hides spots until `glow` is set. State `front` 0..1. Can be dragged, e.g. `place` it `in` a beaker of solvent. |
| `gasSyringe` | On its own stand (leave `y` at 0). `plunger` 0..1, `props: { capacity: 100 }` (mL). Connect with a `tube`. |
| `gasCollect` | Trough with an inverted measuring cylinder. `collected` 0..1, `bubbles`, `gasColor`. `props: { capacity: 100 }`. Connect with a `tube`. |
| `piston` | Gas trapped under a piston. `plunger` 0..1 (height), `temp`, `on` (heating), `props: { n: 24, weights: 0 }`. |

### What you can animate: `ItemState`

All numbers tween smoothly and colours cross-fade. The most used keys:

* Liquid: `level` (0..1), `color`, `level2` + `color2` (an immiscible upper layer), `turbidity` + `turbidityColor`
  (cloudiness, 0..1), `stir`.
* Solids: `ppt` + `pptColor` (settled precipitate), `solid` + `solidColor` + `solidKind`
  (`chunks | granules | powder | strip | ribbon | coil | crystals | ice`), `coat` + `coatColor` (a deposit growing
  on the solid, as in displacement reactions).
* Gas and motion: `bubbles` (effervescence), `boil`, `foam` (above 1 it overflows) + `foamColor`, `vapor` +
  `vaporColor` (steam, fumes, smoke at the mouth), `gas` + `gasColor` (coloured gas in the headspace).
* Light and heat: `glow` + `glowColor`, `fire` + `fireColor`, `sparks`, `heat` (red-hot base), `temp` (°C, read by
  a thermometer inside), `frost`, `mirror` (silver mirror).
* A piece of metal skating on the surface: `floater` (size, 0..1) + `floaterColor`, and `dart` (0..1, how wildly
  it moves). A `fire` on the same vessel burns on the floating piece.
* Fittings: `stopper` 0/1, `lid` 0/1, `visible` 0/1 (fade an item in or out), `label`, `dx`/`dy`.
* Instruments: `reading`, `unit`.

Colours: use the palette `C` from `src/engine/chem.js` wherever the thing is listed there. Biology:
`C.benedict` (blue) `C.benedictGreen` `C.benedictYellow` `C.benedictOrange` `C.benedictRed`, `C.biuret` (blue)
`C.biuretPurple`, `C.iodineSoln` (brown) `C.blueBlack` (starch + iodine) `C.starch`, `C.methyleneBlue`, `C.carmine`,
`C.crystalViolet`, `C.safranin`, `C.dcpip`, `C.chlorophyll`, `C.sucrose`, `C.milk`, `C.potato`, `C.onion`, `C.redOnion`,
`C.liver`, `C.yeast`, `C.blood`, `C.agar`, hydrogencarbonate indicator `C.bicarbRed` `C.bicarbYellow` `C.bicarbPurple`.
Chemistry: `C.water`, `C.acid`, `C.base`, `C.cuso4`, `C.kmno4`, `C.iodine`, `C.phph`, `C.oil`, `C.milky` and the rest of the list. Otherwise write `'#rrggbb'` or
`'rgba(r,g,b,a)'`; for a liquid the alpha is how opaque it looks. Colourless solutions are `C.water`.
Named CSS colours ('red') are not accepted.

## Reagents and tools

```js
reagents: [
  { id: 'hcl', name: 'Hydrochloric acid', formula: 'HCl', conc: '2 M', color: C.acid, form: 'solution', hazards: ['irritant'] },
  { id: 'mg', name: 'Magnesium ribbon', formula: 'Mg', color: C.magnesium, form: 'solid', hazards: ['flammable'] },
  { id: 'phph', name: 'Phenolphthalein', color: 'rgba(240,240,240,0.5)', form: 'drops' },
],
tools: ['stirrer', 'splint-lit', { id: 'limewater-paper', name: 'Damp indicator paper', icon: 'ph-paper' }],
```

`form` picks the dispensing animation: `solution`/`liquid` pour from a bottle, `drops` from a dropper bottle,
`powder` from a spatula, `solid` with tongs, `gas` from a tube. An `add` step may override it with
`mode: 'pipette'` (accurate volume) or any other mode. Include one or two plausible **distractor** reagents or
tools where it makes the student think (water, a wrong indicator, the other splint).

Hazards: `corrosive flammable toxic oxidizer irritant harmful environment health explosive gas`.

Built-in tools: `stirrer`, `glass-rod`, `splint-lit` (test for hydrogen: squeaky pop), `splint-glow` (oxygen:
relights), `lighter`, `loop` (flame-test wire), `tongs`, `litmus-red`, `litmus-blue`, `ph-paper` (set
`toolColor` on the step for the colour the paper turns), `stopper`, `lid`, `spatula`, `dropper`, `pipette`,
`syringe`, `capillary`, `filter-paper`, `ice`, `pencil`, `uv-lamp`, `magnet`, `cloth`, `sandpaper`,
`wash-bottle`, `stopwatch`, `thermometer`, `hairdryer`, `scissors`, `funnel`, `tweezers`, `cylinder`.
For making slides: `coverslip`, `needle` (mounted needle), `scalpel`, `swab`, `thumb` (a paper towel pressed
down with the thumb, for a squash). A custom tool
`{ id, name, icon }` borrows the animation of a built-in one.

## Steps

Each step has one `action` the student must perform, then `effects` that play, then what is logged.

```js
{
  title: 'Add 2 mL of sodium hydroxide solution to the copper(II) sulfate',
  detail: 'Technique and reasoning, one to three sentences.',
  hints: ['A conceptual nudge. The engine adds the final explicit "drag X onto Y" hint itself.'],
  action: { type: 'add', reagent: 'naoh', to: 'tube1', amount: '2 mL' },
  effects: [
    { on: 'tube1', set: { level: 0.55, turbidity: 0.9, turbidityColor: C.cuOH2 }, over: 0.8 },
    { on: 'tube1', set: { turbidity: 0.1, ppt: 0.6, pptColor: C.cuOH2 }, over: 2.5, delay: 1 },
  ],
  observe: 'A pale blue gelatinous precipitate forms.',
  equation: 'Cu^2+(aq) + 2OH^-(aq) -> Cu(OH)2(s)',
  explain: 'Copper(II) hydroxide is insoluble.',
  microAdd: { oh: 8 },
  wrong: [{ if: 'add:nh3>tube1', say: 'Ammonia is used in the next part. Use sodium hydroxide here.' }],
}
```

### Actions

| type | the student… | fields |
|---|---|---|
| `add` | drags a reagent from the shelf onto an item | `reagent`, `to`, `amount?`, `mode?` |
| `use` | drags a tool onto an item | `tool`, `on` |
| `tap` | clicks an item (light, switch on, open a tap, swirl, empty) | `item` |
| `measure` | clicks an instrument to read it | `item`; pair with `record` |
| `pour` | drags one vessel onto another | `from`, `to`; set the new levels in `effects` |
| `place` | drags an item onto another | `item`, `at`, `how?: 'in' | 'on'` (default: `in` when the target is a vessel, `on` otherwise) |
| `wait` | presses a time-lapse button | `label` ('Wait 10 minutes') |
| `choose` | answers a multiple-choice question | `prompt`, `options`, `answer` (index), `feedback?` (per wrong option) |
| `input` | types a number | `prompt`, `answer` (number, or `(data) => number` using recorded values by label), `tolerance?` (relative, default 0.03), `unit?`, `solution` (worked answer) |
| `set` | moves a slider to a value | `control`, `value`, `tolerance?` |
| `titrate` | runs a burette by hand and judges the endpoint | see below |
| `timing` | runs a stopwatch and stops it at an event | see below |

Only vessels (except baths and the separating funnel), `paper` and `spiritBurner` can be dragged, so only those
can be the `from` of a `pour` or the `item` of a `place`. Everything can be clicked (`tap`).

Rules of thumb:

* Mix hands-on steps with a few `choose` questions (predict, observe, interpret) and, where the practical has a
  calculation, one to three `input` steps. Put the correct option at a different index each time.
* Effects are **absolute target values**, not increments. When a vessel gains liquid, set its new `level`.
  Remember to stop things you start (`bubbles` back to 0 after a reaction ends, `vapor: 0` after cooling).
* `over` is in seconds (default 1). Use `delay` to sequence: cloudiness first, then settling.
  Keep a step's total effect time under about 4 s; the next step opens when effects finish
  (override with `settle`).
* `record: [{ label, value, unit }]` writes to the data table. `input` answers can read those values:
  `answer: (d) => d['Mass of crucible + hydrate'] - d['Mass of crucible']`. Labels must match exactly.
  A titration records `'Titre'` (or `recordAs`); a timing step records its `recordAs` label.
* `graph: { title, xLabel, yLabel, series: [{ points: [[x, y], …], mode: 'points', fit: true }] }` shows a graph in
  the notebook when the step completes.
* Extra effects: `{ flash: '#ffffff' }` (whole-bench flash: burning magnesium, hydrogen pop), `{ shake: 0.6 }`,
  `{ sfx: 'pop' }` (`pour drop fizz pop ignite sizzle ding click bubble whoosh beep bang crackle splash glug plop clink hiss`), each with optional `delay`.
* `safety: '…'` on a step shows a warning callout with the instruction.
* The same item can be the target of several `tap` steps (light the burner, later turn it off).
* Two steps in a row must not be satisfied by the identical gesture unless that is intended: the engine only
  compares the gesture with the *current* step.

### Hands-on technique comes from the step

You do not write anything extra for the student to handle the apparatus: the engine reads the step
(`src/engine/skills.js`) and opens the matching control. What it reads:

| The step says | The student gets |
|---|---|
| `add` a solution or liquid, `amount: '25 mL'` or `'about 40 mL'` | a tilt lever; the level in the vessel rises as they pour |
| `add` with `mode: 'pipette'`, or a volume written to a decimal place (`'25.0 mL'`) | a magnified meniscus to draw up and let down to the mark |
| `add` with `amount: 'to 0.00 mL'`, `'to 250.0 mL'`, `'to the mark'` | the bulk goes in, then the meniscus is brought onto the mark |
| `add` with `amount: '3 drops'`, `'a few drops'` | a dropper, one squeeze per drop |
| `add` a powder or solid, `amount: '2.00 g'`, `'about 2.5 g'` | a balance and a spatula |
| `add` a powder or solid, `amount: '2 spatulas'` | one press per measure |
| `pour` from one vessel into another | a tilt lever on the vessel |
| `use` of `glass-rod` or `stirrer` on a vessel, with "stir", "mix" or "dissolve" in the English title | a round pad to stir on; the rod on the bench follows the hand |
| a `tap` or `use` whose effects switch a `burner`, `spiritBurner` or `hotplate` on | a gas tap or power dial and a temperature to hold in range |

So write amounts the way the table shows and the right control appears. An amount the engine cannot
read (`'1 strip'`, `'excess'`, `'2 × 10 mL'`) falls back to the one-click animation. The step's
`effects` play when the operation succeeds. Words in the English title choose the heating range:
"strongly" or "red heat" for a hot flame, "gently" or "warm" for a low one.

`node scripts/skills.mjs` drives these controls with a real mouse and a real touch screen.

A `use` step that tops a volumetric flask up with a dropper gets the meniscus view with
`action: { type: 'use', tool: 'dropper', on: 'vflask', skill: 'mark' }`.

### Letting the measurement carry through

What the student really delivered can drive everything after it: the balance reading, the highest
temperature, the numbers in the worked solutions, the final result.

1. Name the measurement on the step: `action: { type: 'add', …, amount: '25.0 mL', as: 'acid' }`.
   What is kept under that name depends on the operation:

   | Operation | Value kept |
   |---|---|
   | pouring a volume, a pipette | mL actually delivered |
   | weighing | g on the balance |
   | drops, spatula measures | how many |
   | filling to a mark (`to the mark`, `skill: 'mark'`) | mm above the mark (negative below) |
   | `pour` between vessels | fraction that arrived (1 when nothing was splashed); `<name>Time` is the seconds it took |
   | stirring | fraction still in the vessel (1 when nothing was thrown out); `<name>Time` is the seconds it took |

   Until the step is done by hand (and always in guided mode and in the automatic playthrough) the value is
   the nominal one read from `amount`.

2. Give the experiment a `model`: a function from those measurements to the numbers the experiment shows.

   ```js
   model: (m) => {
     const Tmax = r1(T0 + (Math.min(m.acid, m.alkali * m.mix) / 1000) * Q_MOL / ((m.acid + m.alkali * m.mix) * 4.18));
     return { Tmax, dT: r1(Tmax - T0) };
   },
   ```

   At the nominal amounts it must give exactly the numbers the texts used to quote. `npm run validate` calls
   it with them.

3. Use the values. In an effect or a record write a function of them; in a text write `{{name}}` or
   `{{name:1}}` (one decimal place). Both languages keep the same placeholders.

   ```js
   effects: [{ on: 'cup', set: { temp: (v) => v.Tmax }, over: 1.4 }],
   record: [{ label: tr('Maximum temperature', '最高溫度'), value: (v) => v.Tmax, unit: '°C' }],
   observe: tr('The reading levels off at {{Tmax:1}} °C.', '讀數在 {{Tmax:1}} °C 停住。'),
   ```

   A record's function also receives the data recorded so far: `value: (v, d) => d['Mass before'] - d['Mass after']`.
   Calculation steps should already take their answer from the recorded data (`answer: (d) => …`).

4. Say what the experiment was for with `result`. The results screen then puts the student's number next
   to the reference and lists what moved it.

   ```js
   result: {
     label: tr('Enthalpy of neutralisation', '中和熱'), unit: 'kJ mol^-1', digits: 1,
     yours: (d) => -50 * 4.18 * d['Temperature rise'] / 1000 / 0.025,
     ref: -56.0,                      // or (v) => …, with refLabel: tr('really in the flask', '…')
     causes: (v) => [v.mix < 1 && tr(`About ${Math.round((1 - v.mix) * 100)}% of the alkali was splashed out.`, '…')],
   },
   ```

Only let a measurement change what it changes in a real laboratory. Zinc in excess, acid in excess, an
indicator: their exact amount makes no difference, and the experiment should say so by not reacting to it.

In a `titrate` step the student also has to swirl the flask: titrant that has not been swirled in does not
change the colour of the flask. A step with a `meter` in the flask is taken to have a magnetic stirrer.

Titrations need none of this. The engine already moves the endpoint with the volume that was really
pipetted into the flask, adds 0.01 mL for every drop of indicator beyond what the step asked for, starts
the burette reading where the meniscus was left, and reports the titre against the exact endpoint.

Reference experiments: `adv/enthalpy-of-neutralisation` (volumes, a pour), `adv/standard-solution`
(weighing, transfer losses, a mark), `hs/exothermic-endothermic` (four cups).

### Mistakes

When the student does something that does not match the current step they lose 5 points and see a message.
In hands-on mode a wrong reagent dropped on a vessel that holds liquid really goes in: the contents discolour,
are thrown away and replaced, and it costs 8 points.
Write specific messages for predictable errors with `wrong` rules, on a step or on the whole experiment:

```js
wrong: [
  { if: 'add:hcl>burette', say: 'The acid is the unknown: it goes in the flask.' },
  { if: 'add:*>waste', say: 'The waste beaker is only for rinsings.' },
  { if: 'use:splint-glow>*', say: 'A glowing splint tests for oxygen. Which gas do you expect here?' },
  { if: 'tap:burner', say: 'Leave the burner alone for now.' },
  { if: 'drag:crucible>balance', say: 'Let it cool first.' },
],
```

Patterns: `add:<reagent>><item>`, `use:<tool>><item>`, `tap:<item>`, `drag:<item>><item>`; `*` is a wildcard.

### Hands-on titration

```js
action: {
  type: 'titrate', burette: 'burette', flask: 'flask',
  model: { kind: 'ph', analyte: { pKas: [4.76], conc: 0.1, volume: 25 }, titrant: { type: 'strong-base', conc: 0.1 } },
  indicator: { name: 'phenolphthalein' },
  meter: 'phmeter',                                   // optional: a `meter` item shows the pH live
  graph: { title: 'Titration curve', yLabel: 'pH', yRange: [0, 14] },   // optional live curve
},
```

* `kind: 'ph'` solves the real pH curve. `analyte.pKas` lists the acid's pKas ([] for a strong acid; for a base
  analyte give the pKas of its conjugate acid and `charge0: 1`, with `titrant.type: 'strong-acid'`).
  `spectator` is the charge of the spectator ions per formula unit (HCl: -1; Na2CO3 with `charge0: 0` on H2CO3
  pKas [6.35, 10.33]: you start from the fully deprotonated form, so `spectator: 2`). `equivalents: 2` ends at the
  second equivalence point.
* `kind: 'custom'` is for redox, complexometric and precipitation titrations:
  `model: { kind: 'custom', veq: 21.4 }` with colour stops:
  `indicator: { by: 'fraction', stops: [{ at: 0, color: C.water }, { at: 0.98, color: C.water }, { at: 1.0, color: C.kmno4Pale }, { at: 1.3, color: C.kmno4 }] }`
  (`fraction` = volume ÷ endpoint volume). A stop may also carry `turbidity`. Give `model.y = (v) => …` to
  drive a `meter` and `graph` (potentiometric or conductometric titrations).
* `until: { fraction: 0.9, label: 'pale straw' }` stops before the endpoint (add starch, then a second
  `titrate` step with `continued: true`). `until: { volume: 10 }` just runs in a set volume.
* The burette must already be filled by an earlier `add` step (`effects: [{ on: 'burette', set: { level: 1, color } }]`)
  and the flask must contain the analyte. The titre is recorded as `'Titre'` unless `recordAs` is given.
  Choose concentrations so the endpoint lands between 10 and 35 mL.

### Timed runs

```js
action: {
  type: 'timing', prompt: 'Stop the clock the moment the cross disappears.',
  seconds: 42,                    // simulated time of the event
  recordAs: 'Time at 30 °C',
  during: [{ on: 'flask', set: { turbidity: 0.95, turbidityColor: '#f3ecc0' }, ease: 'in' }],   // stretched over the run
},
```

`auto: true` turns it into a data-logger run with no stop button; `trace: { title, xLabel, yLabel, fn: (t) => y }`
plots a live curve (gas volume, temperature, absorbance against time). Use `trace.append: true` with the same
`title` to overlay several runs.

### Sliders

```js
controls: [{ id: 'voltage', label: 'Voltage', min: 0, max: 12, step: 1, value: 0, unit: 'V',
  apply: (v, api) => { api.set('psu', { reading: v.toFixed(1), on: v > 0 ? 1 : 0 }); api.set('cell', { bubbles: v / 12 }); } }],
// a step: { title: 'Set the supply to 6 V', action: { type: 'set', control: 'voltage', value: 6 } }
```

## The particle view

A small box of labelled particles that follows the chemistry. Keep it to 20 to 40 particles and 2 to 5 species.

```js
micro: {
  caption: 'Zinc atoms give electrons to `Cu^2+` ions.',
  species: {
    cu: { label: 'Cu^2+', color: '#3f8cff', r: 11 },
    zn: { label: 'Zn', color: '#9ea7b2', r: 12 },
    zn2: { label: 'Zn^2+', color: '#cfd8e2', r: 10 },
    cu0: { label: 'Cu', color: '#c0703a', r: 12 },
  },
  init: { cu: 10 },                                   // free particles
  lattice: [{ species: 'zn', rows: 2, cols: 7 }],     // a solid block (at: 'bottom' | 'left' | 'right'); add alt: 'cl' for an ionic checkerboard
  rules: [{ a: 'cu', b: 'zn', out: ['cu0', 'zn2'] }], // on collision; `also` consumes a third particle; `p` = probability
  sink: ['cu0'],                                      // species that settle (precipitates, deposits)
  rise: [],                                           // species that float away (gases)
  medium: 'water',                                    // 'water' | 'gas' | 'none'
  speed: 1,
},
```

* `step.microAdd: { oh: 8 }` drops more particles in when a step completes (adding a reagent).
* `step.micro: { … }` replaces the whole view (a new stage of the experiment).
* A rule without `b` is spontaneous: `{ a: 'n2o4', out: ['no2', 'no2'], rate: 0.3 }` (events per particle per second).
  Pair forward and reverse rules to show a dynamic equilibrium.
* Spectator ions make a good teaching point: include them and let them stay unreacted.

## At the microscope

Two kinds of apparatus belong to microscopy:

| kind | notes |
|---|---|
| `microscope` | A compound microscope. A `slide` is `place`d on it. State `on` 0/1 is the lamp. Clicking it puts the student's eye to the eyepiece at any time. |
| `tile` | A white tile to lay slides on. `props: { slots: 1 }`; a slide with `on: 'tile'` lies on it. |
| `slide` | A glass slide lying on the bench; it can be dragged. State: `level` + `color` the drop of mounting liquid, `solid` + `solidColor` the specimen, `lid` 0..1 the coverslip coming down, `blush` + `blushColor` stain drawn under the coverslip. Reagents are `add`ed to it and tools `use`d on it like any vessel. |

The bench `slide` is only a picture. What is seen down the microscope comes from a **slide module** in
`src/slides/`, which draws a specimen from a random seed and knows what is on it. A step names the module:

```js
{
  title: 'Bring the meristem into view on 10×',
  action: { type: 'scope', item: 'scope', slide: 'onion-root-tip', task: { kind: 'view', objective: 10, at: 'meristem' } },
  observe: 'Just behind the tip the cells are small, square and darkly stained.',
}
```

The same slide stays on the stage, with the objective, focus and position as the student left them, until a
step names another `slide` or other `opts`. `opts` says how this slide was prepared and each module documents
its own (`{ stain: 'none' }` for an onion epidermis in plain water).

New `opts` normally mean a new slide: another specimen, and the stage lowered to start again. Add `keep: true`
when the slide on the stage has only been treated where it lies (stain or sucrose drawn under the coverslip):
the same cells are then seen before and after, and the student stays where they were.

The student works the real controls: coarse and fine focus under one thumb, the stage under the other, four
objectives, lamp, iris, immersion oil. A row of lights under the instruction shows which conditions are met.
Driving the objective into the slide cracks the coverslip and costs 10 points.

### Tasks

| `kind` | The student… | Fields |
|---|---|---|
| `view` | gets a view and holds it for a moment | `objective`, `at`, `layer`, `iris` |
| `label` | taps cells and names them until one of each class in `need` is found | `classes: [{ id, name, tell }]`, `need: [ids]`, plus the view fields |
| `count` | marks every cell of class `cls` inside a square ruled in the eyepiece, then presses Counted | `frame` (µm a side), `cls`, `of`, `recordAs`, `totalAs`, plus the view fields |

View fields, all optional: `objective` (4, 10, 40 or 100), `at` (a named place on the slide), `layer` (the
layer that must be sharp, when the slide has several), `iris: [lo, hi]`, `sharp: false`, `light: false`.

* `label`: `tell` is one line on how to recognise the class. It is shown when the student gets it right, and
  when they wrongly choose that class. Classes that are not in `need` are there as wrong answers.
* `count` writes two values to the data table: `recordAs` is the student's count, `totalAs` the number of
  cells in the square (counted for them). Later `input` steps compute from both: `answer: (d) => d['Cells in mitosis'] / d['Cells in the square'] * 100`.
  Choose `frame` so that there are 5 to 25 cells to mark; `npm run validate` reports the number.
* Go up one objective at a time across steps (4×, then 10×, then 40×), as on a real microscope. A step that
  jumps from 4× to 40× is still playable but teaches the wrong habit.

### Slides

| Module | `opts` | Places (`at`) | Classes (`cls`) | Layers |
|---|---|---|---|---|
| `letter-e` | | `specimen`, `e` | | `ink`, `paper-low`, `paper-mid`, `paper-high` |
| `onion-epidermis` | `stain: 'iodine' \| 'none'`, `bubbles` | `specimen` | | `walls`, `nuclei-low`, `nuclei-high` |
| `red-onion` | `conc` (mol/L of sucrose around the cells) | `specimen` | `turgid`, `plasmolysed` | `sap`, `walls` |
| `cheek-cells` | `stain: 'methylene' \| 'none'` | `specimen`, `cells` | `cell` | `cells`, `cells-high` |
| `onion-root-tip` | | `specimen`, `tip`, `meristem`, `elongation`, `metaphase` | `interphase`, `prophase`, `metaphase`, `anaphase`, `telophase` | `cells-low`, `cells-high` |

A new specimen is a new module: see `src/slides/common.js` for the shared pieces and `onion-root-tip.js` for
one with countable cells. Register it in `src/slides/index.js`.

## Two languages

BioLab ships in English and Traditional Chinese. Write the experiment in English first and get it
working. Then give every piece of text its Chinese version, `tr('English', '中文')`, following
[TRANSLATING.md](TRANSLATING.md). `npm run i18n` fails while any text is missing a translation.

Data lookups stay in English in both languages: `d['Mass of crucible']`.

## Quality bar

* The biology must be right: what is really seen, correct colours of stains and test reagents, realistic
  quantities and data, calculations that follow from the recorded numbers, and the hazards a real risk
  assessment would list (including the disposal of anything that has touched saliva, blood or microbes).
* Every hands-on step should change something visible on the bench and say what to notice in `observe`.
* 8 to 18 steps is typical. Long, repetitive practicals are better shortened to two or three representative runs
  (generate them with a small helper function, as in `rate-thiosulfate.js`).
* Finish with interpretation: a calculation, an identification, or a question about sources of error.
* A perfect run must score 100 in `scripts/playthrough.mjs`, and `npm run validate` must report no errors.

## How a reagent is taken

An `add` step never says which tool carries the reagent; the engine works it out (`viaFor` in
`src/engine/runner.js`) and hangs that tool on the rack if the experiment did not list it.

| The step | Taken with |
|---|---|
| `mode: 'pipette'`, or a volume written with decimals (`'25.0 mL'`) | pipette |
| a reagent whose `form` is `drops`, an amount in drops, a volume of 5 mL or less, a liquid by mass | dropper |
| any other volume (`'20 mL'`) | measuring cylinder |
| `form: 'powder'`, or a solid by mass or by the spatula | spatula |
| any other `form: 'solid'` (a piece, a strip, a lump) | tweezers |
| `'to 0.00 mL'`, `'to the mark'`, no amount into wide glassware, a gas | the bottle itself |

So write the amount the way it would be measured: `'25.0 mL'` asks for a pipette, `'25 mL'` for a cylinder.
