'use strict';
// Closing, opening and bringing back tabs, so that it is always the right one. A tab is known by what the strip of the
// browser tells about it, not by where it was a moment ago: it is looked up again right before it is closed, and
// afterwards it has to be this one that is gone, and no other. What cannot be had back, such as a text in a form or a
// call, is asked about first. What was closed is remembered while he runs, so that it is this one that comes back.
const { isBrowser, fits, ofSite, findWindow } = require('../apps');
const { pageTitle } = require('../guides');
const { short } = require('../outline');
const { Aborted, sleep } = require('../input');
const { placeIn } = require('../own-search');
const { keyed, fits: rightField } = require('../meant-field');
const { typeInto } = require('../typing');
const { closing } = require('./tab-words');

const GONE_MS = 1500, NEW_MS = 1200, BACK_MS = 2500; // how long a browser may take to close a tab, to open one, and to bring one back
const ASKED_MS = 60e3; // so long "which one?" waits for its answer
const HEARD_MS = 15e3;
const OURS_MS = 5 * 60e3; // so long "bring the tab back" means the one that he has closed
const FEW = 5; // more than so many are shown in a list before they are closed
const WRITTEN = 15; // letters in a box that somebody would miss
const BLANK = /^(?:new tab|neuer tab|nouvel onglet|nueva pestaña|nuova scheda|nieuw tabblad|nova guia|nowa karta|new (?:incognito|inprivate) tab|start ?page|about:blank)$/i;
const LOADING = /^(?:loading|untitled|https?:|[\w-]+(?:\.[\w-]+)+(?:\/|$))/i;
const PRIVATE = /\((?:incognito|inprivate|private)\)|\bInPrivate\b|private browsing/i;

const told = (message, more = {}) => Object.assign(new Error(message), { told: true, ...more });
const cut = (s) => String(s || '').slice(0, 190).trim();
const quoted = (t) => `“${short(shownAs(t.name), 50)}”`;
/** The name without the site, which every tab of it ends in. */
const shownAs = (name) => name.replace(/^\(\d+\)\s*/, '').replace(/\s[-–—|]\s(?:YouTube|Google Search|Wikipedia|Netflix|Reddit)$/i, '') || name;
const same = (a, b) => !!a.runtime && a.runtime === b.runtime;
/** Names that change by themselves: "(3) Inbox" becomes "(4) Inbox". */
const steady = (s) => cut(s).toLowerCase().replace(/[\d()•●*]+/g, '').replace(/\s+/g, ' ').trim();
/** Whether the browser tells which tab is which. */
const known = (strip) => strip.length > 0 && strip.every((t) => t.runtime) && new Set(strip.map((t) => t.runtime)).size === strip.length && strip.filter((t) => t.selected).length === 1;
const list = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

const LITTLE = new Set('the a an my that this about with on for of to in from and or page tab tabs site website one i was were is are had open some'.split(' '));
const stem = (w) => (w.length > 3 ? w.replace(/(?:ies|y)$/, 'i').replace(/(?:es|s|e)$/, '') : w);
const words = (s) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w && !LITTLE.has(w)).map(stem);

/** The tabs that a name stands for. A whole title is a clear choice, and so is the site that a page belongs to. */
function called(tabs, name) {
  const full = name.trim().toLowerCase().replace(/…$/, '').trim(), bare = full.replace(/^(?:the|my|a|an) (?=\S)/, '');
  const exact = !/\s/.test(full) ? [] : tabs.filter((t) => (/…$/.test(name) ? t.name.toLowerCase().startsWith(full) : t.name.trim().toLowerCase() === full));
  if (exact.length) return exact;
  const site = tabs.filter((t) => ofSite(t.name, bare));
  if (site.length) return site;
  const whole = tabs.filter((t) => fits(t.name, bare, true));
  if (whole.length) return whole;
  const wanted = words(name);
  return !wanted.length ? [] : tabs.filter((t) => ((has) => wanted.every((w) => has.includes(w)))(words(t.name)));
}

class SureTabs {
  constructor(bob) {
    this.bob = bob;
    this.closed = []; // the last ones, newest at the end: { name, address, hwnd, exe, hidden, at, turn }
    this.turn = 0;
    this.at = -9; // the request in which one was closed last
    this.open = null; // which one? { act, tabs, at }
    this.now = () => this.at; // which request this is, once there is a talk
    this.said = ''; // their last request, in their words
    this.heard = null; // the page that was in front when they had said it
  }

