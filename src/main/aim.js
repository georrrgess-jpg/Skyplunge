'use strict';
// Finds things on the screen by name or number and gets the mouse onto them,
// with the same checks as any other click.
const { pick, plain, nearby, beside, follow, sameControl, tidyName, short, kindOf, FIELDS } = require('./outline');
const { Aborted, sleep } = require('./input');
const { split, choose, called, inARow, mark, anchor, texted, saying } = require('./which');
const { reference, resolve, position } = require('./relative');
const { needless } = require('./needless');
const { almost } = require('./almost');
const { further, worth } = require('./further');
const { runOK } = require('./active-field');
const { watch } = require('./slipped');
const { onTop: onTopOf } = require('./steps/box');

const FRESH_MS = 1200; // a list older than this may no longer be true
const PATIENCE_MS = 1300; // a page may still be drawing the button
const OTHERWISE_MS = 350; // by then what has the very name would most likely be there, and the same in other letters will do

const DROPDOWN = 50003, PAGE = 50030, MENU = 50011;
const OPENS_MS = 450; // a menu that he has just pressed may take this long to come open

/** Nothing was pressed yet, so another way may be tried. @param more `waited`: trying the same again is no use */
const missing = (text, more) => Object.assign(new Error(text), { missing: true, ...more });

const quoted = (names) => names.map((n) => `"${n}"`).join(' or ');
const numbered = (items) => items.map((r) => `#${r.id} ${short(r.name, 40)}`).join(', ');

/** The window he works in, which need not have the keyboard. */
const workIn = (bob) => (bob.workWindow ? bob.workWindow() : bob.input.foreground());

/** The latest list of what is on screen, if nothing can have changed since. */
function fresh(bob) {
  const { uia, input } = bob;
  const { seen } = uia;
  return seen && String(seen.hwnd) === String(workIn(bob)) && seen.at > Math.max(input.injectedAt || 0, input.lastUserAt || 0) && Date.now() - seen.at < FRESH_MS ? seen : null;
}

/** "#4 Edit (beside Anna), #9 Edit (beside Tom)" */
function tellApart(bob, list, many) {
  bob.uia.numbered = list; // these numbers now count
  const texts = list.wide && texted(list).filter((r) => !r.password);
  return many.slice(0, 8).map((r) => {
    const [mate] = texts ? [] : beside(list.items, r), by = texts ? mark(r, many, texts.filter((t) => !!t.front === !!r.front && t.layer === r.layer)).replace(/[“”]/g, '"') : mate ? `beside "${short(mate, 30)}"` : '';
    const where = by || (many.length > 1 ? position(r, many) : '');
    const state = r.on === undefined ? '' : r.on ? 'on' : 'off';
    const details = [many.some((it) => it.type !== r.type) && kindOf(r.type), state, r.open === undefined ? '' : r.open ? 'expanded' : 'collapsed'].filter(Boolean);
    return `#${r.id} ${short(r.name, 40)}${where ? ` (${where})` : ''}${details.length ? ` [${details.join(' ')}]` : ''}`;
  }).join(', ') + (many.length > 8 ? ` and ${many.length - 8} more` : '');
}

/** Several things have the name. The one that is meant by what is around them, or an error that tells them apart. */
async function oneOf(bob, hwnd, hit, list, options) {
  const all = await bob.uia.surroundings?.(hwnd), some = all && called(all, hit.wanted, options);
  // A short "press Edit" may leave the direction in the user's request. It takes precedence over a newly appeared button.
  const wish = reference((bob.wish || '').replace(/^(?:please )?(?:click|press|tap|hit|choose|select) (?:on )?/i, '').replace(/ please[.!?]?$/i, ''));
  if (some && wish && pick(some.many, [wish.what])) {
    const chosen = resolve(wish, all, { only: some.many });
    if (chosen.item) return { ...chosen, wanted: hit.wanted, why: `Chose the one ${chosen.mark}, going by the request` };
    throw missing(`I can't tell which "${hit.wanted}" you meant. ${tellApart(bob, all, some.many)}. Press the right one by its number`, { waited: true });
  }
  if (some?.many.length === 1) return { ...hit, many: undefined, item: some.many[0] };
  const one = some && choose(bob, hwnd, some.many, all);
  if (one) return { ...hit, many: undefined, item: one.item, mark: one.mark, by: one.by, why: `${some.many.length} things are called "${short(one.item.name, 40)}"; this was ${one.why}` };
  const told = some ? [all, some.many] : [list, hit.many || []];
  if (!told[0]) throw missing(`${hit.count} different things are called "${hit.wanted}"; click the right one by its position`, { waited: true });
  throw missing(`${told[1].length} things fit "${hit.wanted}": ${tellApart(bob, ...told)}. Press the right one by its number`, { waited: true });
}

