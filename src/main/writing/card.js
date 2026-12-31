'use strict';
// The one small card for everything that is asked or offered beside the text somebody writes in: the gaps of a template, a
// correction, the list of corrections where a program doesn't tell where its words are, and "Hold on" before sending. It
// takes the keyboard only for the gaps, and gives it back to the program it came from.
const PAD = 16, GAP = 6, EDGE = 8;
const LEAVES_MS = 130; // as long as the page takes to fade it

function writingCard(ctx, name = 'card') {
  const { screen } = ctx;
  let win, ready = false, now = null, serial = 0, before = null, size = null, leaving = null;

  const front = () => win && !win.isDestroyed();
  function warm() {
    if (front()) return;
    ready = false;
    const view = (win = ctx.makeWindow('writing-card', { ...ctx.FLOATING, width: 340, height: 120, show: false, title: name === 'card' ? 'Bob’s writing card' : 'Bob’s template' }));
    view.setContentProtection?.(true);
    view.setAlwaysOnTop(true, 'screen-saver', 3);
    view.on('closed', () => { if (win === view) { win = null; ready = false; now = null; } });
    view.webContents.on('render-process-gone', () => { if (win === view) { const old = now; ready = false; hide(); old?.on('gone'); } });
  }
  function deliver() {
    if (!now || !ready) return;
    size = null;
    const { on, at, ...about } = now;
    ctx.send(win, 'signs:card', about);
  }
  /** Under the place, or over it where there is no room below. */
  function place(width, height) {
    const { at } = now, a = ctx.toDip({ x: at.x, y: at.y }), b = ctx.toDip({ x: at.x, y: at.y + (at.h || 0) });
    const w = screen.getDisplayNearestPoint({ x: Math.round(a.x), y: Math.round(a.y) }).workArea;
    const wide = Math.min(width, w.width), high = Math.min(height, w.height), under = b.y + GAP - PAD;
    const y = under + high - PAD <= w.y + w.height - EDGE ? under : a.y - GAP - high + PAD;
    return { x: Math.round(Math.max(w.x + EDGE - PAD, Math.min(a.x - PAD, w.x + w.width - wide + PAD - EDGE))), y: Math.round(Math.max(w.y + EDGE - PAD, y)), width: Math.ceil(wide), height: Math.ceil(high) };
  }
  const offs = [
    ctx.listen(() => win, 'signs:cardready', () => {
      ready = true;
      ctx.send(win, 'settings', ctx.settings.view?.() || {});
      deliver();
    }),
    ctx.listen(() => win, 'signs:cardsize', (s) => {
      if (!now || s?.id !== now.id || !(s.width > 0) || !(s.height > 0)) return;
      const first = !size;
      size = s;
      win.setBounds(place(s.width, s.height), false);
      if (!first) return;
      if (now.keyboard) {
        before ||= ctx.input.foreground();
        win.setFocusable(true);
        win.showInactive();
        ctx.input.focusOwn(win);
        win.setAlwaysOnTop(true, 'screen-saver', 3); // changing focusability can drop this
      } else win.showInactive();
      now.on('shown');
    }),
    ctx.listen(() => win, 'signs:carddo', (m) => { if (now && m?.id === now.id && typeof m.do === 'string' && m.do !== 'shown') now.on(m.do, m.data); }),
  ];

  /**
   * @param about { kind: 'gaps' | 'mark' | 'list' | 'dot' | 'hold', at: { x, y, h } in real pixels, keyboard, ... }, the rest goes to the page
   * @param on (what, data) what they pressed
   * @returns the number of this card
   */
  function show(about, on) {
    if (now) hide(false);
    warm();
    stay();
    now = { ...about, id: ++serial, on };
    deliver();
    return now.id;
  }
  /** Other words in the card that is there. */
  const update = (more) => { if (now) { Object.assign(now, more); if (ready) ctx.send(win, 'signs:card', { ...now, on: undefined, at: undefined, again: true }); } };
  /** Nothing can be pressed on it while it fades, and what lies under it is reached at once. */
  function fade() {
    const mine = win;
    mine.setIgnoreMouseEvents?.(true);
    leaving = setTimeout(() => { stay(); if (win === mine && front() && !now) mine.hide(); }, LEAVES_MS);
    leaving.unref?.();
  }
  function stay() {
    if (!leaving) return;
    clearTimeout(leaving);
    leaving = null;
    if (front()) win.setIgnoreMouseEvents?.(false);
  }
  /** @param back whether the program they came from gets the keyboard again */
  function hide(back = true) {
    const had = now;
    now = size = null;
    if (!front()) return;
    if (ready) ctx.send(win, 'signs:card', null);
    if (!had && leaving) return; // it is on its way out already
    if (had && !had.keyboard && ready) return fade();
    win.hide();
    if (!had?.keyboard) return;
    win.setFocusable(false);
    win.setAlwaysOnTop(true, 'screen-saver', 3);
    const to = before;
    before = null;
    if (back && to) ctx.input.focusWindow(to);
  }
  function close() {
    hide();
    offs.forEach((off) => off?.());
    if (front()) win.destroy();
    win = null;
  }
  return { show, update, hide, close, warm, get kind() { return now?.kind || ''; }, get id() { return now?.id; }, window: () => win,
    /** Whether the pointer is on it, a little room around it included. */
    under(p) {
      if (!now || !size || !front()) return false;
      const b = win.getBounds(), d = ctx.toDip(p);
      return d.x >= b.x && d.x <= b.x + b.width && d.y >= b.y && d.y <= b.y + b.height;
    } };
}

module.exports = { writingCard };
