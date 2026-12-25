/**
 * BioLab experiment schema.
 *
 * Every file in /experiments exports one `Experiment` through `defineExperiment()`.
 * The engine turns that description into an interactive lab: it draws the apparatus,
 * validates each student action against the next step, plays the declared visual
 * effects and keeps the notebook. See docs/AUTHORING.md for a walkthrough.
 */

/** CSS colour: '#rgb', '#rrggbb', '#rrggbbaa', 'rgb(…)' or 'rgba(…)'. Alpha is the opacity of a liquid. */
export type Color = string;

export type Level = 'hs' | 'adv' | 'uni';
export type Field = 'cell' | 'biochem' | 'physiology' | 'microbiology' | 'molecular';
export type Topic =
  | 'microscopy' | 'cell-structure' | 'cell-division' | 'osmosis' | 'enzymes' | 'food-tests'
  | 'photosynthesis' | 'respiration' | 'staining' | 'counting' | 'measurement' | 'chromatography'
  | 'dna' | 'microbes' | 'plants' | 'animals' | 'blood' | 'transport'
  | 'spectroscopy' | 'kinetics' | 'separation' | 'demonstration';

export type Hazard =
  | 'corrosive' | 'flammable' | 'toxic' | 'oxidizer' | 'irritant' | 'harmful'
  | 'environment' | 'health' | 'explosive' | 'gas';

export type PPE = 'goggles' | 'coat' | 'gloves' | 'fume-hood' | 'tie-hair' | 'face-shield';

export interface Experiment {
  /** kebab-case, unique. Also the URL hash, so letters, digits and hyphens only. */
  id: string;
  title: string;
  /** One line shown on the catalog card. */
  subtitle: string;
  level: Level;
  field: Field;
  topics: Topic[];
  /** Rough duration of the real practical, in minutes. */
  minutes: number;
  difficulty: 1 | 2 | 3;
  /** One or two letters, shown like an element symbol on the catalog tile. */
  symbol: string;
  objective: string;
  /** Background paragraphs. Supports **bold** and `formula` markup. */
  theory: string[];
  /** Key equations in formula syntax, e.g. 'Cu^2+(aq) + 2OH^-(aq) -> Cu(OH)2(s)'. */
  equations?: string[];
  safety: string[];
  /** PPE the student must pick before entering the lab. Defaults to goggles + coat. */
  ppe?: PPE[];
  reagents: ReagentDef[];
  /** Tool ids from the built-in library, or custom tool objects. */
  tools?: (ToolId | ToolDef)[];
  /** Apparatus on the bench, drawn in this order (later = in front). */
  scene: ItemDef[];
  /** Sliders shown under the bench (voltage, temperature, volume …). */
  controls?: ControlDef[];
  /** Molecular view shown when the lab opens. */
  micro?: MicroDef;
  steps: Step[];
  /** Feedback rules that apply at every step (see WrongRule). */
  wrong?: WrongRule[];
  /**
   * Turns what the student really measured (the steps whose action has `as`) into the numbers the
   * experiment shows. Its values are passed to every `(v) => …` in an effect or a record and fill
   * `{{name}}` in texts. Called with the nominal amounts when nothing has been measured yet.
   */
  model?: (m: Record<string, number>) => Record<string, number | string>;
  /** The number the experiment is about: the student's own value next to a reference, on the results screen. */
  result?: {
    label: string;
    unit?: string;
    digits?: number;
    /** From the recorded data (by English label) and the live values. */
    yours: (d: Record<string, number>, v: Record<string, any>) => number;
    /** What it should have been. */
    ref: number | ((v: Record<string, any>, d: Record<string, number>) => number);
    /** How the reference is described. Default: 'with clean technique'. */
    refLabel?: string;
    /** One sentence for each thing the student did that moved the result (empty entries are dropped). */
    causes?: (v: Record<string, any>, d: Record<string, number>) => (string | false | null | undefined)[];
  };
  /** Key takeaways for the results screen. */
  summary: string[];
  /** Step index whose finished state is used for the catalog thumbnail. Default: about 60 % through. */
  cover?: number;
}

/* ------------------------------------------------------------------ reagents & tools */

