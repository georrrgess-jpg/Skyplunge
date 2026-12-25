'use strict';
// The bar can be drawn along the top edge, or sent there by voice, and stays where it was put.
const { barShare, barWish } = require('../bar-place');
const FOLLOW_MS = 15, LONGEST_MS = 60e3;

module.exports = ({ talk, settings, eyes, screen, windows, listen, placeBar, parts, onQuit }) => {
  const bar = () => windows().island;
  let drag = null;
  const put = (at) => {
    settings.set({ barAt: at });
    placeBar?.();
    parts.tasks?.beside?.(); // the list stands beside it
  };
  function follow() {
    const { bounds } = eyes.current(), { width, height } = drag.was;
    const x = Math.max(bounds.x, Math.min(bounds.x + bounds.width - width, drag.was.x + screen.getCursorScreenPoint().x - drag.from));
    bar().setBounds({ x, y: drag.was.y, width, height });
  }
  function drop() {
    if (!drag) return;
    clearInterval(drag.timer);
    if (!bar().isDestroyed()) {
      follow();
      put(barShare(eyes.current().bounds, bar().getBounds()));
    }
    drag = null;
  }
  listen(bar, 'island:grab', () => {
    drop();
    drag = { from: screen.getCursorScreenPoint().x, was: bar().getBounds(), since: Date.now() };
    drag.timer = setInterval(() => (bar().isDestroyed() || Date.now() - drag.since > LONGEST_MS ? drop() : follow()), FOLLOW_MS);
  });
  listen(bar, 'island:drop', drop);
  listen(bar, 'island:middle', () => (drop(), put(0.5)));
  talk.use({
    order: 6,
    match: (text) => {
      const at = barWish(text, settings.get('barAt'));
      return at === null ? null : { care: 'now', run: async () => (put(at), { answer: at === 0.5 ? 'I’m back in the middle.' : `I’m on the ${at ? 'right' : 'left'} now. You can also drag me along the top.` }) };
    },
  });
  onQuit(() => drag && clearInterval(drag.timer));
  return { put, moving: () => !!drag };
};