/** "Delete in Invoice 3", "Save under Billing", "second Open": the thing by its name and by where it stands. Null when that is no way to read it. */
async function placed(bob, hwnd, names, { types, signal }) {
  const { uia } = bob;
  let all = null, tied = null;
  for (const name of names) {
    const ref = reference(name);
    if (ref) {
      all ||= await uia.surroundings?.(hwnd);
      if (signal?.aborted) throw new Aborted();
      if (!all) continue;
      const choice = resolve(ref, all, { types });
      if (choice.item) return { ...choice, wanted: name };
      if (ref.where) {
        const row = await uia.find(hwnd, [ref.where], { exact: true });
        if (row?.away) return { row };
      }
      if (choice.many.length) return { tied: `I can't match "${short(name, 70)}" with certainty. ${tellApart(bob, all, choice.many)}. Check the list before pressing anything` };
      continue; // don't let the generic row matcher discard an explicit direction or state
    }
    for (const way of split(name)) {
      all ||= await uia.surroundings?.(hwnd);
      const some = all && called(all, way.what, { types });
      if (!some || (way.nth && !inARow(way.what, some.many))) continue;
      const one = choose(bob, hwnd, some.many, all, way);
      if (one) return { item: one.item, wanted: name, near: some.near, mark: one.mark, by: one.by };
      tied ||= { ...way, some };
    }
  }
  if (!tied?.where) return null;
  // The row may be further down, and its buttons with it.
  const row = await uia.find(hwnd, [tied.where], { exact: true });
  if (row?.away) return { row };
  return tied.some.many.length > 1 ? { tied: `none of the ${tied.some.many.length} called "${short(tied.what, 40)}" is certain to belong to "${short(tied.where, 40)}": ${tellApart(bob, all, tied.some.many)}. Press the right one by its number` } : null;
}

/** Waits until something holds still, and gives it as it then is; null when it is not in view. */
async function atRest(bob, hwnd, hit, types, signal, most = 1000) {
  const near = (r) => (last ? Math.hypot(r.x - last.x, r.y - last.y) : 0);
  let last = null;
  for (const end = Date.now() + most; Date.now() < end; ) {
    await sleep(40);
    if (signal?.aborted) throw new Aborted();
    const now = await bob.uia.find(hwnd, [hit.name], { exact: true, types });
    const still = now && !now.many && now.type === hit.type && hit.layer === now.layer &&
      (!hit.url || hit.url === now.url) && (!hit.automationId || hit.automationId === now.automationId);
    if (still && last && !near(now)) return now;
    last = still ? now : null;
  }
  return null; // the last sample alone cannot establish that a scrolling control has stopped
}

/**
 * Turns the wheel until something stands in the middle part of the window: a first small turn shows how far one goes,
 * and then it is the rest and no more. @returns the thing as it then is, or null when the wheel does not move it
 */
async function roll(bob, hwnd, hit, types, signal, { most = 10 } = {}) {
  const { uia, input } = bob, a = input.area?.(hwnd);
  if (!a || !input.scroll || hit.type === MENU) return null; // the wheel turns what lies under a menu, or closes it
  const x = Math.round(Math.max(a.x + a.w * 0.1, Math.min(a.x + a.w * 0.9, hit.x))), y = Math.round(a.y + a.h / 2), room = a.h * 0.3;
  let now = hit, notch = 100 * (input.windowInfo?.(hwnd)?.scale || 1), last = null;
  for (let i = 0; i < most; i++) {
    const off = now.y - y;
    if (i && !now.away && (Math.abs(off) <= room || Math.abs(off - last) < 2)) return now;
    if (i && Math.abs(off - last) < 2) return null; // it has come to its end, or does not hear the wheel
    const wish = Math.round(off / notch), turn = Math.sign(off) * Math.max(1, Math.min(i ? 40 : 3, Math.abs(wish)));
    await input.scroll(x, y, turn, false, signal);
    uia.seen = null;
    const then = await atRest(bob, hwnd, now, types, signal);
    if (!then) return null;
    if (Math.abs(off - (then.y - y)) > 4) notch = Math.abs((off - (then.y - y)) / turn);
    last = off;
    now = then;
  }
  return now.away ? null : now;
}

/** Brings something into view that is further down or up, and waits until it holds still. */
async function reach(bob, hwnd, hit, types, signal) {
  const { uia, input } = bob, gone = (why) => missing(`"${short(hit.name, 60)}" is ${why}; scroll to it first`), more = (r) => ({ ...r, wanted: hit.wanted });
  if (await uia.act?.(hwnd, hit, 'scroll')) {
    input.mark?.(); // what was seen before is no longer where it was
    uia.seen = null;
    const now = await atRest(bob, hwnd, hit, types, signal);
    if (now && !now.away) return more(now);
    if (!now) throw gone('out of view and did not come up');
  }
  const there = await roll(bob, hwnd, hit, types, signal);
  if (!there) throw gone('there but out of view');
  return more(there);
}

