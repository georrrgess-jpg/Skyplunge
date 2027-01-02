'use strict';
const path = require('path');
const { Worker } = require('worker_threads');
const { sign, leave, known } = require('./leave');
const { ADDRESS, SEARCHES, Outline, PRESSABLE, pick, stateOf } = require('./outline');
const { nameOf } = require('./icons');
const privateView = require('./private-view');
const { isProtected, version } = privateView;
const visible = (ids) => privateView.active() ? ids.filter((id) => !isProtected(id)) : ids;

// Also worth clicking when they carry the name asked for: check box, combo box, edit box,
// list item, radio button, tab, text, tree item, picture, group and custom parts of web pages.
const CLICKABLE = new Set([...PRESSABLE, 50002, 50003, 50004, 50007, 50013, 50019, 50020, 50024, 50006, 50025, 50026]);

const TELLS = / - (?:High memory usage|Memory usage|Inactive tab|Audio playing|Audio muted|Part of (?:unnamed )?group|(?:Camera|Microphone)[\w ]* recording|(?:Tab|Desktop) content shared|Playing picture-in-picture)\b.*$/i; // what a browser says of a tab behind its title
const BROWSER = /^(?:chrome|msedge|firefox|brave|opera|vivaldi|arc)$/;
const OUTLINE_MS = 250; // what a step will wait for the list of things on screen
const LONG_MS = 1000; // whoever waits this long wants the list even from a program that is slow to give it
const REST_MS = 8000; // how long such a program is left alone, and twice that when it is slow again
const HUGE_MS = 8000; // so long a page that was huge a moment ago is taken for huge still
const TRUTH_MS = 40; // a browser that was asked what lies at a point has gone and looked by then
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Keep the identity Windows supplied through the last point check and the direct action. Never send a field's value.
function bare({ name, own, type, x, y, w, h, origin, layer, tree, automationId, url, help, check, direct, key, keys }) {
  const target = { name: own ?? name, type, x, y, w, h };
  if (!direct && key) target.key = key;
  if (!direct && keys) target.keys = keys;
  return Object.assign(target, layer && { layer }, tree && { tree }, origin && { origin }, automationId && { automationId }, url && { url }, help && { help }, check && { check }, direct && { direct: true });
}

// What is pressed from the inside. Lists, trees and boxes for text stay with the mouse, as programs do more there than they tell.
const QUIET = new Set([50000, 50002, 50005, 50011, 50013, 50019, 50031]);
const WINDOW = 50032, MENU = 50011; // the kind of a whole window, and of an entry of a menu

class Uia {
  // A number can be used without a fresh outline. Retire both caches across
  // a private page visit, even if nobody asked for them during the visit.
  get seen() { return isProtected(this._seen?.hwnd, this.seenAt) ? null : this._seen; }
  set seen(list) {
    this._seen = isProtected(list?.hwnd) ? null : list;
    this.seenAt = version();
  }
  get numbered() { return isProtected(this._numbered?.hwnd, this.numberedAt) ? null : this._numbered; }
  set numbered(list) {
    this._numbered = isProtected(list?.hwnd) ? null : list;
    this.numberedAt = version();
  }

  /**
   * There are three workers, as each does one thing at a time: this one for the
   * safety checks, `scout` for searches and reading, `lister` for outlines.
   * So none of them queues behind something slower.
   * @param slow true for the other two
   */
  constructor({ slow = false, native = process.platform === 'win32' } = {}) {
    this.toldTabs = new Set(); // windows that have told their tabs before
    this.pending = new Map();
    this.next = 1;
    this.ready = false;
    this.scout = slow ? this : new Uia({ slow: true, native });
    this.lister = slow ? this : new Uia({ slow: true, native });
    this.changed = () => 0; // when Bob last did something, after which what was seen may no longer be true; set by the agent
    this.quiet = native; // whether things are pressed and filled in without the mouse where that works
    this.desk = native ? require('./input/win32') : null; // knows windows and their menus
    if (native) this.spawn();
  }

  make(stop) {
    const worker = new Worker(path.join(__dirname, 'uia-worker.js'), { workerData: { stop } });
    return known(worker, () => leave(worker, stop));
  }

  spawn() {
    this.ready = false;
    const stop = sign(), worker = this.make(stop);
    this.worker = worker;
    worker.stop = stop;
    worker.on('message', (m) => {
      if (m.id === undefined) {
        if (this.worker === worker) this.ready = m.ready;
        return;
      }
      this.pending.get(m.id)?.answer(m.result);
    });
    worker.on('error', (e) => console.error('UI Automation is unavailable:', e.message));
    worker.on('exit', () => this.worker === worker && this.fell(worker));
    worker.unref();
  }

  /** Without it he would not know a button by its name until the next start. */
  fell(worker) {
    this.ready = false;
    this.unanswered(worker);
    this.falls = [...(this.falls || []).filter((at) => Date.now() - at < 60e3), Date.now()];
    setTimeout(() => this.worker === worker && this.spawn(), this.falls.length > 3 ? 30e3 : 100).unref();
  }

  unanswered(worker) {
    for (const p of [...this.pending.values()]) if (p.worker === worker) p.answer(null);
  }

  /** Lets go of a worker and of all that it was asked. */
  leave(worker) {
    if (!worker) return;
    leave(worker, worker.stop);
    this.unanswered(worker);
  }

