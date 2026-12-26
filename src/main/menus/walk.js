'use strict';
// Goes the whole way through a menu in one step, "File > Export > PDF": menu bars, ribbons, drop-downs, right-click
// menus, hamburger menus and trees. Each level is opened from inside where the program can do that, else by the key it
// goes by, else with the mouse; and it is only waited for until it is there. When something is missing, Bob gets to know
// what is there instead, and what he had opened is closed again.
const { hitIt, locate, missing, reach, workIn } = require('../aim');
const { Aborted, sleep } = require('../input');
const { nearby, short } = require('../outline');
const { placeOf } = require('../routines');
const { bare, key, match, rank } = require('./names');
const { walkWritten } = require('./written');

const FIRST_MS = 700, OPEN_MS = 1100; // for the first level, which is mostly there, and for one that was just opened
const SETTLED_MS = 110; // a level that has not changed for so long is all there
const STEP_MS = 25;
const MOST_TOLD = 24;
const MENU = 50011, TAB = 50019, TREE = 50024, LINK = 50005;
const BROWSER = /^(?:chrome|msedge|firefox|brave|opera|vivaldi|arc)$/i;
// Where a program keeps what is not in view. "Show more options" is in the right-click menu of Windows 11.
const BEHIND = ['Show more options', 'Application menu', 'App menu', 'Main menu', 'Settings and more', 'Customize and control Google Chrome', 'Customise and control Google Chrome', 'See more', 'More options', 'More commands', 'Menu', 'More'];

const sig = (r) => `${r.type}|${key(r.name)}|${r.layer || ''}`, spot = (r) => `${sig(r)}|${r.x}|${r.y}`;

/** What was not there before. A tree that opens pushes the rest down, so a place alone says nothing. */
function added(before, now) {
  if (!before) return now;
  const count = (list) => list.reduce((m, r) => m.set(sig(r), (m.get(sig(r)) || 0) + 1), new Map());
  const had = count(before), has = count(now), at = new Set(before.map(spot));
  const more = now.filter((r) => has.get(sig(r)) > (had.get(sig(r)) || 0) && !(had.has(sig(r)) && at.has(spot(r))));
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
  }

  halt() {
    if (this.signal?.aborted) throw new Aborted();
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
      if (all) this.take(all, over);
      things = added(before, this.all).filter((r) => key(r.name) && !this.opened.some((o) => o.hit.type === r.type && o.hit.name === r.name && o.hit.x === r.x && o.hit.y === r.y));
      const fits = more && !before ? things.filter((r) => this.opens(r)) : things;
      let hit = this.pickOne(match(fits, names, { more, loose: false }));
      if (hit?.item && !hit.item.off) return { hit, things };
      const now = things.map(spot).join('\n');
      if (now !== was) (was = now), (since = Date.now());
      if (things.length && Date.now() - since >= SETTLED_MS) {
        hit ||= this.pickOne(match(fits, names, { more }));
        if (hit || before || late >= patience) return hit ? { hit, things } : { things };
      }
      if (late >= patience) return { hit, things };
    }
  }

  /** Keeps all there is by now. With `over` a look at the menus on top may have left out the window under them. */
  take(all, over = false) {
    this.all = over && all.some((r) => r.front) ? [...all, ...this.all.filter((r) => !r.front)] : all;
  }

  /** At the start of a way only that counts which something may open behind: a page is full of links. */
  opens(r) {
    return r.type !== LINK && (rank(r) <= 3 || !BROWSER.test(this.input.foregroundExe?.() || ''));
  }

  /** Whether more of the program may be behind it. In a page a button "More" may do anything, so there it has to say that it opens. */
  keeps(r) {
    return r.type !== LINK && (r.type === MENU || r.open !== undefined || (rank(r) <= 3 && !BROWSER.test(this.input.foregroundExe?.() || '')));
  }

  /** Under an open branch of a tree the next one of that name is meant. */
  pickOne(hit) {
    const from = this.from;
    if (!hit?.many) return hit;
    const under = from?.type === TREE ? hit.many.filter((r) => r.type === TREE && r.y > from.y).sort((a, b) => a.y - b.y)[0] : null;
    return under ? { ...hit, many: undefined, item: under } : hit;
  }

  /** Opens what is behind something. @returns how, 'open' when it was open already */
  async open(hit, { mouse = false } = {}) {
    const { uia, input, bob } = this;
    if (!mouse) {
      if (hit.open || (hit.type === TAB && hit.on)) return 'open';
      const how = await uia.act(this.hwnd, hit, 'open');
      this.halt();
      if (how !== '') {
        input.mark?.();
        uia.seen = null;
        return how || 'expand';
      }
      const [, letter] = /^alt\s*[+,]\s*([a-z])$/i.exec(hit.key || '') || [];
      if (letter && !/s/i.test(letter) && [MENU, TAB].includes(hit.type) && String(input.foreground()) === String(this.hwnd)) {
        await input.combo(['alt', letter.toLowerCase()], this.signal);
        return 'key';
      }
    }
    await this.press(hit);
    return 'mouse';
  }

  /** Presses something as any other button, with all the checks. */
  async press(hit, how = 'click') {
    if (this.agreed) this.bob.granted = true;
    let first = true;
    const find = async (again) => {
      if (!again && first) return (first = false), hit;
      const now = (await this.uia.level(this.hwnd)) || [], same = now.filter((r) => r.type === hit.type && r.name === hit.name), at = same.find((r) => r.x === hit.x && r.y === hit.y) || (same.length === 1 && same[0]);
      if (!at) throw missing(`"${name(hit)}" has gone again`, { waited: true });
      return { ...at, wanted: hit.wanted, mark: hit.mark };
    };
    return hitIt(this.bob, find, how, { signal: this.signal, notes: this.batch.notes });
  }

  /** Closes what was opened here, the last first. */
  async close() {
    const { uia, input } = this, front = () => String(input.foreground()) === String(this.hwnd);
    for (const { hit, how } of this.opened.splice(0).reverse()) {
      if (how === 'open' || hit.type === TAB || how === 'select') continue;
      if (how !== 'right' && (await uia.act(this.hwnd, hit, 'close'))) continue;
      // Only where something still lies on top: elsewhere esc may close more than that.
      if (front() && ((await uia.level(this.hwnd, { over: true })) || []).some((r) => r.front)) await input.combo(['esc'], this.signal);
    }
    input.mark?.();
    uia.seen = null;
  }

  /** What was not found, and what there is. */
  miss(names, things, done, dumb) {
    const where = done.length ? done.join(' > ') : 'this window';
    const list = done.length ? things : things.filter((r) => rank(r) <= 2 && !r.away);
    const close = nearby(things.map((r, i) => ({ ...r, id: i + 1, name: bare(r.name) })), names).slice(0, 3).map(name);
    if (!things.length) return missing(dumb && !done.length ? 'this program does not tell what is in its menus; go by the picture, or use its shortcuts' : `nothing came up behind ${where}`, { waited: true });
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
  w.opened.push({ hit: { type: 0, name: on[0] }, how: 'right' });
  return before;
}