export interface ReagentDef {
  id: string;
  name: string;
  /** Formula syntax, e.g. 'CuSO4', 'Fe^3+'. Shown on the bottle label. */
  formula?: string;
  /** e.g. '0.100 M', '2 M', '6 %'. */
  conc?: string;
  color: Color;
  /**
   * How it is dispensed:
   *  solution/liquid – poured from a bottle · drops – dropper bottle (indicators)
   *  powder – spatula · solid – lumps/strips with tongs · gas – from a delivery tube
   */
  form: 'solution' | 'liquid' | 'drops' | 'powder' | 'solid' | 'gas';
  hazards?: Hazard[];
}

export type ToolId =
  | 'stirrer' | 'splint-lit' | 'splint-glow' | 'lighter' | 'loop' | 'tongs'
  | 'litmus-red' | 'litmus-blue' | 'ph-paper' | 'stopper' | 'spatula' | 'dropper'
  | 'pipette' | 'filter-paper' | 'lid' | 'ice' | 'pencil' | 'uv-lamp' | 'magnet'
  | 'cloth' | 'sandpaper' | 'wash-bottle' | 'stopwatch' | 'thermometer' | 'hairdryer'
  | 'capillary' | 'glass-rod' | 'scissors' | 'funnel' | 'syringe' | 'tweezers' | 'cylinder'
  // biology: making a slide
  | 'coverslip' | 'needle' | 'scalpel' | 'swab' | 'thumb';

export interface ToolDef {
  id: string;
  name: string;
  /** Which built-in icon/animation to borrow. */
  icon?: ToolId;
}

/* ------------------------------------------------------------------ scene */

export type VesselKind =
  | 'beaker' | 'flask' | 'roundFlask' | 'testTube' | 'boilingTube' | 'cylinder'
  | 'volumetric' | 'crucible' | 'dish' | 'watchGlass' | 'petri' | 'cuvette'
  | 'gasJar' | 'bottle' | 'vial' | 'sepFunnel' | 'trough' | 'waterBath' | 'iceBath'
  | 'calorimeter';

export type ItemKind =
  | VesselKind
  // heat & support
  | 'burner' | 'spiritBurner' | 'tripod' | 'hotplate' | 'mantle' | 'stand' | 'rack'
  // instruments
  | 'thermometer' | 'meter' | 'balance' | 'spec' | 'powerSupply'
  // electrochemistry & plumbing
  | 'electrode' | 'wire' | 'saltBridge' | 'tube'
  // assemblies
  | 'burette' | 'distillation' | 'reflux' | 'filtration' | 'buchner' | 'hofmann'
  | 'column' | 'gasSyringe' | 'gasCollect' | 'piston' | 'paper' | 'topView'
  | 'meltingPoint'
  // biology
  | 'microscope' | 'slide' | 'tile';

export interface ItemDef {
  id: string;
  kind: ItemKind;
  /** Horizontal centre on the 1000-unit-wide bench. Ignored when `in`/`on` is set. */
  x?: number;
  /** Height of the item's base above the bench top (default 0 = standing on the bench). */
  y?: number;
  scale?: number;
  /** Caption drawn under the item. Also used in hints. */
  label?: string;
  /** Initial state. */
  state?: Partial<ItemState>;
  /** Put this item inside another (thermometer in a beaker, tube in a water bath, electrode in a cell). */
  in?: string;
  /** Rest this item on another (flask on a hotplate, beaker on a tripod, tube in a rack, crucible on a balance). */
  on?: string;
  /** Kind-specific options — see docs/AUTHORING.md (e.g. rack slots, meter title, paper spots). */
  props?: Record<string, any>;
}

export type SolidKind = 'chunks' | 'granules' | 'powder' | 'strip' | 'ribbon' | 'coil' | 'crystals' | 'ice';

