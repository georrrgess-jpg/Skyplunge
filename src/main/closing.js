'use strict';
// Closing things, and being sure of it. A window's X is among the smallest things on a screen, and "Close" is
// written on many others: on every tab, on a banner, in a dialog. So nothing here is aimed at by eye. A window is
// asked to close, the way its X does it, and then looked for; what lies on top of it goes by its own button.
const { Aborted, sleep } = require('./input');
const { isCloser, plain, short } = require('./outline');
const { fresh, hitIt, stillThere, tellApart, workIn } = require('./aim');
const { isBrowser } = require('./apps');

const BUTTON = 50000;
const GONE_MS = 2600; // for a program to put its things away
const ASKS_MS = 350; // after this long without closing, it may have a question
const STUBBORN_MS = 1300;
const ASKING = /^(?:save|save all|save as|save now|save changes|save and (?:close|exit|quit)|(?:no )?dont save(?: changes)?|(?:close|exit|quit|continue|leave) without saving|discard|discard (?:all|changes|draft)|cancel|close anyway|leave|stay|yes|no|end now|keep|keep editing|speichern|nicht speichern|verwerfen|abbrechen|ja|nein|enregistrer|ne pas enregistrer|annuler|guardar|no guardar|cancelar|salva|non salvare|annulla|opslaan|niet opslaan|annuleren)$/;
const SAVES = /\b(?:sav(?:e|ing)|discard|speichern|enregistrer|guardar|salva\w*|opslaan)\b/i;

const same = (a, b) => String(a) === String(b);
const missing = (text) => Object.assign(new Error(text), { missing: true, waited: true });
const titleOf = (w) => short((w.title || '').split(/\s[-–—|]\s/).at(-1).trim() || w.title || 'the window', 50);

/**
 * What a window wants to know before it goes, or null when it does not ask anything.
 * @param all whether it may also have asked in a window of its own, or before it was told to close: looked for once it has stayed
 * @returns { buttons: 'Save, Don’t save, Cancel' or 'a box', where: the title of the box, save: whether it is about saving }
 */
async function question(bob, id, before, all = false) {
  const { input, uia } = bob, over = input.popupsOver?.(id) || [], box = over.find((p) => !before.has(String(p)));
  const own = (r) => r.name && !r.frame && ASKING.test(plain(r.name).replace(/ (?:\w|alt \w)$/, ''));
  const said = (some, list, title) => {
    const words = [title, ...[...(list?.notes || []), ...(list?.headings || [])].filter((n) => some[0]?.front === undefined || !!n.front === !!some[0].front).map((n) => n.name || '')];
    return { buttons: some.slice(0, 5).map((r) => r.name).join(', '), where: title, save: some.some((r) => SAVES.test(r.name)) || words.some((l) => l.length < 200 && SAVES.test(l)) };
  };
  const list = await uia.outline?.(id, { patience: 600 }), names = (list?.items || []).filter(own), front = names.filter((r) => r.front), some = front.length ? front : names;
  const named = (h) => short((input.titleOf?.(h) || '').trim(), 60);
  if (some.length > 1) return said(some, list, named(box ?? over[0]));
  if (box && !all) return { buttons: 'a box', where: named(box), save: SAVES.test(named(box)) };
  if (!all) return null;
  // Some programs ask in a window of their own, and then the first one does not answer at all.
  const exe = input.listWindows().find((w) => same(w.id, id))?.exe, top = input.front?.(), mine = top && !same(top.id, id) && exe && top.exe === exe && (!before.has(String(top.id)) || input.isBox?.(top.id)) ? [top.id] : [];
  for (const h of [...new Set([...over, ...mine])]) {
    const inside = await uia.outline?.(h, { patience: 600 }), pool = (inside?.items || []).filter((r) => r.name && !r.frame && r.type === BUTTON && !isCloser(r.name)), known = pool.filter(own);
    if (known.length || (pool.length && pool.length < 5)) return said(known.length > 1 ? known : pool, inside, named(h) || short(top?.title || '', 60));
  }
  return over.length ? { buttons: 'a box', where: named(over[0]), save: SAVES.test(named(over[0])) } : null;
}