/**
 * Goes the way as it was said, or as it went well before when the program has moved things since or a part of it was left out.
 * See `once` for what goes in and comes out.
 */
async function walk(bob, cmd, batch) {
  const { lessons } = bob, app = placeOf(bob.front?.()), { path } = cmd, plainly = cmd.on || !path.length || path.length > 6;
  const known = plainly ? null : lessons?.wayTo(app, path.at(-1)), other = known && known.map(key).join('>') !== path.map((n) => key(n[0])).join('>');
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
 * @param way { on: names of the thing to right-click, path: [names of each level], turn: true or false for what has a tick }
 * @returns { keys: its shortcut, things: what is in it when it is only opened, names: as they are called here, trace: all that was opened and pressed }
 */
async function once(bob, { on = null, path, turn }, batch) {
  const w = new Walk(bob, batch), done = on ? [on[0]] : [], trace = [];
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
      let { hit, things, dumb } = await w.level(names, { before, more, patience: i || on ? OPEN_MS : FIRST_MS });
      const lastly = w.opened.at(-1);
      // The program said that it opened it, and shows nothing. A click will do.
      if (!hit && !things.length && lastly && !dumb && !['mouse', 'right', 'open'].includes(lastly.how)) {
        lastly.how = await w.open(lastly.hit, { mouse: true });
        ({ hit, things } = await w.level(names, { before, more }));
      }
      if (hit?.many) throw keep(missing(`${hit.many.length} things there are called "${name(hit.many[0])}"; \`list\` and press the right one by its number`, { waited: true }));
      if (!hit && (await w.uia.realise?.(w.hwnd, names[0]))) ({ hit } = await w.level(names, { more, patience: 400 }));
      if (!hit && !looked) {
        const lid = match(things.filter((r) => !r.off && w.keeps(r)), BEHIND, { more: true, loose: false }), one = lid?.item || lid?.many?.[0];
        if (one && !path.some((p) => p.some((n) => key(n) === key(one.name)))) {
          looked = true; // once: what is not there either is not here at all
          before = w.all;
          trace.push(name(one));
          w.opened.push({ hit: one, how: await w.open(one) });
          i--;
          continue;
        }
      }
      if (!hit && !i && !on && turn === undefined && things.length < 3) {
        const read = await walkWritten(bob, path, batch); // it draws its menus by itself
        if (read) return read;
      }
      if (!hit) throw w.miss(names, things, done, dumb);
      let { item } = hit;
      if (item.off) throw missing(`"${name(item)}" in ${done.join(' > ') || 'this window'} is greyed out, so it can't be used now: something has to be selected, opened or filled in first`, { waited: true, grey: true });
      if (item.away) item = { ...(await reach(bob, w.hwnd, item, new Set([item.type]), w.signal)) };
      item = { ...item, wanted: hit.wanted, near: hit.near, ...(on ? { mark: `on “${short(on[0], 40)}”` } : {}) };
      done.push(name(item));
      trace.push(name(item));
      if (last && !(item.open !== undefined && turn === undefined)) {
        if (turn !== undefined && !!item.on === turn) {
          await w.close();
          return { names: done, trace, was: turn };
        }
        await w.press(item);
        w.opened = [];
        return { keys: item.keys && short(item.keys, 24), names: done, trace };
      }
      if (more && item.near) batch.notes.push(`Took "${name(item)}" for "${hit.wanted}".`);
      before = item.open || (item.type === TAB && item.on) ? null : w.all;
      const how = await w.open(item);
      w.opened.push({ hit: item, how });
      w.from = item;
      if (how === 'open') before = null;
      if (last) {
        const { things: inside } = await w.level(['\u0000'], { before });
        return { things: inside, names: done };
      }
    }
  } catch (e) {
    if (!(e instanceof Aborted) && !e.keep) await w.close().catch(() => {});
    throw e;
  } finally {
    if (w.agreed) bob.granted = false;
  }
}
const keep = (e) => Object.assign(e, { keep: true });

module.exports = { walk, contents };
