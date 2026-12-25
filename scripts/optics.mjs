// Checks on the optics model, with no browser. Run with `node scripts/optics.mjs`.
import { Scope, OBJECTIVES, STAGE, KNOB } from '../src/scope/optics.js';

let failed = 0;
const check = (name, ok, note = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `  (${note})` : ''}`);
  if (!ok) failed++;
};
const D = 340; // a phone's field, pixels across
const fresh = () => new Scope(() => 0.5);

{
  const s = fresh();
  check('starts on 4x with the stage well down', s.obj === 0 && s.z < -5000);
  check('the field of view shrinks tenfold from 10x to 100x', Math.abs(s.fov - 4000) < 1 && (s.setObjective(1), Math.abs(s.fov - 1600) < 1));
}
{
  // depth of field: how far the stage can be off before the blur passes one pixel
  const reach = OBJECTIVES.map((o, i) => {
    const s = fresh();
    s.z = 0;
    s.oil = o.oil;
    s.setObjective(i);
    s.z = s.focusFor(0);
    let d = 0;
    while (s.blur(s.look(D), 0) < 1 && d < 5000) { d += 0.05; s.z = s.focusFor(0) + d; }
    return d;
  });
  check('each higher power has a shallower depth of field', reach[0] > reach[1] && reach[1] > reach[2] && reach[2] > reach[3], reach.map((r) => r.toFixed(2)).join(' > ') + ' um');
  check('the coarse knob is too rough for 40x, the fine knob fine enough for 100x', KNOB.coarse > reach[2] * 4 && KNOB.fine < reach[3], `coarse ${KNOB.coarse} um/px, fine ${KNOB.fine} um/px`);
  check('4x can be focused with the coarse knob alone', KNOB.coarse < reach[0]);
}
{
  const s = fresh();
  s.z = 0;
  s.setObjective(1);
  const a = s.blur(s.look(D), 0);
  check('changing objective leaves the image nearly, not exactly, in focus', a > 0 && a < 15, `${a.toFixed(2)} px`);
}
{
  const s = fresh();
  s.z = 0;
  check('the stage stop keeps 4x off the slide', s.focus(1e6) === 'ok' && s.z === STAGE.zStop && !s.touching && s.focus(100) === 'stop');
  check('40x cannot swing in over a raised stage', s.setObjective(2) === 'blocked' && s.obj === 0);
  s.z = 0;
  s.setObjective(2);
  check('on 40x the coarse knob reaches the glass in 24 px', s.focus(24 * KNOB.coarse) === 'contact' && s.touching);
  check('backing off frees it', s.focus(-100) === 'ok' && !s.touching);
  s.focus(250);
  check('pushing on cracks the coverslip, and then nothing moves', s.focus(400) === 'crack' && !!s.broken && s.focus(-100) === 'broken' && s.setObjective(0) === 'broken');
  s.newSlide();
  check('a new slide resets the stage', !s.broken && s.obj === 0 && s.z < -5000);
}
{
  const s = fresh();
  s.z = 0;
  s.setObjective(3);
  const dry = s.look(D);
  s.addOil();
  const wet = s.look(D);
  check('100x needs oil', dry.dryOil && dry.extraBlur > 2 && wet.extraBlur === 0 && wet.contrast > dry.contrast);
  check('oil on the slide smears the dry 40x lens', s.setObjective(2) === 'smeared' && s.look(D).smeared);
  s.cleanLens();
  check('lens paper cleans it', !s.look(D).smeared);
}
{
  const at = (lamp, iris, obj) => { const s = fresh(); s.z = 0; s.oil = OBJECTIVES[obj].oil; s.setObjective(obj); s.lamp = lamp; s.iris = iris; return s.look(D); };
  check('the same lamp setting is glaring on 4x and dim on 100x', at(0.6, 0.8, 0).glare > 0.2 && at(0.6, 0.8, 3).dark > 0.25);
  check('every objective can be lit well', [0, 1, 2, 3].every((i) => [0.2, 0.4, 0.6, 0.8, 1].some((l) => { const k = at(l, 0.7, i); return k.exposure > 0.8 && k.exposure < 1.15; })));
  check('closing the iris raises contrast and deepens the focus', at(0.5, 0.3, 1).contrast > at(0.5, 0.9, 1).contrast && at(0.5, 0.3, 1).tol > at(0.5, 0.9, 1).tol);
}
{
  const s = fresh();
  s.tilt = { a: 0.003, b: 0 };
  s.z = 0;
  s.setObjective(2);
  s.z = s.focusFor(0);
  const here = s.blur(s.look(D), 0);
  s.move(1000, 0);
  check('a tilted slide drifts out of focus as it is scanned', here < 0.5 && s.blur(s.look(D), 0) > 2);
}

if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all passed');