  /** Called when they stop speaking: until it has been understood another page may be there. */
  listen() {
    const w = this.bob.input.listWindows().find((x) => x.front);
    this.heard = w && isBrowser(w) ? { hwnd: w.id, name: cut(pageTitle(w.title)), at: Date.now() } : null;
  }

  windows(browser = '') {
    const { input, browsers } = this.bob, exe = browsers?.wantedExe?.(), all = input.listWindows().filter((w) => isBrowser(w) && !w.minimized);
    const named = browser && browser !== 'browser' ? all.filter((w) => findWindow([w], browser, true)) : all;
    const rank = (w) => (w.front ? 0 : w.exe === exe ? 1 : 2);
    return named.map((w, i) => ({ w, i })).sort((a, b) => rank(a.w) - rank(b.w) || a.i - b.i).map(({ w }) => w);
  }

  async read(w) {
    const { uia, input } = this.bob, strip = (await uia.tabs(w.id, input.windowInfo(w.id), { identity: true }).catch(() => null)) || [];
    return strip.map((t) => ({ ...t, wide: t.w, w }));
  }

  /** All tabs that a name stands for, in every window. */
  async find(name, { browser = '', signal } = {}) {
    const seen = [];
    let sure = true;
    for (const w of this.windows(browser).slice(0, 8)) {
      const strip = await this.read(w);
      if (signal?.aborted) throw new Aborted();
      if (strip.length && !known(strip)) sure = false;
      seen.push(...strip);
    }
    return { seen, sure, hits: called(seen, name) };
  }

  /** "This tab": the one that is shown, unless another page has come up since they said it. */
  here(strip, w, heard) {
    const shown = strip.find((t) => t.selected);
    if (!heard || heard.hwnd !== w.id || Date.now() - heard.at > HEARD_MS || !heard.name || steady(heard.name) === steady(shown.name)) return shown;
    const then = strip.filter((t) => !t.selected && cut(t.name) === heard.name);
    return then.length === 1 && !strip.some((t) => t.selected && cut(t.name) === heard.name) ? then[0] : shown;
  }

  /** The question which one is meant, and what is done with the answer. */
  asks(act, name, tabs) {
    this.open = { act, tabs, at: Date.now() };
    const names = tabs.map(quoted), alike = new Set(names).size === 1, n = tabs.length;
    if (alike) return `${n === 2 ? 'Two' : n} tabs are called ${names[0]}. ${act === 'close' ? (n === 2 ? 'The first, the second, or both?' : 'Which one, or all of them?') : 'The first or the second?'}`;
    return `${n === 2 ? 'Two' : n} tabs fit ${name}: ${n > 4 ? `${names.slice(0, 3).join(', ')} and ${n - 3} more` : list(names)}. Which one?`;
  }

