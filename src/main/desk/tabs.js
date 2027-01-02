'use strict';
// Browser tabs: out into a window of their own, into another window, next to each other, and
// tidied up. The browser's own menu on a tab does it, so nothing is dragged and no page loads
// anew. Whether it has worked is always looked at afterwards.
const { isBrowser } = require('../apps');
const { pageTitle } = require('../guides');
const { locate } = require('../aim');
const { told, sleep } = require('./mover');
const { LIMIT } = require('../review');
const { sure, FEW } = require('./sure-tabs');

const MENU_ITEM = new Set([50011]);
const ITEMS = {
  out: ['Move tab to new window', 'Move to new window'],
  away: ['Move tab to another window', 'Move tab to'],
  pin: ['Pin', 'Pin tab', 'Pin Tab'], unpin: ['Unpin', 'Unpin tab', 'Unpin Tab'],
  mute: ['Mute site', 'Mute tab', 'Mute Tab'], unmute: ['Unmute site', 'Unmute tab', 'Unmute Tab'],
};
const LITTLE = new Set('the a an my that this about with on for of to in from and or page tab site website one i was were is are had open some best good'.split(' '));
const words = (s) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w && !LITTLE.has(w));
const stem = (w) => (w.length > 3 ? w.replace(/(?:ies|y)$/, 'i').replace(/(?:es|s)$/, '') : w);
const cut = (s) => s.replace(/ - (?:Audio playing|Audio muted|Memory usage.*|Part of (?:unnamed )?group.*)$/i, '').slice(0, 190).trim();

/** How well a tab's name fits what they call it: 1 when every word of it is there. */
function likeness(name, said) {
  const has = words(name).map(stem), wanted = words(said).map(stem);
  if (!wanted.length) return 0;
  const hits = wanted.filter((w) => has.some((h) => h === w || (w.length > 4 && h.startsWith(w)) || (h.length > 4 && w.startsWith(h))));
  return hits.length / wanted.length;
}

const protectedTab = (t) => !!t.pinned || t.closable === false || /[*●•]|\b(?:pinned|unsaved|modified|draft|changes? pending|saving|discard|confirm)\b/i.test(t.name);
const active = (tabs) => tabs.find((t) => t.selected);
const sameStrip = (a, b) => a.length === b.length && a.every((t, i) =>
  t.runtime === b[i].runtime && t.name === b[i].name && protectedTab(t) === protectedTab(b[i]));

// A tab may move while a checklist is open. Positions are only for selecting
// an identified tab. Only the Close button inside that exact tab may close it.
class TabBatch {
  constructor({ agent, input, uia }, w, signal) {
    Object.assign(this, { input, uia, w, signal, kept: sure(agent) });
    this.pid = input.programOf?.(w.id)?.pid;
    this.closed = 0;
  }

  guard() {
    const { input, w, signal } = this;
    if (signal?.aborted) throw Object.assign(new Error('Stopped'), { refused: true });
    const now = input.listWindows().find((v) => v.id === w.id);
    if (!now?.front || now.minimized || now.exe !== w.exe || input.popupsOver?.(w.id)?.length ||
        (input.programOf && (!this.pid || input.programOf(w.id)?.pid !== this.pid)) ||
        (input.foreground && String(input.foreground()) !== String(w.id))) throw told('The browser changed or has a question open. I stopped there.');
  }

  async read() {
    this.guard();
    const { input, uia, w } = this;
    const tabs = await uia.tabs(w.id, input.windowInfo(w.id), { identity: true });
    this.guard();
    if (!tabs?.length || !tabs.every((t) => t.runtime && t.name) || new Set(tabs.map((t) => t.runtime)).size !== tabs.length ||
        tabs.filter((t) => t.selected).length !== 1) throw told('I can’t identify each tab reliably in this browser.');
    return tabs.map((t) => ({ ...t }));
  }

  async verify() {
    const now = await this.read();
    if (!sameStrip(this.tabs, now) || active(this.tabs).runtime !== active(now).runtime) throw told('The tabs changed. I stopped before closing any more.');
    return now;
  }

  // Only poll the result. Never retry the click or close when the browser is slow.
  async expect(next, selected) {
    for (let i = 0; i < 15; i++) {
      const now = await this.read();
      if (sameStrip(next, now) && (!selected || active(now).runtime === selected)) {
        this.tabs = now;
        return;
      }
      if (!sameStrip(this.tabs, now) || active(this.tabs).runtime !== active(now).runtime) break;
      await sleep(40);
    }
    throw told('I couldn’t verify that tab change. I stopped there.');
  }

