// @ts-check
// The slide box.
import letterE from './letter-e.js';
import onionEpidermis from './onion-epidermis.js';
import onionRootTip from './onion-root-tip.js';

export const SLIDES = [letterE, onionEpidermis, onionRootTip];

export const slideById = (id) => SLIDES.find((s) => s.id === id) || SLIDES[0];
