'use strict';
// An ordinary, short-lived Electron window. No game hooks, input listener, desktop capture or focus.
const path = require('node:path');

class Card {
  constructor(ctx, gone = () => {}) {
    this.ctx = ctx;
    this.gone = gone;
  }
  hide() {
    clearTimeout(this.timer);
    clearInterval(this.check);
    const win = this.win;
    this.win = null;
    if (win && !win.isDestroyed()) win.destroy();
    if (win) this.gone();
  }
  show(area, line, stillHere, lost, fallback) {
    this.hide();
    const { electron, screen, toDip, ROOT, textFactor } = this.ctx;
    if (!electron?.BrowserWindow || !screen || !toDip) return fallback();
    const { bounds } = screen.getDisplayNearestPoint(toDip({ x: area.x + area.w / 2, y: area.y + area.h / 2 }));
    const scale = Math.max(1, Math.min(1.75, textFactor?.() || 1));
    const width = Math.round(436 * scale), height = Math.round(220 * scale);
    if (bounds.width < width + 48 || bounds.height < height + 48) return fallback();
    const win = this.win = new electron.BrowserWindow({
      title: 'Bob · A clue', width, height,
      x: bounds.x + bounds.width - width - 24, y: bounds.y + bounds.height - height - 32,
      show: false, alwaysOnTop: true, focusable: false, skipTaskbar: true, frame: false,
      transparent: true, backgroundColor: '#00000000', resizable: false, movable: false,
      minimizable: false, maximizable: false, fullscreenable: false, hasShadow: false,
      webPreferences: {
        preload: path.join(ROOT, 'src', 'sidekick-preload.js'),
        sandbox: true, contextIsolation: true, nodeIntegration: false,
      },
    });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (e) => e.preventDefault());
    // A borderless game that keeps itself on top would cover an ordinary window on top.
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setIgnoreMouseEvents(true);
    win.setContentProtection(true);
    const current = () => this.win === win && !win.isDestroyed();
    const check = () => {
      if (!current()) return false;
      if (stillHere()) return true;
      this.hide();
      lost();
      return false;
    };
    // Only while a clue is visible. The check reads window metadata, never pixels.
    this.check = setInterval(check, 350);
    this.check.unref?.();
    this.timer = setTimeout(() => this.win === win && this.hide(), 16000);
    this.timer.unref?.();
    win.once('closed', () => { if (this.win === win) this.hide(); });
    const failed = () => {
      if (!check()) return;
      this.hide();
      fallback();
    };
    win.webContents.once('render-process-gone', failed);
    win.loadURL('bob://app/sidekick.html').then(() => {
      if (!check()) return;
      win.webContents.setZoomFactor(scale);
      win.webContents.send('sidekick:line', line);
      win.showInactive();
    }).catch(failed);
  }
}

module.exports = { Card };
