'use strict';
// Brings a setup back: what is open already is only moved, everything else is started at
// once, and each window is put in its place as it comes. Programs show their windows when
// they like, some show a picture of themselves first, and some put themselves elsewhere a
// moment later, so each is looked at again until it stays.
const path = require('path');
const { isBrowser } = require('../apps');
const { pair, fit } = require('./place');
const { bare } = require('./history');
const { KEYS, NOBODY, parts, pageTitle } = require('./look');
const { forbidden } = require('./safe');

const TIMES = {
  look: 120, // between two looks at the windows
  most: 30e3, // for the slowest program
  stays: 1200, // so long after it came a window has to be in its place
  late: 120e3, // so much longer the slowest ones are waited for on the side, while the rest is ready
  check: 160, // a window that was moved to a monitor of another scale may change its size once more
  alone: 8000, // a program that is running already shows its window sooner, or not at all
};
const OFF = 4; // pixels
const quietly = (ms) => new Promise((r) => setTimeout(r, ms).unref?.()); // keeps nobody from closing
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const key = (id) => String(id);
const lower = (s) => String(s || '').toLowerCase();

/** The name of a file as a window shows it, with and without its ending. */
const shows = (title, file) => {
  const t = lower(title), base = lower(path.win32.basename(file)), stem = base.replace(/\.\w{1,5}$/, '');
  return t.includes(base) || (stem.length > 1 && (lower(parts(title).first) === stem || t.startsWith(`${stem} `)));
};

const plainUrl = (url) => url.split('#')[0].replace(/\/$/, '');
/** The pages of an item that a window does not have. */
const lacking = (item, tabs) => item.tabs.filter((t) => !tabs.some((p) => plainUrl(p.url) === plainUrl(t.url) || bare(p.title) === bare(t.title)));

/**
 * How well a window fits what is wanted: 0 for not at all.
 * @param pages Map window id → its tabs, where they have been read
 */
function fits(item, w, pages = null) {
  if (item.kind === 'browser' || isBrowser(w)) {
    if (item.kind !== 'browser' || (item.exe && w.exe !== item.exe)) return 0;
    // Another window of the same browser is the user's own. It is this one when it has half of the pages.
    if (pages && item.tabs.length) {
      const has = 1 - lacking(item, pages.get(w.id) || []).length / item.tabs.length;
      return has >= 0.5 ? 3 + has : 0;
    }
    const now = bare(pageTitle(w.title));
    return now && item.tabs.some((t) => bare(t.title) === now) ? 3 : 1;
  }
  if (item.exe && w.exe !== item.exe) return 0;
  if (item.kind === 'folder') return lower(parts(w.title).first).replace(/ and \d+ more tabs?$/, '') === lower(path.win32.basename(item.file)) || w.title === item.title ? 3 : 0;
  if (item.kind === 'file') return shows(w.title, item.file) ? 3 : 0;
  if (w.exe === 'explorer') return w.title === item.title ? 2 : 0;
  // The frame of the Store's programs is the same for all of them. Of one that was added by its name no more is known than that.
  if (/^applicationframehost$/.test(w.exe || '') || !item.exe) return lower(w.title).includes(lower(item.name)) || lower(w.exe) === lower(item.name).replace(/ /g, '') ? 2 : 0;
  return w.title === item.title ? 3 : 1;
}

/** Shares windows out among items, the best fits first. @returns Map item → window */
function share(items, list, { least = 1, pages = null } = {}) {
  const all = items.flatMap((item) => list.map((w, i) => ({ item, w, i, n: fits(item, w, pages) }))).filter((c) => c.n >= least).sort((a, b) => b.n - a.n || a.i - b.i);
  const out = new Map(), taken = new Set();
  for (const { item, w } of all) if (!out.has(item) && !taken.has(w.id)) out.set(item, w), taken.add(w.id);
  return out;
}

class Opener {
  /**
   * @param deps { input, look, apps, screens(), start: { app(name, path), file(file, program), folder(dir), pages(key, urls, { fresh, profile }) }, front(id), times }
   */
  constructor(deps) {
    Object.assign(this, deps);
    this.times = { ...TIMES, ...deps.times };
  }

  windows() {
    return this.input.listWindows().filter((w) => w.title && !NOBODY.test(w.exe || ''));
  }

  /** How everything stands, for "undo that". */
  before() {
    return this.windows().map((w) => ({ id: w.id, title: w.title, front: !!w.front, at: this.input.placement?.(w.id) })).filter((w) => w.at);
  }

