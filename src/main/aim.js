'use strict';
// Finds things on the screen by name or number and gets the mouse onto them,
// with the same checks as any other click.
const { pick, plain, nearby, beside, follow, tidyName, short, FIELDS } = require('./outline');
const { Aborted, sleep } = require('./input');

const FRESH_MS = 1200; // a list older than this may no longer be true
const PATIENCE_MS = 1300; // a page may still be drawing the button

const DROPDOWN = 50003, PAGE = 50030;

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
  return seen && String(seen.hwnd) === String(workIn(bob)) && seen.at > (input.injectedAt || 0) && Date.now() - seen.at < FRESH_MS ? seen : null;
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
async function reach(bob, hwnd, hit, types, signal) {
  const { uia, input } = bob;
  if (!(await uia.act?.(hwnd, hit, 'scroll'))) throw missing(`"${short(hit.name, 60)}" is there but out of view; scroll to it first`);
  input.mark?.(); // what was seen before is no longer where it was
  uia.seen = null;
  let last = null;
  for (const end = Date.now() + 1000; Date.now() < end; ) {
    await sleep(40);
    if (signal?.aborted) throw new Aborted();
    const now = await uia.find(hwnd, [hit.name], { exact: true, types });
    const still = now && !now.many && !now.away;
    if (still && last && last.x === now.x && last.y === now.y) return { ...now, wanted: hit.wanted };
    last = still ? now : null;
  }
  throw missing(`"${short(hit.name, 60)}" is out of view and did not come up; scroll to it first`);
}

/**
 * The thing in the front window that goes by one of these names. Waits a moment for it to appear.
 * @param exact only the whole name counts  @param types only things of these kinds  @param again don't go by the last list
 * @param fits a test for where it has to be; then only what is in the list counts
 */
async function locate(bob, names, signal, { exact = false, types = null, patience = PATIENCE_MS, again = false, fits = null } = {}) {
  const { uia, input } = bob;
  let list = null;
  for (let i = 0, end = Date.now() + patience; ; i++) {
    const hwnd = workIn(bob);
    list = (!i && !again && fresh(bob)) || (await uia.outline?.(hwnd, { patience: i ? 700 : 300 })) || null;
    let hit = list && pick(fits ? list.items.filter(fits) : list.items, names, { exact, types });
    // The list has only the likeliest things in view. The real thing may be further down, or plain text.
    if ((!hit || hit.near) && !fits) {
      const other = await uia.find(hwnd, names, { exact: exact || !!hit, types });
      if (other?.many && !hit) throw missing(`${other.many} different things are called "${other.wanted}"; click the right one by its position`, { waited: true });
      if (other && !other.many) {
        const there = !other.away ? other : await reach(bob, hwnd, other, types, signal).catch((e) => {
          if (e instanceof Aborted || !hit) throw e; // else the near one in view will do
        });
        if (there) hit = { item: there, wanted: other.wanted, near: other.near };
      }
    }
    if (signal?.aborted) throw new Aborted();
    if (hit?.many) throw missing(`${hit.many.length} things fit "${hit.wanted}": ${tellApart(bob, list, hit.many)}. Press the right one by its number`, { waited: true });
    if (hit) return { ...hit.item, wanted: hit.wanted, near: hit.near };
    if (Date.now() >= end) break;
    await sleep(90);
  }
  const grey = list?.grey?.length && pick(list.grey, names, { exact: true, types });
  if (grey) throw missing(`"${short((grey.item || grey.many[0]).name, 60)}" is there but greyed out, so a click does nothing: something has to be filled in, ticked or chosen first, or it is still busy`, { waited: true });
  const close = list ? nearby(types ? list.items.filter((r) => types.has(r.type)) : list.items, names) : [];
  if (close.length) uia.numbered = list;
  throw missing(`nothing called ${quoted(names)} was found by name${close.length ? `; there is ${numbered(close)}. Press one of those by its number, or click it by its position instead` : '; click it by its position instead'}`);
}

/** The thing that has this number in the last list, once it is certain that it is still the same thing. */
async function byNumber(bob, id, signal, { again = false } = {}) {
  const { uia, input } = bob, old = uia.numbered, was = old?.items[id - 1];
  if (!was) throw new Error(old ? `the last list has no #${id}` : 'nothing on the screen has a number yet; use list first, or press it by name');
  const gone = (why) => missing(`#${id}${was.name ? ` (${short(was.name, 40)})` : ''} ${why}`, { waited: true });
  const hwnd = workIn(bob);
  if (String(hwnd) !== String(old.hwnd)) throw gone('is in a window that is no longer in front; look again');
  if (!again && fresh(bob) === old) return was;
  // Something has happened since. When there was only one of that name, a look at its place is enough, though it may be on or off by now.
  if (!again && was.name && old.items.filter((r) => r.name === was.name).length === 1 && (await uia.at?.(was.x, was.y, was))?.mine) return { ...was, on: undefined };
  const now = await uia.outline(hwnd, { patience: 2600 });
  if (signal?.aborted) throw new Aborted();
  if (!now) throw gone('could not be checked again; press it by name or click it by its position');
  const hit = follow(was, old.items, now.items);
  if (!hit) throw gone('has gone or moved; look again before pressing it');
  return hit;
}

