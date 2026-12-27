'use strict';
// The gray words live on their own surface. No document edit, focus change,
// web content, clipboard access or key binding until an offer is visible.
function overlay(ctx, { take, dismiss, painted, refused }) {
  const keys = ctx.electron.globalShortcut;
  let win, ready = false, pending, serial = 0;
  const bound = [];
  function hide() {
    pending = null;
    for (const key of bound.splice(0)) keys.unregister(key);
    if (win && !win.isDestroyed()) {
      win.hide();
      if (ready) ctx.send(win, 'signs:complete', null);
    }
  }
  function close() {
    hide();
    unprepare?.();
    unpaint?.();
    if (win && !win.isDestroyed()) win.destroy();
    win = null;
    ready = false;
  }
  function deliver() {
    if (!pending || !ready) return;
    const { caret } = pending.field;
    const point = ctx.toDip(caret), bottom = ctx.toDip({ x: caret.x, y: caret.y + caret.h });
    const area = ctx.screen.getDisplayNearestPoint(point).workArea;
    const font = Math.max(13, Math.min(24, Math.round((bottom.y - point.y) * 0.79)));
    const height = Math.max(32, Math.ceil(font * 1.6) + 6);
    // If the caret is at the right edge, tuck the strip under the line.
    const right = area.x + area.width, room = right - point.x - 3;
    const below = room < 240;
    const width = Math.min(below ? area.width - 8 : room, Math.max(230, Math.ceil(pending.words.length * font * 0.84) + 84), 760);
    const x = below ? Math.max(area.x, Math.min(point.x, right - width - 4)) : point.x + 2;
    const y = below ? bottom.y + 3 : point.y - Math.round((height - (bottom.y - point.y)) / 2);
    if (width < 100 || point.x < area.x || point.y < area.y || point.x > right || bottom.y > area.y + area.height) return hide();
    win.setBounds({ x, y: Math.min(Math.max(area.y, y), area.y + area.height - height), width, height }, false);
    ctx.send(win, 'signs:complete', { id: pending.id, words: pending.words, font });
  }
  function warm() {
    if (win && !win.isDestroyed()) return;
    const view = win = ctx.makeWindow('completion', { ...ctx.FLOATING, show: false, width: 280, height: 38, title: 'Bob writing suggestion' });
    view.setIgnoreMouseEvents(true);
    view.setContentProtection(true);
    view.setAlwaysOnTop(true, 'floating');
    view.on('closed', () => { if (win === view) { win = null; ready = false; hide(); } });
    view.webContents.on('render-process-gone', () => { if (win === view) { ready = false; hide(); } });
  }
  const unprepare = ctx.listen(() => win, 'signs:prepared', () => { ready = true; deliver(); });
  const unpaint = ctx.listen(() => win, 'signs:painted', (id) => {
    if (!pending || pending.id !== id || bound.length) return;
    if (!pending.valid()) return hide();
    const commands = [['Tab', () => take(false)], ['Control+Right', () => take(true)], ['Escape', dismiss]];
    try {
      for (const [key, run] of commands) {
        if (!keys.register(key, () => { if (pending?.id === id) return run(); })) throw Error();
        bound.push(key);
      }
      win.showInactive();
      painted();
    } catch {
      // A conflict must never leave part of the keyboard captured.
      hide();
      refused();
    }
  });
  return { warm, close, hide, show(field, words, valid) {
    hide();
    warm();
    pending = { field, words, valid, id: ++serial };
    deliver();
  } };
}
module.exports = { overlay };