  /** Puts the windows back that are still there. @returns how many */
  async back(was) {
    this.waits = null;
    const here = new Set(this.windows().map((w) => key(w.id)));
    const list = was.filter((w) => here.has(key(w.id)));
    const done = await Promise.all(list.map((w) => this.input.putWindow(w.id, w.at)));
    for (const w of [...list].reverse()) if (w.at.state !== 'min') this.input.raise?.(w.id);
    const front = list.find((w) => w.front);
    if (front) await this.front(front.id);
    return done.filter(Boolean).length;
  }

  /** What is started for an item. */
  async start_(item) {
    const { start } = this;
    if (item.kind === 'browser') {
      if (!item.tabs.length && !item.unseen) return start.app(item.name, item.path);
      return start.pages(KEYS[item.exe] || '', item.tabs.map((t) => t.url), { fresh: true, profile: item.profile, item });
    }
    if (item.kind === 'folder') return start.folder(item.file);
    if (item.kind === 'file') return start.file(item.file, item);
    return start.app(item.name, item.path);
  }

  /**
   * @param going () => false once something else is wanted
   * @param on all of it on this one of the screens, by its number in screens()
   * @returns { ok: names, wrong: [{ name, why }], unseen: pages without an address, missing: screens that are not there, ids: windows of the setup, was: how things stood }
   */
  async open(setup, { going = () => true, on = null } = {}) {
    const { times, input } = this, was = this.before(), screens = this.screens(), mine = (this.waits = {});
    const { to, missing } = on === null ? pair(setup.screens.length ? setup.screens : screens, screens) : { to: (setup.screens.length ? setup.screens : screens).map(() => on), missing: 0 };
    const place = (item) => {
      const from = setup.screens[item.screen];
      if (!item.at || !from) return null; // added by its name, so it stays where it comes up
      return { state: item.state, ...fit(item.at, from, screens[to[item.screen]]) };
    };
    const wrong = [], got = new Map(), put = new Map(), refused = new Set();
    const lay = async (item, w) => {
      got.set(item, w);
      const at = place(item);
      const ok = !at ? true : await input.putWindow(w.id, at);
      if (!at && w.minimized) await input.putWindow(w.id, { ...input.placement?.(w.id), state: 'normal' });
      if (!ok) refused.add(item);
      put.set(item, { id: w.id, at, since: Date.now() });
    };

    // --- what is there already ---
    let list = this.windows().filter((w) => !forbidden(w));
    const pages = new Map(), more = [];
    if (setup.items.some((i) => i.kind === 'browser' && i.tabs.length)) {
      await Promise.all(list.filter((w) => isBrowser(w) && setup.items.some((i) => i.kind === 'browser' && i.exe === w.exe)).map(async (w) => pages.set(w.id, (await this.look.tabs(w).catch(() => null))?.tabs || [])));
    }
    const here = share(setup.items, list, { pages });
    for (const [item, w] of here) {
      const lacks = item.kind === 'browser' ? lacking(item, pages.get(w.id) || []) : [];
      if (lacks.length) more.push({ item, w, urls: lacks.map((t) => t.url) });
    }
    if (!going()) return null;
    await Promise.all([...here].map(([item, w]) => lay(item, w)));
    const off = (p) => {
      const now = p.at && input.placement?.(p.id);
      return !!now && (now.state !== p.at.state || ['x', 'y', 'w', 'h'].some((k) => Math.abs(now[k] - p.at[k]) > (now.state === 'normal' ? OFF : 12)));
    };
    if (screens.length > 1 && here.size) {
      await sleep(times.check);
      await Promise.all([...put].filter(([item, p]) => !refused.has(item) && off(p)).map(([, p]) => input.putWindow(p.id, p.at)));
    }

    // --- what is not ---
    const known = new Set(list.map((w) => key(w.id))), wanted = setup.items.filter((i) => !here.has(i)), running = new Set(list.map((w) => w.exe));
    const begun = Date.now(), waiting = new Set(wanted);
    await Promise.all(wanted.map(async (item) => {
      try {
        const why = await this.start_(item);
        if (typeof why === 'string' && why) throw new Error(why);
      } catch (e) {
        waiting.delete(item);
        wrong.push({ name: this.name(item), why: e.message });
      }
    }));
    // Pages that are missing go to the window that was used last, so that has to be this one.
    for (const { w, item, urls } of more) {
      if (!going()) return null;
      await this.front(w.id);
      await Promise.resolve(this.start.pages(KEYS[item.exe] || '', urls, { profile: item.profile, item })).catch(() => {});
    }

    // --- each as it comes ---
    const settled = () => [...put.values()].every((p) => !p.at || Date.now() - p.since > times.stays);
    while (going() && (waiting.size || (wanted.length && !settled()))) {
      await sleep(times.look);
      list = this.windows().filter((w) => !forbidden(w));
      const ids = new Set(list.map((w) => key(w.id)));
      for (const [item, w] of got) { // it was only the picture that shows while a program starts
        if (!ids.has(key(w.id)) && wanted.includes(item) && Date.now() - begun < times.most) got.delete(item), put.delete(item), waiting.add(item);
      }
      const taken = new Set([...got.values()].map((w) => key(w.id)));
      const fresh = list.filter((w) => !known.has(key(w.id)) && !taken.has(key(w.id)));
      const found = share([...waiting], fresh);
      // Some programs open a file in a window that was there before.
      for (const [item, w] of share([...waiting].filter((i) => !found.has(i) && ['file', 'folder'].includes(i.kind)), list.filter((w) => !taken.has(key(w.id))), { least: 3 })) found.set(item, w);
      await Promise.all([...found].map(([item, w]) => (waiting.delete(item), lay(item, w))));
      // Whoever has moved away again is told once more, for as long as it has just come.
      await Promise.all([...put].map(async ([item, p]) => {
        if (!p.at || !wanted.includes(item) || refused.has(item) || Date.now() - p.since > times.stays) return;
        if (off(p) && (p.again = (p.again || 0) + 1) <= 3) await input.putWindow(p.id, p.at);
      }));
      const late = Date.now() - begun;
      if (late > times.most) break;
      if (late > times.alone) for (const item of [...waiting]) if (this.shared(item, list, running)) waiting.delete(item), (item.kind === 'program' ? 0 : wrong.push({ name: this.name(item), why: 'late' }));
    }
    if (!going()) return null;
    // The slowest are waited for on the side, so that the rest can be used and is told about.
    if (waiting.size) {
      const taken = new Set([...got.values()].map((w) => key(w.id)));
      this.waiting = this.follow([...waiting], { known: new Set([...known, ...taken]), place, more: () => this.waits === mine }).catch((e) => console.error('Setup:', e.message));
    }
    for (const item of waiting) wrong.push({ name: this.name(item), why: 'slow' });
    for (const item of refused) wrong.push({ name: this.name(item), why: 'fixed' });

    // --- one over the other, as it was ---
    const order = setup.items.filter((i) => got.has(i));
    for (const item of [...order].reverse()) if (item.state !== 'min') input.raise?.(got.get(item).id);
    const first = order.find((i) => i.front) || order.find((i) => i.state !== 'min');
    if (first) await this.front(got.get(first).id);
    const unseen = setup.items.reduce((n, i) => n + (wanted.includes(i) ? i.unseen || 0 : 0), 0);
    return { ok: order.map((i) => this.name(i)), wrong, unseen, missing, ids: order.map((i) => key(got.get(i).id)), front: first ? got.get(first).id : null, was, started: wanted.length };
  }