/** Everything that can be animated on an item. All numbers tween smoothly; colours cross-fade. */
export interface ItemState {
  // liquid
  /** 0–1 fill height of the main liquid. */
  level: number;
  color: Color;
  /** Thickness (0–1) of an immiscible upper layer floating on the main liquid. */
  level2: number;
  color2: Color;
  /** 0–1 cloudiness / suspended precipitate. */
  turbidity: number;
  turbidityColor: Color;
  // solids
  /** 0–1 settled precipitate. */
  ppt: number;
  pptColor: Color;
  /** 0–1 amount of solid reagent in the vessel. */
  solid: number;
  solidColor: Color;
  solidKind: SolidKind;
  /** 0–1 deposit growing on the solid (displacement reactions, plating). */
  coat: number;
  coatColor: Color;
  // gas & motion
  /** 0–1 effervescence. */
  bubbles: number;
  /** 0–1 boiling. */
  boil: number;
  /** 0–1 size of a piece of metal skating on the surface. */
  floater: number;
  floaterColor: Color;
  /** 0–1 how wildly the floating piece darts about. */
  dart: number;
  /** 0–2 foam; above 1 it overflows the vessel. */
  foam: number;
  foamColor: Color;
  /** 0–1 steam, fumes or smoke leaving the mouth. */
  vapor: number;
  vaporColor: Color;
  /** 0–1 coloured gas filling the headspace. */
  gas: number;
  gasColor: Color;
  /** 0–1 swirling. */
  stir: number;
  // light & heat
  /** 0–1 light emitted by the contents. */
  glow: number;
  glowColor: Color;
  /** 0–1 flame at the mouth (tubes, flasks) or on the contents (dishes, crucibles). */
  fire: number;
  fireColor: Color;
  /** 0–1 sparks. */
  sparks: number;
  /** 0–1 red-hot glow of the vessel base. */
  heat: number;
  /** Temperature in °C, read by any thermometer placed in the vessel. */
  temp: number;
  /** 0–1 condensation or frost on the outside. */
  frost: number;
  /** 0–1 metallic mirror on the inner wall. */
  mirror: number;
  /** 0/1 bung fitted. */
  stopper: number;
  /** 0/1 lid fitted (crucible, calorimeter, gas jar); on a `slide`, 0–1 the coverslip coming down. */
  lid: number;
  /** On a `slide`: 0–1 how far a stain has been drawn under the coverslip from one edge. */
  blush: number;
  blushColor: Color;
  // burners, heaters, power
  /** 0–1 flame height (burner, spiritBurner) or power (hotplate, mantle, powerSupply, buchner vacuum). */
  on: number;
  /** Tints a burner flame (flame tests). */
  flameColor: Color;
  /** Burner air hole: 0 = yellow safety flame, 1 = blue roaring flame. */
  air: number;
  // instruments
  /** Text on the display of a meter, balance, spec or powerSupply. */
  reading: string | number;
  unit: string;
  // flows
  /** 0–1 dripping from a burette tip, funnel stem, condenser or column. */
  flow: number;
  // assemblies
  receiverLevel: number;
  receiverColor: Color;
  /** filtration/buchner: liquid waiting in the funnel. */
  pour: number;
  pourColor: Color;
  /** filtration/buchner: solid caught on the paper. */
  residue: number;
  residueColor: Color;
  /** gasSyringe/piston: 0–1 plunger travel. */
  plunger: number;
  /** gasCollect: 0–1 gas collected in the inverted cylinder. */
  collected: number;
  /** hofmann: 0–1 gas in the left / right limb. */
  gasL: number;
  gasR: number;
  /** paper: 0–1 how far the solvent front has climbed. column: 0–1 how far the bands have travelled. */
  front: number;
  /** electrode: 0–1 metal deposited / eaten away. */
  deposit: number;
  depositColor: Color;
  erode: number;
  // generic
  /** 0/1, fades the item in or out. */
  visible: number;
  label: string;
  /** Offset from the home position in bench units. */
  dx: number;
  dy: number;
}

/* ------------------------------------------------------------------ effects */

export type Ease = 'linear' | 'in' | 'out' | 'inout';

export type Effect =
  | {
      /** Item id. */
      on: string;
      /** Any value may be written as `(v) => …` to follow the student's measurements (see `Experiment.model`). */
      set: { [K in keyof ItemState]?: ItemState[K] | ((v: Record<string, any>) => ItemState[K]) };
      /** Seconds (default 1). */
      over?: number;
      delay?: number;
      ease?: Ease;
    }
  /** Whole-bench flash (burning magnesium, hydrogen pop). */
  | { flash: Color; delay?: number }
  | { shake: number; delay?: number }
  | { sfx: Sfx; delay?: number };

export type Sfx = 'pour' | 'drop' | 'fizz' | 'pop' | 'ignite' | 'sizzle' | 'ding' | 'click' | 'bubble' | 'whoosh' | 'beep'
  | 'bang' | 'crackle' | 'splash' | 'glug' | 'plop' | 'clink' | 'hiss';

/* ------------------------------------------------------------------ steps */