/** Scrolls to words, a heading or anything else that is written further down or up. @returns what there is to say about it */
async function bring(bob, names, signal) {
  const { uia } = bob, hwnd = workIn(bob);
  for (const end = Date.now() + PATIENCE_MS; ; await sleep(120)) {
    const hit = (await uia.find(hwnd, names, { exact: true })) || (await uia.find(hwnd, names));
    if (signal?.aborted) throw new Aborted();
    if (hit?.many) throw missing(`${hit.many} things here say "${hit.wanted}"; use words that are there only once, or scroll by notches`, { waited: true });
    if (hit) {
      const name = short(hit.name, 60);
      if (hit.away) await reach(bob, hwnd, hit, null, signal);
      return `“${name}” is in view${hit.away ? ' now' : ' already'}.`;
    }
    if (Date.now() < end) continue;
    const { hit: found, told } = await further(bob, hwnd, names, () => uia.find(hwnd, names, { exact: true }).then((r) => (r?.away ? null : r)), { signal, list: await uia.outline?.(hwnd, { patience: 700 }), words: true });
    if (found && !found.many) return `“${short(found.name, 60)}” is in view now.`;
    throw missing(`nothing here says ${quoted(names)}; ${told || 'it may be on another page'}`, { waited: true });
  }
}

/**
 * The thing in the front window that goes by one of these names. Waits a moment for it to appear.
 * @param exact only the whole name counts  @param types only things of these kinds  @param again don't go by the last list
 * @param fits a test for where it has to be; then only what is in the list counts  @param on a list that makes only what is in view is turned further for it
 */
async function locate(bob, names, signal, { exact = false, types = null, patience = PATIENCE_MS, again = false, fits = null, on = false } = {}) {
  const { uia } = bob, begun = Date.now();
  let list = null, tied = '', moved = false;
  for (let i = 0, end = Date.now() + patience; ; i++) {
    if (signal?.aborted) throw new Aborted();
    const hwnd = workIn(bob);
    list = (!i && !again && fresh(bob)) || (await uia.outline?.(hwnd, { patience: i ? 700 : 300 })) || null;
    let hit = list && pick(fits ? list.items.filter(fits) : list.items, names, { exact, types });
    const disabled = list?.grey?.length && pick(fits ? list.grey.filter(fits) : list.grey, names, { exact: true, types });
    if (disabled && (!hit || hit.near || (!hit.item?.front && (disabled.item || disabled.many[0]).front))) {
      if (Date.now() >= end) break;
      await sleep(90);
      continue;
    }
    // The list has only the likeliest things in view. The real thing may be further down, or plain text.
    if ((!hit || hit.near) && !fits) {
      const other = await uia.find(hwnd, names, { exact: exact || !!hit, types });
      if (other?.many && !hit) hit = await oneOf(bob, hwnd, { wanted: other.wanted, count: other.many }, null, { exact: true, types });
      if (other && !other.many) {
        const there = !other.away ? other : await reach(bob, hwnd, other, types, signal).catch((e) => {
          if (e instanceof Aborted || !hit) throw e; // else the near one in view will do
        });
        if (there) hit = { item: there, wanted: other.wanted, near: other.near };
      }
      if (!hit && !exact) {
        const at = await placed(bob, hwnd, names, { types, signal });
        if (at?.row && !moved) {
          moved = true;
          await reach(bob, hwnd, at.row, null, signal);
          again = true;
          i = -1;
          continue;
        }
        if (at?.item) hit = at;
        tied = at?.tied || '';
      }
    }
    // Nothing has that name. It may be written another way, or be nearly that.
    const over = Date.now() >= end;
    if (!hit && !exact && !fits && !tied && list && (over || Date.now() - begun >= OTHERWISE_MS) && !(over && !types && bob.knownWay?.(names))) hit = almost(list.items, names, { types, close: over });
    if (signal?.aborted) throw new Aborted();
    // He has just pressed a menu, and what has this name was there before: the one in the menu is on its way.
    if (hit && !fits && comingUp(bob, hit.many || [hit.item])) {
      await sleep(50);
      again = true;
      continue;
    }
    if (hit?.many && fits) throw missing(`${hit.many.length} things fit "${hit.wanted}": ${tellApart(bob, list, hit.many)}. Press the right one by its number`, { waited: true });
    if (hit?.many) hit = await oneOf(bob, hwnd, hit, list, { exact, types }).catch(async (e) => {
      // "plus | + in Oat milk": the first is there on every row, and the second says which.
      const at = e.missing && !exact && names.length > 1 && names.some((n) => split(n).some((w) => w.where)) ? await placed(bob, hwnd, names, { types, signal }) : null;
      if (at?.item) return at;
      throw e;
    });
    if (hit) return { ...hit.item, wanted: hit.wanted, near: hit.near, ...(hit.mark ? { mark: hit.mark } : {}), ...(hit.by ? { by: hit.by } : {}), ...(hit.check ? { check: hit.check } : {}), ...(hit.why ? { why: hit.why } : {}) };
    if (Date.now() >= end) break;
    await sleep(90);
  }
  const grey = list?.grey?.length && pick(list.grey, names, { exact: true, types });
  if (grey) throw missing(`"${short((grey.item || grey.many[0]).name, 60)}" is there but greyed out, so a click does nothing: something has to be filled in, ticked or chosen first, or it is still busy`, { waited: true });
  if (tied) throw missing(tied, { waited: true });
  const way = types ? null : bob.knownWay?.(names);
  if (way) throw missing(`nothing called ${quoted(names)} is in view, but it was in a menu here before: \`menu ${way.join(' > ')}\``, { waited: true });
  if (on && !again && !types && worth(list, names)) {
    const hwnd = workIn(bob), { hit, told } = await further(bob, hwnd, names, () => uia.find(hwnd, names, { exact: true }).then((r) => (r?.away ? null : r)), { signal, list });
    if (hit?.many) throw missing(`${hit.many} things here are called "${hit.wanted}"; press the right one by its position`, { waited: true });
    const there = hit && (await atRest(bob, hwnd, hit, null, signal));
    if (there) return { ...there, wanted: hit.wanted };
    if (told) throw missing(`nothing called ${quoted(names)} was found by name; ${told}`, { waited: true });
  }
  const close = list ? nearby(types ? list.items.filter((r) => types.has(r.type)) : list.items, names) : [];
  if (close.length) uia.numbered = list;
  throw missing(`nothing called ${quoted(names)} was found by name${close.length ? `; there is ${numbered(close)}. Press one of those by its number, or click it by its position instead` : '; click it by its position instead'}`);
}

