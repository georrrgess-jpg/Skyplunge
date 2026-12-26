'use strict';
// A difference between two lists of windows isn't proof of ownership. Tie one new
// window or tab to one successful launch, then check its identity again at cleanup.
const { isBrowser, toUrl } = require('../apps');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const same = (a, b) => String(a) === String(b);
const dirty = (title) => /[*●•]|\b(?:unsaved|modified|draft|changes? pending|saving|discard|confirm|restore pages|pinned)\b/i.test(title);
const SAFE = {
  calculator: /^(?:calc(?:ulator)?|calculatorapp|applicationframehost)$/,
  settings: /^(?:systemsettings|applicationframehost)$/,
  'task manager': /^taskmgr$/,
  'control panel': /^explorer$/,
  'character map': /^charmap$/,
  notepad: /^notepad$/,
  'file explorer': /^explorer$/,
};
const folders = /^(?:downloads|documents|pictures|music|videos|desktop|recycle bin|home|this pc)$/i;
const uncertain = 'I couldn’t verify what I opened';
const changed = 'something changed or might have unsaved work';
const stayed = 'something stayed open or may be asking a question';

function matches(w, target) {
  const name = String(target).trim().toLowerCase().replace(/^(?:windows|microsoft) /, '').replace(/^calc$/, 'calculator').replace(/^explorer$/, 'file explorer');
  const exe = w.exe?.toLowerCase().replace(/\.exe$/, '');
  if (folders.test(name)) return exe === 'explorer' && w.title.toLowerCase().replace(/ - file explorer$/, '') === name;
  if (!Object.hasOwn(SAFE, name) || !SAFE[name].test(exe)) return false;
  if (exe === 'notepad') return /^untitled [-–—] notepad$/i.test(w.title);
  if (name === 'file explorer') return /^(home|this pc|quick access|file explorer)( - file explorer)?$/i.test(w.title);
  return w.title.toLowerCase() === name;
}

// The address bar can omit the scheme and www. An unexpected redirect, path,
// search or fragment is another page. Never keep the contents of that page.
function address(value, scheme = 'https:') {
  if (!value || value.length >= 2000) return '';
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `${scheme}//${value}`);
    if (url.username || url.password || !/^https?:$/.test(url.protocol)) return '';
    return url.href.replace('://www.', '://');
  } catch {
    return '';
  }
}

const unique = (list) => !!list?.length && list.every((t) => t.runtime) && new Set(list.map((t) => t.runtime)).size === list.length;
const equalTabs = (a, b) => a.length === b.length && a.every((t, i) => t.runtime === b[i].runtime && t.name === b[i].name);

class Items {
  constructor({ input, uia }) {
    Object.assign(this, { input, uia });
    this.all = [];
    this.activity = 0;
  }

  stamp(w) {
    if (!w?.id) return null;
    const pid = this.input.programOf?.(w.id)?.pid;
    return pid && w.exe && w.title ? { id: w.id, pid, exe: w.exe, title: w.title } : null;
  }

  current(w, allowMinimized = false) {
    const now = this.input.listWindows().find((n) => same(n.id, w.id));
    return now && now.exe === w.exe && now.title === w.title && this.input.programOf?.(w.id)?.pid === w.pid && (allowMinimized || !now.minimized) && !this.input.popupsOver?.(w.id)?.length;
  }

  strip(w) {
    return this.uia.tabs(w.id, this.input.windowInfo(w.id), { identity: true });
  }

  async page(w, url) {
    const bar = await this.uia.address(w.id, this.input.windowInfo(w.id));
    return bar && !bar.hidden && address(bar.address, url.split('/')[0]) === url;
  }

  touch(id) {
    this.activity++;
    for (const it of this.all) if (!id || same(id, 0) || !it.w || same(it.w.id, id)) it.changed = true;
  }

  add(group) {
    const it = { group, at: Date.now() };
    this.all.push(it);
    if (this.all.length > 80) this.all.shift();
    return it;
  }

  // A worker that saw the launch itself may hand us a fresh window directly.
  remember(group, win, target) {
    const it = this.add(group);
    it.ready = this.identify(it, win, target, []).catch(() => false);
    return () => { it.changed = true; };
  }