  async select(tab) {
    const now = await this.verify(), hit = now.find((t) => t.runtime === tab.runtime);
    if (!hit || !Number.isFinite(hit.x) || !Number.isFinite(hit.y)) throw told('I can’t locate that tab anymore.');
    if (hit.selected) return;
    await this.input.click(hit.x, hit.y, { signal: this.signal });
    await this.expect(now, hit.runtime);
  }

  async address(tab) {
    await this.select(tab);
    const bar = () => this.uia.address(this.w.id, this.input.windowInfo(this.w.id));
    const a = await bar();
    await sleep(65);
    const b = await bar();
    await this.verify();
    return !a?.hidden && !b?.hidden && a?.address && a.address.length < 2000 && a.address === b?.address ? a.address : '';
  }

  async duplicates(original) {
    const names = original.map((t) => cut(t.name)), twice = new Set(names.filter((n, i) => names.indexOf(n) !== i));
    const seen = new Map(), rows = [];
    // Prefer the active tab and pinned tabs as the copies to keep.
    const rank = (t) => t.selected ? 0 : protectedTab(t) ? 1 : 2;
    for (const tab of [...original].sort((a, b) => rank(a) - rank(b))) {
      const name = cut(tab.name);
      if (!twice.has(name)) continue;
      const address = await this.address(tab);
      if (!address) continue;
      const key = JSON.stringify([name, address]), keep = seen.get(key);
      if (!keep) seen.set(key, tab);
      else if (!tab.selected && !protectedTab(tab)) rows.push({ tab, address, keep });
    }
    await this.select(active(original));
    return rows;
  }

  async run(duplicates, review) {
    const original = this.tabs = await this.read();
    if (original.length === 1) return 0;
    if (!this.uia.closeTab) throw told('This browser doesn’t let me close individual tabs safely.');
    const rows = duplicates ? await this.duplicates(original)
      : original.filter((tab) => !tab.selected && !protectedTab(tab)).map((tab) => ({ tab }));
    if (!rows.length) {
      if (!duplicates) throw told('I left the other tabs open because they look pinned or may have unsaved changes.');
      return 0;
    }
    let selected;
    // Of a page that is open twice one stays, so a longer list of those needs no look.
    if (rows.length > (duplicates ? LIMIT : FEW) || review?.current?.()?.review) {
      const items = rows.map(({ tab, keep }) => ({
        title: cut(tab.name),
        detail: `Close tab ${original.indexOf(tab) + 1}` + (keep ? ` · Same page as tab ${original.indexOf(keep) + 1}` : ''),
      }));
      selected = await review?.files?.(items, this.signal, 'tabs');
      if (!(selected instanceof Set) || !selected.size || [...selected].some((i) => !Number.isInteger(i) || !rows[i])) throw told('I couldn’t confirm which tabs to close. I left them open.');
    }
    this.kept.turn++;
    for (const [i, { tab, address, keep }] of rows.entries()) {
      if (selected && !selected.has(i)) continue;
      if (keep) {
        if (await this.address(keep) !== address || await this.address(tab) !== address) throw told('A page changed. I stopped checking duplicates.');
      } else await this.select(tab);
      const target = active(await this.verify());
      if (target.runtime !== tab.runtime || protectedTab(target) ||
          !(await this.uia.closeTab(this.w.id, this.input.windowInfo(this.w.id), target, this.signal))) throw told('I couldn’t safely close that tab. I stopped there.');
      await this.expect(this.tabs.filter((t) => t.runtime !== tab.runtime));
      this.closed++;
      this.kept.keep({ name: cut(tab.name), address, w: this.w });
    }
    await this.select(active(original));
    return this.closed;
  }
}

class Tabs {
  constructor({ agent, input, uia }) {
    Object.assign(this, { agent, input, uia });
  }

  windows() {
    return this.input.listWindows().filter(isBrowser);
  }

  /** The browser window that "this tab" is in. */
  here() {
    const w = this.windows().find((x) => x.front) || this.windows()[0];
    if (!w) throw told('No browser is open.');
    return w;
  }

  async strip(w) {
    return (await this.uia.tabs(w.id, this.input.windowInfo(w.id)).catch(() => null)) || [];
  }

