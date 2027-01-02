'use strict';
// What the mouse does besides a click, with the same care as one: things are dragged from and to what is meant and not
// only where it was aimed, a menu opens under the pointer by its name, the wheel turns over the list that was named, and
// several files are marked in one go. Where an end of a drag turns out to be something else, nothing is dragged.
const { Aborted, sleep } = require('./input');
const { MARKABLE, marking, missing, locate, byNumber, stillThere, onTop, hitIt, workIn, fresh, uncover } = require('./aim');
const { ANY, aim, hold, named, beside, windowFor } = require('./marksman');
const { stands, telling, bare, near } = require('./agree');
const { tidyName, plain, short, holds } = require('./outline');
const { labelRisk } = require('./risk');
const { cuts } = require('./pointing');

const BUTTON = 50000, LINK = 50005, SLIDER = 50015, WORDS = 50020, COLUMN = 50035;
const ENTRIES = new Set([BUTTON, LINK, 50007, 50019, 50024, 50029]); // such as files, folders, tabs and cards: each a target of its own
const WRITTEN = new Set([50004, 50030]); // text, where a drag marks words
const AGAIN_MS = 30e3; // a drag that was held back and comes again in the next reply is meant
const NEAR = 48, LANE = 260; // picture pixels: beside a thing, and the width of a column under its heading
const LOOK_MS = 250; // so long he waits, with the button down, to be told what is under the pointer
const TAKES_MS = 700, OPENS_MS = 260;
const BIN = /\b(?:recycle bin|trash(?: can)?|waste ?basket|bin|papierkorb|corbeille|papelera|cestino|prullenbak|lixeira|kosz)\b/i;

const quoted = (s, n = 50) => `“${short(tidyName(s), n)}”`;
const moved = () => Object.assign(new Error('it moved before it could be taken'), { moved: true });
const ratioOf = (bob, hwnd) => {
  const { shot } = bob.batch || {};
  return Math.max(bob.input.windowInfo?.(hwnd)?.scale || 1, shot?.bounds?.width ? shot.bounds.width / shot.w : 1);
};

/** The thing with this name or number, and where to take hold of it. */
async function byName(bob, end, signal, patience) {
  const hit = end.id ? await byNumber(bob, end.id, signal) : await locate(bob, [end.name], signal, patience === undefined ? {} : { patience });
  return { x: hit.x, y: hit.y, hit, said: hit.name || end.name };
}

const plainly = (s) => tidyName(s).replace(/\.[a-z]\w{1,4}$/i, ''); // that both are a .pdf says nothing
/** Whether a name is a different one than was said: each has a word of its own, as in "Invoice March" and "Invoice April". */
function another(said, name) {
  const a = plainly(said), b = plainly(name), how = stands(a, b);
  if (how !== 'part') return how === 'other';
  const x = telling(a), y = telling(b), lacks = (some, all) => some.some((w) => !all.some((v) => near(w, v)));
  return lacks(x, y) && lacks(y, x);
}

/** An end that was aimed at by eye, held against what the label says about it. */
async function settled(bob, p, said, from) {
  const { uia } = bob, hwnd = windowFor(bob, p), ratio = ratioOf(bob, hwnd), under = await uia.at?.(p.x, p.y);
  const spot = from ? await hold(bob, p) : { x: p.x, y: p.y }, own = under && tidyName(under.name) ? under : null, asIs = { ...spot, hit: own && ENTRIES.has(under.type) ? under : null, said: own?.name || said || '' };
  if (!said || !telling(said).length || WRITTEN.has(under?.type) || under?.type === SLIDER || (from && Math.hypot(spot.x - p.x, spot.y - p.y) > 1 && !own)) return asIs;
  const fit = named(said, under?.name);
  if (fit === 2) return asIs;
  const one = await uia.find?.(hwnd, [...new Set([said, bare(said)])], { exact: true });
  if (one?.many && !fit) throw missing(`${one.many} things here are called "${short(said, 40)}", and what is at ${p.said} is not one of them, so nothing was dragged. Use list and drag by number`, { waited: true });
  if (one && !one.many && !one.away) {
    const inIt = beside(one, p) === 0, handle = !own && !!under && under.type !== WORDS && beside(one, p) <= NEAR * 3 * ratio && Math.abs(one.y - p.y) <= Math.max(one.h, under.h); // the dots in front of it
    const lane = !from && !ENTRIES.has(one.type) && p.y > one.y && Math.abs(p.x - one.x) <= Math.max(one.w, LANE * ratio) / 2; // under the heading of its column
    return inIt || handle || lane ? { ...asIs, hit: inIt ? one : asIs.hit, said: one.name } : { x: one.x, y: one.y, hit: one, said: one.name, moved: true };
  }
  if (!fit && own && ENTRIES.has(under.type) && another(said, under.name)) {
    throw missing(`"${short(tidyName(under.name), 50)}" is at ${p.said}, not "${short(said, 50)}", so nothing was dragged. Drag by name or number (drag NAME to NAME); the same drag again goes ahead`, { waited: true, back: true });
  }
  return asIs;
}