/** Whether a menu that he pressed a moment ago is still to come, and all of these were there before it. */
const comingUp = ({ pressed }, some) => !!pressed?.opens && Date.now() - pressed.at < OPENS_MS && some.every((it) => !it.front && pressed.was?.some((r) => r.name === it.name && r.type === it.type && Math.hypot(r.x - it.x, r.y - it.y) <= 8));

/** A list that was cut from a larger one, or one made by hand, has its numbers in order. */
const numberIn = (list, id) => (list.byId ? list.byId(id) : list.items[id - 1]);

const MARKABLE = new Set([50007, 50029]); // files, photos, mails, rows: the parts of a list
/** Keeps which entries of a list he has marked himself for this wish: a plain click marks one and nothing else, one with ctrl adds to them. */
function marks(bob, hwnd, hit, mods = []) {
  if (!MARKABLE.has(hit.type) || !hit.name) return;
  const old = marking(bob, hwnd), others = old.filter((n) => n !== hit.name), names = !mods.length ? [hit.name] : mods.includes('ctrl') && hit.on === true ? others : [...others, hit.name];
  bob.marking = { hwnd: String(hwnd), wish: bob.wish || bob.request, names };
}
const marking = ({ marking: m, wish, request }, hwnd) => (m?.hwnd === String(hwnd) && m.wish === (wish || request) ? m.names : []);

/** The thing that has this number in the last list, once it is certain that it is still the same thing. */
async function byNumber(bob, id, signal, { again = false } = {}) {
  const { uia } = bob, old = uia.numbered, was = old && numberIn(old, id);
  if (!was && old?.retired?.has(Number(id))) throw missing(`#${id} has gone or moved. Read the current list before pressing it`, { waited: true });
  if (!was) throw new Error(old ? `the last list has no #${id}` : 'nothing on the screen has a number yet; use list first, or press it by name');
  const gone = (why) => missing(`#${id}${was.name ? ` (${short(was.name, 40)})` : ''} ${why}`, { waited: true });
  const hwnd = workIn(bob);
  if (String(hwnd) !== String(old.hwnd)) throw gone('is in a window that is no longer in front; look again');
  const alike = old.items.filter((r) => r.name === was.name);
  const told = (r, list) => {
    if (alike.length < 2) return r;
    const texts = [...(list.notes || []), ...(list.headings || []), ...list.items].filter((t) => !t.password && t.name && !!t.front === !!r.front && t.layer === r.layer);
    const many = list.items.filter((t) => t.name === r.name);
    const label = beside(list.items, r)[0];
    const by = list.wide ? anchor(r, many, texts) : texts.find((t) => t.name === label);
    const clue = list.wide ? mark(r, many, texts) : label && `beside “${short(label, 30)}”`;
    return { ...r, mark: clue || (many.length > 1 ? position(r, many) : ''), ...(by ? { by } : {}) };
  };
  if (!again && fresh(bob) === old) return told(was, old);
  // Something has happened since. When there was only one of that name, a look at its place is enough, though it may be on or off by now.
  if (!again && was.name && !was.url && !was.front && was.open === undefined && !was.focused && old.items.filter((r) => r.name === was.name).length === 1 && (await uia.at?.(was.x, was.y, was))?.mine) return { ...was, on: undefined };
  const now = old.wide ? await uia.surroundings(hwnd, { patience: 2600 }) : await uia.outline(hwnd, { patience: 2600 });
  if (signal?.aborted) throw new Aborted();
  if (!now) throw gone('could not be checked again; press it by name or click it by its position');
  const all = (list) => (list.wide ? [...list.items, ...texted(list).filter((r) => !r.id)] : list.items);
  const hit = follow(was, all(old), all(now));
  if (!hit) throw gone('has gone or moved; look again before pressing it');
  return told(hit, now);
}

