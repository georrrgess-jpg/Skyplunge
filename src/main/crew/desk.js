'use strict';
// The windows on the screen as the background hand (hand.js) uses them: nothing here takes the mouse, the keyboard or the
// front away from the user. What a program puts in front all the same is laid behind again, and the user's window gets
// the keyboard back. All that touches Windows itself goes through here, so that the tests can have a desk of their own.
const path = require('path');
const { findWindow, isBrowser, toUrl } = require('../apps');
const { offLimits } = require('../text/selected');
const { same: sameTarget } = require('./preview');

const OPEN_MS = 20000; // a big program takes this long to show a window
const GUARD_MS = 2500; // after its window is there, it may still try to come to the front
const TOUCH_MS = 15; // between two looks at who is in front

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const same = (a, b) => String(a) === String(b);

class Desk {
  /**
   * @param uia one of its own, so that nobody waits behind anybody
   * @param deps { input, apps, files, win: ../input/win32.js, nativeImage }
   */
  constructor({ uia, input, apps, files, win = null, nativeImage = null, preview = null }) {
    Object.assign(this, { uia, input, apps, files, win, nativeImage, preview });
    this.unfolded = new Set(); // windows that were minimised before he needed them
    this.guards = 0;
  }

  get able() {
    return !!this.uia?.quiet && !!this.win;
  }

  /** What may be used: { id, title, exe, front, minimized }, the front one first. */
  windows() {
    return this.input.listWindows().filter((w) => this.preview ? this.preview.allowed(w) : !offLimits(w));
  }

  find(title) {
    const list = this.windows(), t = title.toLowerCase();
    return list.find((w) => w.title.toLowerCase() === t) || findWindow(list, title) || list.find((w) => w.title.toLowerCase().includes(t)) || null;
  }

  exists(id) {
    return this.win.exists(id);
  }
  titleOf(id) {
    return this.win.titleOf(id);
  }
  isBrowser(w) {
    return isBrowser(w);
  }
  /** Whether the user has this window in front right now. */
  isFront(id) {
    return same(this.win.foreground(), id);
  }
  idleFor() {
    return this.input.userIdleFor();
  }

  /** A private window of a browser may not say so in its title. */
  async hidden(w) {
    if (this.preview && !this.preview.allowed(w)) return true;
    if (!isBrowser(w)) return false;
    return !!(await this.uia.address(w.id, this.win.windowInfo(w.id)))?.hidden;
  }

  /** Makes sure that there is something to see in it, behind everything else. */
  async show(id) {
    if (!this.input.listWindows().find((w) => same(w.id, id))?.minimized) return;
    this.unfolded.add(id);
    await this.guarded(async () => {
      this.win.setState(id, 'normal');
      this.win.lower(id);
      await sleep(350);
    }, { only: new Set([String(id)]), rest: 200 });
  }

  /** Puts away again what was minimised before, unless the user has taken it up. */
  tidy(id) {
    if (this.unfolded.delete(id) && this.exists(id) && !this.isFront(id)) this.win.setState(id, 'min');
  }

  /**
   * Does something that may make a window jump to the front, and gives the user theirs back.
   * @param only windows that may be sent back; without it, all that were not there before
   */
  async guarded(act, { only = null, rest = GUARD_MS } = {}) {
    const { win } = this, front = win.foreground(), before = new Set(this.input.listWindows().map((w) => String(w.id)));
    const mine = (id) => (only ? only.has(String(id)) : !before.has(String(id)));
    let done = false, chosen = false, press = { at: 0 };
    const back = () => {
      const now = win.foreground();
      if (!Number(now) || same(now, front) || chosen || !mine(now)) return;
      // They have clicked on it: then it is theirs.
      if (Date.now() - press.at < 700 && this.pointedAt(now, press)) return void (chosen = true);
      win.focusWindow(front, { keys: false });
      win.lower(now);
      this.guards++;
    };
    const watch = (async () => {
      for (let end = Infinity; Date.now() < end; await sleep(TOUCH_MS)) {
        if (done && end === Infinity) end = Date.now() + rest;
        if (win.buttonDown?.()) press = { at: Date.now(), ...win.cursor() };
        if (Number(front) && win.exists(front)) back();
      }
    })();
    try {
      return await act();
    } finally {
      done = true;
      this.watching = watch.catch((e) => console.error('Guard:', e.message));
    }
  }

