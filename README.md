# BioLab

English · [繁體中文](README.zh-TW.md)

A virtual biology lab that runs in the browser, for rehearsing a practical before doing it for real.
It is the sister of [ChemLab](https://github.com/JingJerYen/chemlab) and is built the same way.

Each experiment is a bench to work at: reagents and tools on the shelves, steps to carry out, hints when
stuck, a score, and a notebook that fills in as you go. Practicals that end at the microscope really end
there: the slide you made goes on the stage and you have to find, focus, identify and count.

## Experiments

| Experiment | Level | What you do |
|---|---|---|
| Using the light microscope | High school | Find a printed letter e on 4×, follow it up to 40×, see how the image is turned round |
| Onion epidermis: a wet mount | High school | Peel, mount under a coverslip, draw iodine through, find the nuclei |
| Human cheek cells | High school | Swab, stain with methylene blue, compare an animal cell with a plant cell |
| Food tests | High school | Iodine, Benedict's, biuret and the emulsion test, then an unknown food |
| Plasmolysis in red onion cells | Advanced | Draw sucrose under the coverslip, count the plasmolysed cells, bring them back with water |
| Mitosis in an onion root tip | Advanced | Acid, stain and squash; name every stage; count a field for the mitotic index |
| Osmosis in potato tissue | Advanced | Weigh cylinders before and after, plot the change, read off the isotonic point |
| The effect of pH on the activity of catalase | Advanced | Collect oxygen in a gas syringe at three pH values and compare initial rates |

Writing a new one is a matter of describing it: see [docs/AUTHORING.md](docs/AUTHORING.md).

## The microscope

A phone is held sideways and the microscope is worked with both thumbs, the way a real one is worked
with both hands.

| Hand | Control | What it does |
|---|---|---|
| Left thumb | Fine knob (outer) | Rolls the stage 0.15 µm per pixel. The only knob used on 40× and 100×. |
| Left thumb | Coarse knob (inner) | Rolls the stage 25 µm per pixel. Finds the image on 4×. |
| Left side | Lamp and iris levers | Brightness, and contrast against depth of field. |
| Right thumb | Stage pad | Slides the slide. The small map shows the slide as the naked eye sees it. |
| Right side | Nosepiece | 4×, 10×, 40× and 100× oil, with the colour ring each power carries. |

Scanning a slide is a two-handed job: the right thumb moves the stage while the left thumb keeps the image
sharp, because no slide lies perfectly flat. **Swap hands** in the slide box puts the knobs on the right.

The microscope can also be opened on its own from the home page, with a box of ready-made slides.

What behaves as it does on a student microscope:

- **Depth of field** shrinks with each objective, from about 100 µm on 4× to under 1 µm on 100×. Thick
  specimens cannot be sharp all at once, so the nuclei of one cell and the next are found by focusing through.
- **The image is upside down.** Push the slide right and the image goes left. The letter e slide shows it.
- **Parfocal, nearly.** After a change of objective the image is close to sharp and needs the fine knob.
- **Working distance.** The 40× lens sits 0.6 mm above the coverslip and the 100× lens 0.13 mm. The coarse
  knob crosses that at once: the lens touches the glass, and rolling on cracks the coverslip. A long objective
  will not swing in over a stage that is already too high. The side view shows the gap.
- **Light.** Each higher power needs more lamp. A dim lamp is orange. Opening the iris washes the specimen
  out; closing it right down blurs it.
- **Oil.** 100× is hazy until a drop of immersion oil is on the slide. Going back to 40× through the oil
  smears that lens, which stays hazy until it is wiped with lens paper.
- **Things that are not the specimen:** dust on the coverslip (in focus 0.18 mm above the specimen), dust
  under the slide, air bubbles with their black rims, the edge of the coverslip.

## Slides

Slides are drawn by the program, not photographed. Every slide is different, it can be focused through and
moved across without limit, and the program knows what is on it.

| Slide | What it is for |
|---|---|
| Letter e | The first exercise: inversion, and how thick paper is |
| Onion epidermis | Cell walls and nuclei at different depths, air bubbles; stained or not |
| Cheek cells | Thin, folded animal cells with a dark nucleus, and mouth bacteria |
| Red onion epidermis | Purple protoplasts that shrink from the wall as the sucrose gets stronger |
| Onion root tip | Finding the meristem, then telling the stages of mitosis apart |

## Run it locally

No build step. It is a static site made of ES modules.

```bash
npm install
npm run dev
```

Then open http://localhost:5173. On a computer: drag the knobs and the stage with the mouse, or use
<kbd>W</kbd>/<kbd>S</kbd> for the coarse knob, <kbd>E</kbd>/<kbd>D</kbd> for the fine knob, the arrow keys
for the stage and <kbd>1</kbd> to <kbd>4</kbd> for the objectives.

## Checks

```bash
npm test
```

regenerates the catalog, type-checks the code, checks the optics model (depth of field, working distances,
lighting, oil), validates every experiment (references, colours, answers, and that each microscope task can
be done on the slide it names), balances the equations and checks that every text has both languages.

```bash
npm run e2e
```

plays every experiment from start to finish in a headless browser, then works the microscope on an emulated
phone with real touch events, two fingers at once (needs Playwright).

```bash
node scripts/scope-shot.mjs
```

saves a screenshot of each slide under each objective to `shots/`.

## Layout

```
index.html              entry page
css/app.css             the catalog and the lab bench
css/scope.css           the microscope screen
experiments/            one file per experiment, by level (hs, adv, uni)
src/main.js             boot and routes
src/lang.js             language choice and tr()
src/engine/             the bench: apparatus, scene, the runner that checks each step, skills, particle view
src/scope/optics.js     the microscope as numbers: focus, blur, light, collisions (no drawing)
src/scope/render.js     the field of view: one canvas per layer of the slide
src/scope/tasks.js      what a step asks for at the eyepiece: a view, cells to name, cells to count
src/slides/             one file per slide, and the glass they share
src/ui/                 catalog, lab screen, microscope screen
scripts/                dev server, checks and screenshot tools
docs/                   how to write and translate an experiment
```

Every piece of text is written as `tr('English', '中文')`, as in ChemLab.