/**
 * What lies on top of `hit` where it would be clicked, or ''. Places and sizes
 * can't tell that: a banner around a button looks like what the button is in.
 * So Windows is asked whether what is there belongs to the button.
 * `hit.within` knows better for an entry of a menu: whether the window of that menu is uppermost there, see menus/walk.js.
 */
async function onTop(bob, hit, { x, y } = hit, told = null) {
  if (hit.within?.(x, y)) return '';
  const under = (await bob.uia.lookAt?.(x, y, hit)) || told; // a busy browser may not answer twice: what it said the first time then stands
  if (!under || under.mine) return ''; // nobody knows, or it is itself
  const name = tidyName(under.name), button = tidyName(under.button);
  if (under.mine === undefined && hit.name && [name, button].includes(tidyName(hit.name))) return '';
  if (await bob.uia.around?.(x, y, hit)) return '';
  return button || (under.type !== PAGE && name) || 'something else';
}

/** Whether "press 2" means number 2 of the last list. It may also be the 2 of a calculator, or "Page 2". */
function isNumber(bob, cmd) {
  const { id, bare, called } = cmd, { numbered: list } = bob.uia;
  if (called && id) {
    // "#51 Taxi 23.40" is what the row is called, unless the last list has a 51 that goes by these words.
    const words = plain(called).split(' ').filter((w) => w !== String(id)), own = list && String(list.hwnd) === String(workIn(bob)) && numberIn(list, id), has = own && plain(own.name).split(' ');
    if (own && !plain(own.name).startsWith(plain(called)) && (!words.length || words.some((w) => has.includes(w)))) return true;
    Object.assign(cmd, { names: [called], id: undefined, called: undefined });
    return false;
  }
  if (!id || !bare) return !!id;
  if (!list || String(list.hwnd) !== String(workIn(bob))) return false;
  const said = list.items.filter((r) => plain(r.name).split(' ').includes(String(id)));
  if (said.some((r) => plain(r.name) === String(id))) return false;
  const other = said.find((r) => r.id !== id), own = numberIn(list, id);
  if (other) throw new Error(`"${id}" may be ${numbered(own ? [own, other] : [other])}; press the right one with # in front of its number`);
  return true;
}

const CLEARS_MS = 30;
/** One of Bob's own windows may lie there, which he does not see in his picture. It lets the mouse through for a moment, see parts/under.js. */
async function uncover({ input }, p) {
  for (let i = 0; i < 4 && input.ownAt?.(p.x, p.y); i++) {
    input.emit('under', { x: p.x, y: p.y });
    await sleep(CLEARS_MS);
  }
}

/** Clicks what goes by a name or a number: `press Save`, `press #14`, `double #3`. */
async function press(bob, cmd, batch) {
  const byId = isNumber(bob, cmd);
  const find = (again) => (byId ? byNumber(bob, cmd.id, batch.signal, { again }) : locate(bob, cmd.names, batch.signal, { again, on: true }));
  return hitIt(bob, find, cmd.how || 'click', batch, { mods: cmd.mods });
}

/** The small picture of the screen, and when it was there. */
const dated = (look) => Promise.resolve(look).then((seen) => seen && { seen, at: Date.now() }, () => null);

/**
 * Remembers a press: what was there before it, so that it can be told later what came up, and whether anything did.
 * @param way 'mouse' or 'inside'
 */
function noted(bob, hit, way, { hwnd = workIn(bob), spot = hit, how = 'click', asked = false } = {}) {
  const { uia, input } = bob, list = uia.seen && String(uia.seen.hwnd) === String(hwnd) ? uia.seen : null, was = list?.spots || null;
  const look = bob.screen?.look && bob.batch ? dated(bob.screen.look()) : null;
  bob.pressed = {
    at: Date.now(), hwnd, hit, way, how, spot, asked, was, list, tries: 0, opens: hit.type === MENU && how === 'click', moves: bob.batch?.moves, title: input.foregroundTitle?.(),
    windows: input.listWindows().length, boxes: (input.popupsOver?.(hwnd) || []).length, look, tried: bob.tried,
  };
}

const SLIPS_MS = 80;
const SLOW_MS = 700; // together with SURE_MS as long as a page that is still loading is worth
const BROWSERS = /^(?:chrome|msedge|firefox|brave|opera|vivaldi|arc)$/;
const SURE_MS = 400; // a browser on a busy PC takes its time to say that something has just moved
const moved = () => Object.assign(new Error('the control moved before it could be pressed'), { moved: true });

