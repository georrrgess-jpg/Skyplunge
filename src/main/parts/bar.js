'use strict';
// The bar can be drawn along the top edge, or sent there by voice, and stays where it was put.
const { barShare, barWish } = require('../bar-place');
const FOLLOW_MS = 15, LONGEST_MS = 60e3;

/** What a monitor is known by after a restart, when Windows may have given it another number. */
const markOf = (d) => `${d.id}|${d.label || ''}|${d.bounds.width}x${d.bounds.height}`;

module.exports = ({ talk, settings, eyes, screen, windows, listen, placeBar, parts, onQuit }) => {
  const bar = () => windows().island;
  /** The monitor that the bar stands on: the one it was sent to, as long as that is there, or else where they work. */
  function seat() {
    const on = settings.get('barOn');
    if (!on) return eyes.current();
    const all = screen.getAllDisplays(), alike = all.filter((d) => markOf(d).replace(/^[^|]*/, '') === on.replace(/^[^|]*/, ''));
    return all.find((d) => markOf(d) === on) || (alike.length === 1 ? alike[0] : null) || eyes.current();
  }
  let drag = null;
  const put = (at) => {
    settings.set({ barAt: at });
    placeBar?.();
    parts.tasks?.beside?.(); // the list stands beside it
  };
  function follow() {
    const { bounds } = seat(), { width, height } = drag.was;
    const x = Math.max(bounds.x, Math.min(bounds.x + bounds.width - width, drag.was.x + screen.getCursorScreenPoint().x - drag.from));
    bar().setBounds({ x, y: drag.was.y, width, height });
  }
  function drop() {
    if (!drag) return;
    clearInterval(drag.timer);
    if (!bar().isDestroyed()) {
      follow();
      put(barShare(seat().bounds, bar().getBounds()));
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
    order: 6.01,
    match: (text) => {
      const at = barWish(text, settings.get('barAt'));
      return at === null ? null : { care: 'now', run: async () => (parts.self?.inside.moved(settings.get('barAt'), at), put(at), { answer: at === 0.5 ? 'I’m back in the middle.' : `I’m on the ${at ? 'right' : 'left'} now. You can also drag me along the top.` }) };
    },
  });
  onQuit(() => drag && clearInterval(drag.timer));
  return { put, seat, markOf, moving: () => !!drag };
};
