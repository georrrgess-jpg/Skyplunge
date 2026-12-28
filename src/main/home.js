'use strict';
// Bob's own window: what he knows, what he has learned, what he is connected to
// and what he did. Every feature brings one page.
//
// In the main process:   ctx.home.page('memory', { list: () => [...], remove: (id) => ... })
//                        ctx.home.tell('memory', data)      something changed, if the page is there to see it
//                        ctx.home.open('memory')            opens the window on that page
//                        ctx.home.open('review', { quiet: true })  the same, but whoever is typing elsewhere keeps the keyboard
//                        ctx.home.page('trouble', { report }, { of: 'settings' })  what the window asks for beside its pages:
//                                                            there is nothing to open under that name but the page it is `of`
// In the window:         renderer/home/memory.js exports { mount(el, { call, on, ui }) }; see renderer/home.js
//
//                        ctx.home.ask('memory', 'list')     asks a page's handler from here; undefined when there is no such page
//
// Every call is answered only for the window itself. What a page sends is checked by its handler.
const path = require('path');

const PAPER = { dark: '#101114', light: '#f3f2ef' }; // as --ink in theme.css, so that the window does not flash

const LEAST = { minWidth: 460, minHeight: 360 };

function panelBounds(area, prefs) {
  const gap = Math.min(14, Math.max(0, (area.width - LEAST.minWidth) / 2)) | 0;
  const width = Math.min(area.width - gap*2, prefs.width === 'wide' ? 800 : prefs.width === 'slim' ? 490 : 614);
  const height = Math.min(area.height - gap*2, 940);
  return { width, height, x:area.x + (prefs.side === 'left' ? gap : area.width - width - gap), y:area.y + Math.floor((area.height-height)/2) };
}

/** Where the window opens: as it was left, as long as that is on a screen that is there. @param was { x, y, width, height } */
function placeOf(was, displays, room) {
  const usual = { width: Math.min(1160, room.width), height: Math.min(824, room.height) };
  if (!(was?.width >= LEAST.minWidth && was.height >= LEAST.minHeight)) return usual;
  const { x, y, width, height } = was, on = displays.map((d) => d.workArea).find((a) => x + width > a.x + 120 && x < a.x + a.width - 120 && y >= a.y - 10 && y < a.y + a.height - 60);
  return on ? { x, y, width: Math.min(width, on.width), height: Math.min(height, on.height) } : { width: Math.min(width, room.width), height: Math.min(height, room.height) };
}