/** The button can look unchanged when a sort has replaced the record beside it. */
async function checkLabel(bob, hit, by) {
  const { uia } = bob;
  if (hit.rowKey) {
    // The provider can reuse a button and its rectangle for another record.
    // One point cannot check several columns. Do not use the cached outline.
    const now = await uia.surroundings?.(workIn(bob), { patience: PATIENCE_MS, most: 1200 });
    const matches = now?.items.filter((r) => sameControl(hit, r) && sameControl(r, hit) && !r.off &&
      Math.hypot(r.x - hit.x, r.y - hit.y) <= 4 && r.on === hit.on && r.open === hit.open);
    if (matches?.length !== 1 || (!hit.front && now.items.some((r) => r.front))) throw moved();
  }
  if (!by || !uia.lookAt) return;
  const row = await uia.lookAt(by.x, by.y, by);
  if (row?.mine || (row?.mine === undefined && row && tidyName(row.name) === by.name)) return;
  if (!(await uia.around?.(by.x, by.y, by))) throw moved();
}

/**
 * Asked when the pointer is there and the button about to go down: whether the thing still is. Pages move while they load.
 * @param by what tells it from others of that name, such as the label of its row: the next row may have moved up
 */
async function stillThere(bob, hit, spot, by = null) {
  const { uia } = bob;
  await checkLabel(bob, hit, by);
  // A browser says at first what was there a moment ago, so only its second answer counts. A program that hangs is not waited for.
  // A page that is still loading gets longer: better late than beside it. All looks together share that time.
  const from = Date.now(), late = Symbol('late'), told = Promise.resolve(uia.lookAt ? uia.lookAt(spot.x, spot.y, hit, { strict: !!hit.rowKey }) : uia.at?.(spot.x, spot.y, hit));
  const within = (answer, most) => Promise.race([answer, sleep(Math.max(0, most - (Date.now() - from))).then(() => late)]);
  let now = await within(told, SURE_MS);
  if (now === late && BROWSERS.test(bob.input.foregroundExe?.() || '')) now = await within(told, SURE_MS + SLOW_MS);
  if (now === late) now = null;
  if (!now && (hit.layer || hit.check || hit.automationId || hit.url || hit.help || hit.rowKey || by || bob.pressed?.asked)) throw moved();
  // Some buttons slip away as the pointer comes, and on a busy PC the browser tells of that a little later still.
  if (now?.mine && now.guess) {
    await sleep(SLIPS_MS);
    const again = await within(uia.at?.(spot.x, spot.y, hit), SURE_MS + SLOW_MS);
    if (again && again !== late) now = again;
  }
  if (now && !now.mine && (await onTop(bob, hit, spot, now))) throw moved();
  // The foreground can stay put while a separate popup arrives over it. Older apps may give no handle at a point.
  const top = hit.origin && bob.input.windowAt?.(spot.x, spot.y);
  if (top && Number(top) !== hit.origin && !hit.within?.(spot.x, spot.y)) throw moved();
  if (bob.pressed) bob.pressed.at = Date.now();
}

const WORDLESS = /[\d\s:.,%/()–-]+/g; // clocks and counters change by themselves
/** Whether two answers about one place speak of the same thing. Where nothing was known there is nothing to compare. */
const sameThing = (was, it) => {
  const name = (r) => tidyName(r.button || r.name).replace(WORDLESS, '');
  return !was || !it || (it.type === was.type && name(it) === name(was));
};

/**
 * The same for a point where he knows of no button or box: what lies there has to be what lay there when he chose it, and in the same window.
 * @param was what Windows told then, or null  @param top the window that was uppermost there
 */
async function sameSpot({ uia, input }, spot, was, top) {
  const now = top && input.windowAt?.(spot.x, spot.y);
  if (now && Number(now) !== Number(top)) throw moved();
  if (was && !sameThing(was, await uia.at?.(spot.x, spot.y))) throw moved();
}

/**
 * Clicks what `find` finds, after making sure that nothing lies on top and that no approval is needed.
 * @param find (again) => the thing; `again` when the last list was not to be trusted
 * @param how 'click', 'double', 'right' or 'middle'
 * @param mods keys that are held meanwhile: then it takes the mouse, and once more would undo it  @param unless (hit) => whether it is as wished already
 */