  /** @returns the tabs that an answer to that stands for, [] when none of them, or null when it is no answer to it */
  answer(text) {
    const { open } = this, t = text.toLowerCase().replace(/[.!?…]+$/, '').replace(/^(?:um |uh |just |the tab |close |it's )+/, '').trim();
    if (!open || Date.now() - open.at > ASKED_MS) return null;
    const { tabs, act } = open;
    if (/^(?:no|nope|none|neither|none of them|never ?mind|cancel|leave (?:it|them)|forget it|not now)$/.test(t)) return [];
    if (act === 'close' && /^(?:both|all|all of (?:them|those)|every one|the two|both of them|all \w+)(?: please)?$/.test(t)) return tabs;
    const nth = /^(?:the |number )?(first|second|third|fourth|fifth|last|1st|2nd|3rd|4th|5th|one|two|three|1|2|3|4|5)(?: (?:one|tab))?(?: please)?$/.exec(t)?.[1];
    if (nth) {
      const i = nth === 'last' ? tabs.length - 1 : ['first', 'second', 'third', 'fourth', 'fifth'].findIndex((w, k) => nth === w || nth.startsWith(String(k + 1)) || nth === ['one', 'two', 'three'][k]);
      return tabs[i] ? [tabs[i]] : null;
    }
    const front = tabs.filter((x) => x.selected && x.w.front);
    if (front.length === 1 && /^(?:this|that|this one|the (?:current|open|active) one|the one (?:in front|i(?:'m| am) (?:on|in|at|looking at))|the one (?:that's|which is) (?:open|in front))$/.test(t)) return front;
    if (front.length === 1 && tabs.length === 2 && /^the other(?: one)?$/.test(t)) return tabs.filter((x) => x !== front[0]);
    const said = t.replace(/^(?:the )?(?:one |tab )?(?:about |with |on |called |that says |for |from )?(?:the )?/, '').replace(/ (?:one|tab)(?: please)?$/, '');
    if (!said || said.length > 80) return null;
    const hits = called(tabs, said);
    return hits.length === 1 ? hits : null;
  }

  /** What would be lost with this tab, in a few words. `mild`: only a surprise, as nothing is lost. */
  async loses(t, strip) {
    const { uia } = this.bob, says = `${t.says || ''} ${t.name}`;
    if (/^\s*[*●•]|\s[*●•]\s*$|\bunsaved\b|\bnot saved\b/i.test(t.name)) return { why: 'has changes that are not saved' };
    if (/\b(?:camera|microphone)\b[\w ]* recording|content shared/i.test(says) || /^(?:meet\s*[-–—:]\s|google meet\s*[-–—]\s\S)/i.test(t.name) || /\b(?:call|meeting) (?:in progress|with)\b/i.test(t.name)) return { why: 'seems to be in a call' };
    if (t.selected && t.w.front && !['google docs', 'google drive'].includes(placeIn(t.w)?.key)) {
      const now = await uia.focused?.({ value: true, most: 300, where: true });
      const text = now && now.type === 50004 && now.inPage === true && !now.password && !/\b(?:search|find|filter|suche|address|url)\b/i.test(now.name || '');
      if (text && (now.long || (now.value || '').trim().length > WRITTEN)) return { why: `has something written in “${short(now.name || 'a box', 40)}”` };
    }
    if (t.pinned || /\bpinned\b/i.test(says) || this.narrow(t, strip)) return { why: 'is pinned', mild: true };
    if (/\bAudio playing\b/i.test(says)) return { why: 'is playing sound', mild: true };
    return null;
  }

  /** A pinned tab shows its icon only. In a full strip the others are narrow too, but all alike. */
  narrow(t, strip) {
    const rest = strip.filter((x) => x !== t && x.w === t.w && x.wide > 0 && (!x.selected || strip.length === 2)).map((x) => x.wide);
    return t.wide > 0 && rest.length > 0 && t.wide < 0.6 * Math.max(...rest);
  }

  /** Asks before something is lost. In a job that is the question of the job. */
  async allow(tabs, strip, signal, said = '') {
    const { bob } = this, mode = bob.settings?.get('approval'), knows = /\b(?:playing|play|sound|music|loud|noisy|pinned|anyway|even if)\b/i.test(said), why = [];
    for (const t of tabs) {
      const r = await this.loses(t, strip);
      // Who wants no questions gets none about what can be brought back, and who is asked about everything has said yes to it already.
      if (r && (!r.mild || (mode === 'risky' && !knows))) why.push({ t, ...r });
    }
    if (!why.length) return;
    const what = why.length === 1 ? `${quoted(why[0].t)} ${why[0].why}` : list(why.slice(0, 4).map(({ t, why: w }) => `${quoted(t)} ${w}`)) + (why.length > 4 ? ` and ${why.length - 4} more are like that` : '');
    const question = `${what}. Close ${tabs.length > 1 && why.length < tabs.length ? 'all of them' : why.length === 1 ? 'it' : 'them'} anyway?`;
    if (bob.running) return void (await bob.permit(question, signal));
    const { yes, why: reason } = await bob.askApproval(question, { local: true });
    if (!yes) throw Object.assign(new Error('the user said no'), { refused: true, why: reason });
  }

  /** What the bar shows, which is worth having for bringing it back. Nobody waits long for it. */
  async address(t) {
    if (!t.selected) return {};
    const { uia, input } = this.bob;
    return (await Promise.race([Promise.resolve(uia.address?.(t.w.id, input.windowInfo(t.w.id))).catch(() => null), sleep(200)])) || {};
  }

  /** Shows the one that was picked from several. Since the question the strip may have moved. */
  async show(t, signal) {
    const strip = await this.read(t.w), it = strip.find((x) => same(x, t)) || strip.filter((x) => cut(x.name) === cut(t.name)).sort((a, b) => Math.abs(a.x - t.x) - Math.abs(b.x - t.x))[0];
    if (!it) throw told(`The tab ${quoted(t)} is not there any more.`);
    if (known(strip)) await this.select(it, signal);
    else await this.bob.goToTab(it.name, { signal });
    return it;
  }

  /** Shows a tab that is known, and makes sure of it. @returns the strip as it is then */
  async select(t, signal) {
    const { bob } = this;
    await bob.bring(t.w.id, signal);
    for (let tries = 0; tries < 2; tries++) {
      const it = (await this.read(t.w)).find((x) => same(x, t));
      if (!it) break;
      if (it.selected) return it;
      await bob.input.click(it.x, it.y, { signal });
      for (const end = Date.now() + 500; Date.now() < end; await sleep(20)) {
        const now = (await this.read(t.w)).find((x) => same(x, t));
        if (now?.selected) return now;
      }
    }
    throw told(`I can’t get to the tab ${quoted(t)}, so I left it as it is.`);
  }

  /**
   * Closes one tab that is known, and looks what came of it.
   * @param fit says whether a tab that has changed its name is still the one
   * @returns { asks } when the page wants to know something first
   */
  async shut(t, { signal, fit = null }) {
    const { bob } = this, { uia, input } = bob, info = () => input.windowInfo(t.w.id);
    const find = async () => {
      const strip = await this.read(t.w), it = strip.find((x) => same(x, t));
      if (signal?.aborted) throw new Aborted();
      return { strip, it };
    };
    const { strip, it } = await find();
    if (!it) throw told(`The tab ${quoted(t)} is not there any more.`);
    // It is the same tab, but another page may be in it by now.
    if (steady(it.name) !== steady(t.name) && !(fit ? fit(it) : it.selected)) throw told(`That tab shows ${quoted(it)} now, so I left it open.`);
    const { address = '', hidden = PRIVATE.test(t.w.title || '') } = await this.address(it);
    let pressed = !!uia.closeTab && (await uia.closeTab(t.w.id, info(), { ...it, background: !it.selected }, signal));
    if (signal?.aborted) throw new Aborted();
    if (!pressed) {
      // It has no button of its own to close it, as when it is pinned. The keys close the tab in front, so it has to be that one.
      const now = (await find()).it;
      if (now) {
        await this.select(now, signal);
        const front = input.listWindows().find((w) => w.front);
        if (front?.id !== t.w.id || input.popupsOver?.(t.w.id)?.length) throw told('The browser changed or has a question open, so I closed nothing.');
        await input.combo(['ctrl', 'w'], signal);
        pressed = true;
      }
    }
    const rest = strip.filter((x) => !same(x, t)), popups = () => input.popupsOver?.(t.w.id)?.length || 0;
    for (const begun = Date.now(); ; await sleep(25)) {
      if (!input.listWindows().some((w) => w.id === t.w.id)) break; // it was the last one
      const now = await this.read(t.w), there = now.some((x) => same(x, t)), late = Date.now() - begun;
      const lost = now.length ? rest.filter((x) => !now.some((y) => same(x, y))) : [];
      if (lost.length && now.length && there) {
        // The wrong one went. It comes back at once.
        await this.again(t.w, signal).catch(() => {});
        throw told(`The browser closed ${quoted(lost[0])} instead of ${quoted(t)}. I brought it back, and closed nothing else.`);
      }
      if (now.length && !there) {
        if (lost.length && late < 200) continue; // it is still drawing the strip
        this.keep({ name: cut(it.name), address, hidden, w: t.w });
        return { also: lost };
      }
      if ((popups() && late > 250) || late > GONE_MS) return { asks: true };
    }
    this.keep({ name: cut(it.name), address, hidden, w: { exe: t.w.exe } });
    return {};
  }

  /** Remembers what was closed, for as long as Bob runs. What goes in one turn comes back in one. */
  keep({ name, w, address = '', hidden = PRIVATE.test(w.title || '') }) {
    this.closed.push({ name, address, hwnd: w.id ?? null, exe: w.exe, hidden, at: Date.now(), turn: this.turn });
    this.closed = this.closed.slice(-20);
    if (!this.bob.running) this.at = this.now(); // after a job "undo that" is about more than a tab
  }

  /**
   * Closes a tab by what it is called, "this tab", or all that fit.
   * @param w the browser window that "this tab" is in  @param review shows a list first  @param tabs those that have been picked already
   * @param said the wish, which may tell that they know what is special about it  @param heard what was in front when they had said it
   * @returns { closed: [names], asks, note }, or null when this browser does not tell its tabs apart
   */
  async close({ name = '', w = null, browser = '', all = false, tabs = null, signal, review = null, said = '', heard = null }) {
    let strip;
    if (!tabs && name) {
      const found = await this.find(name, { browser, signal });
      if (!found.sure) return null;
      strip = found.seen;
      tabs = found.hits;
      if (!tabs.length) throw Object.assign(new Error(strip.length ? `no tab matches “${name}”` : 'the browser tabs could not be read'), { none: true, seen: strip.map((t) => t.name) });
      if (tabs.length > 1 && !all) {
        // Of empty tabs one is as good as the other.
        if (tabs.every((t) => BLANK.test(t.name))) tabs = [tabs.find((t) => t.selected && t.w.front) || tabs[0]];
        else throw Object.assign(new Error(`${tabs.length} tabs match “${name}”: ${list(tabs.slice(0, 6).map((t) => `“${short(t.name, 60)}”`))}; ask which one unless it is obvious`), { many: true, tabs });
      }
    } else if (!tabs) {
      strip = await this.read(w);
      if (!known(strip)) {
        // The bare keys will close it. What is written there would be lost just the same.
        if (w) await this.allow([{ name: cut(pageTitle(w.title || '')), selected: true, w }], [], signal, said);
        return null;
      }
      tabs = [this.here(strip, w, heard)];
    }
    strip ||= (await Promise.all([...new Set(tabs.map((t) => t.w))].map((x) => this.read(x)))).flat();
    if (tabs.length > FEW && review?.files) {
      const picked = await review.files(tabs.map((t) => ({ title: cut(t.name), detail: 'Close this tab' })), signal, 'tabs');
      if (!(picked instanceof Set) || !picked.size) throw told('Okay, they all stay open.');
      tabs = tabs.filter((t, i) => picked.has(i));
    } else if (tabs.length > FEW) {
      await this.ask(`Close ${tabs.length} tabs: ${list([...tabs.slice(0, 4).map(quoted), `${tabs.length - 4} more`])}?`, signal);
    }
    await this.allow(tabs, strip, signal, said);
    this.turn++;
    const closed = [];
    for (const t of tabs) {
      const r = await this.shut(t, { signal, fit: name && ((it) => called([it], name).length > 0) }).catch((e) => {
        if (closed.length && e.told) e.message = `Closed ${closed.length} so far. ${e.message}`;
        throw e;
      });
      if (r.asks) return { closed, asks: cut(t.name) };
      closed.push(cut(t.name));
      if (r.also?.length) return { closed, note: `${quoted(r.also[0])} closed as well. Say “reopen the tab” to have it back.` };
    }
    return { closed };
  }

  async ask(question, signal) {
    const { bob } = this;
    if (bob.running) return void (await bob.permit(question, signal));
    if (bob.settings?.get('approval') === 'always') return; // the whole of it has been asked about
    const { yes, why } = await bob.askApproval(question, { local: true });
    if (!yes) throw Object.assign(new Error('the user said no'), { refused: true, why });
  }

  /** Ctrl+Shift+T, and the tab that came with it, or null when none did. */
  async again(w, signal) {
    const { bob } = this, { input } = bob, before = await this.read(w), windows = new Set(input.listWindows().map((x) => x.id));
    await bob.bring(w.id, signal);
    await input.combo(['ctrl', 'shift', 't'], signal);
    if (!known(before)) return undefined;
    for (const end = Date.now() + NEW_MS; Date.now() < end; await sleep(30)) {
      if (signal?.aborted) throw new Aborted();
      const own = input.listWindows().find((x) => isBrowser(x) && !windows.has(x.id)) || w; // a whole window can come back
      const now = await this.read(own), came = now.find((t) => !before.some((x) => same(x, t)));
      if (came) return came;
    }
    return null;
  }

  /** Whether it is the one that was closed. It has another name until its page is there. */
  async itself(came, name, signal) {
    let it = came;
    for (const begun = Date.now(); ; await sleep(40)) {
      if (steady(it.name) === steady(name)) return true;
      const late = Date.now() - begun;
      if (late > BACK_MS || (late > 700 && !LOADING.test(it.name) && !BLANK.test(it.name))) return false;
      it = (await this.read(came.w)).find((t) => same(t, came)) || it;
      if (signal?.aborted) throw new Aborted();
    }
  }

  /**
   * Brings back what was closed last, all of it.
   * @param theirs it is the one that they closed themselves, whichever that was
   * @returns { back: [names], other }, or null when he cannot tell what came
   */
  async reopen({ w = null, signal, theirs = false } = {}) {
    const last = theirs ? null : this.closed.at(-1), list_ = this.bob.input.listWindows().filter(isBrowser);
    const at = (last && (list_.find((x) => x.id === last.hwnd) || list_.find((x) => x.exe === last.exe))) || w || list_.find((x) => x.front) || list_[0];
    if (!at) throw last?.address && !last.hidden ? Object.assign(new Error('no browser is open'), { address: last.address }) : new Error('no browser is open');
    if (!last) {
      const came = await this.again(at, signal);
      if (came === null) throw told('The browser has no closed tab to bring back.');
      if (!came) return null;
      this.closed = this.closed.filter((c) => steady(c.name) !== steady(came.name));
      return { back: [cut(came.name)] };
    }
    const turn = this.closed.filter((c) => c.turn === last.turn), back = [];
    let other = '';
    while (turn.length) {
      const c = turn.pop();
      // A private window forgets its tabs. Then only the address helps.
      const came = c.hidden ? null : await this.again(at, signal);
      if (came === undefined) return (this.closed = this.closed.filter((x) => x !== c)), null;
      let right = !!came && (await this.itself(came, c.name, signal));
      if (!right && came) other = cut(came.name);
      if (!right && c.address) right = await this.visit(at, c.address, signal).then(() => true, () => false);
      this.closed = this.closed.filter((x) => x !== c);
      if (right) back.push(c.name);
      else if (!came) throw told(c.hidden ? `“${short(c.name, 50)}” was in a private window, which keeps nothing, so I can’t bring it back.` : `The browser did not bring “${short(c.name, 50)}” back.`);
      if (other) break; // what else has been closed meanwhile is theirs
    }
    return { back, other };
  }

  /** "The tab I just closed" is theirs, and what he closed a good while ago is not what they mean either. */
  theirs(said = '') {
    const last = this.closed.at(-1);
    return !last || Date.now() - last.at > OURS_MS || /\bi\b[\w ']{0,24}\bclosed\b/i.test(said);
  }

  /** Opens an address in a new tab of this window. */
  async visit(w, address, signal) {
    await this.bob.bring(w.id, signal);
    await this.fresh({ signal });
    await typeInto(this.bob, `${/^[a-z][\w+.-]*:/i.test(address) ? '' : 'https://'}${address}\n`, { signal, expect: { kind: 'address', keys: 'ctrl+t' } });
  }

  /** A new tab, which is there once an empty bar has the cursor. */
  async fresh({ signal } = {}) {
    const { bob } = this, { input, uia } = bob;
    await input.combo(['ctrl', 't'], signal);
    if (!uia.focused || uia.ready === false) return;
    const w = input.listWindows().find((x) => x.front);
    for (const begun = Date.now(); w && isBrowser(w); await sleep(20)) {
      const now = await uia.focused({ value: true, most: 300, where: true });
      if (signal?.aborted) throw new Aborted();
      if (!now || now.inPage === undefined || rightField({ kind: 'address', fresh: true }, now, w)) return;
      if (Date.now() - begun < 300) continue;
      // Some pages for new tabs keep the cursor for themselves.
      const strip = await this.read(w), shown = strip.find((t) => t.selected);
      if (!shown || BLANK.test(shown.name)) return;
      if (Date.now() - begun > NEW_MS) throw told('The browser did not open a new tab.');
    }
  }
}

/** One for each Bob, so that what was closed in a job can be brought back by a word afterwards. */
const sure = (bob) => (bob.sureTabs ||= new SureTabs(bob));

/** What is told when it is over, as a step of the instant lane keeps it. */
function tellOf(r) {
  if (r.asks) return { leftOpen: true, note: `The tab “${short(r.asks, 50)}” is still open, because the page wants to know something first. Have a look.` };
  const n = r.closed.length, note = n === 1 ? `Closed “${short(shownAs(r.closed[0]), 50)}”` : `Closed ${n} tabs`;
  return r.note ? { leftOpen: true, note: `${note}. ${r.note}` } : { note };
}

const KEYS = { 'ctrl+w': 'close', 'ctrl+f4': 'close', 'ctrl+t': 'open', 'ctrl+shift+t': 'reopen' };

/**
 * A step of the instant lane: "close this tab", "close the invoice tab", "a new tab", "bring the tab back". It writes
 * into the step what is to be told. A question or a no from the browser ends the request there.
 * @param w the browser window in front  @returns false when it is no matter of tabs
 */
async function tabStep(talk, step, w, signal, still = () => {}) {
  const bob = talk.agent, tabs = sure(bob), { said } = tabs, keys = step.combo?.split('+'), act = step.kind === 'tab' ? step.act : KEYS[step.combo];
  if (!['close', 'open', 'reopen'].includes(act) || (keys && (!w || !isBrowser(w)))) return false;
  if (keys) await bob.vet({ op: 'key', combos: [keys] }, signal);
  still();
  try {
    if (act === 'open') await tabs.fresh({ signal });
    else if (act === 'reopen') {
      const r = await tabs.reopen({ w, signal, theirs: tabs.theirs(said) });
      if (r?.back.length) step.note = r.other ? `That brought back “${short(r.other, 50)}”, so I opened “${short(r.back[0], 50)}” again as well` : r.back.length > 1 ? `Brought ${r.back.length} tabs back` : `Reopened “${short(shownAs(r.back[0]), 50)}”`;
      else if (r?.other) Object.assign(step, { leftOpen: true, note: `The browser brought back “${short(r.other, 50)}”, which is not the one I closed last.` });
    } else {
      const r = await tabs.close({ name: step.name, w, signal, said, heard: tabs.heard });
      if (!r && !keys) return false; // by its name it is looked for the older way
      if (r) Object.assign(step, tellOf(r));
      else await bob.input.combo(keys, signal);
    }
  } catch (e) {
    still();
    if (e.many) Object.assign(step, { leftOpen: true, note: tabs.asks('close', `“${step.name}”`, e.tabs) });
    else if (e.told) Object.assign(step, { leftOpen: true, note: e.message });
    else throw e;
  }
  if (step.leftOpen) step.answer = step.note;
  if (keys) keyed(bob, keys);
  return true;
}

/** "Go to the video tab", and two fit: he asks which. With more to do after it that is for the model, or the rest would be lost. */
async function whichTab(talk, step) {
  const tabs = sure(talk.agent), rest = tabs.said.toLowerCase().replace(step.name.toLowerCase(), '');
  if (step.orOpen || /[,;]|\b(?:and|then)\b/.test(rest)) return false;
  const found = await tabs.find(step.name);
  if (!found.sure || found.hits.length < 2) return false;
  const note = tabs.asks('go', `“${step.name}”`, found.hits);
  return Object.assign(step, { leftOpen: true, note, answer: note });
}

/**
 * The same keys in a job, where the model has seen the window a while ago.
 * @returns false when the bare keys have to do
 */
async function tabKey(bob, combo, { signal, notes = [] }) {
  const tabs = sure(bob), act = KEYS[combo.join('+').toLowerCase()], w = bob.input.listWindows().find((x) => x.front), said = String(bob.request || '');
  if (!w || !isBrowser(w) || !['close', 'reopen'].includes(act)) return false;
  if (act === 'reopen') {
    const r = await tabs.reopen({ w, signal, theirs: tabs.theirs(said) });
    if (r) notes.push(r.back.length ? `Brought back ${list(r.back.map((n) => `“${short(n, 60)}”`))}.` : `The browser brought back “${short(r.other, 60)}”.`);
    return true;
  }
  // They have named a tab, and another one is in front.
  const wish = said.split(/[,;.]\s|\b(?:and|then)\b/).map(closing).find(Boolean), strip = wish?.name && !wish.all ? await tabs.read(w) : [];
  if (known(strip)) {
    const hits = called(strip, wish.name), shown = strip.find((t) => t.selected);
    if (hits.length && !hits.includes(shown)) throw Object.assign(new Error(`the tab in front is “${short(shown.name, 60)}” and not the one they named, so nothing was closed; \`tab close ${short(hits[0].name, 60)}\` closes that`), { missing: true });
  }
  const r = await tabs.close({ w, signal, said });
  if (r) notes.push(`${tellOf(r).note}.`.replace(/\.\.$/, '.'));
  return !!r;
}

module.exports = { SureTabs, sure, tabStep, whichTab, tabKey, tellOf, called, known, FEW, BLANK, quoted, list, steady, told, shownAs };
