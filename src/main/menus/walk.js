'use strict';
// Goes the whole way through a menu in one step, "File > Export > PDF": menu bars, ribbons, drop-downs, right-click
// menus, hamburger menus and trees. Each level is opened from inside where the program can do that, else by the key it
// goes by, else with the mouse; and it is only waited for until it is there. When something is missing, Bob gets to know
// what is there instead, and what he had opened is closed again.
const { hitIt, locate, missing, reach, workIn } = require('../aim');
const { Aborted, sleep } = require('../input');
const { nearby, short, sameControl } = require('../outline');
const { placeOf } = require('../routines');
const { bare, key, match, rank, onePlace } = require('./names');
const { chord, label } = require('./labels');
const { walkWritten } = require('./written');

const FIRST_MS = 700, OPEN_MS = 1100, SLOW_MS = 2500; // for the first level, which is mostly there, for one that was just opened, and for one whose window is there with nothing in it yet
const AWAY_MS = 450; // while a menu is drawn or slides open, some programs say that its entries are out of view
const GONE_MS = 450; // a menu goes away by itself once something in it was chosen, and mostly much sooner
const STEPS = 60; // the most entries that are gone through with the arrow keys
const SETTLED_MS = 110; // a level that has not changed for so long is all there
const STEP_MS = 25;
const MOST_TOLD = 24;
const MENU = 50011, TAB = 50019, TREE = 50024, LINK = 50005;
const BROWSER = /^(?:chrome|msedge|firefox|brave|opera|vivaldi|arc)$/i;
// Where a program keeps what is not in view. "Show more options" is in the right-click menu of Windows 11.
const BEHIND = ['Show more options', 'Application menu', 'App menu', 'Main menu', 'Settings and more', 'Customize and control Google Chrome', 'Customise and control Google Chrome', 'See more', 'More options', 'More commands', 'Menu', 'More'];

const sig = (r) => JSON.stringify([r.type, key(r.name), r.layer, r.automationId]), spot = (r) => `${sig(r)}|${r.x}|${r.y}`;

/** What was not there before. A tree that opens pushes the rest down, so a place alone says nothing. */
function added(before, now) {
  if (!before) return now;
  const count = (list) => list.reduce((m, r) => m.set(sig(r), (m.get(sig(r)) || 0) + 1), new Map());
  const had = count(before), has = count(now), at = new Set(before.map(spot));
  // Some providers expose all submenu entries from the start and only
  // change their visibility when the parent expands.
  const hidden = new Set(before.filter((r) => r.type === MENU && r.away).map(spot));
  const more = now.filter((r) => (!r.away && hidden.has(spot(r))) ||
    (has.get(sig(r)) > (had.get(sig(r)) || 0) && !(had.has(sig(r)) && at.has(spot(r)))));
  return more.some((r) => r.front) ? more.filter((r) => r.front) : more;
}

const name = (r) => short(bare(r.name), 40);
/** "Save (greyed out), Word Wrap (on), Export >" */
const told = (r) => name(r) + (r.off ? ' (greyed out)' : r.on === true ? ' (on)' : '') + (r.open !== undefined && !r.off ? ' >' : '');
function contents(things) {
  const seen = new Set(), list = things.filter((r) => key(r.name) && !seen.has(key(r.name)) && seen.add(key(r.name)));
  return list.slice(0, MOST_TOLD).map(told).join(', ') + (list.length > MOST_TOLD ? ` and ${list.length - MOST_TOLD} more` : '');
}

class Walk {
  constructor(bob, batch) {
    Object.assign(this, { bob, batch, uia: bob.uia, input: bob.input, signal: batch.signal, hwnd: workIn(bob), opened: [], from: null, all: [] });
    this.uia.watchFor?.(this.hwnd);
    this.stood = new Set(this.above());
  }

  /** The windows that lie on top of this one. */
  above() {
    return (this.uia.layers?.(this.hwnd) || []).slice(0, -1).map(String);
  }

  /** Whether something that was opened here is still open, also when nothing can be read in it. */
  up() {
    const now = this.above();
    for (const h of this.stood) if (!now.includes(h)) this.stood.delete(h);
    return now.some((h) => !this.stood.has(h)) || (!now.length && !!this.input.menuOpen?.(this.hwnd));
  }

