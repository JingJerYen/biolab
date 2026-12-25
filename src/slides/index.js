// @ts-check
// The slide box.
import letterE from './letter-e.js';
import onionEpidermis, { redOnion } from './onion-epidermis.js';
import onionRootTip from './onion-root-tip.js';
import cheekCells from './cheek-cells.js';

export const SLIDES = [letterE, onionEpidermis, cheekCells, redOnion, onionRootTip];

export const slideById = (id) => SLIDES.find((s) => s.id === id) || SLIDES[0];