async function hitIt(bob, find, how, { signal, notes = [] }, { mods = [], unless = null } = {}) {
  const { uia, input } = bob, hwnd = workIn(bob), held = mods.length > 0;
  let agreed = ''; // the question that has been answered with yes
  let original;
  const sameWindow = () => {
    if (signal?.aborted) throw new Aborted();
    if (String(workIn(bob)) !== String(hwnd)) throw missing('the window changed before the press. Look again', { waited: true, keep: true });
  };
  for (let turn = 0; ; turn++) {
    let hit, spot, question, over, quiet;
    for (let i = 0; i < 2; i++) {
      sameWindow();
      hit = await find(turn + i > 0);
      sameWindow();
      // A popup may replace the original window under the mouse. Check both directions, even if the text is identical.
      if (hwnd && !hit.layer) hit = { ...hit, origin: Number(hwnd) };
      if (!hit.check && hit.type === 50002 && hit.on !== undefined) hit = { ...hit, check: ['on', hit.on] };
      // Re-run the reference, but never substitute a different link, row or action for the one already checked.
      if (original && (!sameControl(original, hit) || (original.by && (!hit.by || !sameControl(original.by, hit.by))) ||
          (original.rowLabel && hit.rowLabel !== original.rowLabel) || (original.check && hit[original.check[0]] !== original.check[1]))) {
        throw missing(`"${short(original.name, 60)}" changed before the press. Look again`, { waited: true, keep: true });
      }
      original ||= hit;
      if (!i && !turn && unless?.(hit)) return { ...hit, on: true };
      if (!i && !turn && how === 'click' && !held) {
        const spare = await needless(bob, hit, hit.name || hit.wanted || '', bob.batch, { named: true });
        if (spare) {
          notes.push(spare);
          bob.granted = false;
          bob.touchdown?.(hit, hit);
          return { ...hit, on: true }; // it is as it should be
        }
      }
      await uncover(bob, hit);
      const target = { op: how === 'double' ? 'double' : 'click', mods, label: hit.name || hit.wanted || '' };
      quiet = how === 'click' && !held && !hit.byMouse && !!uia.canPress?.(hit);
      // The pointer is on its way while the checks are made, so they cost no time.
      [over, question] = await Promise.all([onTop(bob, hit), bob.risk(target, () => hit), quiet ? null : input.glide(hit.x, hit.y, signal)]);
      spot = hit;
      if (!over) break;
      if (!i) await sleep(120); // it may have moved, or something may just be going away
    }
    const name = short(hit.name || hit.wanted || '', 60);
    if (over) {
      spot = await barePart(bob, hit);
      question = await bob.risk({ op: 'click', mods: [], label: name }, () => hit, name); // about the thing itself, not what covers it
    }
    // Of several with that name the user is told which one it is.
    if (!bob.batch?.going) question = saying(question, hit.mark);
    if (held && !spot) throw missing(`"${name}" is covered by "${short(over, 60)}"; deal with that first`, { waited: true });
    const submit = how !== 'right' && runOK(input, name);
    const asks = submit || (question && question !== agreed && !bob.granted);
    let verifyRun;
    if (submit) {
      if (!spot || held || how !== 'click') throw missing('Use one click on the visible OK button in Run.', { waited: true, keep: true });
      verifyRun = await bob.guardRunSubmit(signal);
    } else if (question !== agreed) await bob.permit(question, signal);
    if (asks && spot && (await onTop(bob, hit, spot))) throw new Error('the screen changed while the user was asked; look again');
    agreed = question;
    const told = () => {
      if (how === 'click') marks(bob, hwnd, hit, mods);
      if (hit.near) notes.push(`Pressed "${name}", the closest to "${hit.wanted}".`);
      if (hit.why) notes.push(`${hit.why}.`);
      return hit;
    };
    if (await bob.slip?.settled(bob.batch)) continue; // the click before this one went elsewhere, and that has been put right
    try {
      if (quiet || !spot) await checkLabel(bob, hit, hit.by);
      sameWindow();
      if (quiet && !over && (await fromInside(bob, hwnd, hit, name, { signal, notes, once: submit || !!question, verifyRun }))) return told();
      if (spot) {
        if (held) bob.pressed = null; // see to it that nobody presses it a second time
        else noted(bob, hit, 'mouse', { spot, how, asked: !!question });
        const sure = async () => {
          await stillThere(bob, hit, spot, hit.by);
          if (verifyRun) await verifyRun();
          sameWindow();
        };
        await bob.goesOut?.();
        await input.click(spot.x, spot.y, { ...(how === 'double' ? { count: 2 } : { button: how === 'click' ? 'left' : how }), ...(held ? { mods } : {}), signal, sure });
        if (how === 'click' && !held && !question && !submit) watch(bob, hit, spot, false);
      }
    } catch (e) {
      if (!e.moved) throw e;
      bob.pressed = null;
      uia.seen = null;
      if (turn < 2) continue;
      throw missing(`"${name}" keeps moving, so it was not clicked; wait until the page has loaded`, { waited: true, keep: true });
    }
    if (!spot) {
      await bob.goesOut?.();
      const done = how === 'click' ? await uia.act(workIn(bob), hit, FIELDS.has(hit.type) && hit.type !== DROPDOWN ? 'focus' : 'press') : '';
      input.mark?.();
      if (done === '') {
        // A bar of the page lies over it. A little scrolling brings it out from under that.
        const lid = turn ? null : await uia.at?.(hit.x, hit.y), a = lid && input.area?.(workIn(bob));
        const out = !a || lid.w < a.w / 2 || lid.h > a.h * 0.4 ? null : await roll(bob, workIn(bob), hit, null, signal, { most: 2 });
        if (out && !(await onTop(bob, out))) {
          const { find: _, ...was } = hit;
          find = async () => ({ ...was, ...out });
          continue;
        }
        throw missing(`"${name}" is covered by "${short(over, 60)}"; deal with that first${await onTopOf(bob)}`);
      }
      notes.push(`"${name}" lies under "${short(over, 60)}", so it was pressed without the mouse.`);
    }
    bob.granted = false; // one approval covers one step
    bob.touchdown(spot || hit, uia.at && !question ? hit : null);
    return told();
  }
}

