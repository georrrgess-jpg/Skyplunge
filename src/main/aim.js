'use strict';
// Finds things on the screen by name or number and gets the mouse onto them,
// with the same checks as any other click.
const { pick, nearby, beside, follow, holds, tidyName, short } = require('./outline');
const { Aborted, sleep } = require('./input');

const FRESH_MS = 1200; // a list older than this may no longer be true
const PATIENCE_MS = 1300; // a page may still be drawing the button

const SOLID = new Set([50000, 50002, 50003, 50004]); // a button, checkbox, drop-down or text box has no other buttons in it

const quoted = (names) => names.map((n) => `"${n}"`).join(' or ');
const numbered = (items) => items.map((r) => `#${r.id} ${short(r.name, 40)}`).join(', ');

/** The latest list of what is on screen, if nothing can have changed since. */
function fresh({ uia, input }) {
  const { seen } = uia;
  return seen && String(seen.hwnd) === String(input.foreground()) && seen.at > (input.injectedAt || 0) && Date.now() - seen.at < FRESH_MS ? seen : null;
}

/** "#4 Edit (beside Anna), #9 Edit (beside Tom)" */
function tellApart(bob, list, many) {
  bob.uia.numbered = list; // these numbers now count
  return many.slice(0, 6).map((r) => {
    const [mate] = beside(list.items, r);
    return `#${r.id} ${short(r.name, 40)}${mate ? ` (beside "${short(mate, 30)}")` : ''}`;
  }).join(', ');
}

/** Brings something into view that is further down or up, and waits until it holds still. */
async function reach(bob, hwnd, hit, signal) {
  const { uia } = bob;
  if (!(await uia.act?.(hwnd, hit, 'scroll'))) throw new Error(`"${short(hit.name, 60)}" is there but out of view; scroll to it first`);
  uia.seen = null;
  let last = null;
  for (const end = Date.now() + 1000; Date.now() < end; ) {
    await sleep(40);
    if (signal?.aborted) throw new Aborted();
    const now = await uia.find(hwnd, [hit.name], { exact: true });
    const still = now && !now.many && !now.away;
    if (still && last && last.x === now.x && last.y === now.y) return { ...now, wanted: hit.wanted };
    last = still ? now : null;
  }
  throw new Error(`"${short(hit.name, 60)}" is out of view and did not come up; scroll to it first`);
}

/**
 * The thing in the front window that goes by one of these names. Waits a moment for it to appear.
 * @param exact only the whole name counts  @param types only things of these kinds  @param again don't go by the last list
 */
async function locate(bob, names, signal, { exact = false, types = null, patience = PATIENCE_MS, again = false } = {}) {
  const { uia, input } = bob;
  let list = null;
  for (let i = 0, end = Date.now() + patience; ; i++) {
    const hwnd = input.foreground();
    list = (!i && !again && fresh(bob)) || (await uia.outline?.(hwnd, { patience: i ? 700 : 300 })) || null;
    let hit = list && pick(list.items, names, { exact, types });
    // The list has only the likeliest things in view. The real thing may be further down, or plain text.
    if ((!hit || hit.near) && !types) {
      const other = await uia.find(hwnd, names, { exact: exact || !!hit });
      if (other?.many && !hit) throw new Error(`${other.many} different things are called "${other.wanted}"; click the right one by its position`);
      if (other && !other.many) hit = { item: other.away ? await reach(bob, hwnd, other, signal) : other, wanted: other.wanted };
    }
    if (signal?.aborted) throw new Aborted();
    if (hit?.many) throw new Error(`${hit.many.length} things fit "${hit.wanted}": ${tellApart(bob, list, hit.many)}. Press the right one by its number`);
    if (hit) return { ...hit.item, wanted: hit.wanted, near: hit.near };
    if (Date.now() >= end) break;
    await sleep(90);
  }
  const close = list ? nearby(types ? list.items.filter((r) => types.has(r.type)) : list.items, names) : [];
  if (close.length) uia.numbered = list;
  throw new Error(`nothing called ${quoted(names)} was found by name${close.length ? `; there is ${numbered(close)}. Press one of those by its number, or click it by its position instead` : '; click it by its position instead'}`);
}