  /** The tab that is shown in a window. */
  shown(w, strip) {
    const page = cut(pageTitle(this.input.listWindows().find((x) => x.id === w.id)?.title || w.title));
    return strip.find((t) => cut(t.name) === page) || strip.find((t) => cut(t.name).startsWith(page) || page.startsWith(cut(t.name))) || null;
  }

  /**
   * The tab by what it is about, in whichever window it is.
   * @returns { w, tab, strip }, or throws when there is none or more than one
   */
  async find(name) {
    if (!name) {
      const w = this.here(), strip = await this.strip(w), tab = this.shown(w, strip);
      if (!tab) throw told('I can’t read the tabs of this browser right now.');
      return { w, tab, strip };
    }
    const all = [];
    for (const w of this.windows().filter((x) => !x.minimized).slice(0, 8)) {
      const strip = await this.strip(w);
      for (const tab of strip) all.push({ w, tab, strip, score: likeness(tab.name, name) });
    }
    const best = Math.max(0, ...all.map((t) => t.score)), hits = all.filter((t) => t.score === best);
    if (best < 0.6) throw told(`I don’t see a tab about ${name}.`);
    if (hits.length > 1 && new Set(hits.map((h) => cut(h.tab.name))).size > 1) throw this.many?.(name, hits) || told(`${hits.length} tabs fit ${name}: ${hits.slice(0, 3).map((h) => `“${cut(h.tab.name).slice(0, 50)}”`).join(', ')}. Which one?`);
    return hits.find((h) => h.w.front) || hits[0];
  }

  /** Where a tab is right now: its window has come up since, or a new tab has moved the others along. Beside it is another one. */
  async place({ w, tab, strip }) {
    const now = await this.strip(w), same = now.filter((t) => cut(t.name) === cut(tab.name));
    if (!now.length) return tab;
    if (!same.length) throw told(`The tab “${cut(tab.name).slice(0, 50)}” is not there any more.`);
    const n = strip.filter((t) => cut(t.name) === cut(tab.name)).indexOf(tab);
    return same[Math.min(Math.max(n, 0), same.length - 1)];
  }

  /** Shows a tab and makes sure that it is the one. */
  async show({ w, tab, strip }, signal) {
    await this.agent.bring(w.id);
    if (this.shown(w, strip) === tab) return;
    for (let tries = 0; tries < 2; tries++) {
      if (!w.front || tries) tab = await this.place({ w, tab, strip });
      await this.input.click(tab.x, tab.y, { signal });
      for (const end = Date.now() + 600; Date.now() < end; await sleep(16)) if (cut(pageTitle(this.input.foregroundTitle())) === cut(tab.name)) return;
    }
    throw told(`I can’t get to the tab “${cut(tab.name).slice(0, 50)}”.`);
  }

  async go(name, signal) {
    const hit = await this.find(name);
    await this.show(hit, signal);
    return cut(hit.tab.name);
  }

  /** Presses something in the menu of a tab. @param test whether it has worked */
  async menu({ w, tab, strip }, items, signal, test = null) {
    await this.agent.bring(w.id);
    tab = await this.place({ w, tab, strip });
    await this.input.click(tab.x, tab.y, { button: 'right', signal });
    try {
      for (const names of items) {
        const hit = await locate(this.agent, names, signal, { exact: names.whole !== false, types: MENU_ITEM, patience: 900, again: true });
        await this.input.click(hit.x, hit.y, { signal });
        await sleep(60);
      }
    } catch (e) {
      if (e.name !== 'Aborted') await this.input.combo(['esc']).catch(() => {});
      throw e.name === 'Aborted' ? e : Object.assign(new Error(`the menu of the tab has no “${items[0][0]}”`), { passOn: true });
    }
    for (const end = Date.now() + 2500; test && Date.now() < end; await sleep(40)) {
      const r = await test();
      if (r) return r;
    }
    if (test) throw Object.assign(new Error('the menu of the tab did not do it'), { passOn: true });
    return true;
  }