  /** Whether the mouse was pressed on this window or on the taskbar. */
  pointedAt(id, { x, y }) {
    const under = this.win.windowAt(x, y);
    return same(under, id) || /^explorer$/.test(this.win.exeOfWindow(under) || '');
  }

  /**
   * Opens a program or a document behind the user's window.
   * @returns the window, or null when none has come up
   */
  async open(target, signal) {
    if (toUrl(target)) throw new Error('websites are not for this hand; say so with `done`, or use a browser window that is open already');
    const app = this.apps.find(target), before = new Set(this.input.listWindows().map((w) => String(w.id)));
    let file = '';
    if (!app) {
      const hits = (await this.files?.find(target)) || [];
      if (!hits.length) throw new Error(`neither a program nor a document is called “${target.slice(0, 60)}”`);
      if (hits.length > 1 && hits[1].score === hits[0].score && !/\b(?:latest|newest|last|most recent)\b/i.test(target)) throw new Error(`several documents fit: ${hits.slice(0, 5).map((h) => path.basename(h.file)).join('; ')}. Use the full name`);
      file = hits[0].file;
    }
    const [exe, ...args] = app ? app.cmd : [file], words = path.basename(file).replace(/\.\w+$/, '').toLowerCase();
    const w = await this.guarded(async () => {
      if (!(await this.uia.launch(exe, args))) {
        if (app) await this.apps.launch(app);
        else throw new Error(`“${path.basename(file)}” could not be opened`);
      }
      for (const end = Date.now() + OPEN_MS; Date.now() < end && !signal?.aborted; await sleep(60)) {
        const now = this.windows(), fresh = now.filter((x) => !before.has(String(x.id)));
        const hit = file ? now.find((x) => x.title.toLowerCase().includes(words)) : findWindow(fresh, target, true) || findWindow(fresh, app.name, true);
        if (hit) return hit;
      }
      return app ? findWindow(this.windows(), target, true) : null;
    });
    if (w && !before.has(String(w.id)) && !this.isFront(w.id)) this.win.lower(w.id);
    return w ? { ...w, freshApp: !!app && !before.has(String(w.id)) } : null;
  }

  outline(id) {
    return this.uia.outline(id, { patience: 6000, words: true, max: 160 });
  }
  press(id, item) {
    return this.guarded(() => this.uia.pressIn(id, item), { rest: 900 });
  }
  /** For entries of lists, which are only ever chosen this way. */
  pick(id, item) {
    return this.uia.act(id, item, 'press');
  }
  set(id, item, text, options) {
    return this.uia.setIn(id, item, text, options);
  }
  scroll(id, spot, by) {
    return this.uia.scrollIn(id, spot, by);
  }
  text(id) {
    return this.uia.text(id, { page: isBrowser({ exe: this.win.exeOfWindow(id), title: '' }) });
  }
  frame(id) {
    return this.win.frame(id);
  }
  /** What lies on top of it: { titles, words } */
  boxes(id) {
    return this.win.popupsOver(id).map((h) => this.win.titleOf(h)).filter(Boolean);
  }
  close(id) {
    this.win.closeWindow(id);
  }
  /** Brings it up for the user, who has asked for it or has to do something there. */
  bring(id) {
    if (this.preview && !this.preview.target(id)) return;
    this.unfolded.delete(id);
    this.input.focusWindow(id, { keys: false });
  }

  /** A picture of the window as a data address, whatever lies over it; '' when it has none. @param width at most */
  async picture(id, width = 640, quality = 62) {
    // This also applies to a background hand requesting a picture for its
    // next step. A game or a replacement window never becomes that picture.
    const target = this.preview?.target(id);
    if (this.preview && !target) return '';
    const r = await this.uia.picture(id, width, undefined, target && { pid: target.pid, title: target.title });
    if (target && !sameTarget(target, this.preview.target(id))) return '';
    if (!r || !this.nativeImage) return '';
    const image = this.nativeImage.createFromBitmap(Buffer.from(r.bits), { width: r.w, height: r.h });
    return `data:image/jpeg;base64,${image.toJPEG(quality).toString('base64')}`;
  }
}

module.exports = { Desk };