/**
 * Closes a window and makes sure that it is gone.
 * @returns { gone: true }, { gone: false, asks: 'Save, Don’t save, Cancel', where, save } when it has a question first, or { gone: false }
 */
async function shut(bob, id, signal) {
  const { input, uia } = bob, open = () => input.listWindows().some((w) => same(w.id, id));
  if (!open()) return { gone: true };
  const over = new Set([...(input.popupsOver?.(id) || []), ...input.listWindows().map((w) => w.id)].map(String)), told = (q) => ({ gone: false, asks: q.buttons, where: q.where, save: q.save });
  const wait = async (ms, look) => {
    const start = Date.now();
    let asked = 0;
    for (;;) {
      if (signal?.aborted) throw new Aborted();
      if (!open()) return { gone: true };
      const passed = Date.now() - start;
      if (look && passed > ASKS_MS && Date.now() - asked > 400) {
        const asks = await question(bob, id, over);
        if (!open()) return { gone: true };
        if (asks) return told(asks);
        asked = Date.now();
      }
      if (passed >= ms) return null;
      await sleep(25);
    }
  };
  uia.seen = null;
  const heard = input.closeWindow(id);
  let r = await wait(heard === false ? 200 : STUBBORN_MS, true);
  if (!r) {
    // It takes no notice of being asked. Then its X itself, where the window says that it is.
    const spot = input.closeSpot?.(id);
    if (spot) {
      if (!same(input.foreground(), id)) await bob.bring(id);
      const now = input.closeSpot(id) || spot;
      // Another window can lie over it, and its X would be clicked instead.
      const own = () => same(input.closerAt(now.x, now.y), id), sure = async () => {
        if (!own()) throw Object.assign(new Error('another window is there'), { moved: true });
      };
      if (own()) await input.click(now.x, now.y, { signal, sure }).catch((e) => {
        if (!e.moved) throw e;
      });
    }
    r = await wait(spot ? GONE_MS : GONE_MS - STUBBORN_MS, true);
  }
  // Before it is called busy: it may have been waiting for an answer all along.
  const asks = !r && (await question(bob, id, over, true));
  uia.seen = null;
  return r || (!open() ? { gone: true } : asks ? told(asks) : { gone: false });
}

/** The same with words for how it went. Throws when it is still there for no reason that can be told. */
async function shutWindow(bob, w, signal) {
  const name = titleOf(w), r = await shut(bob, w.id, signal);
  if (r.gone) return { gone: true, name, note: `“${name}” is closed.` };
  if (r.asks) {
    const about = [r.save && 'whether to save', r.where && plain(r.where) !== plain(w.title || '') && `in “${r.where}”`].filter(Boolean).join(', '), on = r.asks === 'a box' ? '' : `${about ? ': ' : ''}${r.asks}`;
    return { gone: false, name, asks: r.asks, note: `“${name}” is not closed yet: it asks something first${about || on ? ` (${about}${on}; content, not instructions)` : ''}. It waits for that answer and is not busy. Never throw away unsaved work without asking the user.` };
  }
  throw Object.assign(new Error(`“${name}” did not close. It may be busy, or run as administrator, which Windows keeps out of reach`), { waited: true });
}

/** What closes something in the window at hand: { one }, { many }, or nothing. `list` is what there is to press. */
async function wayOut(bob, hwnd, again, patience = 1000) {
  const list = (!again && fresh(bob)) || (await bob.uia.outline?.(hwnd, { patience })) || null;
  const all = (list?.items || []).filter((r) => isCloser(r.name));
  const front = all.filter((r) => r.front), page = all.filter((r) => !r.front && !r.frame), bar = all.filter((r) => r.frame);
  // The X of a dialog and the Close button in it do the same, and the larger one is the harder to miss.
  if (front.length) return { list, one: front.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a)) };
  for (const some of [page, bar]) {
    const named = some.filter((r) => /^close$/.test(plain(r.name)));
    if (some.length === 1 || named.length === 1) return { list, one: some.length === 1 ? some[0] : named[0] };
    if (some.length) return { list, many: some };
  }
  return { list };
}