  /** Takes a tab out into a window of its own. @returns the id of that window */
  async out(name, signal) {
    const hit = await this.find(name), { w, tab, strip } = hit;
    if (strip.length < 2) return { id: w.id, name: cut(tab.name), alone: true };
    const before = new Set(this.windows().map((x) => x.id));
    const others = before.size > 1; // then the menu has "another window" with "New window" in it
    const fresh = () => this.windows().find((x) => !before.has(x.id));
    const id = await this.menu(hit, [ITEMS.out], signal, () => fresh()?.id).catch(async (e) => {
      if (!e.passOn || !others) throw e;
      return this.menu(hit, [ITEMS.away, ['New window']], signal, () => fresh()?.id);
    });
    return { id, name: cut(tab.name), from: w.id };
  }

  /** Moves a tab to another window of the same browser. */
  async join(name, signal) {
    const hit = await this.find(name), { w, strip } = hit;
    const other = this.windows().find((x) => x.id !== w.id && x.exe === w.exe);
    if (!other) throw told('There is only one window of that browser.');
    // The menu calls a window by the page it shows, and cuts that short.
    const names = Object.assign([pageTitle(other.title).slice(0, 18)], { whole: false });
    await this.menu(hit, [ITEMS.away, names], signal, async () => !this.windows().some((x) => x.id === w.id) || (await this.strip(w)).length === strip.length - 1);
    return { id: other.id, name: cut(hit.tab.name) };
  }

  others(signal) {
    return this.tidy(false, signal);
  }

  duplicates(signal) {
    return this.tidy(true, signal);
  }

  async tidy(duplicates, signal) {
    let batch;
    try {
      const w = this.here();
      batch = new TabBatch(this, w, signal);
      if (!w.front && !signal?.aborted) await this.agent.bring(w.id);
      return await batch.run(duplicates, this.review?.());
    } catch (e) {
      // A silent fallback could close the rest, including unchecked tabs.
      if (e.refused || e.name === 'Aborted') throw e;
      if (e.cancelled || signal?.aborted) throw Object.assign(e, { refused: true });
      const reason = e.told ? e.message : 'I couldn’t verify the browser tabs. I stopped there.';
      throw told(batch?.closed ? `Closed ${batch.closed} so far. ${reason}` : reason);
    }
  }

  /**
   * Another place in its own row, one step at a time with the browser's own keys, as far as it goes: pinned tabs stay before the others.
   * @param to 'first', 'last', a number from 1, or { before } / { after } with the name of another tab
   */
  async move(name, to, signal) {
    const hit = await this.find(name), label = cut(hit.tab.name);
    await this.show(hit, signal);
    const beside = to.before || to.after, other = beside ? (await this.strip(hit.w)).filter((t) => likeness(t.name, beside) >= 0.6 && cut(t.name) !== label) : null;
    if (other && !other.length) throw told(`I don’t see a tab about ${beside} in that window.`);
    if (other && other.length > 1) throw told(`${other.length} tabs fit ${beside}. Which one?`);
    const mark = other && (other[0].runtime ?? cut(other[0].name)), key = (t) => t.runtime ?? cut(t.name);
    const spot = async () => {
      const row = await this.strip(hit.w), at = row.findIndex((t) => cut(t.name) === label && (hit.tab.runtime === undefined || t.runtime === undefined || t.runtime === hit.tab.runtime));
      if (at < 0) throw told(`I lost sight of the tab “${label.slice(0, 50)}”.`);
      if (!other) return { at, want: to === 'first' ? 0 : to === 'last' ? row.length - 1 : Math.min(row.length, Math.max(1, to)) - 1 };
      const n = row.findIndex((t) => key(t) === mark);
      if (n < 0) throw told(`I lost sight of the tab about ${beside}.`);
      return { at, want: to.before ? n - (at < n ? 1 : 0) : n + (at < n ? 0 : 1) };
    };
    let now = await spot();
    const from = now.at;
    for (let steps = 0; now.at !== now.want && steps < 60; steps++) {
      const way = now.want < now.at ? -1 : 1, was = now.at;
      await this.input.combo(['ctrl', 'shift', way < 0 ? 'pageup' : 'pagedown'], signal);
      for (const end = Date.now() + 500; ; await sleep(25)) {
        now = await spot();
        if (now.at !== was || Date.now() >= end) break;
      }
      if (now.at === was) break; // a pinned tab, or the end of the row
    }
    return { name: label, moved: now.at !== from, there: now.at === now.want, at: now.at + 1 };
  }

  async mark(how, name, signal) {
    const hit = await this.find(name);
    await this.menu(hit, [ITEMS[how]], signal);
    return cut(hit.tab.name);
  }
}

module.exports = { Tabs, likeness, cut };