  ask(msg, timeout = 180) {
    if (!this.ready || msg.hwnds?.length === 0) return Promise.resolve(null);
    // All three workers pass here, including background reads. A window
    // specified by handle is independent of which one has the keyboard.
    const since = version(), follows = privateView.follows(msg.kind);
    const blocked = () => {
      const skip = (h) => isProtected(h, since);
      return skip(msg.hwnd) || msg.hwnds?.some(skip) || msg.popups?.some(skip) ||
        (follows && (since !== version() || (privateView.active() && privateView.blockedAt(msg, this.desk, skip))));
    };
    if (blocked()) return Promise.resolve(null);
    return new Promise((resolve) => {
      const id = this.next++, { worker } = this;
      const answer = (r) => {
        clearTimeout(timer);
        this.pending.delete(id);
        resolve(r && blocked() ? null : r);
      };
      const timer = setTimeout(() => {
        answer(null);
        if (this.worker !== worker) return; // there is a fresh one already
        // A hung app is blocking the worker. Start a new one; the old one ends once it gets free.
        this.spawn();
        this.leave(worker);
      }, timeout);
      this.pending.set(id, { worker, answer });
      const excluded = follows && privateView.active() && privateView.handles();
      worker.postMessage({ id, ...msg, ...(excluded && { excluded }) });
    });
  }

  /** For the safety checks: a worker that is restarting gets a moment, and a check that got no answer a second try. */
  async sure(msg) {
    for (let i = 0; i < 2; i++) {
      for (let k = 0; k < 20 && this.worker && !this.ready; k++) await sleep(25);
      const r = await this.ask(msg);
      if (r || !this.worker) return r;
    }
    return null;
  }

  /**
   * What is at a physical pixel: { name, type, x, y, w, h, button?, mine? }, or null. Asking twice at once costs one answer.
   * @param target what should be there; `mine` then says whether what is there is that or a part of it
   */
  at(x, y, target = null) {
    const spot = `${Math.round(x)},${Math.round(y)}`;
    if (this.looking?.spot !== spot || (target && this.looking.target !== target)) {
      const answer = this.sure({ kind: 'point', x: Math.round(x), y: Math.round(y), ...(target ? { target: bare(target) } : {}) });
      const looking = (this.looking = { spot, target, answer });
      const forget = () => this.looking === looking && (this.looking = null);
      answer.then(forget, forget);
    }
    return this.looking.answer;
  }

  /** The same for whoever relies on it: where the first answer is only a guess, the one to a second question counts. */
  async lookAt(x, y, target = null, { strict = false } = {}) {
    const asked = Date.now(), first = await this.at(x, y, target);
    if (!first?.guess) return first;
    const remaining = TRUTH_MS - (Date.now() - asked);
    if (remaining > 0) await sleep(remaining); // a zero-delay timer still costs a scheduling tick on Windows
    const confirmed = await this.at(x, y, target);
    return confirmed || (strict ? null : first);
  }

  /** Whether what `at` told of is only what `target` is in, as this program doesn't look any closer. */
  around(x, y, target) {
    return this.scout.ask({ kind: 'around', x: Math.round(x), y: Math.round(y), target: bare(target) }, 1500);
  }

  /** What lies at a point, with the text and the selection there: see `under` in ./uia-worker.js. */
  async under(x, y, patience = 700) {
    const ask = () => this.scout.ask({ kind: 'under', x: Math.round(x), y: Math.round(y) }, patience), first = await ask();
    // A browser makes its page known only after the first question.
    if (first && !first.error && !(first.el?.type === 50030 || (first.el?.type === 50033 && !first.el.name))) return first;
    if (!first || first.error || first.line) return first?.error ? null : first;
    await sleep(TRUTH_MS);
    return (await ask()) || first;
  }

  /** At which of these points `target` is what a click would go to: a list of true and false, or null when nobody can say that for many at once. */
  async bare(target, points) {
    const r = await this.scout.ask({ kind: 'bare', target: bare(target), points }, 1500);
    return !r || r.guess ? null : r.mine;
  }

  /** Name of the pressable thing at a physical pixel, or '' */
  async nameAt(x, y) {
    const r = await this.lookAt(x, y);
    return (r && (PRESSABLE.has(r.type) ? r.name : r.button)) || '';
  }

  /** Name of the focused thing if Enter would press it, or '' */
  async focusedName() {
    const r = await this.sure({ kind: 'focus' });
    return r && PRESSABLE.has(r.type) ? r.name || '' : '';
  }