  /** Whether the window of what was opened last is there, whatever can be read in it. */
  came() {
    const { over = [] } = this.opened.at(-1) || {}, now = this.above();
    return now.some((h) => !over.includes(h)) || (!now.length && !!this.input.menuOpen?.(this.hwnd));
  }

  /** Opens something on the way, and remembers it for closing it again. @returns how, see `open` */
  async enter(hit) {
    const over = this.above(), how = await this.open(hit);
    this.opened.push({ hit, how, over });
    this.from = hit;
    this.note('opened', { name: hit.name, type: hit.type, open: hit.open, away: hit.away, key: hit.key, how });
    return how;
  }

  /** For whoever wants to know how it went, step by step: the tests on real Windows. */
  note(what, more) {
    this.batch.steps?.push({ at: Date.now(), what, ...more });
  }

  halt() {
    if (this.signal?.aborted) throw new Aborted();
    if (this.batch.menuWindow && !this.batch.menuWindow()) throw keep(missing('the active window changed during the menu request', { waited: true }));
  }

  /**
   * Waits for a level until the name is in it, or until it is all there without it.
   * @param before what there was before it was opened, or null when anything counts
   * @returns { hit } or { things } without it
   */
  async level(names, { before = null, more = false, patience = OPEN_MS } = {}) {
    let was = '', since = 0, things = [];
    for (const start = Date.now(); ; await sleep(STEP_MS)) {
      const late = Date.now() - start, over = !!before && late < 300, all = await this.uia.level?.(this.hwnd, { over });
      this.halt();
      if (!this.uia.level || (!all && late >= patience)) return { things, dumb: true };
      if (!all) continue; // an unanswered read isn't a fresh view of the last level
      this.take(all, over);
      things = this.entries(before).filter((r) => key(r.name) && !this.opened.some((o) => sameControl(o.hit, r) && o.hit.x === r.x && o.hit.y === r.y));
      const fits = this.explicit ? things.filter((r) => this.onPath(r, more)) : more && !before ? things.filter((r) => this.opens(r)) : things;
      let hit = this.pickOne(match(fits, names, { more, loose: false }));
      const drawing = (h) => !!h?.item?.away && h.item.type === MENU && late < AWAY_MS;
      if (hit?.item && !hit.item.off && !drawing(hit)) return { hit, things };
      const now = things.map(spot).join('\n');
      if (now !== was) (was = now), (since = Date.now());
      if (things.length && Date.now() - since >= SETTLED_MS) {
        if (!this.explicit && !this.exact) hit ||= this.pickOne(match(fits, names, { more }));
        if (!drawing(hit) && (hit || before || late >= patience)) return hit ? { hit, things } : { things };
      }
      if (late >= patience) return { hit, things };
    }
  }

  /** Keeps all there is by now. With `over` a look at the menus on top may have left out the window under them. */
  take(all, over = false) {
    this.all = over && all.some((r) => r.front) ? [...all, ...this.all.filter((r) => !r.front)] : all;
  }

  /** A parent that was already open has no before/after difference.
   * Never fill in a missing entry with an unrelated control behind it. */
  entries(before) {
    const { from, all } = this;
    if (before || !from || from.type === TAB) return added(before, all);
    if (from.type === TREE) return this.branch(all);
    const front = all.filter((r) => r.front);
    if (front.length) {
      if (!from.front) return front;
      const top = this.above()[0];
      if (top && top !== String(from.layer)) return front.filter((r) => String(r.layer) === top);
      // Same popup window, a second column to either side of its parent.
      return front.filter((r) => Math.abs(r.x - from.x) >= (r.w + from.w) / 2 - 4);
    }
    if (from.type !== MENU && !this.explicit) return all;
    return all.filter((r) => r.type === MENU && !from.front && r.y > from.y + from.h / 2);
  }

  /** At the start of a way only that counts which something may open behind: a page is full of links. */
  opens(r) {
    return r.type !== LINK && (rank(r) <= 3 || !BROWSER.test(this.input.foregroundExe?.() || ''));
  }

  /** A spoken path starts in the menu bar or ribbon. An intermediate
   * command must actually expand, even if its name looks right. */
  onPath(r, more) {
    if (r.away || r.password) return false;
    if (!this.from) return !r.front && ((r.type === MENU && /^alt\s*[+,]\s*[a-z]$/i.test(r.key || '')) ||
      (r.type === TAB && more) || ([MENU, 50000, 50031].includes(r.type) && r.open !== undefined));
    if (more) return r.open !== undefined && [MENU, 50000, 50031, 50003].includes(r.type);
    return [MENU, 50000, 50002, 50031].includes(r.type);
  }