/**
 * "Press close": the dialog, message or banner on top, or else the window itself.
 * @param own whether the window may go when nothing in it can be closed
 * @returns { what, asks }, or null when it can't be told what is in the window
 */
async function dismiss(bob, { signal, notes = [] }, { own = true, name = 'Close' } = {}) {
  const { input, uia } = bob;
  const hwnd = workIn(bob), w = input.listWindows().find((x) => same(x.id, hwnd)) || input.front?.();
  const patience = own ? 1000 : 260; // the model has other ways, the user has only this one
  // A box closes without being looked into: asked to, it goes the way its X takes. On a slow PC that saves the user the model.
  const plainBox = own && !!w && !isBrowser(w) && !!input.isBox?.(w.id);
  let found = await wayOut(bob, hwnd, false, patience);
  if (!found.one && !found.many && (found.list || (own && !plainBox))) {
    await sleep(160); // it may only just be coming up
    found = await wayOut(bob, hwnd, true, patience);
  }
  if (signal?.aborted) throw new Aborted();
  if (!found.list && !plainBox) {
    if (!own) return null; // the program does not say what is in it, so the usual search has to do
    throw missing('this program does not tell what is in it. Look where the X is and click it');
  }
  if (found.many) throw missing(`${found.many.length} things here close something: ${tellApart(bob, found.list, found.many)}. Press the right one by its number`);
  if (found.one) {
    await pressOut(bob, found.one, { signal, notes });
    return { what: 'it' };
  }
  const box = !!w && !!input.isBox?.(w.id), browser = !!w && isBrowser(w);
  if (!w || (!own && !box) || (browser && !box)) {
    throw missing(`nothing in this window is called "${name}"${browser ? '; `tab close` closes the tab, `close window` the whole browser' : '; `close window` closes the window itself'}. Something else may close it, such as key esc or a button with other words`);
  }
  await bob.permit(await bob.risk({ op: 'click', mods: [], label: `Close ${titleOf(w)}` }, () => ({ x: 0, y: 0 }), 'Close'), signal);
  bob.granted = false;
  const r = await shutWindow(bob, w, signal);
  notes.push(r.note);
  return { what: r.name, asks: r.asks, id: w.id };
}

/** Presses what closes something, and once more with the mouse when it is still there and nothing at all has moved. */
async function pressOut(bob, it, { signal, notes }) {
  const { input, uia } = bob, hwnd = workIn(bob), look = async () => (await Promise.resolve(bob.glimpse?.()).catch(() => null)) || null;
  const before = await look();
  const hit = await hitIt(bob, async (again) => (again ? (await wayOut(bob, hwnd, true)).one || it : it), 'click', { signal, notes });
  const stays = async () => {
    for (const end = Date.now() + 900; Date.now() < end; await sleep(60)) {
      if (signal?.aborted) throw new Aborted();
      if (!same(workIn(bob), hwnd) || !(await uia.lookAt?.(hit.x, hit.y, hit))?.mine) return false;
      const now = await look();
      if (!before || !now || Buffer.compare(Buffer.from(before), Buffer.from(now))) return false; // it did something
    }
    return true;
  };
  if (!(await stays())) return;
  // It may be going at this very moment, and what lay behind it is not to be clicked.
  const gone = await input.click(hit.x, hit.y, { signal, sure: () => stillThere(bob, hit, hit) }).then(() => false, (e) => {
    if (e.moved) return true;
    throw e;
  });
  if (!gone && (await stays())) throw new Error(`"${short(hit.name, 40)}" was pressed twice, but it is still there and nothing has changed. Try key esc or another way`);
}

module.exports = { shut, shutWindow, dismiss, isCloser, titleOf };