  /** Puts what comes up very late in its place all the same, without giving it the keyboard. */
  async follow(items, { known, place, more }) {
    const { times, input } = this, waiting = new Set(items), put = new Map(), end = Date.now() + times.late;
    while (more() && Date.now() < end && (waiting.size || [...put.values()].some((p) => p.looks < 4))) {
      await quietly(times.look * 4);
      const list = this.windows().filter((w) => !forbidden(w)), here = new Set(list.map((w) => key(w.id)));
      for (const [item, p] of put) if (!here.has(key(p.id)) && p.looks < 4) put.delete(item), waiting.add(item); // it was only the picture
      const taken = new Set([...put.values()].map((p) => key(p.id)));
      for (const [item, w] of share([...waiting], list.filter((w) => !known.has(key(w.id)) && !taken.has(key(w.id))))) waiting.delete(item), put.set(item, { id: w.id, at: place(item), looks: 0 });
      for (const p of put.values()) {
        if (p.looks++ >= 4 || !p.at) continue;
        const now = input.placement?.(p.id);
        if (now && (now.state !== p.at.state || ['x', 'y', 'w', 'h'].some((k) => Math.abs(now[k] - p.at[k]) > OFF))) await input.putWindow(p.id, p.at);
      }
    }
  }

  /** A program that has just one window for everything, and that one is taken. */
  shared(item, list, running) {
    return running.has(item.exe) && list.some((w) => w.exe === item.exe);
  }

  name(item) {
    return item.file ? path.win32.basename(item.file) : item.name;
  }

  /** The windows that belong to no item of a setup. */
  others(ids) {
    const mine = new Set(ids);
    return this.windows().filter((w) => !mine.has(key(w.id)));
  }
}

module.exports = { Opener, share, fits, TIMES };
