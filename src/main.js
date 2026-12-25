// @ts-check
// Entry point. For now BioLab is one screen: the microscope.
import { LANG, applyLang } from './lang.js';
import { openScope } from './ui/scope.js';

const root = /** @type {HTMLElement} */ (document.getElementById('app'));
const host = /** @type {any} */ (window).claude;

function start(saved) {
  applyLang();
  const screen = openScope(root, saved || {});
  host?.hot?.snapshot?.(() => screen.snapshot());
  // Handle for tests and for poking at the microscope from the console.
  /** @type {any} */ (window).biolab = { screen, lang: LANG };
}

if (host?.hot?.ready) host.hot.ready(start);
else start(host?.hot?.data ?? {});
