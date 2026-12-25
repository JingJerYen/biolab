// @ts-check
// The optics and mechanics of a student brightfield microscope, with no drawing in it.
// Every distance is in micrometres. The stage height z is 0 when the specimen sits in the focal plane
// of an ideal objective; raising the stage (z up) brings the slide towards the lens.

/** Field number of the 10x eyepiece, in millimetres: the field of view is this divided by the objective. */
export const FIELD_NUMBER = 16;
export const EYEPIECE = 10;

/**
 * The four objectives on the nosepiece. `wd` is the working distance: the gap between the front lens and
 * the coverslip when the specimen is in focus. `band` is the colour ring every maker paints on that power.
 */
export const OBJECTIVES = [
  { id: '4x', mag: 4, na: 0.1, wd: 18500, band: '#d2342c', oil: false, gain: 3.0, pan: 1 },
  { id: '10x', mag: 10, na: 0.25, wd: 10600, band: '#e8c21a', oil: false, gain: 2.2, pan: 1.5 },
  { id: '40x', mag: 40, na: 0.65, wd: 600, band: '#3d9be0', oil: false, gain: 1.6, pan: 2.4 },
  { id: '100x', mag: 100, na: 1.25, wd: 130, band: '#f2f2f2', oil: true, gain: 1.25, pan: 3 },
];

/** Travel of the stage. `zStop` is the factory stop that keeps the low powers off the slide. */
export const STAGE = { zMin: -20000, zStop: 1500, xMax: 12000, yMax: 10000, spring: 300 };

/** Stage travel per pixel of thumb travel on each focus knob. */
export const KNOB = { coarse: 25, fine: 0.15 };

const LAMBDA = 0.55; // green light, micrometres
const OIL = 1.515;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/**
 * @typedef {object} Look  What the optics make of the present settings.
 * @property {number} fov        field of view, micrometres across
 * @property {number} k          screen pixels per micrometre
 * @property {number} focalZ     height of the focal plane inside the slide (0 = the specimen)
 * @property {number} tan        tangent of the half-angle of the light cone
 * @property {number} tol        half the depth of field
 * @property {number} extraBlur  blur in pixels that focusing cannot remove (no oil, a smeared lens, iris shut)
 * @property {number} exposure   1 is a well lit field
 * @property {number} dark       0..1 how much of the field is lost to darkness
 * @property {number} glare      0..1 how much is washed out
 * @property {number} contrast   0..1 how strongly the specimen stands out
 * @property {number} warm       0..1 how yellow the lamp is (a dim filament is orange)
 * @property {boolean} dryOil    the oil objective is being used without oil
 * @property {boolean} smeared   the 40x front lens has oil on it
 */

export class Scope {
  /** @param {() => number} [rand] */
  constructor(rand = Math.random) {
    /** index into OBJECTIVES */
    this.obj = 0;
    this.z = -9000;
    /** the point of the slide that is under the lens */
    this.x = 0;
    this.y = 0;
    this.lamp = 0.35;
    this.iris = 0.8;
    /** a drop of immersion oil is on the slide */
    this.oil = false;
    /** the dry 40x lens has been dragged through the oil */
    this.dirty = false;
    /** the front lens is resting on the coverslip */
    this.touching = false;
    /** @type {{x: number, y: number} | null} where the coverslip was cracked */
    this.broken = null;
    /** No nosepiece is perfectly parfocal: each objective focuses a few micrometres off the others. */
    this.parfocal = [0, 4 + rand() * 6, -(3 + rand() * 5), 2 + rand() * 4];
    /** The slide never lies perfectly flat: micrometres of height per micrometre across. */
    this.tilt = { a: 0, b: 0 };
  }

  get objective() {
    return OBJECTIVES[this.obj];
  }

  get fov() {
    return (FIELD_NUMBER * 1000) / this.objective.mag;
  }

  get magnification() {
    return this.objective.mag * EYEPIECE;
  }

  /**
   * Turn a focus knob: move the stage by d micrometres.
   * @returns {'ok' | 'stop' | 'contact' | 'crack' | 'broken'}
   */
  focus(d) {
    if (this.broken) return 'broken';
    const wd = this.objective.wd;
    const z = clamp(this.z + d, STAGE.zMin, STAGE.zStop);
    if (z >= wd + STAGE.spring) {
      // the sprung front of the objective has run out of travel
      this.z = wd + STAGE.spring;
      this.touching = true;
      this.broken = { x: this.x, y: this.y };
      return 'crack';
    }
    const was = this.touching;
    const stuck = z === this.z;
    this.z = z;
    this.touching = z >= wd;
    if (this.touching && !was) return 'contact';
    return stuck ? 'stop' : 'ok';
  }