  /** Browser tabs, or [] when they can't be read in time. */
  async tabs(hwnd, info, { identity = false, contextUntil = 0 } = {}) {
    if (isProtected(hwnd)) return [];
    const bottom = info.y + 64 * info.scale;
    // Chrome tells more than the title there.
    const clean = (tabs) => tabs.map((t) => ({ ...t, ...(identity && TELLS.test(t.name) && { says: t.name.slice(t.name.search(TELLS) + 3) }), name: t.name.replace(TELLS, '') }));
    // A timed-out request still occupies the scout. For optional context only,
    // share the lister's work so a named press can go straight to the scout.
    const taking = this.taking?.hwnd === hwnd ? this.taking : this.running;
    if (contextUntil && !identity && taking?.hwnd === hwnd && taking.answer && taking.at > this.changed()) {
      const since = version(), outline = await taking.answer;
      if (isProtected(hwnd, since) || taking.at <= this.changed()) return [];
      if (outline?.hwnd === hwnd && outline.at > this.changed()) {
        const strip = outline.spots.filter((r) => r.type === 50019 && !r.front && r.name && r.w > 12 && r.y + r.h / 2 <= bottom);
        if (strip.length) return clean(strip.map(({ name, x, y }) => ({ name, x, y })));
      }
      if (Date.now() >= contextUntil) return [];
    }
    const ask = (ms) => this.scout.ask({ kind: 'tabs', hwnd, bottom, identity }, ms);
    let r = await ask(this.running?.hwnd === hwnd ? 2500 : 900); // as in find()
    // A browser begins to tell what is in it only once it is asked, and the first time that takes a while.
    // Until then it may well answer at once that there are none, so it is asked for a little while.
    for (const end = Date.now() + 1500; !contextUntil && !r?.length && !this.toldTabs.has(hwnd); await new Promise((go) => setTimeout(go, 60))) {
      r = await ask(2500);
      if (r?.length || Date.now() > end) break;
    }
    if (r?.length) this.toldTabs.add(hwnd);
    if (identity) return Array.isArray(r) ? r : [];
    return Array.isArray(r) ? clean(r) : [];
  }

  /** Only the Close button inside this exact tab. Never send keys to whichever tab has focus. @param background it need not be the one that is shown */
  async closeTab(hwnd, info, { runtime, name, says = '', background = false }, signal) {
    if (!runtime || !name || signal?.aborted) return false;
    const stop = sign(), cancel = () => Atomics.store(stop, 0, 1);
    signal?.addEventListener('abort', cancel, { once: true });
    try {
      return await this.scout.ask({ kind: 'closeTab', hwnd, bottom: info.y + 64 * info.scale, runtime, name: says ? `${name} - ${says}` : name, stop, ...(background && { background }) }, 1600) === true;
    } finally {
      cancel(); // don't act on a late answer, even if Windows was stuck
      signal?.removeEventListener('abort', cancel);
    }
  }

  /** What the bar of a browser shows, and whether it is a private window: { address, hidden }. Null when it does not say. */
  address(hwnd, info, { privacy = false, aside = false } = {}) {
    if (privacy) return this.scout.ask({ kind: 'address', hwnd, top: info.y, privacy: true }, 2500);
    const ask = { kind: 'address', hwnd, bottom: info.y + 130 * info.scale };
    // On a huge page this takes a second. What nobody waits for lines up behind the list, so that a press by name need not.
    return aside ? this.lister.ask(ask, 6000) : this.scout.ask(ask, 2500);
  }

  /** Paperwork discovery or one reviewed change. A queued or stalled job
   * must see cancellation inside the worker, before calling SetValue. */
  async webForm({ hwnd, pid, exe }, change, { signal } = {}) {
    if (!hwnd || !pid || !BROWSER.test(exe) || signal?.aborted || isProtected(hwnd) || (change && !this.quiet)) return null;
    const stop = sign(), timeout = 5000;
    // Bit 0 cancels a pending job. Bit 1 records that Windows may already
    // have received the write, including when its reply goes missing.
    let cancel, result;
    const cancelled = new Promise((resolve) => { cancel = () => { Atomics.or(stop, 0, 1); resolve(null); }; });
    signal?.addEventListener('abort', cancel, { once: true });
    try {
      const task = { kind: 'webForm', hwnd, pid, exe, change, stop, until: Date.now() + timeout };
      const ask = () => Promise.race([this.scout.ask(task, Math.max(1, task.until - Date.now())), cancelled]);
      result = await ask();
      // Chrome can expose its document a little after the very first UIA
      // request. Only an empty document list can ask for more time, and
      // only during discovery. Never repeat a change, even after a timeout.
      for (let i = 0; i < 5 && !change && result === 'loading' && Date.now() < task.until; i++) {
        await Promise.race([sleep(100), cancelled]);
        if (signal?.aborted) return null;
        result = await ask();
      }
    } catch {
      result = null;
    } finally {
      cancel();
      signal?.removeEventListener('abort', cancel);
    }
    if (change && result !== 'filled' && (Atomics.load(stop, 0) & 2)) return 'uncertain';
    return result === 'loading' ? null : result;
  }

  /**
   * Everything on screen in a window that one can press or type in, as an
   * Outline: { items: [{ id, name, type, x, y, w, h, value?, on?, focused? }], text(shot, toShot) },
   * x and y being the middle in physical pixels. What a dialog or menu holds comes first.
   * @param words also what is only to be read, whatever the size of the window
   * @param patience how long to wait, in ms. A program known to be slow is waited for only from LONG_MS on
   * @returns null when the program does not say so in time, which must never hold anything up
   */
  async outline(hwnd, { max = 120, patience = OUTLINE_MS, words = false } = {}) {
    if (!this.lister.ready || !hwnd || isProtected(hwnd) || (patience < LONG_MS && this.slow(hwnd))) return null;
    // A page with more than fits into a list takes as long the next time. Whoever would give up before that need not wait at all.
    const { huge } = this;
    if (huge?.hwnd === hwnd && patience < Math.min(huge.ms, LONG_MS) && Date.now() - huge.at < HUGE_MS) return null;
    // A queued read may grow before it starts. Once Windows is looking, a
    // 120-item sample cannot answer a 300-item lookup, or supply plain text
    // it wasn't asked for. Never share a document read with a control read.
    const pending = this.taking, compatible = pending?.hwnd === hwnd && pending.words === words && pending.at > this.changed();
    if (compatible && pending.at === Infinity) pending.max = Math.max(max, pending.max);
    if (!compatible || pending.max < max) {
      const before = pending?.answer, taking = (this.taking = { hwnd, at: Infinity, max, words });
      // It begins once the one before it is done, so that waiting for that is not held against this window.
      const begin = () => ((taking.at = Date.now()), (this.running = taking), this.takeOutline(hwnd, taking.max, words));
      taking.answer = Promise.resolve(before).then(begin).catch((e) => void console.error('No outline:', e.message));
      taking.answer.then(() => {
        if (this.taking === taking) this.taking = null;
        if (this.running === taking) this.running = null;
      });
    }
    let timer;
    try {
      return await Promise.race([this.taking.answer, new Promise((resolve) => { timer = setTimeout(resolve, patience, null); })]);
    } finally {
      clearTimeout(timer);
    }
  }

