'use strict';
// Bob's own window: what he knows, what he has learned, what he is connected to
// and what he did. Every feature brings one page.
//
// In the main process:   ctx.home.page('memory', { list: () => [...], remove: (id) => ... })
//                        ctx.home.tell('memory', data)      something changed, if the page is there to see it
//                        ctx.home.open('memory')            opens the window on that page
// In the window:         renderer/home/memory.js exports { mount(el, { call, on, ui }) }; see renderer/home.js
//
//                        ctx.home.ask('memory', 'list')     asks a page's handler from here; undefined when there is no such page
//
// Every call is answered only for the window itself. What a page sends is checked by its handler.
const path = require('path');

const PAPER = { dark: '#101114', light: '#f3f2ef' }; // as --ink in theme.css, so that the window does not flash

/** @param look 'dark' or 'light', as the windows are shown just now */
function makeHome({ ipcMain, makeWindow, send, screen, ROOT, isWin, look = () => 'dark' }) {
  const buttons = () => ({ color: '#00000000', symbolColor: look() === 'light' ? '#3a3c43' : '#c9ccd6', height: 44 });
  const pages = new Map();
  let win = null, first = '';
  const appear = (w) => w && !w.isDestroyed() && !w.isVisible() && !w.isMinimized() && w.show();
  const open = (page = '') => {
    if (win && !win.isDestroyed()) {
      if (page) send(win, 'home:go', page);
      win.show();
      return win.focus();
    }
    const room = screen.getPrimaryDisplay().workAreaSize;
    first = page;
    win = makeWindow('home', {
      width: Math.min(1160, room.width), height: Math.min(824, room.height), minWidth: 460, minHeight: 360, title: 'Bob', backgroundColor: PAPER[look()],
      icon: path.join(ROOT, 'assets', 'icon.png'), autoHideMenuBar: true,
      ...(isWin ? { titleBarStyle: 'hidden', titleBarOverlay: buttons() } : {}),
    });
    // It is shown with its page in it, not as an empty frame that fills up; but nobody waits longer than this for it.
    const mine = win;
    win.once('ready-to-show', () => setTimeout(() => appear(mine), 400));
  };
  ipcMain.handle('home:call', async (e, { page, name, data } = {}) => {
    if (!win || win.isDestroyed() || e.sender !== win.webContents) throw new Error('not allowed');
    if (page === 'home' && name === 'start') return { page: first, pages: [...pages.keys()], ...(pages.has('start') && { now: pages.get('start').now(), state: pages.get('start').state() }) };
    if (page === 'home' && name === 'there') return void appear(win);
    const handlers = pages.get(page);
    if (!handlers || !Object.hasOwn(handlers, name)) throw new Error('not allowed');
    // A failure is told in words; Electron would wrap a thrown one in its own.
    try {
      return { ok: true, value: await handlers[name](data) };
    } catch (err) {
      return { ok: false, message: err.message };
    }
  });
  return {
    page: (name, handlers) => void pages.set(name, handlers),
    tell: (page, data) => send(win, 'home:event', { page, data }),
    open,
    ask: async (page, name, data) => pages.get(page)?.[name]?.(data),
    pages: () => [...pages.keys()],
    /** Light has become dark, or the other way round. */
    restyle() {
      if (!win || win.isDestroyed()) return;
      win.setBackgroundColor(PAPER[look()]);
      if (isWin) win.setTitleBarOverlay(buttons());
    },
    window: () => (win && !win.isDestroyed() ? win : null),
  };
}

module.exports = { makeHome };