export interface Step {
  /** The instruction, in lab language: 'Fill the burette with sodium hydroxide solution'. */
  title: string;
  /** Technique and reasoning, one to three sentences. Supports **bold** and `formula`. */
  detail?: string;
  /**
   * One or two conceptual nudges, mildest first. The engine adds a final explicit hint
   * (which also highlights the right objects) so do not write 'drag X onto Y' yourself.
   */
  hints?: string[];
  action: Action;
  /** Visual changes played when the action is done. */
  effects?: Effect[];
  /** What the student should notice. Logged in the notebook. */
  observe?: string;
  /** Equation(s) revealed in the notebook. */
  equation?: string | string[];
  /** Why it happened, one or two sentences. */
  explain?: string;
  /** Replace the molecular view when this step completes. */
  micro?: MicroDef;
  /** Add particles to the current molecular view. */
  microAdd?: Record<string, number>;
  /** Values written to the data table. */
  record?: StepRecord[];
  /** Show or replace the notebook graph. */
  graph?: GraphDef;
  /** Tailored feedback for predictable mistakes at this step. */
  wrong?: WrongRule[];
  /** Colour a test paper (litmus, pH paper) turns during a `use` action. */
  toolColor?: Color;
  /** Seconds to pause before the next step (default: the longest effect, capped at 3.5). */
  settle?: number;
  /** Safety callout shown with the step. */
  safety?: string;
}

export type Action =
  | AddAction | UseAction | TapAction | MeasureAction | PourAction | PlaceAction
  | WaitAction | ChooseAction | InputAction | SetAction | TitrateAction | TimingAction | ScopeAction;

/**
 * Work at the microscope. Clicking the microscope on the bench puts the student's eye to the eyepiece,
 * where the two focus knobs, the stage, the objectives, the lamp and the iris are theirs to work.
 * The step is finished when the task is met; see docs/AUTHORING.md, "At the microscope".
 */
export interface ScopeAction {
  type: 'scope';
  /** The `microscope` item on the bench. */
  item: string;
  /** Which slide is on the stage: an id from src/slides. Stays there until a step names another. */
  slide: string;
  /** How this slide was prepared (stain, bubbles, treatment …). May follow the student's measurements. */
  opts?: Record<string, any> | ((v: Record<string, any>) => Record<string, any>);
  /**
   * The slide on the stage is the same piece of glass as before, treated in place (stain drawn under the
   * coverslip): the specimen, the objective, the focus and the position all stay as they were.
   */
  keep?: boolean;
  task: ScopeTask;
}

/** Magnification of an objective. */
export type ObjectiveMag = 4 | 10 | 40 | 100;

interface ScopeView {
  /** The objective that must be in place. */
  objective?: ObjectiveMag;
  /** A named place on the slide (its `targets`) that must be in the field. */
  at?: string;
  /** The layer(s) of the slide that must be in focus (default: the slide's own choice). */
  layer?: string | string[];
  /** false: the image need not be sharp. */
  sharp?: boolean;
  /** false: the lighting is not judged. */
  light?: boolean;
  /** The iris must be set within this range (0 closed … 1 open). */
  iris?: [number, number];
}

export type ScopeTask =
  /** Get a view: objective, place, focus, light. Done when it has been held for a moment. */
  | ({ kind: 'view' } & ScopeView)
  /** Point at cells and name them, until one of each class in `need` has been found. */
  | ({ kind: 'label'; classes: { id: string; name: string; tell?: string }[]; need: string[]; of?: string[] } & ScopeView)
  /**
   * Mark every cell of class `cls` inside a square ruled in the eyepiece (`frame` micrometres a side), then
   * press Counted. `of` limits what counts as a cell. Records the count, and the number of cells in the square.
   */
  | ({ kind: 'count'; frame: number; cls: string | string[]; of?: string[]; min?: number; tolerance?: number; recordAs: string; totalAs?: string; unit?: string } & ScopeView);

/** Drag a reagent from the shelf onto an item. */
export interface AddAction {
  type: 'add';
  reagent: string;
  to: string;
  /** Shown in the instruction chip, e.g. '25.0 mL', '3 drops', '1 spatula'. */
  amount?: string;
  /** Override the dispensing animation. */
  mode?: 'pour' | 'drops' | 'pipette' | 'powder' | 'solid' | 'gas';
  /** Name under which the amount the student really delivered is kept (see `Experiment.model`). */
  as?: string;
}