/** Both ends of a drag, as they are now. */
async function endsOf(bob, cmd, batch, at) {
  const { signal } = batch, point = (e) => ({ ...at(e.x, e.y), said: `${e.x},${e.y}` });
  if (!cmd.ways) {
    const a = point(cmd), b = point({ x: cmd.x2, y: cmd.y2 }), key = [cmd.x, cmd.y, cmd.x2, cmd.y2].join(), was = bob.dragBack;
    if (was?.key === key && was.batch !== batch && Date.now() - was.at < AGAIN_MS) return { from: await settled(bob, a, '', true), to: await settled(bob, b, '') };
    const ways = cuts(cmd.label || ''), list = ways.length > 1 ? fresh(bob) || (await bob.uia.outline?.(workIn(bob), { patience: 500 })) : null, there = (e) => list?.items.some((r) => plain(r.name) === plain(e.name));
    const way = ways.find((w) => there(w.from) && there(w.to)) || ways.find((w) => there(w.from) || there(w.to)) || ways[0];
    try {
      return { from: await settled(bob, a, way ? way.from.name : cmd.label, true), to: await settled(bob, b, way ? way.to.name : '') };
    } catch (e) {
      if (e.back) bob.dragBack = { key, batch, at: Date.now() };
      throw e;
    }
  }
  let first = null;
  const find = async (way, patience) => {
    const end = (e, from) => (e.x === undefined ? byName(bob, e, signal, patience) : settled(bob, point(e), '', from));
    const from = await end(way.from, true), to = await end(way.to, false);
    // The way to the second may have scrolled the first out of view, and what is gone cannot be taken hold of.
    if (from.hit && way.from.x === undefined && !fresh(bob) && from.hit.name) {
      const now = await bob.uia.find?.(workIn(bob), [from.hit.name], { exact: true, types: new Set([from.hit.type]) });
      if (now?.away) throw missing(`${quoted(from.said)} and ${quoted(to.said)} are not in view together, so nothing was dragged. A file goes there with ctrl+x on it and ctrl+v in the other place`, { waited: true });
      if (now && !now.many) Object.assign(from, { x: now.x, y: now.y, hit: { ...from.hit, ...now } });
    }
    if (way.edge && to.hit) to.y = Math.round(to.hit.y + (way.edge === 'above' ? -1 : 1) * to.hit.h * 0.4);
    return { from, to };
  };
  if (cmd.ways.length > 1) for (const way of cmd.ways) {
    const some = await find(way, 0).catch((e) => {
      if (e instanceof Aborted || !e.missing) throw e;
      first ||= e;
    });
    if (some) return some;
  }
  return find(cmd.ways[0]).catch((e) => {
    throw e.missing && first && /not in view together/.test(first.message) ? first : e;
  });
}

/** What to ask before this drag, or null: what lands in the bin or on "Send" is as good as pressed. */
function question(bob, from, to) {
  const mode = bob.settings?.get('approval');
  if (mode === 'never') return null;
  const what = from.said ? quoted(from.said) : 'that', where = tidyName(to.said);
  let text = null;
  if (BIN.test(where) && where.length < 60) text = `Move ${what} to the ${short(where, 40)}?`;
  else if (where && ENTRIES.has(to.hit?.type) && to.hit.type !== 50024 && to.hit.type !== 50007 && labelRisk(where)) text = `Drag ${what} to ${quoted(where)}?`;
  else if (mode === 'always') text = where ? `Drag ${what} to ${quoted(where)}?` : `Drag ${what}?`;
  return text && (bob.drafts?.warn(text) || text);
}

/** Asked with the button down over the target: whether it still is the target. @returns where it is now, or null when all is well */
async function landing(bob, from, to) {
  const { uia } = bob, it = to.hit;
  if (!it?.name || !ENTRIES.has(it.type)) return null;
  const now = await Promise.race([Promise.resolve(uia.at?.(to.x, to.y, it)).catch(() => null), sleep(LOOK_MS).then(() => null)]);
  // What is dragged may itself hang under the pointer, and what makes room for it moves aside.
  if (!now || now.mine || !ENTRIES.has(now.type) || now.type !== it.type || !tidyName(now.name) || [it.name, from.hit?.name].includes(now.name) || (holds(now, it) && now.w * now.h > it.w * it.h * 1.5)) return null;
  const again = await Promise.race([uia.find(windowFor(bob, to), [it.name], { exact: true, types: new Set([it.type]) }).catch(() => null), sleep(LOOK_MS * 3).then(() => null)]);
  if (!again || again.many || again.away) throw missing(`${quoted(now.name)} was under the pointer by then and not ${quoted(it.name)}, so nothing was dropped. Look again`, { waited: true });
  const x = to.x + again.x - it.x, y = to.y + again.y - it.y;
  to.hit = { ...it, ...again };
  return Math.hypot(x - to.x, y - to.y) < 2 ? null : Object.assign(to, { x, y });
}