  /** Whether a window has just been slow to say what is in it, or is being so right now. */
  slow(hwnd) {
    const { heavy, running } = this; // the one being made, which need not be the one last asked for
    return (heavy?.hwnd === hwnd && Date.now() < heavy.until) || (running?.hwnd === hwnd && Date.now() - running.at > 1.6 * OUTLINE_MS);
  }

  async takeOutline(hwnd, max, all = false) {
    if (!this.lister.ready || isProtected(hwnd)) return null;
    const at = Date.now(), { desk } = this, since = version();
    const box = desk.windowInfo(hwnd), exe = desk.exeOfWindow(hwnd), browser = BROWSER.test(exe);
    const raw = await this.lister.ask({
      kind: 'outline',
      hwnd,
      popups: visible(desk.popupsOver(hwnd)),
      words: all || !browser && (box.width * box.height) / box.scale ** 2 < 6e5, // a message box means little without its words
      rows: exe !== 'excel', // each cell is one; `cell` is for those
    }, 2500);
    if (isProtected(hwnd, since)) return null;
    const rest = Date.now() - at < 800 ? 0 : this.heavy?.hwnd === hwnd ? Math.min(60000, this.heavy.rest * 2) : REST_MS;
    this.heavy = rest ? { hwnd, rest, until: Date.now() + rest } : null;
    if (!Array.isArray(raw)) return null;
    const outline = new Outline(raw, { hwnd, at, box, browser, max, docs: all, onShown: (o) => (this.numbered = o) }).adopt(this.numbered);
    const ms = Date.now() - at;
    if (outline.items.length >= max && ms > 400) this.huge = { hwnd, ms, at: Date.now() };
    else if (this.huge?.hwnd === hwnd) this.huge = null;
    // A browser gets its pages ready for this only once it is asked. Until then there are just its own buttons.
    if (browser && !outline.items.some((r) => !r.frame)) return null;
    if (!(this.seen?.at > at)) this.seen = outline;
    return outline;
  }

  // A local, exact lookup. Neither reuse the model's sampled outline nor
  // populate it with the labels read for this request. popupsOver is in
  // Z order. An inaccessible top window is a stop, never a way through.
  async controls(hwnd, { act, role, label, scope }, { patience = 1300 } = {}) {
    const { desk } = this, since = version();
    const blocked = (id) => !id || isProtected(id, since) || desk.ownWindow?.(id);
    if (blocked(hwnd)) return null;
    const popups = desk.popupsOver(hwnd), top = popups[0] || hwnd, exe = desk.exeOfWindow(hwnd);
    if (popups.some(blocked)) return null;
    const box = desk.windowInfo(top), browser = BROWSER.test(exe);
    const found = await this.scout.ask({ kind: 'controls', hwnd, popups, rows: exe !== 'excel', most: 1200,
      box, browser, ask: { act, role, label, scope } }, patience);
    if (!found || blocked(hwnd) || popups.some(blocked) || String(desk.popupsOver(hwnd)[0] || hwnd) !== String(top)) return null;
    if (found.problem) return found;
    if (!Array.isArray(found.items) || found.items.some((r) => String(r.layer || hwnd) !== String(top))) return null;
    return found;
  }

  /** All there is in a window with everything written around it, however much that is, for telling things of one name apart. Null when it does not say. */
  async surroundings(hwnd, { patience = 1500, most = 900, privacy = false } = {}) {
    if (isProtected(hwnd)) return null;
    const { desk } = this, at = Date.now(), exe = desk.exeOfWindow(hwnd), since = version();
    // Guard needs page words and password markers, never the box contents,
    // address bar, browser history, or an actionable numbered outline.
    if (privacy) {
      if (!BROWSER.test(exe) || desk.popupsOver(hwnd).length) return null;
      const items = await this.scout.ask({ kind: 'outline', hwnd, popups: [], most: 2000, privacy: true, pageOnly: true }, patience);
      return Array.isArray(items) && !isProtected(hwnd, since) ? { items } : null;
    }
    const raw = await this.scout.ask({ kind: 'outline', hwnd, popups: visible(desk.popupsOver(hwnd)), words: true, rows: exe !== 'excel', most: 2000, urls: true }, this.running?.hwnd === hwnd ? 4000 : patience);
    if (!Array.isArray(raw) || isProtected(hwnd, since)) return null;
    return Object.assign(new Outline(raw, { hwnd, at, box: desk.windowInfo(hwnd), browser: BROWSER.test(exe), max: most }), { wide: true });
  }