/** Drag a tool from the shelf onto an item. */
export interface UseAction {
  type: 'use';
  tool: string;
  on: string;
  /** 'mark': the student brings the meniscus onto the mark by hand (a dropper topping up a volumetric flask). */
  skill?: 'mark';
  /** Name under which the result is kept: for 'mark', the height above the mark in mm. */
  as?: string;
}

/** Click an item to operate it (light a burner, open a tap, switch on). */
export interface TapAction { type: 'tap'; item: string }

/** Click an instrument to take a reading. Pair with `record` and an effect that sets `reading`/`temp`. */
export interface MeasureAction { type: 'measure'; item: string }

/** Drag one vessel onto another to pour its contents in. Set the resulting levels with effects. */
export interface PourAction {
  type: 'pour';
  from: string;
  to: string;
  /** Name under which the fraction that arrived (1 when nothing was spilled) is kept; `<name>Time` is how many seconds the pour took. */
  as?: string;
}

/** Drag an item onto another to put it there (crucible on balance, tube into water bath, cuvette into spec). */
export interface PlaceAction { type: 'place'; item: string; at: string; how?: 'in' | 'on' }

/** Press a time-lapse button. */
export interface WaitAction {
  type: 'wait';
  /** Button text, e.g. 'Wait 10 minutes', 'Leave overnight'. */
  label: string;
}

/** Multiple-choice question (observations, predictions, interpretation). */
export interface ChooseAction {
  type: 'choose';
  prompt: string;
  options: string[];
  /** Index of the correct option. */
  answer: number;
  /** Optional feedback per option index, shown when that wrong option is picked. */
  feedback?: (string | null)[];
}

/** Numeric answer (calculations). */
export interface InputAction {
  type: 'input';
  prompt: string;
  /** A number, or a function of the recorded data (keyed by record label). */
  answer: number | ((data: Record<string, number>) => number);
  /** Relative tolerance (default 0.03 = 3 %). */
  tolerance?: number;
  unit?: string;
  /** Worked solution, revealed after a correct answer or when the student gives up. */
  solution: string;
}

/** Move a slider (see Experiment.controls) to a value. */
export interface SetAction {
  type: 'set';
  control: string;
  value: number;
  /** Absolute tolerance (default: one slider step). */
  tolerance?: number;
}

/** Hands-on titration: the student runs titrant from the burette and judges the endpoint. */
export interface TitrateAction {
  type: 'titrate';
  burette: string;
  flask: string;
  model: TitrationModel;
  indicator: IndicatorSpec;
  /** Burette capacity in mL (default 50). */
  capacity?: number;
  /** Starting burette reading in mL (default 0). */
  start?: number;
  /**
   * When the step ends. Default: at the endpoint (veq).
   *  volume   – run in exactly this many mL (the widget completes itself)
   *  fraction – stop at this fraction of the endpoint (e.g. 0.9 for 'pale straw before adding starch')
   */
  until?: { volume?: number; fraction?: number; label?: string };
  /** Accepted error in mL (default 0.15). */
  tolerance?: number;
  /** Id of a meter that shows the model's y value live (pH, mV, mS/cm). */
  meter?: string;
  /** Plot y against volume while titrating. */
  graph?: { title: string; yLabel: string; yRange?: [number, number] };
  /** Data-table label for the titre (default 'Titre'). */
  recordAs?: string;
  /** Carry on from the volume delivered in the previous titrate step. */
  continued?: boolean;
}

export type TitrationModel =
  | {
      kind: 'ph';
      /**
       * pKas of the analyte from most to least acidic ([] for a strong acid or strong base).
       * charge0 = charge of the fully protonated form (0 for CH3COOH, +1 for NH4+).
       * spectator = charge per formula unit carried by spectator ions
       *   (-1 for HCl's Cl-, +1 for NaOH's Na+, +2 for Na2CO3's two Na+).
       */
      analyte: { pKas: number[]; charge0?: number; conc: number; volume: number; spectator?: number };
      titrant: { type: 'strong-base' | 'strong-acid'; conc: number };
      /** Which equivalence point is the endpoint (default 1). */
      equivalents?: number;
    }
  | {
      kind: 'custom';
      /** Endpoint volume in mL. */
      veq: number;
      /** Optional measured quantity as a function of volume added (potential, conductivity, pM …). */
      y?: (v: number) => number;
    };