/** Drags one thing to another. */
async function drag(bob, cmd, batch, at) {
  const { input, uia } = bob, { signal, notes } = batch;
  let agreed;
  for (let turn = 0; ; turn++) {
    const { from, to } = await endsOf(bob, cmd, batch, at);
    if (signal?.aborted) throw new Aborted();
    if (from.hit && to.hit && !cmd.ways?.[0].edge && holds(from.hit, to.hit) && holds(to.hit, from.hit) && from.hit.name === to.hit.name && (cmd.ways || from.moved || to.moved)) throw missing(`both ends are ${quoted(from.said)}, so nothing was dragged. Look again`, { waited: true });
    await uncover(bob, from);
    if (cmd.ways || from.moved) {
      const over = from.hit && (await onTop(bob, from.hit, from));
      if (over) throw missing(`${quoted(from.said)} is covered by ${quoted(over)}, so nothing was dragged; deal with that first`, { waited: true });
    }
    const ask = question(bob, from, to);
    if (ask !== agreed) await bob.permit(ask, signal);
    agreed = ask;
    bob.pressed = null;
    const hwnd = windowFor(bob, from), sure = from.hit && (cmd.ways || from.moved || named(from.said, from.hit.name) === 2) ? () => stillThere(bob, from.hit, from) : null;
    try {
      await input.drag(from.x, from.y, to.x, to.y, signal, { mods: cmd.mods || [], sure, landing: to.hit ? () => landing(bob, from, to) : null });
    } catch (e) {
      if (!e.moved) throw e;
      uia.seen = null;
      if (turn < 2) continue;
      throw missing(`${quoted(from.said)} keeps moving, so it was not dragged; wait until the page has loaded`, { waited: true });
    }
    uia.seen = null;
    bob.granted = false; // one approval covers one step
    bob.dragBack = null;
    const said = from.hit && to.hit ? `Dragged ${quoted(from.said)} to ${quoted(to.said)}.` : '';
    if (from.hit?.name && to.hit && !(await took(bob, hwnd, from.hit, signal))) notes.push(`${said} ${quoted(from.said, 30)} still is where it was: ${cmd.mods?.includes('ctrl') ? 'as with a copy' : 'it was copied, or the drag did not take'}. Check that before going on.`);
    else if (said && (cmd.ways || from.moved || to.moved)) notes.push(said);
    return;
  }
}

/** Whether something has left its place, or can no longer be told to be there. */
async function took(bob, hwnd, it, signal) {
  for (const end = Date.now() + TAKES_MS; ; await sleep(120)) {
    if (signal?.aborted) throw new Aborted();
    const now = await bob.uia.find?.(hwnd, [it.name], { exact: true, types: new Set([it.type]) });
    if (!now || now.many || now.away || Math.hypot(now.x - it.x, now.y - it.y) > 4) return true;
    if (Date.now() >= end) return false;
  }
}

/** The thing that a pointer without a click is for. */
const wanted = (bob, cmd, signal) => (cmd.id ? byNumber(bob, cmd.id, signal) : locate(bob, cmd.names, signal));

/** What the pointer is to rest on by its name. That may be a message or a card, which nobody would call a button. */
async function found(bob, cmd, signal, again) {
  if (cmd.id) return byNumber(bob, cmd.id, signal, { again });
  const some = async (exact) => {
    const it = await bob.uia.find?.(workIn(bob), cmd.names, { exact, types: ANY });
    return it && !it.many && !it.away ? it : null;
  };
  // A name that a button here has is that button. Otherwise it is the words themselves, before something that is only called a little like it.
  try {
    return await locate(bob, cmd.names, signal, { again, exact: true, patience: 0 });
  } catch (e) {
    if (e instanceof Aborted || !e.missing) throw e;
  }
  return (await some(true)) || (telling(cmd.names[0]).length > 1 && (await some(false))) || locate(bob, cmd.names, signal, { again });
}

/** Rests the pointer on something, for menus and hints that come up under it. */
async function hover(bob, cmd, { signal }) {
  let hit, over;
  for (let i = 0; i < 3; i++) {
    hit = await found(bob, cmd, signal, i > 0);
    over = await onTop(bob, hit);
    if (!over) break;
    bob.uia.seen = null; // it may have moved on since that list was made, and not be covered at all
    await sleep(60);
  }
  if (over) throw missing(`${quoted(hit.name)} is covered by ${quoted(over)}; deal with that first`, { waited: true });
  await rest(bob, hit, signal);
}

