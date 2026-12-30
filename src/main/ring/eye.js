'use strict';
// Looks at what is under the pointer: first what Windows says about it, and the letters on the screen only if that says
// nothing. Password fields, password managers, private windows and games are left alone, and of Bob's own windows nothing is said.
const { kindOf, kindFromLetters } = require('./kinds');
const { offLimits } = require('../text/selected');
const { cropFor } = require('./crop');
const { isProtected } = require('../private-view');

const BROWSER = /^(?:chrome|msedge|firefox|brave|opera|vivaldi|arc)$/i;
const SIGN_IN = /^(?:consent|logonui|credentialui(?:broker)?|lockapp)$/i;
const VIEW = { w: 900, h: 300 }; // so much around the pointer is read, in dots of the screen
const HIDDEN_MS = 500;

/**
 * What a piece of the screen looks like: one plain colour, or the many of a photograph.
 * @param dots four bytes each, blue green red alpha
 */
function lookOf(dots) {
  const seen = new Map();
  let n = 0;
  for (let i = 0; i + 3 < dots.length; i += 4 * 7) { // every seventh is enough
    const key = ((dots[i] >> 4) << 8) | ((dots[i + 1] >> 4) << 4) | (dots[i + 2] >> 4);
    seen.set(key, (seen.get(key) || 0) + 1);
    n++;
  }
  const most = Math.max(0, ...seen.values()) / Math.max(1, n);
  return { flat: most > 0.97, coloured: seen.size > 48 && most < 0.55 };
}

/** The lines of ../ocr/recogniser.js, which are lists of words, with their own places. */
const linesOf = (read) => (read?.lines || []).filter((l) => l.length).map((l) => {
  const x = Math.min(...l.map((w) => w.x)), y = Math.min(...l.map((w) => w.y));
  return { text: l.map((w) => w.text).join(' '), x, y, w: Math.max(...l.map((w) => w.x + w.w)) - x, h: Math.max(...l.map((w) => w.y + w.h)) - y, words: l };
});

class Eye {
  /** @param deps input, uia, picture(p, box) => { png, dots, at: { x, y } where the pointer is in it }, read(png) => as the recogniser, game(win) */
  constructor(deps) {
    Object.assign(this, deps);
  }

  /** The window there, or null for one of his own. */
  window(p) {
    const { input } = this, raw = input.raw || input, id = input.windowAt(p.x, p.y);
    if (!id || raw.ownWindow?.(id)) return null;
    const area = input.area(id) || {}, exe = raw.exeOfWindow?.(id) || '', cls = raw.classOf?.(id) || '';
    return { id, exe, title: input.titleOf(id) || '', cls, x: 0, y: 0, w: 0, h: 0, ...area, scale: input.windowInfo?.(id)?.scale || 1 };
  }

  /** Why nothing there may be read, or ''. */
  closed(win) {
    if (!win) return 'mine';
    if (isProtected(win.id) || SIGN_IN.test(win.exe)) return 'private';
    if (offLimits(win)) return 'private';
    return this.game?.(win) ? 'game' : '';
  }

  /**
   * @param p the pointer, in dots of the screen
   * @returns { kind, value, text, name, box, win, closed, from: 'windows' | 'letters' }; never fails
   */
  async see(p, win = this.window(p)) {
    const why = this.closed(win);
    if (why) return { kind: 'window', closed: why, win };
    // A browser says by itself whether its window is private, and does not write it in the title in every language.
    const hidden = BROWSER.test(win.exe) ? Promise.race([Promise.resolve().then(() => this.uia.address(win.id, this.input.windowInfo(win.id))).then((a) => a?.hidden !== false, () => true), new Promise((r) => setTimeout(r, HIDDEN_MS, null))]) : false;
    const seen = await Promise.resolve(this.uia.under(p.x, p.y)).catch(() => null);
    // When it could not say so, or not in time, nothing of the page goes on.
    if ((await hidden) !== false) return { kind: 'window', closed: 'private', win };
    if (isProtected(win.id)) return { kind: 'window', closed: 'private', win };
    const kind = kindOf({ ...(seen || {}), win, at: p });
    if (kind) return { ...kind, win, from: 'windows' };
    return { ...(await this.letters(p, seen, win)), win, from: 'letters' };
  }

  /** So much around the pointer as belongs to that window and is not covered by another. */
  part(p, win) {
    const { input } = this, raw = input.raw || input, place = (id) => input.frame?.(id) || input.area(id);
    const all = (raw.listWindows?.(true) || []).filter((w) => !w.minimized), at = all.findIndex((w) => String(w.id) === String(win.id));
    // They come from the top down. One that is not in the list, such as the taskbar, may have any of them above it.
    return cropFor(p, VIEW, place(win.id), all.slice(0, at < 0 ? all.length : at).map((w) => place(w.id)));
  }

  async letters(p, seen, win) {
    const pic = await Promise.resolve().then(() => this.part(p, win)).then((box) => box && this.picture(p, box)).catch(() => null);
    if (!pic) return { kind: 'empty' };
    const look = lookOf(pic.dots);
    if (look.flat) return { kind: 'empty' };
    const read = await Promise.resolve(this.read(pic.png)).catch(() => null);
    if (isProtected(win.id)) return { kind: 'window', closed: 'private' };
    return kindFromLetters({ lines: linesOf(read) }, pic.at, look, { box: seen?.el?.w > 0 ? { x: seen.el.x, y: seen.el.y, w: seen.el.w, h: seen.el.h } : null });
  }
}

module.exports = { Eye, lookOf, linesOf };
