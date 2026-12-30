'use strict';
// A page of Bob's that crashes, or does not come at all, is loaded again: without his bar or his ears he would be
// gone until the next start. Each time he waits a little longer, and after a few times somebody is told.
const SOON = [100, 400, 2000], LATER = 30e3, LATEST = 10 * 60e3; // ms until the next try; a page that keeps falling is not worth all of the PC
const STOOD = 5 * 60e3, HOPELESS = 4; // a page that was up for so long has got over it; so many falls before that are told, once
const ABORTED = -3; // a page that made way for another
/** Whoever makes these ends or replaces them after a crash: what they were in the middle of would be gone from a page that is only loaded again. */
const MINDED = new Set(['access-frame', 'art-easel', 'canvas', 'darkroom', 'holo', 'play', 'refs', 'translation', 'translation-bar', 'tutorial-film']);

/** How long to wait after the n-th fall in a row: twice as long each time once it is hopeless. */
const pause = (n) => SOON[n - 1] ?? Math.min(LATER * 2 ** Math.max(0, n - HOPELESS - 1), LATEST);

/**
 * @param url what to load when it never came  @param off () => he is being closed
 * @param lost() what waited for this page need not wait any longer  @param hopeless(page) it does not come back
 */
function revive(win, page, { url, note = () => {}, off = () => false, lost = () => {}, hopeless = () => {}, wait = (fn, ms) => setTimeout(fn, ms), now = Date.now } = {}) {
  const { webContents } = win;
  let falls = 0, up = 0; // up: when it was last loaded again
  const again = (why, load) => {
    note(`The page ${page} ${why}`);
    if (now() - up > STOOD) falls = 0;
    falls++;
    up = Infinity; // while it waits for its next try it does not stand
    lost();
    if (falls === HOPELESS) hopeless(page);
    wait(() => {
      if (win.isDestroyed() || off()) return;
      up = now();
      load();
    }, pause(falls));
  };
  webContents.on('render-process-gone', (_e, { reason }) => {
    if (off() || reason === 'clean-exit' || MINDED.has(page)) return;
    again(`went down (${reason})`, () => webContents.reload());
  });
  webContents.on('did-fail-load', (_e, code, text, _url, main) => {
    if (off() || !main || code === ABORTED) return;
    again(`did not load (${text || code})`, () => win.loadURL(url).catch(() => {})); // told by did-fail-load as well
  });
}

module.exports = { revive, pause, MINDED };
