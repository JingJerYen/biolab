// @ts-check
// Tiny synthesised sound effects (no audio files). The context is created on the first user gesture.

/** @type {AudioContext | null} */
let ctx = null;
let muted = false;
/** @type {GainNode | null} */
let master = null;

export function setMuted(m) {
  muted = !!m;
  if (muted) for (const name of Object.keys(loops)) loop(name, 0);
}

export function isMuted() {
  return muted;
}

/** Call from a click handler. */
export function unlock() {
  if (ctx || muted) return;
  try {
    const AC = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
    if (AC) {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.9;
      master.connect(ctx.destination);
    }
  } catch {
    ctx = null;
  }
}

function noise(dur) {
  const c = /** @type {AudioContext} */ (ctx);
  const n = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, n, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  return src;
}

const out = () => /** @type {AudioNode} */ (master || /** @type {AudioContext} */ (ctx).destination);

function env(gain, t0, peak, attack, decay) {
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(peak, t0 + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
}

function tone(type, f0, f1, dur, peak, delay = 0) {
  const c = /** @type {AudioContext} */ (ctx);
  const t0 = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t0);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
  env(g, t0, peak, 0.008, dur);
  o.connect(g).connect(out());
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

function hiss(dur, freq, q, peak, type = 'bandpass', sweep = 0, delay = 0) {
  const c = /** @type {AudioContext} */ (ctx);
  const t0 = c.currentTime + delay;
  const src = noise(dur + 0.1);
  const f = c.createBiquadFilter();
  f.type = /** @type {BiquadFilterType} */ (type);
  f.frequency.setValueAtTime(freq, t0);
  if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq + sweep), t0 + dur);
  f.Q.value = q;
  const g = c.createGain();
  env(g, t0, peak, Math.min(0.08, dur * 0.2), dur);
  src.connect(f).connect(g).connect(out());
  src.start(t0);
  src.stop(t0 + dur + 0.1);
}

/* ------------------------------------------------------------------ continuous sounds */

/**
 * Sounds that last as long as something is happening (liquid running, a flame, boiling).
 * Each is looped noise through a filter; `loop(name, level)` fades it to a loudness of 0–1.
 * @type {Record<string, {gain: GainNode, filter: BiquadFilterNode, level: number, lfo?: OscillatorNode}>}
 */
const loops = {};

const LOOPS = {
  // [filter type, frequency, Q, peak gain, wobble rate (Hz), wobble depth (Hz)]
  pour: ['bandpass', 1500, 0.9, 0.16, 7, 520],
  trickle: ['bandpass', 2600, 2.2, 0.09, 11, 900],
  boil: ['lowpass', 520, 2.4, 0.2, 5.5, 260],
  fizz: ['highpass', 4800, 0.5, 0.06, 0, 0],
  flame: ['lowpass', 310, 0.7, 0.2, 0.7, 60],
  sizzle: ['bandpass', 4200, 1.4, 0.11, 13, 1500],
};

function makeLoop(name) {
  const c = /** @type {AudioContext} */ (ctx);
  const def = LOOPS[name];
  const src = noise(2.5);
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = /** @type {BiquadFilterType} */ (def[0]);
  f.frequency.value = def[1];
  f.Q.value = def[2];
  const g = c.createGain();
  g.gain.value = 0;
  src.connect(f).connect(g).connect(out());
  /** @type {OscillatorNode | undefined} */
  let lfo;
  if (def[4]) {
    // wobble the filter so the noise gurgles instead of hissing evenly
    lfo = c.createOscillator();
    lfo.frequency.value = def[4];
    const depth = c.createGain();
    depth.gain.value = def[5];
    lfo.connect(depth).connect(f.frequency);
    lfo.start();
  }
  src.start();
  return { gain: g, filter: f, level: 0, lfo };
}

/**
 * Fade a continuous sound to `level` (0 = silent). Safe to call every frame.
 * @param {keyof typeof LOOPS | string} name
 * @param {number} level 0–1
 * @param {number} [pitch] 1 = normal; pouring faster sounds higher
 */
export function loop(name, level, pitch = 1) {
  if (!ctx || !LOOPS[name]) return;
  if (muted) level = 0;
  let L = loops[name];
  if (!L) {
    if (level <= 0) return;
    try {
      if (ctx.state === 'suspended') ctx.resume();
      L = loops[name] = makeLoop(name);
    } catch {
      return;
    }
  }
  if (Math.abs(L.level - level) < 0.01 && level > 0) return;
  L.level = level;
  const t = ctx.currentTime;
  L.gain.gain.setTargetAtTime(level * LOOPS[name][3], t, level > 0 ? 0.05 : 0.09);
  L.filter.frequency.setTargetAtTime(LOOPS[name][1] * pitch, t, 0.08);
}