  /**
   * Move the slide under the lens: the point under the lens moves by (dx, dy).
   * @returns {boolean} false at the end of the travel
   */
  move(dx, dy) {
    const x = clamp(this.x + dx, -STAGE.xMax, STAGE.xMax);
    const y = clamp(this.y + dy, -STAGE.yMax, STAGE.yMax);
    const moved = x !== this.x || y !== this.y;
    this.x = x;
    this.y = y;
    return moved;
  }

  /** Stage travel per pixel of thumb travel, for a field drawn d pixels across. */
  panGain(d) {
    return (this.fov / d) * this.objective.pan;
  }

  /**
   * Swing another objective into place.
   * @returns {'ok' | 'same' | 'blocked' | 'smeared' | 'broken'}
   */
  setObjective(i) {
    if (this.broken) return 'broken';
    if (i === this.obj) return 'same';
    // a long objective cannot swing in over a slide that is already too close
    if (this.z >= OBJECTIVES[i].wd) return 'blocked';
    this.obj = i;
    this.touching = false;
    if (i === 2 && this.oil && !this.dirty) {
      this.dirty = true;
      return 'smeared';
    }
    return 'ok';
  }

  addOil() {
    this.oil = true;
  }

  cleanLens() {
    this.dirty = false;
  }

  /** Put a fresh slide on the stage: stage down, lowest power, as it should be left. */
  newSlide(tilt = { a: 0, b: 0 }) {
    this.oil = false;
    this.broken = null;
    this.touching = false;
    this.obj = 0;
    this.z = -9000;
    this.x = 0;
    this.y = 0;
    this.tilt = tilt;
  }

  /** Height of the slide's own z = 0 plane under the lens, given its tilt. */
  ground() {
    return this.tilt.a * this.x + this.tilt.b * this.y;
  }

  /**
   * @param {number} d  diameter of the drawn field in pixels
   * @returns {Look}
   */
  look(d) {
    const o = this.objective;
    const dryOil = o.oil && !this.oil;
    const smeared = this.obj === 2 && this.dirty;
    const immersed = o.oil && this.oil;
    const n = immersed ? OIL : 1;
    // without oil the light is bent away at the coverslip: the lens works at a fraction of its aperture
    const na = (dryOil ? 0.8 : o.na) * (0.4 + 0.6 * this.iris);
    const tan = Math.tan(Math.asin(Math.min(0.97, na / n)));
    const tol = (LAMBDA * n) / (2 * na * na);
    let extraBlur = 0;
    let haze = 0;
    if (dryOil) { extraBlur += 3.5; haze = 0.45; }
    if (smeared) { extraBlur += 3; haze = 0.5; }
    // an iris closed right down trades resolution for contrast
    if (this.iris < 0.25) extraBlur += ((0.25 - this.iris) / 0.25) * 1.8;
    const exposure = Math.max(0.03, this.lamp) * (0.3 + 0.7 * this.iris) * o.gain * (dryOil ? 0.55 : 1);
    return {
      fov: this.fov,
      k: d / this.fov,
      focalZ: -(this.z - this.parfocal[this.obj]),
      tan,
      tol,
      extraBlur,
      exposure,
      dark: 1 - Math.pow(Math.min(1, exposure), 0.8),
      glare: clamp((exposure - 1.1) * 0.8, 0, 0.92),
      contrast: clamp(1.18 - 0.6 * this.iris, 0.3, 1) * (1 - haze),
      warm: clamp(1 - this.lamp / 0.6, 0, 1),
      dryOil,
      smeared,
    };
  }

  /**
   * Diameter in pixels of the blur disc of a layer at height z (above the slide's own plane) that is
   * `thick` micrometres deep.
   * @param {Look} look
   */
  blur(look, z, thick = 0) {
    const off = Math.abs(look.focalZ - (z + this.ground())) - look.tol - thick / 2;
    return 2 * Math.max(0, off) * look.tan * look.k + look.extraBlur;
  }

  /** The stage height that brings a layer at height z into focus with the present objective. */
  focusFor(z = 0) {
    return this.parfocal[this.obj] - (z + this.ground());
  }
}