  /** Whether more of the program may be behind it. In a page a button "More" may do anything, so there it has to say that it opens. */
  keeps(r) {
    return r.type !== LINK && (r.type === MENU || r.open !== undefined || (rank(r) <= 3 && !BROWSER.test(this.input.foregroundExe?.() || '')));
  }

  /** Only indented descendants up to the next sibling belong to the open branch. */
  branch(items) {
    const from = this.from;
    const indent = (r) => r.x - r.w / 2, lower = this.all.filter((r) => r.type === TREE && r.y > from.y && r.layer === from.layer);
    const next = Math.min(Infinity, ...lower.filter((r) => indent(r) <= indent(from) + 2).map((r) => r.y));
    return items.filter((r) => lower.includes(r) && r.y < next);
  }

  pickOne(hit) {
    if (!hit?.many || this.from?.type !== TREE) return hit;
    const under = this.branch(hit.many);
    return under.length === 1 ? { ...hit, many: undefined, item: under[0] } : hit;
  }

  /** Never follow an entry from a vanished popup to a same-name command under it, even at the same point. */
  current(hit, all) {
    const matches = (all || []).filter((r) => sameControl(hit, r)).filter((r, i, list) => !list.slice(0, i).some((o) => onePlace(o, r)));
    const one = matches.length === 1 && matches[0];
    if (!one || one.off || (hit.check && one[hit.check[0]] !== hit.check[1]) || hit.own !== one.own || hit.key !== one.key || hit.keys !== one.keys) {
      throw keep(missing(`"${name(hit)}" ${one?.off ? 'is greyed out' : matches.length > 1 ? 'is in more than one place' : 'changed or disappeared'}. Check the menu again`, { waited: true }));
    }
    return { ...one, wanted: hit.wanted, near: hit.near, mark: hit.mark, by: hit.by, byMouse: hit.byMouse, within: hit.within, check: hit.check };
  }

  /**
   * Waits for what was opened last. Where nothing comes, the program only said that it opened it, or the key closed what
   * was open before: then a real click will do. What is open already is never clicked, as that closes it.
   */
  async inside(names, { before = null, more = false, patience = OPEN_MS } = {}) {
    const got = await this.level(names, { before, more, patience }), lastly = this.opened.at(-1);
    this.note('looked', { for: names[0], behind: lastly?.hit.name, how: lastly?.how, things: got.things.length, hit: !!got.hit, dumb: got.dumb, came: this.came() });
    if (got.hit || got.things.length || !lastly || got.dumb) return got;
    if (this.came()) return this.level(names, { before, more, patience: SLOW_MS });
    if (['mouse', 'right', 'open'].includes(lastly.how)) return got;
    this.take((await this.uia.level(this.hwnd)) || []);
    this.halt();
    before = this.all;
    lastly.hit = this.current(lastly.hit, this.all);
    if (lastly.hit.open || (lastly.hit.type === TAB && lastly.hit.on)) return got;
    lastly.how = await this.open(lastly.hit, { mouse: true });
    const again = await this.level(names, { before, more });
    this.note('clicked', { behind: lastly.hit.name, things: again.things.length, came: this.came() });
    return again.hit || again.things.length || !this.came() ? again : this.level(names, { before, more, patience: SLOW_MS });
  }

  /** Opens what is behind something. @returns how, 'open' when it was open already */
  async open(hit, { mouse = false } = {}) {
    const { uia, input } = this;
    this.halt();
    if (!this.mayType()) throw keep(missing('the window changed before opening the menu', { waited: true }));
    if (!mouse) {
      if (hit.open || (hit.type === TAB && hit.on)) return 'open';
      const how = await uia.act(this.hwnd, hit, 'open');
      this.halt();
      if (this.explicit && how == null) throw keep(missing('the program did not confirm opening the menu', { waited: true }));
      if (how !== '') {
        input.mark?.();
        uia.seen = null;
        return how || 'expand';
      }
      const [, letter] = /^alt\s*[+,]\s*([a-z])$/i.exec(hit.key || '') || [];
      if (letter && !/s/i.test(letter) && [MENU, TAB].includes(hit.type) && String(input.foreground()) === String(this.hwnd)) {
        const now = this.current(hit, await uia.level(this.hwnd));
        this.halt();
        if (now.open || (now.type === TAB && now.on)) return 'open';
        if (String(input.foreground()) !== String(this.hwnd)) throw keep(missing('the window changed before the menu key', { waited: true }));
        await input.combo(['alt', letter.toLowerCase()], this.signal);
        return 'key';
      }
    }
    await this.press(mouse ? { ...hit, byMouse: true } : hit);
    return !mouse && this.bob.pressed?.way === 'inside' ? 'inside' : 'mouse';
  }

