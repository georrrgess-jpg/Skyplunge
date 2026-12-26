'use strict';
// Bob's own windows lie on top of everything and are not in his picture of the screen, so he may aim at something under one
// of them. Then that window lets the mouse through for as long as a click takes, and is as it was right after that.
const FOR_MS = 900;

module.exports = ({ input, windows = () => require('electron').BrowserWindow.getAllWindows() }) => {
  const open = new Set();
  const idOf = (win) => Number(win.getNativeWindowHandle().readBigUInt64LE());

  input.on('under', ({ x, y }) => {
    const id = Number(input.ownAt(x, y)), win = id && windows().find((w) => !w.isDestroyed() && w.isVisible() && idOf(w) === id);
    if (!win || open.has(win)) return;
    open.add(win);
    const set = win.setIgnoreMouseEvents;
    let last = [false]; // what the window wants for itself meanwhile counts afterwards
    win.setIgnoreMouseEvents = (...how) => void (last = how);
    set.call(win, true);
    setTimeout(() => {
      open.delete(win);
      if (win.isDestroyed()) return;
      win.setIgnoreMouseEvents = set;
      set.apply(win, last);
    }, FOR_MS);
  });
  return { open };
};