/** The thing that has this number in the last list, once it is certain that it is still the same thing. */
async function byNumber(bob, id, signal, { again = false } = {}) {
  const { uia, input } = bob, old = uia.numbered, was = old?.items[id - 1];
  if (!was) throw new Error(old ? `the last list has no #${id}` : 'nothing on the screen has a number yet; use list first, or press it by name');
  const gone = (why) => new Error(`#${id}${was.name ? ` (${short(was.name, 40)})` : ''} ${why}`);
  const hwnd = input.foreground();
  if (String(hwnd) !== String(old.hwnd)) throw gone('is in a window that is no longer in front; look again');
  if (!again && fresh(bob) === old) return was;
  // Something has happened since. When there was only one of that name, a look at its place is enough.
  if (!again && was.name && old.items.filter((r) => r.name === was.name).length === 1) {
    const there = await uia.at?.(was.x, was.y);
    if (there && [there.name, there.button].some((n) => n && tidyName(n) === was.name)) return was;
  }
  const now = await uia.outline(hwnd, { patience: 900 });
  if (signal?.aborted) throw new Aborted();
  if (!now) throw gone('could not be checked again; press it by name or click it by its position');
  const hit = follow(was, old.items, now.items);
  if (!hit) throw gone('has gone or moved; look again before pressing it');
  return hit;
}

/** What lies on top of `hit`, going by what Windows finds at its middle, or ''. Only what is certain counts. */
function onTop(hit, under) {
  if (!under?.w || !hit.w) return '';
  const name = tidyName(under.name), button = tidyName(under.button);
  if ([name, button].includes(tidyName(hit.name)) || holds(hit, under, 4)) return ''; // itself, or something in it
  if (holds(under, hit, 4) && !SOLID.has(under.type)) return ''; // what it is in
  return button || name || 'something without a name';
}

/** Clicks what goes by a name or a number: `press Save`, `press #14`, `double #3`. */
function press(bob, cmd, batch) {
  const { numbered: list } = bob.uia;
  // "press 7" is the 7 of a calculator before it is number 7 of a list.
  const byId = cmd.id && !(cmd.bare && (!list || pick(list.items, cmd.names, { exact: true })));
  const find = (again) => (byId ? byNumber(bob, cmd.id, batch.signal, { again }) : locate(bob, cmd.names, batch.signal, { again }));
  return hitIt(bob, find, cmd.how || 'click', batch);
}

/**
 * Clicks what `find` finds, after making sure that nothing lies on top and that no approval is needed.
 * @param find (again) => the thing; `again` when the last list was not to be trusted
 * @param how 'click', 'double', 'right' or 'middle'
 */
async function hitIt(bob, find, how, { signal, notes = [] }) {
  const { uia, input } = bob;
  let hit, spot, question, over;
  for (let i = 0; i < 2; i++) {
    hit = await find(i > 0);
    const target = { op: how === 'double' ? 'double' : 'click', mods: [], label: hit.name || hit.wanted || '' };
    let under;
    // The pointer is on its way while the checks are made, so they cost no time.
    [question, under] = await Promise.all([bob.risk(target, () => hit), uia.at?.(hit.x, hit.y), input.glide(hit.x, hit.y, signal)]);
    spot = hit;
    over = onTop(hit, under);
    if (!over) break;
    if (!i) await sleep(120); // it may have moved, or something may just be going away
  }
  const name = short(hit.name || hit.wanted || '', 60);
  if (over) {
    spot = await barePart(bob, hit);
    question = await bob.risk({ op: 'click', mods: [], label: name }, () => hit, name); // about the thing itself, not what covers it
  }
  const asks = question && !bob.granted;
  await bob.permit(question, signal);
  if (asks && spot && onTop(hit, await uia.at?.(spot.x, spot.y))) throw new Error('the screen changed while the user was asked; look again');
  if (spot) {
    await input.click(spot.x, spot.y, { ...(how === 'double' ? { count: 2 } : { button: how === 'click' ? 'left' : how }), signal });
  } else {
    const done = how === 'click' ? await uia.act?.(input.foreground(), hit, 'press') : '';
    input.mark?.();
    if (done === '' || done === undefined) throw new Error(`"${name}" is covered by "${short(over, 60)}"; deal with that first`);
  }
  bob.granted = false; // one approval covers one step
  bob.touchdown(spot, uia.at && !question ? hit : null);
  if (hit.near) notes.push(`Pressed "${name}", the closest to "${hit.wanted}".`);
  return hit;
}

/** A part of something that sticks out from under what covers its middle, or null. */
async function barePart(bob, hit) {
  for (const share of [-0.38, 0.38]) {
    const p = { x: Math.round(hit.x + hit.w * share), y: hit.y };
    const under = await bob.uia.at(p.x, p.y);
    if (under && [under.name, under.button].some((n) => n && tidyName(n) === tidyName(hit.name))) return p;
  }
  return null;
}

module.exports = { press, hitIt, locate, byNumber, onTop, fresh };