  /** Presses something as any other button. An entry of a menu that is out of view is never scrolled to with the wheel, which would turn what lies under the menu. */
  async press(hit) {
    if (!hit.away || hit.type !== MENU) return this.hit(hit);
    if ((await this.uia.lookAt?.(hit.x, hit.y, hit))?.mine) return this.hit({ ...hit, away: undefined }); // it only says that it is out of view
    try {
      return await this.hit(hit);
    } catch (e) {
      if (!e.missing || e.keep) throw e;
      const now = await this.stepTo(hit);
      if (!now) throw missing(`"${name(hit)}" is in this menu but out of view, and could not be reached there; use its shortcut, or go by the picture`, { waited: true });
      return this.hit(now);
    }
  }

  /** Brings an entry of an open menu into view with the arrow keys, as a long menu follows them. @returns it as it then is, or null */
  async stepTo(hit) {
    if (!hit.front || !this.up()) return null;
    for (let i = 0; i < STEPS && this.mayType(); i++) {
      if (hit.layer && !this.above().includes(String(hit.layer))) return null;
      await this.input.combo(['down'], this.signal);
      await sleep(STEP_MS);
      const now = this.current(hit, await this.uia.level(this.hwnd, { over: true }));
      this.halt();
      if (!now.away) return now;
    }
    return null;
  }

  /** Whether a key goes to this window or to a menu of it. */
  mayType() {
    return [String(this.hwnd), ...this.above()].includes(String(this.input.foreground()));
  }

  /** With all the checks of a click. */
  async hit(hit) {
    if (this.agreed) this.bob.granted = true;
    const find = async (again) => {
      this.halt();
      if (!this.mayType()) throw keep(missing('the window changed while using the menu. Look again', { waited: true }));
      if (!again) return hit;
      const now = this.current(hit, await this.uia.level(this.hwnd));
      if (now.away && !hit.away && !(await this.uia.lookAt?.(now.x, now.y, now))?.mine) throw missing(`"${name(hit)}" moved out of view`, { waited: true });
      return now;
    };
    return hitIt(this.bob, find, 'click', { signal: this.signal, notes: this.batch.notes });
  }

  /** Closes what was opened here, the last first. */
  async close() {
    const { uia, input } = this, all = this.opened.splice(0).reverse(), menus = all.filter(({ hit, how }) => how !== 'open' && how !== 'select' && hit.type !== TAB);
    // Only where something still lies on top: elsewhere esc may close more than that.
    const esc = async () => this.up() && this.mayType() && (await input.combo(['esc'], this.signal), true);
    for (const { hit, how } of menus) if (how === 'right' || !(await uia.act(this.hwnd, hit, 'close'))) await esc();
    // It goes by what is there, not by what the program said: a menu that is left open swallows the next keys, and the next way closes it instead of opening it.
    for (let i = 0; menus.length && i < 6; i++) {
      for (const end = Date.now() + 160; this.up() && Date.now() < end; ) await sleep(STEP_MS);
      if (!(await esc())) break;
    }
    this.note('closed', { menus: menus.map((o) => `${o.hit.name} ${o.how}`).join(), up: this.up() });
    input.mark?.();
    uia.seen = null;
  }