/**
 * What lies on top of `hit` where it would be clicked, or ''. Places and sizes
 * can't tell that: a banner around a button looks like what the button is in.
 * So Windows is asked whether what is there belongs to the button.
 */
async function onTop(bob, hit, { x, y } = hit) {
  const under = await bob.uia.lookAt?.(x, y, hit);
  if (!under || under.mine) return ''; // nobody knows, or it is itself
  const name = tidyName(under.name), button = tidyName(under.button);
  if (hit.name && [name, button].includes(tidyName(hit.name))) return '';
  if (await bob.uia.around?.(x, y, hit)) return '';
  return button || (under.type !== PAGE && name) || 'something else';
}

/** Whether "press 2" means number 2 of the last list. It may also be the 2 of a calculator, or "Page 2". */
function isNumber(bob, { id, bare }) {
  const { numbered: list } = bob.uia;
  if (!id || !bare) return !!id;
  if (!list || String(list.hwnd) !== String(workIn(bob))) return false;
  const said = list.items.filter((r) => plain(r.name).split(' ').includes(String(id)));
  if (said.some((r) => plain(r.name) === String(id))) return false;
  const other = said.find((r) => r.id !== id), own = list.items[id - 1];
  if (other) throw new Error(`"${id}" may be ${numbered(own ? [own, other] : [other])}; press the right one with # in front of its number`);
  return true;
}

/** Clicks what goes by a name or a number: `press Save`, `press #14`, `double #3`. */
async function press(bob, cmd, batch) {
  const byId = isNumber(bob, cmd);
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
  let hit, spot, question, over, quiet;
  for (let i = 0; i < 2; i++) {
    hit = await find(i > 0);
    const target = { op: how === 'double' ? 'double' : 'click', mods: [], label: hit.name || hit.wanted || '' };
    quiet = how === 'click' && !!uia.canPress?.(hit);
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
  const asks = question && !bob.granted;
  await bob.permit(question, signal);
  if (asks && spot && (await onTop(bob, hit, spot))) throw new Error('the screen changed while the user was asked; look again');
  if (quiet && !over && (await fromInside(bob, workIn(bob), hit, name, { signal, notes, once: !!question }))) return hit;
  if (spot) {
    await input.click(spot.x, spot.y, { ...(how === 'double' ? { count: 2 } : { button: how === 'click' ? 'left' : how }), signal });
  } else {
    const done = how === 'click' ? await uia.act(workIn(bob), hit, FIELDS.has(hit.type) && hit.type !== DROPDOWN ? 'focus' : 'press') : '';
    input.mark?.();
    if (done === '') throw missing(`"${name}" is covered by "${short(over, 60)}"; deal with that first`);
    notes.push(`"${name}" lies under "${short(over, 60)}", so it was pressed without the mouse.`);
  }
  bob.granted = false; // one approval covers one step
  bob.touchdown(spot || hit, uia.at && !question ? hit : null);
  if (hit.near) notes.push(`Pressed "${name}", the closest to "${hit.wanted}".`);
  return hit;
}

const LINK = 50005, TAB = 50019, MENU = 50011;
const HARMLESS = new Set([LINK, TAB, MENU]); // going to the same place twice does no harm; a button pressed twice may
const LOADS = /\b(?:down ?loads?|export|install(?:er)?|file|attachment|invoice|receipt|pdf|csv|zip|herunterladen|télécharger|descargar|scarica|downloaden|baixar)\b|\.[a-z]\w{1,4}$/i; // this would be fetched twice, and a download shows nothing until the server answers

/**
 * Presses something without the mouse, in any window. It has been approved by then.
 * @param once whether pressing it a second time might do harm
 * @returns whether it is done; if not, nothing has happened and the mouse has to do it
 */
async function fromInside(bob, hwnd, hit, name, { signal, notes, once }) {
  const { uia, input } = bob, windows = () => JSON.stringify(input.listWindows().map((w) => [String(w.id), w.title]));
  const doubt = HARMLESS.has(hit.type) && !once && !(hit.type === LINK && LOADS.test(hit.name || name)), was = doubt ? [windows(), await glimpse(bob)] : null;
  bob.screen?.mark?.();
  const r = await uia.pressIn(hwnd, hit);
  // Stopped in this very moment: it has been pressed, and "carry on" must not press it once more.
  const stopped = () => Object.assign(new Aborted(), { landed: r.quiet });
  if (signal?.aborted) throw stopped();
  if (!r.quiet) return false;
  if (r.sure === false && was?.[1]) {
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
  if (hit.near) notes.push(`Pressed "${name}", the closest to "${hit.wanted}".`);
  return true;
}

/** The screen in small, or null. */
const glimpse = async (bob) => (await Promise.resolve(bob.glimpse?.()).catch(() => null)) || null;

/** A part of something that sticks out from under what covers its middle, or null. */
async function barePart(bob, hit) {
  for (const share of [-0.38, 0.38]) {
    const p = { x: Math.round(hit.x + hit.w * share), y: hit.y };
    if ((await bob.uia.lookAt(p.x, p.y, hit))?.mine) return p;
  }
  return null;
}

module.exports = { press, hitIt, fromInside, workIn, locate, byNumber, isNumber, onTop, fresh, tellApart };