/** @param look 'dark' or 'light', as the windows are shown just now  @param left { get, set }: how the window was left */
function makeHome({ ipcMain, makeWindow, send, screen, ROOT, isWin, look = () => 'dark', left = { get: () => null, set() {} } }) {
  const buttons = () => ({ color: '#00000000', symbolColor: look() === 'light' ? '#3a3c43' : '#c9ccd6', height: 44 });
  const pages = new Map(), beside = new Map(); // the second: what has no page of its own, and where it is to be found
  const shown = () => [...pages.keys()].filter((name) => !beside.has(name));
  let win = null, first = '', original = null, ready = false, calm = false;
  // Full screen sits over either layout. Leave the renderer, display and
  // normal bounds in place so Windows can restore even a hand-resized panel.
  let beforeScreen = null, resumeTop = false;
  const isFullScreen = () => !!win && !win.isDestroyed() && !!win.isFullScreen?.();
  const fullScreen = (on) => {
    if (!win || win.isDestroyed() || !win.setFullScreen) return false;
    if (on === isFullScreen()) return on;
    if (on) {
      beforeScreen = { ...win.getNormalBounds(), max: win.isMaximized() };
      resumeTop = !!win.isAlwaysOnTop?.();
      if (resumeTop) win.setAlwaysOnTop(false);
    }
    win.setFullScreen(on);
    return isFullScreen();
  };
  // Compact mode keeps the same renderer. Private page visits, unsaved
  // fields, focus and the in-memory batch stay intact when the frame changes.
  const dock = (prefs) => {
    if (!win || win.isDestroyed()) return false;
    if (isFullScreen()) fullScreen(false);
    if (prefs) {
      if (!original) original = { ...win.getNormalBounds(), max:win.isMaximized() };
      if (win.isMinimized()) win.restore();
      if (win.isMaximized()) win.unmaximize();
      const display = screen.getDisplayMatching?.(win.getBounds()) || screen.getPrimaryDisplay();
      if (display.workArea) win.setBounds(panelBounds(display.workArea,prefs));
      win.setAlwaysOnTop(!!prefs.top);
    } else if (original) {
      const was = original;
      original = null;
      win.setAlwaysOnTop(false);
      if (win.isMaximized()) win.unmaximize();
      win.setBounds(placeOf(was,screen.getAllDisplays?.() || [],screen.getPrimaryDisplay().workAreaSize));
      if (was.max) win.maximize();
    }
    return !!original;
  };
  const appear = (w) => w && !w.isDestroyed() && !w.isVisible() && !w.isMinimized() && (calm && w.showInactive ? w.showInactive() : w.show());
  const open = (page = '', { quiet = false } = {}) => {
    if (page === 'lessons') page = 'lab'; // a shortcut that was made when visual lessons had a page of their own
    page = beside.get(page) || page; // or the window would come up empty
    if (win && !win.isDestroyed()) {
      // While it still loads, nobody there can go anywhere yet. Then this is the page it begins with.
      if (page && ready) send(win, 'home:go', page);
      else if (page) first = page;
      if (quiet && win.showInactive) {
        // Out of the taskbar it would take the keyboard along.
        if (!win.isMinimized() && !win.isVisible()) win.showInactive();
        return void (win.isFocused?.() || win.flashFrame?.(true)); // it may be minimized, or lie behind what they work in
      }
      calm = false;
      if (win.isMinimized?.()) win.restore();
      win.show();
      return win.focus();
    }
    const room = screen.getPrimaryDisplay().workAreaSize, was = left.get();
    first = page;
    ready = false;
    calm = quiet;
    win = makeWindow('home', {
      ...placeOf(was, screen.getAllDisplays?.() || [], room), ...LEAST, title: 'Bob', backgroundColor: PAPER[look()],
      icon: path.join(ROOT, 'assets', 'icon.png'), autoHideMenuBar: true,
      ...(isWin ? { titleBarStyle: 'hidden', titleBarOverlay: buttons() } : {}),
    });
    // It is shown with its page in it, not as an empty frame that fills up; but nobody waits longer than this for it.
    const mine = win;
    if (was?.max) win.maximize?.();
    original = beforeScreen = null;
    resumeTop = false;
    // Also follow native changes, including the Windows menu's accelerator.
    const changed = (on) => {
      if (mine !== win || mine.isDestroyed()) return;
      if (!on) {
        if (resumeTop) mine.setAlwaysOnTop(true);
        beforeScreen = null;
        resumeTop = false;
      }
      send(mine, 'home:event', { page: 'home', data: { fullScreen: on } });
    };
    win.on?.('enter-full-screen', () => changed(true));
    win.on?.('leave-full-screen', () => changed(false));
    win.on?.('close', () => mine.getNormalBounds && left.set(original || beforeScreen || { ...mine.getNormalBounds(), max: mine.isMaximized() }));
    win.once('ready-to-show', () => setTimeout(() => appear(mine), 400));
  };
  ipcMain.handle('home:call', async (e, { page, name, data } = {}) => {
    if (!win || win.isDestroyed() || e.sender !== win.webContents) throw new Error('not allowed');
    if (page === 'home' && name === 'start') return (ready = false), { page: first, pages: shown(), ...(isFullScreen() && { fullScreen: true }), ...(pages.has('start') && { now: pages.get('start').now(), state: pages.get('start').state(), used: pages.get('start').lately?.() }) };
    if (page === 'home' && name === 'fullScreen') {
      if (typeof data !== 'boolean' || !win.isVisible() || !win.isFocused()) throw new Error('not allowed');
      return { ok: true, value: fullScreen(data) };
    }
    if (page === 'home' && name === 'there') {
      ready = true;
      appear(win);
      return first; // it may have changed since the start
    }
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
    dock, docked: () => !!original && !!win && !win.isDestroyed(), fullScreen, isFullScreen,
    starting: (name) => !ready && first === name,
    page(name, handlers, { of = '' } = {}) {
      pages.set(name, handlers);
      if (of) beside.set(name, of);
    },
    tell: (page, data) => send(win, 'home:event', { page, data }),
    open,
    ask: async (page, name, data) => pages.get(page)?.[name]?.(data),
    pages: shown, beside: () => [...beside],
    /** Light has become dark, or the other way round. */
    restyle() {
      if (!win || win.isDestroyed()) return;
      win.setBackgroundColor(PAPER[look()]);
      if (isWin) win.setTitleBarOverlay(buttons());
    },
    window: () => (win && !win.isDestroyed() ? win : null),
  };
}

module.exports = { makeHome, placeOf, panelBounds };
