// @ts-check
// Installing BioLab as an app: the service worker that makes it open offline, and the browser's
// own install prompt, which is kept until the student asks for it.
import { tr } from '../lang.js';

/** @type {any} the browser's offer to install, held back until the button is pressed */
let offer = null;
/** @type {Set<() => void>} */
const watchers = new Set();
const tell = () => { for (const f of watchers) f(); };

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  offer = e;
  tell();
});
window.addEventListener('appinstalled', () => {
  offer = null;
  tell();
});

const nav = /** @type {any} */ (navigator);
const isIOS = () => /iphone|ipad|ipod/i.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
const installed = () => matchMedia('(display-mode: standalone)').matches || nav.standalone === true;

/**
 * What the install button can do here.
 * @returns {'prompt' | 'ios' | 'none'} 'ios': Safari has no prompt, so the button explains where the command is
 */
export function installMode() {
  if (installed() || /** @type {any} */ (window).claude) return 'none';
  if (offer) return 'prompt';
  return isIOS() ? 'ios' : 'none';
}

/** Show the browser's install dialog. @returns {Promise<boolean>} whether it was accepted */
export async function install() {
  if (!offer) return false;
  const o = offer;
  offer = null;
  o.prompt();
  const choice = await o.userChoice.catch(() => null);
  tell();
  return !!choice && choice.outcome === 'accepted';
}

/** @param {() => void} fn called when installing becomes possible or stops being so */
export function onInstallChange(fn) {
  watchers.add(fn);
  return () => watchers.delete(fn);
}

export const IOS_STEPS = tr(
  'In Safari, tap the Share button, then “Add to Home Screen”. BioLab then opens full screen like an app, and works without a connection.',
  '在 Safari 點「分享」按鈕，再選「加入主畫面」。之後 BioLab 會像 App 一樣全螢幕開啟，沒有網路也能用。',
);

/**
 * Register the service worker and hand it the list of files this page loaded, so that the next visit
 * works with no connection. Does nothing where a page cannot have one (an embedded preview, plain http).
 */
export async function keepOffline() {
  if (!('serviceWorker' in navigator) || /** @type {any} */ (window).claude) return;
  try {
    await navigator.serviceWorker.register('sw.js');
    const reg = await navigator.serviceWorker.ready;
    const loaded = performance.getEntriesByType('resource').map((e) => e.name).filter((u) => u.startsWith(location.origin) || /\/\/fonts\.(googleapis|gstatic)\.com\//.test(u));
    const base = new URL('./', location.href).href;
    const urls = [...new Set([base, `${base}index.html`, `${base}manifest.webmanifest`, `${base}icons/icon-192.png`, `${base}icons/icon-512.png`, ...loaded.map((u) => u.split('#')[0])])];
    reg.active?.postMessage({ type: 'keep', urls });
  } catch { /* no service worker here: the app still runs, it just needs a connection */ }
}