  /**
   * What there is to choose from in the menus, ribbons, lists and trees of a window right now, see menus/walk.js: with what
   * is greyed out (`off`), what is further down (`away`), and the keys it goes by.
   * @param over only what lies on top, if anything does  @param far also what is out of view in a page or a list
   * @returns the things as they were found, in no order, or null when the program does not say
   */
  async level(hwnd, { over = false, far = false, patience = 1500 } = {}) {
    if (isProtected(hwnd)) return null;
    const popups = this.layers(hwnd).slice(0, -1), all = await this.lister.ask({ kind: 'level', hwnd, popups, over, far }, patience);
    if (!Array.isArray(all)) return null;
    const came = new Set(this.arrived(hwnd).map(Number)), full = new Set(all.map((r) => r.layer));
    const boxes = all.some((r) => r.away && r.type === MENU) ? popups.map((h) => ({ h: Number(h), box: this.desk.frame?.(h) })).filter((p) => p.box) : [];
    const within = (r, { x, y, w, h }) => r.x > x && r.x < x + w && r.y > y && r.y < y + h;
    return all.map((r) => {
      // A ribbon or overflow button can expose only its tooltip or ID.
      // Keep its actual UIA name for the point and invocation checks.
      if (!r.name.trim() && [MENU, 50000, 50031, 50019].includes(r.type)) {
        const name = nameOf({ help: r.help, own: r.automationId });
        if (name) r = { ...r, own: r.name, name };
      }
      // Some programs tell of the entries of an open menu under the menu bar, or say that they are out of view while they
      // are in plain sight. Where the menu lies is not a matter of what they say.
      const on = r.type === MENU && r.away && boxes.find((p) => (r.front ? p.h === r.layer : came.has(p.h) && !full.has(p.h)) && within(r, p.box));
      if (on) {
        const { away: _, ...seen } = r;
        if (!r.front) seen.tree = Number(hwnd); // it lies in the menu, but only the window under it can find it again
        r = { ...seen, front: true, layer: on.h };
      }
      const { toggle: _, selected: __, value: ___, open, ...rest } = r;
      return { ...rest, ...stateOf(r), open: [0, 1, 2].includes(open) ? open > 0 : undefined }; // undefined: nothing opens behind it
    });
  }

  /** Makes the one of this name in a long list that has only made what is in view. @returns whether it is there now */
  async realise(hwnd, name) {
    return (await this.scout.ask({ kind: 'realise', hwnds: this.layers(hwnd), name }, 1500)) === true;
  }

  /** The windows to search: menus and lists that lie on top first. */
  layers(hwnd) {
    if (isProtected(hwnd)) return [];
    const over = this.desk?.popupsOver(hwnd) || [], known = new Set(over.map(Number));
    return visible([...over, ...this.arrived(hwnd).filter((h) => !known.has(Number(h))), hwnd]);
  }

  /** From here on each window of this program that comes up belongs on top of this one, whatever kind it is. @param hwnd null to stop that */
  watchFor(hwnd) {
    this.watch = hwnd && !isProtected(hwnd) ? { hwnd, stood: new Set((this.desk?.siblings?.(hwnd) || []).map(Number)) } : null;
  }

  /** The windows that have come up since `watchFor`. */
  arrived(hwnd) {
    const { watch } = this;
    if (!watch || String(watch.hwnd) !== String(hwnd)) return [];
    const now = this.desk?.siblings?.(hwnd) || [], here = new Set(now.map(Number));
    for (const h of watch.stood) if (!here.has(h)) watch.stood.delete(h); // a menu that comes back may well be the same window
    return now.filter((h) => !watch.stood.has(Number(h)));
  }

  /**
   * The thing in a window that goes by one of these names, tried in order. Part
   * of a name counts by the same rules as in an outline: whole words, and
   * nothing that turns the meaning round, so "Save" is never "Don't save".
   * @param types only things of these kinds
   * @returns the one match with its state, as in an outline, null when there is none, or { many: n } when it isn't clear which.
   *          One with `away` set has to be scrolled to first; `near` when only a part of its name fits.
   */
  async find(hwnd, names, { exact = false, types = null } = {}) {
    const all = await this.scout.ask({ kind: 'named', hwnds: this.layers(hwnd), names, partly: !exact }, this.running?.hwnd === hwnd ? 4000 : 1500); // a program that is busy listing all it holds answers this after that
    if (!Array.isArray(all)) return null;
    // "Search" is half the name of the address bar, and never the page's own search.
    const search = names.some((n) => SEARCHES.test(n.trim()));
    for (const partly of exact ? [false] : [false, true]) {
      for (const away of [false, true]) {
        // Half a name is only good enough for a real button.
        const able = types || (partly ? PRESSABLE : CLICKABLE);
        const hit = pick(all.filter((e) => !!e.away === away && able.has(e.type) && !(search && ADDRESS.test((e.name || '').trim()))), names, { exact: !partly });
        if (hit?.many) return { many: hit.many.length, wanted: hit.wanted };
        if (!hit) continue;
        const { value, toggle, selected, open, ...rest } = hit.item;
        return { ...rest, ...stateOf(hit.item), wanted: hit.wanted, ...(hit.near ? { near: true } : {}) };
      }
    }
    return null;
  }