  /** Presses the last one on the way. Pressed from inside, some programs leave the menu standing open, and then it is closed. */
  async choose(item) {
    const menu = this.above().filter((h) => !this.stood.has(h)), stands = () => this.above().some((h) => menu.includes(h));
    // An older .NET program does what was chosen while it is still being pressed from inside. When that puts up a window, which
    // is what the three dots say, it tells nothing of itself until the window is closed. So such a one is pressed by hand.
    const asks = item.type === MENU && /(?:\.{3}|…)\s*(?:\t.*)?$/.test(item.name) && /^WindowsForms/.test(this.input.raw?.classOf?.(this.hwnd) || '');
    // Such a program also says of its entries that they are out of view, or that something else lies there. The window of the menu tells.
    const within = (x, y) => { const top = Number(this.input.windowAt?.(x, y) || 0); return !!top && menu.some((h) => Number(h) === top) && this.above().includes(String(top)); };
    await this.press(asks ? { ...item, byMouse: true, within, ...(within(item.x, item.y) && { away: undefined }) } : item);
    this.opened = [];
    if (!menu.length || item.type !== MENU || BROWSER.test(this.input.foregroundExe?.() || '')) return;
    for (const end = Date.now() + GONE_MS; stands() && Date.now() < end; ) await sleep(STEP_MS);
    // A dialog that came up instead has the keyboard by now, and esc would close that.
    for (let i = 0; i < 6 && stands() && this.mayType() && this.above().every((h) => menu.includes(h) || this.stood.has(h)); i++) {
      this.halt();
      await this.input.combo(['esc'], this.signal);
      await sleep(4 * STEP_MS);
    }
  }

  /** What was not found, and what there is. */
  miss(names, things, done, dumb) {
    const where = done.length ? done.join(' > ') : 'this window';
    const list = done.length ? things : things.filter((r) => rank(r) <= 2 && !r.away);
    const close = nearby(things.map((r, i) => ({ ...r, id: i + 1, name: bare(r.name) })), names).slice(0, 3).map(name);
    if (!things.length) return missing(dumb && !done.length ? 'this program does not tell what is in its menus; go by the picture, or use its shortcuts' : done.length && this.came() ? `${where} opened, but this program does not tell what is in it, so it was closed again; click it and go by the picture, or use a shortcut` : `nothing came up behind ${where}`, { waited: true });
    return missing(`there is no "${names[0]}" in ${where}${close.length ? `; closest: ${close.join(', ')}` : ''}. In it: ${contents(list.length ? list : things)}${this.opened.some((o) => ![TAB, TREE].includes(o.hit.type) && o.how !== 'open') ? '. It is closed again' : ''}`, { waited: true });
  }
}

/** Opens the right-click menu of something, or of what is selected. */
async function context(w, on) {
  w.take((await w.uia.level(w.hwnd)) || []);
  const before = w.all;
  if (/^(?:it|this|here|(?:the |my )?select(?:ion|ed)\b.*)$/i.test(on[0])) await w.bob.execute({ op: 'key', combos: [['shift', 'f10']] }, w.batch);
  else {
    if (w.agreed) w.bob.granted = true;
    await hitIt(w.bob, (again) => locate(w.bob, on, w.signal, { again }), 'right', { signal: w.signal, notes: w.batch.notes });
  }
  w.opened.push({ hit: { type: 0, name: on[0] }, how: 'right', over: [...w.stood] });
  return before;
}

/**
 * Goes the way as it was said, or as it went well before when the program has moved things since or a part of it was left out.
 * See `once` for what goes in and comes out.
 */
async function walk(bob, cmd, batch) {
  const { lessons } = bob, app = placeOf(bob.front?.()), { path } = cmd, plainly = cmd.on || !path.length || path.length > 6;
  const known = plainly || cmd.explicit ? null : lessons?.wayTo(app, path.at(-1)), other = known && known.map(key).join('>') !== path.map((n) => key(n[0])).join('>');
  const gone = (e) => e.missing && !e.grey;
  let went = null, first = null;
  if (other && path.length === 1) went = await old().catch(remember);
  try {
    went ||= await once(bob, cmd, batch);
  } catch (e) {
    if (!known || !gone(e) || e.keep) throw e;
    if (!other) lessons.lost(app, known);
    if (!other || first) throw e;
    went = await old().catch(remember);
    if (!went) throw e;
    batch.notes.push(`"${went.names.at(-1)}" is under ${known.slice(0, -1).join(' > ')} here.`);
  }
  if (!plainly && went.trace && !went.things) lessons?.went(app, went.trace);
  return went;

  function old() {
    return once(bob, { ...cmd, path: known.map((n) => [n]) }, batch);
  }
  function remember(e) {
    if (!gone(e) || e.keep) throw e;
    lessons.lost(app, known);
    first = e;
    return null;
  }
}

/**
 * @param way { on: names of the thing to right-click, path: [names of each level], turn: true or false for what has a tick,
 *   look: it is only opened to see what is in it, also where the program doesn't say that something is }
 * @returns { keys: its shortcut, things: what is in it when it is only opened, names: as they are called here, trace: all that was opened and pressed }
 */
