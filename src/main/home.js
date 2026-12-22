'use strict';
// Bob's own window: what he knows, what he has learned, what he is connected to
// and what he did. Every feature brings one page.
//
// In the main process:   ctx.home.page('memory', { list: () => [...], remove: (id) => ... })
//                        ctx.home.tell('memory', data)      something changed, if the page is there to see it
//                        ctx.home.open('memory')            opens the window on that page
// In the window:         renderer/home/memory.js exports { mount(el, { call, on, ui }) }; see renderer/home.js
//
// Every call is answered only for the window itself. What a page sends is checked by its handler.
const path = require('path');

function makeHome({ ipcMain, makeWindow, send, screen, ROOT, isWin }) {
  const pages = new Map();
  let win = null, first = '';
  const open = (page = '') => {
    if (win && !win.isDestroyed()) {
      if (page) send(win, 'home:go', page);
      win.show();
      return win.focus();
    }
    const room = screen.getPrimaryDisplay().workAreaSize;
    first = page;
    win = makeWindow('home', {
      width: Math.min(1080, room.width), height: Math.min(760, room.height), minWidth: 560, minHeight: 420, title: 'Bob', backgroundColor: '#0c0d12',
      icon: path.join(ROOT, 'assets', 'icon.png'), autoHideMenuBar: true,
      ...(isWin ? { titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: '#c9ccd6', height: 40 } } : {}),
    });
    win.once('ready-to-show', () => win.show());
  };
  ipcMain.handle('home:call', async (e, { page, name, data } = {}) => {
    if (!win || win.isDestroyed() || e.sender !== win.webContents) throw new Error('not allowed');
    if (page === 'home' && name === 'start') return { page: first, pages: [...pages.keys()] };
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
    window: () => (win && !win.isDestroyed() ? win : null),
  };
}

module.exports = { makeHome };