export type IndicatorName =
  | 'phenolphthalein' | 'methyl-orange' | 'bromothymol-blue' | 'methyl-red' | 'litmus'
  | 'universal' | 'bromocresol-green' | 'phenol-red' | 'red-cabbage' | 'thymol-blue';

export type IndicatorSpec =
  /** A pH indicator: colour follows the model's pH. */
  | { name: IndicatorName }
  /** Colour stops against endpoint fraction (v/veq), the y value, or the volume. Interpolated linearly. */
  | { by: 'fraction' | 'y' | 'volume'; stops: { at: number; color: Color; turbidity?: number }[] };

/** A timed run: the student starts a stopwatch and stops it when something happens. */
export interface TimingAction {
  type: 'timing';
  /** e.g. 'Stop the clock the moment the cross disappears'. */
  prompt: string;
  /** Simulated time at which the event happens, in seconds. */
  seconds: number;
  /** How long the run takes on screen (default: 4–10 s depending on `seconds`). */
  realSeconds?: number;
  /** Effects that play across the run; their `over` is stretched to the run length. */
  during?: Effect[];
  /** Data-table label for the time. */
  recordAs: string;
  /** Accepted timing error as a fraction (default 0.15). */
  tolerance?: number;
  /** Data-logger mode: no stop button, the run ends by itself. */
  auto?: boolean;
  /** Live trace plotted during the run: y as a function of simulated seconds. */
  trace?: { title: string; xLabel: string; yLabel: string; name?: string; color?: Color; fn: (t: number) => number; append?: boolean; yRange?: [number, number] };
}

/** Match a performed action and reply. Key syntax: 'add:reagent>item', 'use:tool>item', 'tap:item', 'drag:item>item'. '*' is a wildcard. */
export interface WrongRule { if: string; say: string }

export interface DataRecord {
  label: string;
  value: number | string;
  unit?: string;
}

/** A record as a step writes it: the value may follow the student's measurements (v) and the data so far (d). */
export interface StepRecord {
  label: string;
  value: number | string | ((v: Record<string, any>, d: Record<string, number>) => number | string);
  unit?: string;
}

export interface GraphDef {
  title: string;
  xLabel: string;
  yLabel: string;
  series: {
    name?: string;
    color?: Color;
    points: [number, number][];
    mode?: 'line' | 'points' | 'both';
    /** Draw a least-squares line through the points. */
    fit?: boolean;
  }[];
  xRange?: [number, number];
  yRange?: [number, number];
}

export interface ControlDef {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  unit?: string;
  /** Called on every change. Use api.set() to update the scene (gauge reading, piston position …). */
  apply?: (value: number, api: ControlApi) => void;
}

export interface ControlApi {
  set(item: string, state: Partial<ItemState>, over?: number): void;
  /** Current value of another control. */
  get(control: string): number;
}

/* ------------------------------------------------------------------ molecular view */

export interface MicroDef {
  /** One sentence under the view. */
  caption?: string;
  species: Record<string, SpeciesDef>;
  /** Free-moving particles to start with. */
  init: Record<string, number>;
  /**
   * Solid blocks: particles that sit in a lattice until a rule consumes them. `alt` alternates a second
   * species in a checkerboard (an ionic lattice). Several blocks on the same side stack up.
   */
  lattice?: { species: string; alt?: string; rows?: number; cols?: number; at?: 'bottom' | 'left' | 'right' }[];
  rules?: MicroRule[];
  /** Species that settle and pile up (precipitates). */
  sink?: string[];
  /** Species that float up and leave (gases). */
  rise?: string[];
  /** 0.3–3, feel of temperature (default 1). */
  speed?: number;
  /** 'water' draws faint solvent, 'gas' leaves the box empty (default 'water'). */
  medium?: 'water' | 'gas' | 'none';
}

export interface SpeciesDef {
  /** Formula syntax: 'H^+', 'SO4^2-', 'H2O'. */
  label: string;
  color: Color;
  /** Radius in px (default 12). */
  r?: number;
}

export interface MicroRule {
  a: string;
  /** Omit for a spontaneous change (use `rate`). */
  b?: string;
  /** A third reactant consumed with a and b (for 2:1 stoichiometry). */
  also?: string;
  out: string[];
  /** Probability per collision (default 1). */
  p?: number;
  /** For rules without b: events per particle per second. */
  rate?: number;
}