/** Silence every continuous sound (leaving the bench, finishing a run). */
export function hush() {
  for (const name of Object.keys(loops)) loop(name, 0);
}

// a tab in the background stops drawing, so nothing would ever turn its sounds down again
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => document.hidden && hush());

/** A low thump with a pitch drop: the body of bangs and pops. */
function thump(f0, f1, dur, peak, delay = 0) {
  tone('sine', f0, f1, dur, peak, delay);
  tone('triangle', f0 * 1.5, f1, dur * 0.6, peak * 0.5, delay);
}


/** @param {string} name */
export function sfx(name) {
  if (muted || !ctx) return;
  try {
    if (ctx.state === 'suspended') ctx.resume();
    switch (name) {
      case 'pour': hiss(0.9, 900, 0.8, 0.09, 'bandpass', 900); break;
      case 'drop': tone('sine', 880, 320, 0.09, 0.12); break;
      case 'fizz': hiss(1.3, 5200, 0.6, 0.05, 'highpass'); break;
      case 'sizzle': hiss(0.9, 3800, 1.2, 0.07, 'bandpass', 1800); break;
      // the squeaky pop of hydrogen: a sharp crack, a rising squeak, a short thump
      case 'pop': hiss(0.1, 1800, 0.7, 0.34); tone('square', 620, 1900, 0.08, 0.09); thump(190, 55, 0.18, 0.3); break;
      // a real bang: crack, deep thump, then a rumble that dies away
      case 'bang':
        hiss(0.07, 3200, 0.5, 0.5, 'highpass');
        hiss(0.5, 900, 0.4, 0.4, 'lowpass', -700);
        thump(150, 32, 0.55, 0.6);
        hiss(1.3, 180, 0.6, 0.22, 'lowpass', -110, 0.12);
        break;
      case 'crackle': for (let i = 0; i < 7; i++) hiss(0.03, 2400 + Math.random() * 2600, 1.2, 0.12 + Math.random() * 0.1, 'bandpass', 0, i * 0.07 + Math.random() * 0.05); break;
      // liquid hitting liquid: a burst of noise plus a couple of bubbles
      case 'splash': hiss(0.28, 1900, 0.7, 0.2, 'bandpass', -900); tone('sine', 420, 980, 0.07, 0.07, 0.03); tone('sine', 300, 760, 0.08, 0.06, 0.11); break;
      case 'glug': tone('sine', 180, 320, 0.11, 0.1); tone('sine', 240, 420, 0.09, 0.06, 0.05); break;
      case 'plop': tone('sine', 520, 180, 0.12, 0.13); hiss(0.08, 2200, 1, 0.05); break;
      // glass set down on the bench, or glass touching glass
      case 'clink': tone('sine', 2350, 2300, 0.22, 0.07); tone('sine', 3620, 3560, 0.16, 0.04); tone('triangle', 5200, 5100, 0.08, 0.02); break;
      case 'tick': tone('square', 2100, 1500, 0.018, 0.05); break;
      case 'grains': hiss(0.14, 5200, 1.4, 0.07, 'bandpass', -1500); break;
      case 'hiss': hiss(0.7, 6200, 0.7, 0.09, 'highpass'); break;
      case 'ignite': hiss(0.45, 260, 0.6, 0.16, 'lowpass', 500); break;
      case 'whoosh': hiss(0.8, 420, 0.5, 0.14, 'bandpass', 1400); break;
      case 'bubble': tone('sine', 300, 760, 0.1, 0.08); tone('sine', 380, 900, 0.09, 0.06, 0.09); break;
      case 'ding': tone('sine', 880, 880, 0.5, 0.1); tone('sine', 1320, 1320, 0.42, 0.06, 0.04); break;
      case 'click': tone('square', 1400, 900, 0.025, 0.05); break;
      case 'beep': tone('square', 660, 660, 0.11, 0.05); break;
      case 'error': tone('sawtooth', 150, 110, 0.2, 0.08); break;
      case 'win': tone('sine', 660, 660, 0.18, 0.1); tone('sine', 880, 880, 0.18, 0.1, 0.14); tone('sine', 1320, 1320, 0.5, 0.1, 0.28); break;
      default:
    }
  } catch {
    /* audio is a nicety */
  }
}