  /** Whether anything in view carries one of these texts, whatever kind of thing it is. */
  async sees(hwnd, names) {
    const all = await this.scout.ask({ kind: 'named', hwnds: this.layers(hwnd), names, partly: true }, 1500);
    return Array.isArray(all) && all.some((e) => !e.away);
  }

  /**
   * Does something to one thing without the mouse.
   * @param how 'scroll' to bring it into view, 'focus' to put the cursor in it, 'press' when the mouse can't get at it, 'open' and 'close' for
   *   what is behind a menu, a drop-down, a branch of a tree or a page of a ribbon
   * @returns how it was done, '' when it can't, null when the program does not answer, as it may have opened a dialog
   */
  act(hwnd, target, how) {
    return this.scout.ask({ kind: 'act', hwnds: this.layers(hwnd), target: bare(target), how }, 1500);
  }

  // --- without mouse, keyboard or focus --------------------------------------------------------
  // `hwnd` may be any window, also one that lies behind others or on another monitor. It is not activated, and
  // what is in front keeps the keyboard and its open menus. Each says how it went:
  //   { quiet: true, … }                  done, and nobody noticed
  //   { needsMouse: true, x, y, why }     nothing has happened; it takes a real click there

  /** Whether something like this can be pressed from the inside at all. */
  canPress(target) {
    return this.quiet && QUIET.has(target.type);
  }

  /**
   * Presses a button, link, tab, menu item, check box or radio button.
   * @param target one that `find` or `outline` told of
   * @returns as above, with `sure: false` when the program does not show whether it took, or has not answered yet
   */
  async pressIn(hwnd, target) {
    const mouse = (why) => ({ needsMouse: true, x: target.x, y: target.y, why });
    if (!this.canPress(target)) return mouse('it is not the kind of thing that can be pressed from the inside');
    if (!this.scout.ready) return mouse('Windows does not answer');
    const r = await this.scout.ask({ kind: 'press', hwnds: this.layers(hwnd), target: bare(target) }, 1500);
    if (r?.moved) return { moved: true }; // Windows answered without pressing anything
    // Some programs only answer once the dialog that they have opened is closed again.
    if (!r) return { quiet: true, way: '', sure: false };
    if (r.error || !r.way || r.took === false) return mouse(r.way ? 'it did nothing' : 'it can’t be pressed from the inside');
    return { quiet: true, way: r.way, sure: r.took === true };
  }

  /** Replaces what is in a text box. @param add puts it behind what is there instead  @returns as above, with `was`, the text from before; or { password: true }, and then nothing was touched */
  async setIn(hwnd, target, text, { add = false } = {}) {
    const mouse = (why) => ({ needsMouse: true, x: target.x, y: target.y, why });
    if (target.password) return { password: true };
    if (!this.quiet || !this.scout.ready) return mouse('Windows does not answer');
    const r = await this.scout.ask({ kind: 'put', hwnds: this.layers(hwnd), target: bare(target), text, ...(add ? { add } : {}) }, 1500);
    if (r?.password) return { password: true };
    return r?.took ? { quiet: true, was: r.was, ...(add ? { value: r.value } : {}) } : { ...mouse(r?.readonly ? 'it does not take text that way' : 'it did not take the text'), ...(r && r.value !== r.was ? { was: r.was, value: r.value } : {}) };
  }

  /** Where a slider stands and from where to where it goes, and with `to` moves it there. @returns { was, value, min, max, step, fixed }, or null */
  async slider(hwnd, target, to) {
    const r = await this.scout.ask({ kind: 'slide', hwnds: this.layers(hwnd), target: bare(target), ...(to === undefined ? {} : { to }) }, 1500);
    return r && !r.error && r.max > r.min ? r : null;
  }

  /** Scrolls what is at a place in physical pixels, by so many of them; more than none is down. @returns as above, with { from, to } in percent */
  async scrollIn(hwnd, { x, y }, by) {
    const r = this.quiet ? await this.scout.ask({ kind: 'scroll', hwnd, x, y, by }, 1500) : null;
    return r && !r.error ? { quiet: true, ...r } : { needsMouse: true, x, y, why: 'it can’t be scrolled from the inside' };
  }

  // A discovery read deliberately bypasses the general outline and all its
  // caches. The worker never asks for document text, URLs or field values.
  async programMap({ hwnd, pid }, { parent = 0, step, cancelled, manual = false } = {}) {
    const { desk } = this, since = version();
    const valid = () => hwnd > 0 && pid > 0 && !isProtected(hwnd,since) && !isProtected(parent,since) &&
      Number(desk.foreground()) === hwnd && desk.pidOf(hwnd) === pid && !desk.ownWindow(hwnd) && !desk.outOfReach(hwnd);
    if (!valid() || (step && (!this.quiet || !cancelled))) return null;
    const popups = desk.popupsOver(hwnd).map(Number);
    if (popups.length > 1 || popups.some((x) => isProtected(x))) return null;
    const timeout = 2200;
    const result = await this.lister.ask({ kind:'programMap', hwnd, pid, parent, popups, step, cancelled,
      manual:manual === true && !step && !parent && !popups.length, until:Date.now() + timeout - 150 }, timeout);
    // An information dialog may now own the foreground. The caller must
    // establish its ownership independently before doing anything else.
    if (!result || result.error || (step?.how !== 'info' && !valid())) return null;
    return result;
  }