  async identify(it, win, target, old) {
    const w = this.stamp(win);
    if (!w || dirty(w.title) || it.changed) return false;
    const url = address(toUrl(String(target).split(' ')[0]));
    if (url) {
      if (!isBrowser({ exe: w.exe, title: '' }) || !old || !this.uia.closeTab) return false;
      const tabs = await this.strip(w);
      if (!unique(tabs) || tabs.length !== old.length + 1) return false;
      const tab = tabs.find((t) => t.selected);
      if (!tab || tabs.some((t) => t !== tab && t.selected) || !equalTabs(tabs.filter((t) => t !== tab), old)) return false;
      if (!tab.name || dirty(tab.name) || old.some((t) => t.name === tab.name) || !(await this.page(w, url))) return false;
      Object.assign(it, { tab, tabs, url });
    } else {
      if (!matches(w, target)) return false;
      // Explorer and Notepad can have more tabs outside the visible strip.
      // Only ever ask the one we saw arrive to close, never the entire app.
      if (/^(?:notepad|explorer)$/i.test(w.exe)) {
        const tabs = await this.strip(w);
        if (!this.uia.closeTab || !unique(tabs) || tabs.length !== 1 || !tabs[0].selected || !tabs[0].name || dirty(tabs[0].name)) return false;
        if (w.exe === 'notepad' && !/^untitled$/i.test(tabs[0].name)) return false;
        Object.assign(it, { tabs, tab: tabs[0] });
      }
    }
    if (!this.current(w)) return false;
    it.w = w;
    return true;
  }

  async before(target) {
    const list = this.input.listWindows(), front = this.stamp(list.find((w) => w.front));
    const ids = new Set(list.map((w) => String(w.id))), strips = new Map();
    const web = !!toUrl(String(target).split(' ')[0]);
    if (web && this.uia?.closeTab) {
      // A slow browser mustn't make every launch wait for a full UIA timeout.
      const reads = list.filter((w) => isBrowser(w) && !w.minimized).slice(0, 4).map(async (w) => {
        const stamped = this.stamp(w), tabs = await this.strip(w);
        if (stamped && unique(tabs) && this.current(stamped)) strips.set(String(w.id), { pid: stamped.pid, tabs });
      });
      await Promise.race([Promise.allSettled(reads), sleep(280)]);
    }
    return { front, ids, strips: new Map(strips), web, foreground: this.input.foreground() };
  }

  async observe(it, target, { ids, strips, web, foreground }) {
    const { input } = this;
    if (!input.programOf || (web && !this.uia?.closeTab)) return false;
    for (const end = Date.now() + 1600; Date.now() < end && !it.changed;) {
      const list = input.listWindows(), win = list.find((w) => w.front);
      const fresh = list.filter((w) => !ids.has(String(w.id)));
      if (fresh.length > 1 || (fresh.length && (fresh[0] !== win || same(win.id, foreground)))) return false;
      const old = win && strips.get(String(win.id)), opened = win && fresh[0] === win;
      if (web && win && isBrowser(win) && (opened || (old?.pid && old.pid === input.programOf(win.id).pid))) {
        if (await this.identify(it, win, target, opened ? [] : old.tabs)) return true;
      } else if (!web && opened) return this.identify(it, win, target, []);
      await sleep(100);
    }
    return false;
  }

  async launch(group, target, open) {
    const activity = this.activity;
    const before = await this.before(target).catch(() => null);
    // Input while the prior tab strip was being read makes that snapshot
    // unsafe as evidence of who opened the new tab.
    if (!before || this.activity !== activity) return open();
    const it = this.add(group);
    it.front = before.front;
    try {
      const out = await open();
      it.ready = this.observe(it, target, before).catch(() => false);
      return out;
    } catch (e) {
      this.all = this.all.filter((i) => i !== it);
      throw e;
    }
  }

  async check(it) {
    const { w, tab, tabs, url } = it;
    if (!w) return uncertain;
    if (it.changed || !this.current(w)) return changed;
    if (tabs) {
      const now = await this.strip(w);
      if (!unique(now) || !equalTabs(now, tabs) || now.filter((t) => t.selected).length !== 1 || !now.find((t) => t.selected && t.runtime === tab.runtime)) return changed;
      if (url && !(await this.page(w, url))) return changed;
    }
    return null;
  }

  async close(it, signal) {
    const { w, tab } = it;
    if (it.changed || !this.current(w) || signal.aborted) return changed;
    if (tab) {
      if (!(await this.uia.closeTab(w.id, this.input.windowInfo(w.id), tab, signal))) return stayed;
    } else this.input.closeWindow(w.id);
    // A save prompt is the user's to answer. Never retry, force, or dismiss it.
    for (let i = 0; i < 10 && !signal.aborted; i++) {
      const list = this.input.listWindows();
      if (!list.some((n) => same(n.id, w.id))) {
        if (this.input.raw?.exists?.(w.id)) return stayed;
        return !tab || it.tabs.length === 1 ? null : stayed;
      }
      if (this.input.popupsOver?.(w.id)?.length) return stayed;
      if (tab) {
        const now = await this.strip(w);
        if (unique(now) && equalTabs(now, it.tabs.filter((t) => t.runtime !== tab.runtime))) return null;
      }
      await sleep(80);
    }
    return stayed;
  }
}

module.exports = { Items, same, changed, uncertain, stayed };
