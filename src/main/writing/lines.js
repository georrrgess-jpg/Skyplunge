'use strict';
// The thin lines under words, and the glow of an open gap: a window of Bob's own exactly over the field. It takes no
// clicks at all, so everything under it works as always. It is gone as soon as somebody types, clicks or scrolls.
function lines(ctx) {
  let win, ready = false, now = null;
  function warm() {
    if (win && !win.isDestroyed()) return;
    ready = false;
    const view = (win = ctx.makeWindow('writing-lines', { ...ctx.FLOATING, show: false, width: 100, height: 40, title: 'Bob’s lines' }));
    view.setIgnoreMouseEvents(true);
    view.setContentProtection?.(true);
    view.setAlwaysOnTop(true, 'floating');
    view.on('closed', () => { if (win === view) { win = null; ready = false; now = null; } });
    view.webContents.on('render-process-gone', () => { if (win === view) { ready = false; hide(); } });
  }
  function deliver() {
    if (!now || !ready) return;
    const { box } = now, a = ctx.toDip({ x: box.x, y: box.y }), b = ctx.toDip({ x: box.x + box.w, y: box.y + box.h });
    const at = { x: Math.floor(a.x), y: Math.floor(a.y) }, size = { width: Math.max(8, Math.ceil(b.x) - at.x), height: Math.max(8, Math.ceil(b.y) - at.y + 4) };
    win.setBounds({ ...at, ...size }, false);
    const rect = ([x, y, w, h]) => { const p = ctx.toDip({ x, y }), q = ctx.toDip({ x: x + w, y: y + h }); return [p.x - at.x, p.y - at.y, q.x - p.x, q.y - p.y].map((n) => Math.round(n * 10) / 10); };
    ctx.send(win, 'signs:lines', { marks: now.marks.map((m) => ({ kind: m.kind, serious: !!m.serious, open: m.id === now.open, rects: m.rects.map(rect) })) });
    win.showInactive();
  }
  const off = ctx.listen(() => win, 'signs:linesready', () => { ready = true; deliver(); });
  function hide() {
    now = null;
    if (!win || win.isDestroyed()) return;
    if (ready) ctx.send(win, 'signs:lines', null);
    win.hide();
  }
  return {
    warm, hide,
    /** @param box of the field and rects in real pixels  @param marks [{ id, kind, serious, rects }]  @param open the one whose card is up */
    show(box, marks, open) {
      if (!marks.length) return hide();
      warm();
      now = { box, marks, open };
      deliver();
    },
    close() { hide(); off?.(); if (win && !win.isDestroyed()) win.destroy(); win = null; },
  };
}

module.exports = { lines };
