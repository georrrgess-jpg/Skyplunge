'use strict';
// Browser tabs: out into a window of their own, into another window, next to each other, and
// tidied up. The browser's own menu on a tab does it, so nothing is dragged and no page loads
// anew. Whether it has worked is always looked at afterwards.
const { isBrowser } = require('../apps');
const { pageTitle } = require('../guides');
const { locate } = require('../aim');
const { told, sleep } = require('./mover');

const MENU_ITEM = new Set([50011]);
const ITEMS = {
  out: ['Move tab to new window', 'Move to new window'],
  away: ['Move tab to another window', 'Move tab to'],
  others: ['Close other tabs', 'Close Other Tabs'],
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
    if (hits.length > 1 && new Set(hits.map((h) => cut(h.tab.name))).size > 1) throw told(`${hits.length} tabs fit ${name}: ${hits.slice(0, 3).map((h) => `“${cut(h.tab.name).slice(0, 50)}”`).join(', ')}. Which one?`);
    return hits.find((h) => h.w.front) || hits[0];
  }

  /** Shows a tab and makes sure that it is the one. */
  async show({ w, tab, strip }, signal) {
    await this.agent.bring(w.id);
    if (this.shown(w, strip) === tab) return;
    for (let tries = 0; tries < 2; tries++) {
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
  async menu({ w, tab }, items, signal, test = null) {
    await this.agent.bring(w.id);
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

  async others(signal) {
    const hit = await this.find(''), n = hit.strip.length - 1;
    if (!n) return 0;
    let left = n;
    await this.menu(hit, [ITEMS.others], signal, async () => (left = (await this.strip(hit.w)).length - 1) < n); // pinned ones stay
    return n - left;
  }

  /** Closes tabs that show the same page as another one of their window. The same name is not enough, so each is looked at. */
  async duplicates(signal) {
    const w = this.here(), first = await this.find(''), seen = new Map();
    let closed = 0;
    const names = first.strip.map((t) => cut(t.name)), twice = [...new Set(names.filter((n, i) => names.indexOf(n) !== i))];
    if (!twice.length) return 0;
    await this.agent.bring(w.id);
    for (const name of twice.slice(0, 12)) {
      for (let k = 0, i = 0; i < 20; i++) {
        const strip = await this.strip(w), same = strip.filter((t) => cut(t.name) === name);
        if (k >= same.length) break;
        await this.input.click(same[k].x, same[k].y, { signal });
        await sleep(120);
        const { address } = (await this.uia.address(w.id, this.input.windowInfo(w.id)).catch(() => null)) || {};
        const id = `${name}|${address}`;
        if (!address || !seen.has(id)) {
          seen.set(id, true);
          k++;
          continue;
        }
        if (cut(pageTitle(this.input.foregroundTitle())) !== name) break; // something else came up
        await this.input.combo(['ctrl', 'w'], signal);
        for (const end = Date.now() + 700; Date.now() < end && (await this.strip(w)).length >= strip.length; ) await sleep(40);
        closed++;
      }
    }
    const back = (await this.strip(w)).find((t) => cut(t.name) === cut(first.tab.name));
    if (back) await this.input.click(back.x, back.y, { signal });
    return closed;
  }

  async mark(how, name, signal) {
    const hit = await this.find(name);
    await this.menu(hit, [ITEMS[how]], signal);
    return cut(hit.tab.name);
  }
}

module.exports = { Tabs, likeness, cut };
