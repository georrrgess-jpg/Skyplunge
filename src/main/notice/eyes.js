'use strict';
// What there is to be seen without the model: which window is in front, its title, the boxes on top of it, and where that is not
// enough a look at the names in it. Private windows, password managers and games are left alone: of those not even the title is
// used. What comes back is compared and dropped; nothing is written down.
const { isProtected } = require('../private-view');
const { offLimits } = require('../text/selected');
const { isBrowser } = require('../apps');
const { handle } = require('../input');

const HIDDEN = '\u0000'; // stands for the title of something private: it tells that it is there, and not what it is
const FRESH_MS = 120;

/** Ids are text here, as that is easily compared; handle() makes of them what Windows takes. */
class Eyes {
  /** @param game (window) => whether it is one */
  constructor({ input, uia, agent, game = () => false }) {
    Object.assign(this, { input, uia, agent, game, lists: new Map() });
  }

  window(id) {
    return this.input.listWindows().find((w) => String(w.id) === String(id)) || null;
  }

  private(w) {
    try {
      return !w || isProtected(w.id) || offLimits(w) || !!this.game(w);
    } catch {
      return true;
    }
  }

  title(id) {
    const w = this.window(id), title = this.input.titleOf?.(handle(id)) || w?.title || '';
    return this.private({ id: handle(id), title, exe: w?.exe || '' }) ? HIDDEN : title;
  }

  /** The title that a window had when they pressed, where that is known: the press may have changed it since. */
  titleThen(id, p) {
    const now = this.title(id);
    return now !== HIDDEN && p.on?.title !== undefined && p.on.id === String(id) ? p.on.title : now;
  }

  /** @param owner the window that it was a box of: one without a title is listed nowhere else */
  there(id, owner = '') {
    return !!this.window(id) || String(this.agent.front()?.id || '') === String(id) || (!!owner && this.boxes(owner).includes(String(id)));
  }

  boxes(id) {
    try {
      return (id && this.input.popupsOver?.(handle(id)) || []).map(String);
    } catch {
      return [];
    }
  }

  frame(id) {
    return this.input.frame?.(handle(id)) || null;
  }

  /** Whether a window is a box of a fixed size, as dialogs are. */
  isBox(id) {
    return !!id && !!this.input.isBox?.(handle(id));
  }

  /** What costs nothing to know. */
  now() {
    const w = this.agent.front(), id = String(w?.id || '');
    return { id, title: w ? (this.private(w) ? HIDDEN : w.title || '') : '', boxes: this.boxes(id) };
  }

  async quietly(ask) {
    try {
      return await ask();
    } catch {
      return null;
    }
  }

  /** The address of the page, or ''. */
  async address(id) {
    const w = this.window(id);
    if (!w || !isBrowser(w) || this.private(w) || !this.uia.address) return '';
    const info = this.input.windowInfo?.(w.id), bar = info && (await this.quietly(() => this.uia.address(w.id, info)));
    return (bar && !bar.hidden && bar.address) || '';
  }

  /** The names in a window, or null when that can't or may not be told. */
  async inside(id) {
    const w = this.window(id);
    if (w && this.private(w)) return null;
    const known = this.lists.get(String(id)), title = this.input.titleOf?.(handle(id));
    if (known && known.title === title && Date.now() - known.at < FRESH_MS) return known.list;
    const list = await this.quietly(() => this.uia.outline?.(w?.id ?? handle(id), { patience: 700 }));
    this.lists.clear(); // of one window at a time, and only for a moment
    // That it says nothing counts as well: to ask a slow window twice for one look costs twice the wait.
    this.lists.set(String(id), { at: Date.now(), title, list: list || null });
    return list || null;
  }

  forget() {
    this.lists.clear();
  }

  /** Whether one of these words is in view in that window. */
  async sees(id, names) {
    const w = this.window(id);
    if (!w || this.private(w)) return false;
    return !!(await this.quietly(() => this.uia.sees?.(w.id, names)));
  }

  async tabs(id) {
    const w = this.window(id);
    if (!w || !isBrowser(w) || this.private(w)) return [];
    const tabs = await this.quietly(() => this.uia.tabs?.(w.id, this.input.windowInfo?.(w.id)));
    return Array.isArray(tabs) ? tabs.map((t) => t.name || '') : [];
  }

  /** Whether the keyboard is in a password field right now. Only that, never what is in it. */
  async inPassword() {
    return !!(await this.quietly(() => this.uia.focusedIsPassword?.()));
  }
}

module.exports = { Eyes, HIDDEN };