/** The same for a place on the picture: held against its name as a click is, since the page may have moved on by now. */
async function hoverAt(bob, cmd, p, { signal }) {
  if (!telling(cmd.label || '').length) return bob.input.glide(p.x, p.y, signal);
  let to;
  try {
    to = await aim(bob, { ...cmd, op: 'click', mods: [] }, p);
  } catch (e) {
    throw e.missing ? Object.assign(e, { message: e.message.replace('so nothing was clicked', 'so the pointer stayed where it was').replace('the same click again', 'the same move again') }) : e;
  }
  await rest(bob, to, signal);
}

async function rest(bob, { x, y }, signal) {
  await uncover(bob, { x, y });
  await bob.input.glide(x, y, signal);
  bob.input.mark?.(); // what comes up now is not in the last list
  bob.uia.seen = null;
  await sleep(OPENS_MS);
}

/** Where the wheel is to be turned for `scroll in NAME`. */
async function over(bob, cmd, { signal }) {
  const hit = await wanted(bob, cmd, signal), a = bob.input.area?.(workIn(bob));
  if (hit.type !== WORDS && hit.type !== COLUMN) return { x: hit.x, y: hit.y };
  // The words are the heading of what is to be scrolled, which begins right below them.
  const y = hit.y + hit.h / 2 + 40 * (bob.input.windowInfo?.(workIn(bob))?.scale || 1);
  return { x: hit.x, y: a ? Math.min(y, a.y + a.h - 10) : y };
}

/** What is marked in the window right now, as far as the program tells. */
async function marked(bob) {
  bob.uia.seen = null;
  const list = await Promise.resolve(bob.uia.outline?.(workIn(bob), { patience: 600 })).catch(() => null);
  return (list?.items || []).filter((r) => MARKABLE.has(r.type) && r.on === true && r.name);
}
// "And the blue one too": what is marked stays. "All from March, and the hotel too" only lists what is to be marked.
const ADDS = /^\W*(?:and|now|also|add|plus|keep)\b|\b(?:add|keep)\b.*\b(?:selection|selected|marked)\b/i;

/**
 * `click A | B | C +ctrl` marks each of them. One that is marked already would lose its mark, so it is left alone.
 * What was marked before he came would go the same way as these, so it is let go of first, unless he marked it himself or
 * they want these as well.
 */
async function markAll(bob, cmd, batch) {
  const done = [], list = fresh(bob) || (await bob.uia.outline?.(workIn(bob), { patience: 600 })), hwnd = String(workIn(bob));
  const mine = marking(bob, hwnd), own = (r) => cmd.names.some((n) => plainly(n) === plainly(r.name) || named(n, r.name) === 2) || mine.includes(r.name);
  const before = (list?.items || []).filter((r) => MARKABLE.has(r.type) && r.on === true && r.name && !own(r)), anew = before.length > 0 && !mine.length && !ADDS.test(bob.wish || bob.request || '');
  for (const name of cmd.names) {
    if (batch.signal?.aborted) throw new Aborted();
    try {
      // A plain click on one of a list marks this one and nothing else.
      const first = anew && !done.length;
      const hit = await hitIt(bob, (again) => locate(bob, [name], batch.signal, { again }), 'click', batch, { mods: first ? cmd.mods.filter((m) => m !== 'ctrl') : cmd.mods, unless: (it) => !first && !!it.on });
      done.push(hit?.name || name);
    } catch (e) {
      if (!e.missing || !done.length) throw e;
      throw Object.assign(new Error(`${done.map((n) => quoted(n, 30)).join(', ')} ${done.length > 1 ? 'are' : 'is'} marked, but ${e.message}`), { missing: false, waited: true });
    }
  }
  const now = await marked(bob), names = (some) => some.slice(0, 6).map((n) => quoted(n, 30)).join(', ') + (some.length > 6 ? ` and ${some.length - 6} more` : '');
  const over = now.filter((r) => !done.includes(r.name) && !mine.includes(r.name)).map((r) => r.name), lost = now.length ? done.filter((n) => !now.some((r) => r.name === n) && list?.items.some((r) => r.name === n && MARKABLE.has(r.type))) : [];
  batch.notes.push(`Marked: ${done.map((n) => quoted(n, 30)).join(', ')}.${over.length ? ` Also marked, from before: ${names(over)}. Whatever you do now goes for ${over.length > 1 ? 'those' : 'that'} too; ctrl+click takes a mark away.` : ''}${lost.length ? ` Not marked by now: ${names(lost)}.` : ''}`);
}

module.exports = { drag, hover, hoverAt, over, markAll, BIN };