  /** Everything in a window with exactly one of these names, in view or not, with its state. */
  async called(hwnd, names) {
    const all = await this.scout.ask({ kind: 'named', hwnds: [hwnd], names, partly: false }, 1500);
    return Array.isArray(all) ? all : [];
  }

  /** What in a window leads to an address with one of these words in it: [{ name, id, url }]. `id` is what the page itself calls it. */
  async links(hwnd, words) {
    const all = await this.scout.ask({ kind: 'links', hwnd, words }, 2500);
    return Array.isArray(all) ? all : [];
  }

  /**
   * The text of a page, document or terminal, or '' when the program doesn't share it.
   * @param page it is a browser: only what the page says counts, never what stands in the address bar
   */
  async text(hwnd, { tail = false, page = false } = {}) {
    if (isProtected(hwnd)) return '';
    const since = version();
    const r = await this.scout.ask({ kind: 'text', hwnd, tail, page }, 3000);
    if (isProtected(hwnd, since)) return '';
    return typeof r === 'string' ? r.replace(/\ufffc/g, '').replace(/\r\n?/g, '\n').replace(/[ \t\u00a0]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim() : '';
  }

  /**
   * What a window looks like, also while others lie over it: { w, h, bits, area }, or null.
   * @param area the part of the screen; without it the whole window
   */
  async picture(hwnd, width = 640, area = this.desk?.frame(hwnd), expected) {
    if (!area || area.w < 2 || area.h < 2 || isProtected(hwnd)) return null;
    const hwnds = expected ? [hwnd] : [hwnd, ...this.layers(hwnd).slice(0, -1).reverse()];
    const r = await this.scout.ask({ kind: 'picture', hwnds, area, width, ...(expected && { expected }) }, 2500);
    return r?.bits ? { ...r, area } : null;
  }

  /** Where the password boxes stand that can be seen in a window: [{ x, y, w, h }] around their middles, or null when it does not say. */
  async passwords(hwnd) {
    if (!hwnd || isProtected(hwnd)) return null;
    const r = await this.scout.ask({ kind: 'passwords', hwnds: this.layers(hwnd) }, 1500);
    return Array.isArray(r) ? r : null;
  }

  /** Starts a program without bringing it to the front, as far as it lets itself be told. */
  async launch(file, args = []) {
    return (await this.scout.ask({ kind: 'launch', file, args }, 8000)) === true;
  }

  /** Lets go of the worker. What is asked after that gets no answer. */
  close() {
    this.ready = false;
    if (this.scout !== this) this.scout.close();
    if (this.lister !== this) this.lister.close();
    const { worker } = this;
    this.worker = null;
    this.leave(worker);
  }

  /** How loud the PC is: { level, muted }, or false when it can't be said. @param mic the same of the microphone */
  async sound(mic = false) {
    return (await this.scout.ask({ kind: 'sound', ...(mic ? { mic } : {}) }, 3000)) || false;
  }

  /**
   * What has the keyboard, as { name, type, x, y, w, h, password }, or null when Windows can't say.
   * @param value also what is written in it  @param most but not when that is more than so many letters; then { long }
   * @param where also whether it is part of a page: { inPage, id }. A browser's own bar can look like the box of a site
   * @param patience ms that a busy program gets for its answer
   */
  focused({ value = false, most = 0, identity = false, where = false, patience } = {}) {
    return this.ask({ kind: 'focus', value, ...(most ? { most } : {}), ...(identity ? { identity } : {}), ...(where ? { where } : {}) }, patience);
  }

  /** The words that are selected where the keyboard is, as { text, readonly, known, password, name, type, window }, or null; see the worker. */
  async selection(hwnd) {
    const r = await this.scout.ask({ kind: 'selection', hwnd: hwnd && Number(hwnd) }, 900);
    return r && !r.error ? { ...r, text: r.text.replace(/\ufffc/g, '').replace(/\r\n?/g, '\n') } : null;
  }

  /** One live field and its paragraph up to the caret. Only a local edit
   * comparison needs the following 32 characters and paragraph offset. */
  /** @param where for suggestions in a browser: the kinds of page that they are wanted on, see writing/places.js */
  writing(hwnd, { letters = 2000, suggest = false, position = false, where, whole = false } = {}) {
    return this.writingRequest(hwnd, letters, suggest, null, position === true, where, whole && { whole: true });
  }

  /**
   * Where places of the paragraph at the cursor stand on the screen, in real pixels, for the proofreader.
   * @param text the whole paragraph, as it was looked at  @param places [[from, to], ...]  @param select selects the only place instead
   * @returns { spots: [[[x, y, w, h], ...], or null for a place that can't be told], box }, or null when the text is another by now
   */
  async writingSpots(hwnd, text, places, { where, select = false } = {}) {
    if (typeof text !== 'string' || !text || text.length > 6000 || !places.length || places.length > 24 || (select && (places.length > 1 || !this.quiet))) return null;
    const r = await this.writingRequest(hwnd, 0, true, null, false, where, { spots: { text, places, select } });
    return Array.isArray(r?.spots) ? r : null;
  }

  /** Exact, field-bound checks for revising a recent dictation. The older
   * before() intentionally tolerates spaces and cannot authorize a rewrite. */
  async writingMatch(target, text, { select = false, selected = false } = {}) {
    if (!target?.id || !target.pid || isProtected(target.hwnd, target.since) ||
        typeof text !== 'string' || !text || text.length > 8000 ||
        (select && selected) || (select && !this.quiet)) return false;
    const { id, pid, exe, type, name, window, caret } = target;
    const match = { id, pid, exe, type, name, window, caret, text: text.replace(/\r\n?/g, '\n'), select, selected };
    return (await this.writingRequest(target.hwnd, 0, false, match)) === true;
  }

  /** Moves the cursor over exactly these words, forward or `back`. @returns whether it did */
  async writingWalk(hwnd, text, { where, back = false } = {}) {
    if (!this.quiet || typeof text !== 'string' || !text || text.length > 6000) return false;
    return (await this.writingRequest(hwnd, 0, true, null, false, where, { walk: { text, back } }))?.walked === true;
  }

  async writingRequest(hwnd, letters, suggest, match, position = false, where, more) {
    try {
      const { MAX, verified, paragraph } = require('./writing/context');
      const { desk } = this, since = version();
      hwnd = Number(hwnd);
      if (!Number.isSafeInteger(hwnd) || hwnd <= 0 || !Number.isSafeInteger(letters) || letters < 0 ||
          isProtected(hwnd) || Number(desk.foreground()) !== hwnd || desk.ownWindow?.(hwnd)) return null;
      const pid = desk.pidOf(hwnd), exe = desk.exeOfWindow(hwnd), browser = BROWSER.test(exe);
      if (!pid || !exe || (match && (match.pid !== pid || match.exe !== exe))) return null;
      letters = Math.min(letters, MAX);
      const timeout = browser ? 1600 : 900;
      const r = await this.scout.ask({ kind: 'writing', hwnd, pid, exe, letters, suggest, until: Date.now() + timeout,
        ...(position && { position: true }), ...(where && { where }), ...(match && { match }), ...more, ...(browser && { box: desk.windowInfo(hwnd) }) }, timeout);
      if (!r || r.error || isProtected(hwnd, since) || Number(desk.foreground()) !== hwnd ||
          desk.pidOf(hwnd) !== pid || desk.exeOfWindow(hwnd) !== exe) return null;
      if (match) return r === true;
      if (more?.spots || more?.walk) return r;
      if (!verified(exe, r, suggest)) return null;
      const { after, line, ...field } = r;
      return { ...field, text: paragraph(r.text, letters), ...(position && {
        after: typeof after === 'string' && after.length <= (more?.whole ? MAX : 32) && !/[\r\n\v\f\x85\u2028\u2029\ufffc]/.test(after) ? after : null,
        line: Number.isSafeInteger(line) && line >= 0 ? line : null,
      }) };
    } catch {
      return null;
    }
  }

  /** Whether the words right before the cursor are these, or null when the program does not say. @param select also selects them */
  async before(text, { select = false } = {}) {
    const letters = [...new Intl.Segmenter().segment(text.replace(/\r\n?/g, '\n'))].length;
    const r = await this.scout.ask({ kind: 'before', text, letters, select }, 900);
    return typeof r === 'boolean' ? r : null;
  }

  /** Selects words that were selected before, when they stand in the text just once. @returns whether they are now */
  async again(text) {
    return (await this.scout.ask({ kind: 'again', text, letters: text.length }, 900)) === true;
  }

  /**
   * The text that the cursor is in, and with `text` these words in it selected; `lead` and `tail` stand around them and tell them
   * from others. @returns { text, readonly, done, password }, or null when the program does not say
   */
  async reword(words = {}, most = 120000) {
    const r = await this.scout.ask({ kind: 'reword', most, ...words }, 1500);
    return r && !r.error ? r : null;
  }

  /** What stands behind such words, without selecting them. @returns null when they are not there just once or the program does not say */
  async beside(text, letters) {
    const r = await this.scout.ask({ kind: 'again', text, letters: text.length, after: letters }, 900);
    return typeof r === 'string' ? r.replace(/\r\n?/g, '\n').slice(0, letters) : null;
  }

  /**
   * The last letters before the cursor as they stand there, with spaces, and whether it can be written there, or null when the program does not say or something is selected.
   * @param after also so many of those behind it  @returns { text, readonly, after }
   */
  async behind(letters = 3, { after = 0 } = {}) {
    const r = await this.scout.ask({ kind: 'behind', letters, ...(after && { after }) }, 500);
    return typeof r?.text === 'string' ? { text: r.text.replace(/\r\n?/g, '\n').slice(-letters), readonly: r.readonly ?? null, ...(after && { after: typeof r.after === 'string' ? r.after.replace(/\r\n?/g, '\n').slice(0, after) : null }) } : null;
  }

  /** true, false, or null when Windows can't say. */
  async focusedIsEditable() {
    const r = await this.ask({ kind: 'focus' });
    if (!r || !r.type) return null;
    return r.type === 50004 ? !r.password : r.type === 50030 ? null : false; // edit box, document
  }

  async focusedIsPassword() {
    // Right after a window has come to the front, Windows may know of the window only and not yet of the
    // box in it, or say nothing at all. That must not pass for "no password", so it is asked again.
    for (let i = 0; ; i++) {
      if (privateView.active() && privateView.blockedAt({ kind: 'focus' }, this.desk, isProtected)) return true;
      const r = await this.sure({ kind: 'focus' });
      if (r?.password) return true;
      if (i === 3 || !this.worker || (r?.type && r.type !== WINDOW)) return false;
      await sleep(60);
    }
  }
}

module.exports = { Uia };