const LINK = 50005, TAB = 50019;
const HARMLESS = new Set([LINK, TAB]); // menu commands and buttons may have an effect that isn't visible
const LOADS = /\b(?:down ?loads?|export|install(?:er)?|file|attachment|invoice|receipt|pdf|csv|zip|herunterladen|télécharger|descargar|scarica|downloaden|baixar)\b|\.[a-z]\w{1,4}$/i; // this would be fetched twice, and a download shows nothing until the server answers

/**
 * Presses something without the mouse, in any window. It has been approved by then.
 * @param once whether pressing it a second time might do harm
 * @returns whether it is done; if not, nothing has happened and the mouse has to do it
 */
async function fromInside(bob, hwnd, hit, name, { signal, notes, once, verifyRun }) {
  const { uia, input } = bob, windows = () => JSON.stringify(input.listWindows().map((w) => [String(w.id), w.title]));
  const doubt = HARMLESS.has(hit.type) && !once && !(hit.type === LINK && LOADS.test(hit.name || name)), was = doubt ? [windows(), await glimpse(bob)] : null;
  if (verifyRun) await verifyRun();
  bob.screen?.mark?.();
  noted(bob, hit, 'inside', { hwnd, asked: once });
  await bob.goesOut?.();
  const r = await uia.pressIn(hwnd, hit);
  // Stopped in this very moment: it has been pressed, and "carry on" must not press it once more.
  const stopped = () => Object.assign(new Aborted(), { landed: r.quiet });
  if (signal?.aborted) throw stopped();
  if (r.moved) throw moved();
  if (!r.quiet) return false;
  if (r.way && r.sure === false && was?.[1]) {
    // The program says that it did it. Where nothing at all moves after that, it only said so.
    let same = true;
    // A page that is slow to answer has not moved yet either, and would be asked for twice.
    for (const end = Date.now() + (hit.type === LINK ? 1200 : 600); same && Date.now() < end; ) {
      await sleep(80);
      if (signal?.aborted) throw stopped();
      const now = await glimpse(bob);
      same = windows() === was[0] && !!now && Buffer.compare(Buffer.from(now), Buffer.from(was[1])) === 0;
    }
    if (same) return false;
  }
  input.mark?.();
  uia.seen = null;
  bob.granted = false; // one approval covers one step
  bob.landing = null; // there is no click on its way
  if (!r.way) notes.push(`"${name}" was pressed, but the program has not answered yet. Look before pressing it again.`);
  return true;
}

/** The screen in small, or null. */
const glimpse = async (bob) => (await Promise.resolve(bob.glimpse?.()).catch(() => null)) || null;

/** Where something sticks out from under what covers its middle: the point with the most room around it, nearest to the middle. Null when nothing does. */
async function barePart(bob, hit) {
  const { uia } = bob, across = [-0.42, -0.22, 0, 0.22, 0.42], down = hit.h >= 14 ? [-0.38, -0.12, 0.12, 0.38] : [0], grid = down.map((v) => across.map((u) => ({ x: Math.round(hit.x + hit.w * u), y: Math.round(hit.y + hit.h * v) })));
  const free = uia.bare ? await uia.bare(hit, grid.flat()) : null;
  if (!free) {
    // A browser only knows for certain about the last point that it was asked for, so there it is one after the other.
    const at = (u, v) => ({ x: Math.round(hit.x + hit.w * u), y: Math.round(hit.y + hit.h * v) });
    for (const p of [at(-0.38, 0), at(0.38, 0), ...(hit.h >= 14 ? [at(0, -0.36), at(0, 0.36), at(-0.4, -0.36), at(0.4, 0.36)] : [])]) if ((await uia.lookAt(p.x, p.y, hit))?.mine) return p;
    return null;
  }
  const is = (r, c) => !!free[r * across.length + c];
  let best = null;
  for (let r = 0; r < down.length; r++) for (let c = 0; c < across.length; c++) {
    if (!is(r, c)) continue;
    const beside = [[0, -1], [0, 1], [-1, 0], [1, 0]].filter(([a, b]) => r + a >= 0 && r + a < down.length && c + b >= 0 && c + b < across.length && is(r + a, c + b)).length;
    const worth = beside - Math.hypot(across[c], down[r]) * 2;
    if (!best || worth > best.worth) best = { worth, p: grid[r][c] };
  }
  return best?.p || null;
}

module.exports = { MARKABLE, marking, uncover, dated, missing, barePart, noted, stillThere, sameSpot, sameThing, reach, bring, press, hitIt, fromInside, workIn, locate, byNumber, isNumber, onTop, fresh, tellApart };
