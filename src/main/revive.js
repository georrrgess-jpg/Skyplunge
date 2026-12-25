'use strict';
// A page of Bob's that crashes, or does not come at all, is loaded again: without his bar or his ears he would be
// gone until the next start. Each time he waits a little longer, and after a few times somebody is told.
const SOON = [100, 400, 2000], LATER = 30e3; // ms until the next try; a page that keeps falling is not worth all of the PC
const WINDOW = 60e3, HOPELESS = 4; // so many times in a minute
const ABORTED = -3; // a page that made way for another

/**
 * @param url what to load when it never came  @param off () => he is being closed
 * @param lost() what waited for this page need not wait any longer  @param hopeless(page) it does not come back
 */
function revive(win, page, { url, note = () => {}, off = () => false, lost = () => {}, hopeless = () => {}, wait = (fn, ms) => setTimeout(fn, ms) } = {}) {
  const { webContents } = win;
  let falls = [];
  const again = (why, load) => {
    note(`The page ${page} ${why}`);
    falls = [...falls.filter((at) => Date.now() - at < WINDOW), Date.now()];
    lost();
    if (falls.length === HOPELESS) hopeless(page);
    wait(() => !win.isDestroyed() && !off() && load(), SOON[falls.length - 1] ?? LATER);
  };
  webContents.on('render-process-gone', (_e, { reason }) => {
    if (off() || reason === 'clean-exit' || webContents.listenerCount('render-process-gone') > 1) return; // some are seen to by those who made them
    again(`went down (${reason})`, () => webContents.reload());
  });
  webContents.on('did-fail-load', (_e, code, text, _url, main) => {
    if (off() || !main || code === ABORTED) return;
    again(`did not load (${text || code})`, () => win.loadURL(url).catch(() => {})); // told by did-fail-load as well
  });
}

module.exports = { revive };
