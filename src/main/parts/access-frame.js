'use strict';
// Only the broker can request this indicator. A grant depends on a visible,
// loaded frame, and is withdrawn if the frame goes away independently.
module.exports = ({ talk, isWin, makeWindow, FLOATING, toDip, screen, onQuit }) => {
  if (!isWin) return {};
  let frame, ready = false, ack, bounds;
  function close(lost) {
    const old = frame;
    frame = null;
    ack = bounds = null;
    ready = false;
    if (old && !old.isDestroyed()) old.destroy();
    if (lost) talk.emit('accessibility-frame-lost');
  }
  const matches = (b) => bounds && Object.keys(bounds).every((k) => Math.abs(b[k] - bounds[k]) <= 1);
  function paint() {
    if (!ready || !frame || !bounds) return;
    try {
      const b = frame.getBounds();
      if (Object.keys(bounds).some((k) => b[k] !== bounds[k])) frame.setBounds(bounds);
      if (!frame.isVisible()) frame.showInactive();
      if (!frame.isVisible() || !frame.isAlwaysOnTop() || !matches(frame.getBounds())) return close(true);
      const done = ack;
      ack = null;
      done?.(true);
    } catch { close(true); }
  }
  talk.on('accessibility-frame', (rect, shown) => {
    if (!rect) return close(false);
    try {
      const { x, y, w, h } = rect;
      if (![x,y,w,h].every(Number.isFinite) || w <= 0 || h <= 0) return close(true);
      const a = toDip({ x, y }), b = toDip({ x: x + w, y: y + h });
      if (b.x - a.x < 100 || b.y - a.y < 44) return close(true);
      bounds = { x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y };
      // One complete border must fit on a physical display. A clipped or
      // cross-DPI indicator cannot convey the scope of the grant.
      const visible = screen.getAllDisplays().some(({ bounds: b }) => bounds.x >= b.x && bounds.y >= b.y &&
        bounds.x + bounds.width <= b.x + b.width && bounds.y + bounds.height <= b.y + b.height);
      if (!visible) return close(true);
      ack = shown;
      if (frame) return paint();
      const win = frame = makeWindow('access-frame', { ...FLOATING, ...bounds, title: 'Bob · Administrator access', show: false });
      win.setIgnoreMouseEvents(true);
      win.setAlwaysOnTop(true, 'screen-saver');
      const fail = () => { if (frame === win) close(true); };
      for (const event of ['closed', 'hide', 'unresponsive']) win.once(event, fail);
      for (const event of ['render-process-gone', 'did-fail-load', 'destroyed']) win.webContents.once(event, fail);
      win.on('always-on-top-changed', (_e, top) => { if (!top) fail(); });
      for (const event of ['move', 'resize']) win.on(event, () => {
        if (ready && frame === win && !matches(win.getBounds())) fail();
      });
      win.once('ready-to-show', async () => {
        if (frame !== win) return;
        try {
          const drawn = await win.webContents.executeJavaScript(
            "getComputedStyle(document.body).borderTopStyle === 'solid' && parseInt(getComputedStyle(document.body).borderTopWidth) >= 3 && document.body.offsetWidth > 0 && !!document.querySelector('span')?.offsetHeight");
          if (frame !== win) return;
          if (drawn !== true) return fail();
          ready = true;
          paint();
        } catch { fail(); }
      });
    } catch { close(true); }
  });
  onQuit(() => close(false));
};
