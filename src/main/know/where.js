'use strict';
// Where a line of a guide holds: the same program is worked differently in a browser and as a program of its own.
const exe = (w) => (w?.exe || '').toLowerCase();
const BROWSER = /^(?:chrome|msedge|firefox|brave|opera|vivaldi|arc)$/;

const inBrowser = (w) => BROWSER.test(exe(w));
const asProgram = (w) => !!w && !!exe(w) && !inBrowser(w);
const inFirefox = (w) => exe(w) === 'firefox';
const inEdge = (w) => exe(w) === 'msedge';
const inChrome = (w) => !w || (inBrowser(w) && !inFirefox(w) && !inEdge(w)); // nobody knows which: most use it
const onDesktop = (w) => !w || (exe(w) === 'explorer' && /^(?:Program Manager)?$/.test(w.title || ''));
const titled = (re) => (w) => re.test(w?.title || '');
/** Office opens what comes from elsewhere locked. */
const isLocked = (w) => /\bProtected View\b/i.test(w?.title || '');

module.exports = { BROWSER, titled, onDesktop, inBrowser, asProgram, inFirefox, inEdge, inChrome, isLocked };