async function once(bob, { on = null, path, turn, explicit = false, exact = false, look = false }, batch) {
  const w = new Walk(bob, batch), done = on ? [on[0]] : [], trace = [];
  w.explicit = explicit;
  w.exact = exact; // nothing that only sounds like it, see ../video/follow.js
  w.agreed = bob.settings.get('approval') === 'always'; // then the whole way was agreed to before it began, see agent.guard
  try {
    let before = on ? await context(w, on) : null;
    if (!path.length) {
      const { things } = await w.level(['\u0000'], { before });
      if (!things.length) throw missing('no menu came up there', { waited: true });
      return { things, names: done };
    }
    for (let i = 0, looked = false; i < path.length; i++) {
      const names = path[i], last = i === path.length - 1, more = !last;
      let { hit, things, dumb } = await w.inside(names, { before, more, patience: i || on ? OPEN_MS : FIRST_MS });
      if (!explicit && !hit && (await w.uia.realise?.(w.hwnd, names[0]))) ({ hit, things } = await w.level(names, { before, more, patience: 400 }));
      if (hit?.many && new Set(hit.many.map(name)).size > 1) throw keep(missing('Several commands fit that name. Check the menu and choose one of ' + contents(hit.many), { waited: true }));
      if (hit?.many) throw keep(missing(`${hit.many.length} things there are called "${name(hit.many[0])}"; \`list\` and press the right one by its number`, { waited: true }));
      if (!explicit && !hit && !looked) {
        const lid = match(things.filter((r) => !r.off && w.keeps(r)), BEHIND, { more: true, loose: false }), one = lid?.item;
        if (one && !path.some((p) => p.some((n) => key(n) === key(one.name)))) {
          looked = true; // once: what is not there either is not here at all
          before = w.all;
          trace.push(name(one));
          await w.enter(one);
          i--;
          continue;
        }
      }
      if (!explicit && !hit && !i && !on && turn === undefined && things.length < 3) {
        const read = await walkWritten(bob, path, batch); // it draws its menus by itself
        if (read) return read;
      }
      if (!hit) throw w.miss(names, things, done, dumb);
      let { item } = hit;
      if (item.off) throw missing(`"${name(item)}" in ${done.join(' > ') || 'this window'} is greyed out, so it can't be used now: something has to be selected, opened or filled in first`, { waited: true, grey: true });
      if (item.away && item.type !== MENU) item = { ...(await reach(bob, w.hwnd, item, new Set([item.type]), w.signal)) };
      item = { ...item, wanted: hit.wanted, near: hit.near, ...(on ? { mark: `on “${short(on[0], 40)}”` } : {}) };
      done.push(name(item));
      trace.push(name(item));
      if (last && !(item.open !== undefined && turn === undefined) && !((explicit || look) && !i)) {
        if (turn !== undefined && item.on === turn) {
          await w.close();
          return { names: done, trace, was: turn };
        }
        // Pressed all the same it may be the wrong way round, and that would turn off what they wanted on.
        if (turn !== undefined && item.type === MENU && item.on === undefined) throw missing(`this program does not tell whether "${name(item)}" is on, so it was not pressed; look at the picture, and press it only if it is not as it should be`, { waited: true, grey: true });
        if (turn !== undefined && item.on !== undefined) item.check = ['on', item.on];
        await w.choose(item);
        const keys = item.keys || label(item.name).keys;
        return { keys: chord(keys) ? short(keys, 24) : undefined, names: done, trace };
      }
      if (more && item.near) batch.notes.push(`Took "${name(item)}" for "${hit.wanted}".`);
      before = item.open || (item.type === TAB && item.on) ? null : w.all;
      const how = await w.enter(item);
      if (how === 'open') before = null;
      if (last) {
        const { things: inside, dumb: mute } = await w.inside(['\u0000'], { before });
        if (!inside.length) throw w.miss(names, inside, done, mute); // an empty list would pass for a menu with nothing in it
        return { things: inside, names: done };
      }
    }
  } catch (e) {
    await batch.failed?.(e); // the tests on real Windows look at what is there before it is closed
    if (!(e instanceof Aborted) && !e.keep) await w.close().catch(() => {});
    throw e;
  } finally {
    bob.uia.watchFor?.(null);
    if (w.agreed) bob.granted = false;
  }
}
const keep = (e) => Object.assign(e, { keep: true });

module.exports = { walk, contents };
