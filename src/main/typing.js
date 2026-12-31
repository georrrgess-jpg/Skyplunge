'use strict';
// Typing that is looked after. Letters get lost in a busy program, a page takes the cursor away half way, a search
// box still has the last search in it, and Enter takes the suggestion instead of what was typed. Where the box says
// what is in it, that is read back, and only what went wrong is put right. Anywhere else it is typed as ever.
const { short } = require('./outline');
const { Aborted, sleep } = require('./input');
const { stirred } = require('./again');
const { ready, moved, wrote, zoneOf, front, read, back, gone: covered, covers, EDIT, LONG } = require('./meant-field');
const { isBrowser } = require('./apps');
const { arrivals, missingBefore, bare } = require('./arrivals');
const { count, joined, edge } = require('./graphemes');
const { asTyped } = require('./as-typed');

const PIECE = 12, IN_BROWSER = 4, IN_DOCUMENT = 8; // so many letters go out at once: fewer where a bar of the browser's own can take the cursor
const LOOK_MS = 700, BLIND_MS = 1500; // how long a busy program gets for one look, and how long he waits until one tells something
const SEARCHES = /\b(?:search|find|look ?up|filter|address and search bar|address bar|go to|url|query|suche\w*|suchen|rechercher?|buscar|cerca|zoeken|pesquisar)\b/i;
const GOES_ON = /\b(?:add|append|also|as well|refine|narrow|at the end|behind|after|continue)\b/i; // then what is there stays
const ARRIVED_MS = 60, LATE_MS = 800; // how long a box holds still before it is put right, when the last letters are there and when they are not
const SILENT_MS = 300, AWAY_MS = 200, MOST_MS = 4000; // it shows nothing at all; the cursor is elsewhere; the longest that is waited
const COMING = 32; // letters that may still be on their way when the cursor is seen elsewhere
const BEFORE = 60; // letters before the cursor by which he knows how far a page has got
const ALL = 2 * LONG + 100; // letters that a box can hold by the time that a line is in it
const ALONE_MS = 60, QUICK_MS = 40; // a browser that was left alone for so long and then answers so fast has nothing else to do
const UNKNOWN_MS = 350; // a page that moves the cursor has none for a moment, which is no reason to look away
const LISTED_MS = 230; // the letters and the suggestions for them are in the picture by then
const SHUTS_MS = 300;
const LIFTS_MS = 400; // the list of the browser's bar is off the page by then
const A_PAGE = 600; // dots of the small copy: that is more than a list
const SWALLOW_MS = 420; // after so long without any answer an Enter has only closed the suggestions

const isBox = (r) => !!r && r.type === EDIT && !r.password && typeof r.value === 'string' && r.w > 0;
/** How much two texts have in common from the start. */
function common(a, b) {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i;
}

/** Whether a box holds what was typed. It may write numbers, spaces and capitals its own way. */
const holdsIt = (value, line) => value.includes(line) || (bare(line) ? bare(value).includes(bare(line)) : true);

const now = (bob, signal, options) => read(bob, signal, { patience: LOOK_MS, ...options });
/** The same for where it matters: a program that is too busy to answer is asked again for a while. */
async function sure(bob, signal, options) {
  for (const end = Date.now() + BLIND_MS; ; await sleep(15)) {
    const it = await now(bob, signal, options);
    if (it || !bob.uia.focused || Date.now() >= end) return it;
  }
}

/** Whether the window is still the same, asked before every few letters. While one gives way to another none is in front, which says nothing yet. */
const staying = ({ input }) => {
  const at = () => String(input.foreground?.() || '');
  let home = at();
  const same = async () => {
    for (const end = Date.now() + SHUTS_MS; ; await sleep(8)) {
      const is = at();
      home ||= is;
      if (is === home) return true;
      if (is || Date.now() >= end) return false;
    }
  };
  /** Which window that is. When none was in front at the beginning it is the first one after that, for all who ask. */
  same.home = () => (home ||= at());
  return same;
};

/**
 * Whether the cursor is still where the letters are meant to go, asked before every few of them. Each look begins when the
 * letters before it are out, and the next ones wait for its answer. A browser gives that answer before it takes the letters,
 * so where it shows what it has got, they wait for those as well. So however fast he types and however busy the program is,
 * no more than a few go astray.
 * @param wrong whether what has the keyboard is another field  @param lenient letters go on where Windows has stopped telling anything
 * @param flow see arrivals.js  @param seen () => what the page shows, for that, where it is not the value of the box
 * @returns { still, gone: what has the cursor instead, blind: nobody can tell any longer, stuck: it takes no more letters }
 */
function guard(bob, signal, wrong, { options, lenient = false, flow = null, seen = null } = {}) {
  const { input, uia } = bob, same = staying(bob), eyes = { gone: null, blind: false, stuck: false };
  const physical = () => (input.share && input.raw ? String(input.raw.foreground() || '') : same.home()), isHis = () => physical() === same.home();
  let next = null;
  // While the user is in a window of their own, see desk/share.js, that one has the keyboard, and it says nothing about his.
  const look = async (asks) => {
    for (const end = Date.now() + BLIND_MS; ; await sleep(15)) {
      const his = isHis(), [r, text] = his ? await Promise.all([uia.focused({ patience: LOOK_MS, ...options }), asks && seen?.()]) : [];
      if (!his || !isHis() || (r && input.share?.active && input.share.holds?.(r) === false)) return { theirs: true };
      if (r || Date.now() >= end || signal?.aborted) return { r, text: seen ? text : r?.value };
    }
  };
  /** @param n how many of the letters are out */
  eyes.still = async (n, text) => {
    if (!(await same())) return false;
    if (!uia.focused || eyes.blind) return true;
    let got = next && (await next); // before the first letters there has been a look already, see ready()
    for (let wait = 12; ; wait = Math.min(120, wait * 1.6)) {
      // That comes back at once, so it is asked with a rest in between: otherwise nothing else in him gets its turn, and he stands still.
      for (const end = Date.now() + BLIND_MS; got?.theirs && !input.share?.away() && !signal?.aborted; got = await look(true)) {
        if (!(await same())) return false;
        if (Date.now() >= end) return (eyes.blind = true) && lenient;
        await sleep(15);
      }
      if (signal?.aborted) return true; // which ends it by itself
      if (got && !got.theirs) {
        if (got.r && wrong(got.r)) eyes.gone = got.r;
        else if (!got.r) eyes.blind = true;
        if (eyes.gone || (eyes.blind && !lenient) || !(await same())) return false;
      }
      if (!flow || !got?.r || got.text === undefined) break;
      const says = flow.next(got.text, text.slice(0, n));
      if (says === 'stuck') return void (eyes.stuck = true);
      if (says === 'go') break;
      await sleep(wait); // it gets to its letters sooner when it is not asked all the time
      got = await look(true);
    }
    next = sleep(2).then(() => look(flow?.ask(text.slice(0, n)))).catch(() => ({}));
    return true;
  };
  return eyes;
}

/** @returns how many of the letters went out before the guard said no */
async function letters({ input }, text, signal, eyes, piece) {
  let sent = text.length;
  await input.type(text, signal, async (n) => (await eyes.still(n, text)) || ((sent = n), false), piece);
  return sent;
}

/**
 * Sends the letters, and stops when the cursor turns out to be somewhere else.
 * @param box with what it shows right now as its value
 * @returns how many went out, the box, which may be another one by then, whether nobody could tell any longer, and whether it shows nothing of them
 */
async function send(bob, box, before, line, signal) {
  const web = inBrowser(bob), piece = web ? IN_BROWSER : PIECE;
  for (let sent = 0, turn = 0; ; turn++) {
    const at = box, flow = web && !mute(bob, box) ? arrivals(box.value) : null;
    const eyes = guard(bob, signal, (r) => !(r.type === EDIT && covers(at, r)), flow ? { flow, options: { value: true, most: ALL } } : {});
    sent += await letters(bob, line.slice(sent), signal, eyes, piece);
    const next = sent < line.length && turn < 2 && eyes.gone && (await tookAlong(bob, box, before + line.slice(0, sent), signal));
    if (!next) return { sent, box, blind: eyes.blind, untold: !!flow?.untold };
    box = next;
  }
}
/** It has shown before that it does not tell what is in it. */
const mute = (bob, box) => bob.mute?.name === box.name && Date.now() < bob.mute.until;
const inBrowser = (bob) => ((w) => !!w && isBrowser(w))(front(bob));

/** Whether what has the cursor is a field of the same kind. The text may well stand in the browser's bar, and yet be wrong there. */
async function alike(bob, box, signal) {
  return !box.zone || zoneOf(await now(bob, signal, { where: true }), front(bob)) === box.zone;
}

/** Some pages open a bigger box with the first letters, and all that was typed is in it. That is where the rest goes. */
async function tookAlong(bob, box, text, signal) {
  for (const end = Date.now() + 160; ; await sleep(20)) {
    const it = await now(bob, signal);
    if (isBox(it) && it.value && bare(it.value) === bare(text)) return (await alike(bob, box, signal)) ? { ...it, zone: box.zone } : null;
    if (!it || !isBox(it) || Date.now() >= end || (it.value && !text.startsWith(it.value))) return null;
  }
}

/**
 * What has the cursor once a browser has got to all of the letters. It answers a look before it takes them, so an answer right
 * behind the last one says little. One that was left alone for a moment and then answers at once, twice, has nothing else to do.
 * @param astray whether that is the wrong place, which needs no second look  @param arrived () => whether the page shows them all
 */
async function atLast(bob, signal, astray, arrived = null) {
  for (let quick = 0, end = Date.now() + BLIND_MS; ; ) {
    const all = !!(await arrived?.());
    if (!all) await sleep(ALONE_MS);
    const at = Date.now(), it = await sure(bob, signal, { where: true });
    quick = it && Date.now() - at < QUICK_MS ? quick + 1 : 0;
    if (all || quick > 1 || Date.now() >= end || (it && astray(it))) return it;
  }
}

/** Where a program does not tell what is written in it there is no reading back. The window and the kind of field are looked at all the same. */
async function unread(bob, was, text, signal) {
  const { input } = bob, w = front(bob), web = !!w && isBrowser(w), zone = zoneOf(was, w), astray = (r) => ['address', 'find', 'bar'].includes(zoneOf(r, w));
  const minds = was ? !!zone && !astray(was) : web, enter = minds && /[^\n]\n$/.test(text), line = enter ? text.slice(0, -1) : text;
  // A page tells the words before the cursor, also where it does not tell all that is in it.
  const words = async () => (await Promise.resolve(bob.uia.behind?.(BEFORE)).catch(() => null))?.text, stood = minds && web ? await words() : undefined;
  const flow = stood === undefined ? null : arrivals(stood, { page: true, late: MOST_MS });
  const eyes = minds ? guard(bob, signal, astray, { options: { where: true }, lenient: !web, flow, seen: flow && words }) : { still: staying(bob) };
  const sent = await letters(bob, line, signal, eyes, web ? IN_DOCUMENT : PIECE);
  if (minds && (web || enter) && sent >= line.length) {
    // The last letters count as well, and Enter in the wrong field would send it off.
    const it = await (web ? atLast(bob, signal, astray, flow && (async () => missingBefore(stood, (await words()) || '', line) === 0)) : now(bob, signal, { where: true }));
    if (it && astray(it)) eyes.gone = it;
  }
  if (sent >= line.length && !eyes.gone) return void (enter && (await input.type('\n', signal)));
  const out = eyes.gone ? await takeOut(bob, eyes.gone, line.slice(0, sent), w, signal) : 0;
  throw cutShort(why(eyes, out < 0), line.slice(sent - Math.max(0, out)));
}
const why = (eyes, left = false) => (left ? 'the cursor went to the address bar, where some of it may still be,' : eyes.gone ? 'the cursor went elsewhere' : eyes.stuck ? 'the page stopped taking letters' : eyes.blind ? 'the program stopped telling where the cursor is' : 'another window came to the front');
const cutShort = (reason, rest) => Object.assign(new Error(`${reason} while typing, so ${rest ? `“${short(rest, 60)}” was not typed` : 'Enter was not pressed'}; look before going on`), { missing: true, waited: true });

/**
 * How many of his last letters stand in the browser's bar, and how many more of them are not there yet. It completes an address
 * by itself behind them, and they may have gone behind one.
 */
function strayed(value, typed) {
  let best = { n: 0, late: 0 };
  for (let late = 0; late <= Math.min(COMING, typed.length); late++) {
    const part = typed.slice(0, typed.length - late), least = late ? Math.max(2, best.n) : 0; // two letters of the middle stand in many an address
    for (let i = Math.min(part.length, value.length); i > least; i--) if (value.startsWith(part.slice(-i)) || value.endsWith(part.slice(-i))) (best = { n: i, late }), (i = 0);
  }
  return best;
}

/** What the browser's bar shows while the cursor is in it. With its list open Windows may name a line of that list instead. */
async function barNow(bob, w, signal) {
  const it = await sure(bob, signal, { where: true }), zone = zoneOf(it, w), there = zone === 'address' || zone === 'bar';
  if (!there || (zone === 'address' && typeof it.value === 'string')) return { there, value: it?.value };
  const info = bob.input.windowInfo?.(w.id), got = info && (await Promise.resolve(bob.uia.address?.(w.id, info)).catch(() => null));
  return { there, value: got?.address };
}

/**
 * Takes his letters out of the browser's own bar. Escape closes the list below it first and then brings the address of the page
 * back, so it is pressed until that is there. Nothing is pressed once the cursor is somewhere else, or when it is not his text.
 * @returns how many of his letters were in it, or -1 when they may still be there
 */
async function clearBar(bob, typed, w, signal) {
  const look = () => barNow(bob, w, signal), his = (at) => (typeof at.value === 'string' ? strayed(at.value, typed) : { n: -1, late: 0 });
  let at = await look(), out = 0, twice = false;
  // What is still on its way arrives first.
  for (let i = 0, was; i < 16 && at.there && !(i && at.value === was && (!his(at).late || i > 8)); i++) (was = at.value), await sleep(25), (at = await look());
  for (let i = 0; i < 6 && at.there; i++) {
    const { n, late } = his(at);
    // One letter alone may be the beginning of the address just as well.
    if (!n || (out && n === 1 && at.value.length > 1)) {
      if (twice) return out;
      // Some may have waited behind the cursor, or behind the Escape.
      twice = true;
      await sleep(ALONE_MS);
    } else {
      out = Math.max(out, n + late);
      await bob.input.combo(['esc'], signal);
      await sleep(40);
    }
    at = await look();
  }
  return at.there && (typeof at.value !== 'string' || his(at).n > 1) ? -1 : out;
}

const A_PATH = /^(?:[a-z][\w+.-]*:\/\/)?[^\s/?#]*[/?#]\S*$/i; // an address of a page, which may well end in the words that he searches for on it
/** Whether letters of his are in the browser's bar although the cursor is not. */
async function leftIn({ uia, input }, typed, w) {
  const info = input.windowInfo?.(w.id), got = info && (await Promise.resolve(uia.address?.(w.id, info)).catch(() => null));
  return typeof got?.address === 'string' && !A_PATH.test(got.address) && strayed(got.address, typed).n > 2;
}

/**
 * Takes his own letters out of the field that they strayed into, and nothing else: only when it holds exactly the end
 * of what he had typed. @returns how many, or -1 when some may still be in the browser's bar
 */
async function takeOut(bob, other, typed, w, signal) {
  if (['address', 'bar'].includes(zoneOf({ inPage: false, ...other }, w))) return clearBar(bob, typed, w, signal);
  const it = await now(bob, signal);
  if (!isBox(it) || it.type !== other.type || !covers(it, other) || !it.value) return 0;
  let n = 0;
  for (let i = Math.min(typed.length, it.value.length); i > 0 && !n; i--) if (it.value === typed.slice(-i)) n = i;
  if (n) await rubOut(bob, it, it.value, it.value.length - n, signal);
  return n;
}

/**
 * Looks at the box until what is in it has come to rest. A slow program may still be busy with the first letters, so
 * as long as only the end is missing it gets more time: what is on its way must not be typed twice.
 * @param was what stood in it before the first letter  @param marked the letters take the place of all of that
 * @returns { it: what has the cursor, right, lost, silent: it shows nothing of the letters, unsure: nobody knows }
 */
async function settled(bob, box, was, line, signal, marked = false) {
  const end = line.slice(-2), begun = Date.now();
  let last = null, still = 0;
  for (let wait = 12; ; wait = Math.min(120, wait * 1.6)) {
    await sleep(wait);
    const it = await now(bob, signal, { most: ALL });
    // A busy program does not answer in time, and what asks it begins afresh after one that hung. A box that has told what is in it and now does not is no better.
    const blind = !it || (it.type === EDIT && typeof it.value !== 'string' && !it.long && covers(box, it));
    if (blind && Date.now() - begun < (inBrowser(bob) || bob.uia.ready === false ? BLIND_MS : UNKNOWN_MS)) continue;
    if (blind || Date.now() - begun > MOST_MS) return { it, right: true, unsure: true };
    const here = it.type === EDIT && covers(box, it), sees = `${it.type} ${it.x} ${it.y} ${it.value}`;
    // That the same words stood there before says nothing yet, unless they have just been written over themselves.
    const old = here && it.value === was && was !== '' && !(marked && still > ARRIVED_MS && holdsIt(line, was));
    // Some pages take what is typed over into another box, all of it.
    if (it.type === EDIT && !old && (typeof it.value !== 'string' ? here : holdsIt(it.value, line))) return here || (await alike(bob, box, signal)) ? { it, right: true } : { it, lost: true };
    still = sees === last ? still + wait : 0;
    last = sees;
    if (!here && still > AWAY_MS) return { it, lost: true };
    if (here && it.value === was && still > SILENT_MS) return { it, silent: true };
    if (here && it.value !== was && still > (it.value.endsWith(end) ? ARRIVED_MS : LATE_MS)) return { it };
  }
}

/** What is in a box that has not the cursor, or null when nobody can say. */
async function within(bob, box) {
  const list = await bob.uia.outline?.(bob.input.foreground(), { patience: 700 });
  return list?.items.find((r) => r.type === (box.combo ? 50003 : EDIT) && covers(r, box) && covers(box, r))?.value ?? null;
}

/** What is in the box again once that has come to rest: letters from before the click may only just be arriving. @param was what it held before all of them */
async function rested(bob, box, it, was, signal) {
  for (let i = 0, same = 0; i < 24 && same < (it.value === was ? 12 : 3); i++) {
    await sleep(20);
    const is = await now(bob, signal, { most: ALL });
    if (!is || is.type !== EDIT || !covers(box, is)) continue;
    same = is.value === it.value ? same + 1 : 0;
    it = is;
  }
  return it;
}

/**
 * The cursor went elsewhere: what is missing goes where it belongs, and what landed in another box comes out of there.
 * @param marked all that stood in the box was marked, so that the first letter took its place
 * @returns false when nothing had to be done, or how many of the letters are out now: { sent }
 */
async function goBack(bob, box, before, line, sent, it, { signal, notes, enter, marked }) {
  const { input } = bob, want = before + line, name = short(box.name || 'the box', 40), w = front(bob);
  const left = (more = 'the text may have gone elsewhere') => new Error(`the cursor left “${name}” while typing, so ${more}; look before going on`);
  if (it?.password) throw left();
  // The boxes of a code hand on the cursor by themselves, one digit in each.
  if (it?.type === EDIT && box.w < 110 && Math.abs(it.w - box.w) <= 6 && Math.abs(it.y - box.y) <= 6) return false;
  // The browser's bar comes first: his letters must not stay in it whatever becomes of the rest, and its list lies over the page.
  const zone = box.zone === 'address' ? '' : zoneOf(await sure(bob, signal, { where: true }), w), bar = zone === 'address' || (zone === 'bar' && inBrowser(bob));
  const typed = before + line.slice(0, sent), inBar = 'some of it may still be in the address bar', out = bar ? await clearBar(bob, typed, w, signal) : 0;
  if (out < 0) throw left(inBar);
  // And one that is full may do so too, with all of it inside. What stood there before he began does not count.
  const inside = await within(bob, box);
  const full = typeof inside === 'string' && inside !== box.value && holdsIt(inside, line);
  if (full && !bar) return false;
  let hidden = await covered(bob, box);
  for (const end = Date.now() + LIFTS_MS; bar && hidden && Date.now() < end; hidden = await covered(bob, box)) await sleep(40);
  // The next letters would go into the bar, and so would Enter.
  if (full && (await back(bob, box, signal))) return false;
  if (full && enter) throw left('Enter was not pressed');
  if (full) return false;
  if (hidden) {
    // A code that is complete sends itself. Enter would go to whatever has come instead.
    if (enter) throw left();
    notes.push(`“${name}” went away while typing; look whether it took the text.`);
    return false;
  }
  const other = !bar && isBox(it) && it.value.length <= LONG ? it : null;
  let home = await back(bob, box, signal);
  // The click waited behind all of his letters. So whatever is in the bar by now stays there unless he sees to it.
  for (let i = 0; bar && home && (await leftIn(bob, typed, w)); i++) {
    await input.combo(['ctrl', 'l'], signal);
    if ((await clearBar(bob, typed, w, signal)) < 0 || i > 1) throw left(inBar);
    home = await back(bob, box, signal);
  }
  if (bar && home) home = await rested(bob, box, home, box.value, signal);
  if (home && home.value === box.value) {
    // Some went into the box, and it does not show them. To type them once more would be a guess.
    if (bar && !box.value && out < sent) throw cutShort(why({ gone: it }), line.slice(sent - out));
    if (marked) await input.combo(['ctrl', 'a'], signal), (home = { ...home, value: '' }); // the click has taken the mark away
  }
  if (!home || typeof home.value !== 'string' || !want.startsWith(home.value) || home.value.length < before.length) throw left();
  const rest = want.slice(home.value.length), astray = rest.slice(0, Math.max(0, rest.length - (line.length - sent)));
  if (other && astray && other.value.endsWith(astray) && (astray.length > 1 || other.value === astray)) {
    if (!(await back(bob, other, signal))) throw left();
    await rubOut(bob, other, other.value, other.value.length - astray.length, signal);
    home = await back(bob, box, signal);
    if (!home) throw left();
  }
  const more = rest ? (await send(bob, { ...box, value: home.value }, want.slice(0, home.value.length), rest, signal)).sent : 0;
  const note = `The cursor left “${name}” half way, so the rest was typed after going back to it.`;
  if (!notes.includes(note)) notes.push(note);
  return { sent: home.value.length - before.length + more };
}

/** Whether a box of the browser's own has the cursor, and not the one that he types into. */
const inOwnBar = (box, r, w) => !!r && zoneOf(r, w) !== box.zone && ['address', 'find', 'bar'].includes(zoneOf(r, w));

/** The user has gone to the bar themselves. His letters go from there as long as nothing but them is in it; after that nobody could tell theirs from his. */
async function handedOver(bob, box, typed, signal) {
  const w = front(bob), at = box.zone === 'address' || !inBrowser(bob) ? null : await barNow(bob, w, signal);
  if (at?.there && at.value && strayed(at.value, typed).n === at.value.length) await clearBar(bob, typed, w, signal);
}

/** Whether he has just marked all that is in the box, and nobody has done anything since. */
const allMarked = ({ marked = 0, clicked, input }) => Date.now() - marked < 30e3 && !(clicked?.at > marked) && !((input.lastUserAt || 0) > marked);

/** Where he has just written something: the button for it is near, see which.js. */
const place = ({ input }, { x, y, w, h }) => ({ x, y, w, h, hwnd: input.foreground?.(), at: Date.now() });

/**
 * Types into what has the cursor, and sees to it that it is there.
 * @param text may end in a line break, for Enter  @param expect the field that it is for, see meant-field.js
 */
async function typeInto(bob, text, { signal, notes = [], shot, once = false, expect = null }) {
  const { input } = bob, enter = /\n$/.test(text), line = enter ? text.slice(0, -1) : text;
  let marked = allMarked(bob);
  bob.marked = 0; // the first letter takes the place of all of it
  const it = line ? await ready(bob, text, { signal, notes, expect }) : null;
  // The page may have gone on to its password since the step was looked at, as after the Enter of the line before.
  if (it?.password) throw new Error('that is a password field, so nothing was typed; ask the user to type it themselves');
  if (enter) moved(bob); // Enter goes on to something new
  let box = it && line.length <= LONG && !/[\n\t]/.test(line) ? { ...it, zone: zoneOf(it, front(bob)) } : null;
  if (!isBox(box) || box.value.length > LONG) return line ? unread(bob, it, text, signal) : void (await input.type(text, signal));

  const searches = SEARCHES.test(box.name || ''), clicked = bob.clicked && Date.now() - bob.clicked.at < 5000 && covers(box, bob.clicked);
  const untouched = !bob.typed || bob.typed === bob.clicked?.typed; // what he typed before that click went into another box
  let before = marked ? '' : box.value;
  const empty = searches && enter && !once && bob.screen?.look && shot?.bounds ? Promise.resolve(bob.screen.look()).catch(() => null) : null;
  if (before.trim() && searches && clicked && untouched && !GOES_ON.test(bob.wish || '') && !line.startsWith(' ')) {
    await input.combo(['ctrl', 'a'], signal);
    notes.push(`“${short(before, 40)}” was still in the search box and has been replaced.`);
    before = '';
    marked = true;
  }
  const begun = Date.now(), same = staying(bob), was = box.value, { share } = input, breaks = share?.breaks;
  const went = await send(bob, box, before, line, signal), web = inBrowser(bob);
  let { sent } = went;
  box = went.box;
  if (!(await same()) && (enter || sent < line.length)) throw cutShort(why({}), line.slice(sent));
  const known = mute(bob, box);
  let state = known || went.untold ? { it: box, silent: true } : await settled(bob, box, was, line, signal, marked), seen = null;
  // They have clicked into their own window at that very moment: then it is not the box that shows nothing, nothing has come.
  for (let i = 0; i < 3 && state.silent && !known && !went.untold && share && share.breaks !== breaks; i++) {
    await share.stay(signal);
    const n = await share.arrived(before, line.slice(0, sent), signal);
    if (n === sent) break;
    if (n === null) continue;
    ({ sent } = await send(bob, { ...box, value: before + line.slice(0, n) }, before + line.slice(0, n), line.slice(n), signal));
    sent += n;
    state = await settled(bob, box, was, line, signal, marked);
  }
  if (web && state.silent) {
    // It shows nothing of the letters, so nobody has seen yet where the last of them went.
    const at = await atLast(bob, signal, (r) => inOwnBar(box, r, front(bob)));
    if (inOwnBar(box, at, front(bob))) {
      const out = await takeOut(bob, at, before + line.slice(0, sent), front(bob), signal);
      throw cutShort(why({ gone: at }, out < 0), line.slice(sent - Math.max(0, out)));
    }
    if (!known) notes.push(`“${short(box.name || 'The box', 40)}” does not show what was typed. Check that the text is there.`);
  }
  if (state.silent && sent < line.length) throw cutShort(why(went.blind ? went : { gone: true }), line.slice(sent));
  for (let i = 0; i < 3 && !state.right && !state.silent; i++) {
    if ((input.lastUserAt || 0) > begun) {
      if (state.lost) await handedOver(bob, box, before + line.slice(0, sent), signal);
      break;
    }
    const out = state.lost ? await goBack(bob, box, before, line, sent, state.it, { signal, notes, enter, marked }) : state.it.value !== seen && (await mend(bob, state.it, before, line, signal));
    if (!out && state.lost) state = { it: null, right: true };
    if (!out) break;
    ({ sent } = out);
    seen = state.it?.value;
    state = await settled(bob, box, was, line, signal, marked);
  }
  const name = short(box.name || 'the box', 40);
  if (state.lost && enter) throw new Error(`the cursor is no longer in “${name}”, so Enter was not pressed; look before going on`);
  if (state.lost) throw Object.assign(new Error(`the cursor is no longer in “${name}”, so not all of the text may be in it; look before going on`), { missing: true, waited: true });
  if (sent < line.length && went.blind && !state.it) throw cutShort(why(went), line.slice(sent));
  if (state.unsure && web && enter) throw new Error(`“${name}” no longer tells what is in it, so Enter was not pressed; look before going on`);
  if (state.unsure) notes.push(`“${name}” does not tell what is in it now. Check that the text is there.`);
  if (state.silent && !known) bob.mute = { name: box.name, until: Date.now() + 60e3 };
  const reads = !state.right && !state.silent && !state.lost && typeof state.it?.value === 'string';
  if (reads && enter && !asTyped(state.it.value, before + line, { stood: state.it.value === seen })) {
    bob.filled = place(bob, box);
    throw Object.assign(new Error(`“${name}” reads “${short(state.it.value, 60)}” and not “${short(before + line, 60)}”, so Enter was not pressed; put it right, or press enter if that is meant`), { missing: true, waited: true });
  }
  if (reads) notes.push(`“${short(box.name || 'The box', 40)}” now reads “${short(state.it.value, 60)}” and not what was typed. Check it.`);
  bob.filled = place(bob, box);
  if (!enter) wrote(bob, box);
  if (enter) await submit(bob, box, before + line, state.it, { signal, notes, shot, empty, searches });
}

/**
 * Takes the end of a text away, letter by letter. Programs differ in how much of a joined emoji goes with one backspace, so
 * where there are some the box is read again, and it goes on from what it says.
 * @param keep so much stays  @returns what is left, or null when that was not looked at
 */
async function rubOut(bob, box, value, keep, signal) {
  const { input } = bob, end = value.slice(keep), rest = value.slice(0, keep);
  await input.taps('backspace', count(end), signal);
  if (!joined(end)) return null;
  let left = value;
  for (let i = 0, same = 0, until = Date.now() + LATE_MS; left !== rest && i < 24 && Date.now() < until; ) {
    await sleep(20);
    const it = await now(bob, signal, { most: ALL });
    if (!it || it.type !== EDIT || typeof it.value !== 'string' || !covers(box, it)) return null;
    same = it.value === left ? same + 1 : 0;
    left = it.value;
    if (same < 3 || left === value || left.length <= keep || !left.startsWith(rest)) {
      if (same >= 6 && left !== value) break;
      continue;
    }
    await input.taps('backspace', 1, signal); // a part of one is still there
    i++;
    same = 0;
  }
  return left;
}

/** Takes out from where it goes wrong and types the rest again. @returns how many are out now: { sent }, or false when that is no matter of a few letters */
async function mend(bob, it, before, line, signal) {
  const { input } = bob, want = before + line, value = it?.value;
  if (typeof value !== 'string') return false;
  let p = common(value, want);
  p = Math.min(edge(value, p), edge(want, p)); // never half an emoji
  const wrong = value.length - p;
  if (p < before.length || wrong > 80 || (!p && !before)) return false;
  await input.combo(['end'], signal);
  if (wrong) {
    const left = await rubOut(bob, it, value, p, signal);
    // More went than was meant: it goes on from what is there, if that is still the beginning of it.
    if (left !== null && (!want.startsWith(left) || left.length < before.length || left !== want.slice(0, edge(want, left.length)))) return false;
    if (left !== null) p = left.length;
  }
  return { sent: p - before.length + (await send(bob, { ...it, value: want.slice(0, p) }, want.slice(0, p), want.slice(p), signal)).sent };
}

/** Enter, for what was typed and not for what the box makes of it. */
async function submit(bob, box, want, it, { signal, notes, shot, empty, searches }) {
  const { input } = bob, value = it?.value, press = () => input.combo(['enter'], signal);
  // The box has completed the word by itself. What it added is selected, and Enter would take it.
  if (typeof value === 'string' && value.length > want.length && /\p{L}/u.test(want) && value.toLowerCase().startsWith(want.toLowerCase())) {
    await input.combo(['delete'], signal);
    notes.push(`The box had added “${short(value.slice(want.length), 40)}” by itself, which was taken out before Enter.`);
  }
  const was = await empty, look = async () => Promise.resolve(bob.screen.look()).catch(() => null), title = input.foregroundTitle?.();
  const changed = (a, b) => stirred(a, b, shot.bounds, { except: box });
  const known = [was]; // all that was there before Enter. A picture may come late, so each of them counts
  let open = was && (await look());
  if (was && searches) for (const end = Date.now() + LISTED_MS; changed(was, open) < 30 && Date.now() < end; open = await look()) known.push(open), await sleep(30);
  await press();
  if (!was || !searches || changed(was, open) < 30) return; // no list of suggestions was there
  known.push(open);
  /** So much of it was not there before. A list that has closed leaves nothing new, and neither does a frame that has moved to this box. */
  const fresh = (now) => {
    const all = known.filter((k) => k?.length === now.length);
    return changed(now.map((v, i) => all.reduce((best, k) => (Math.abs(k[i] - v) < Math.abs(best - v) ? k[i] : best), all[0][i])), now);
  };
  for (const end = Date.now() + SWALLOW_MS; ; await sleep(45)) {
    if (signal.aborted) throw new Aborted();
    if (input.foregroundTitle?.() !== title) return;
    const [seen, has] = await Promise.all([look(), now(bob, signal)]);
    if (!seen || !has || has.type !== EDIT || !covers(box, has) || (typeof has.value === 'string' && bare(has.value) !== bare(want))) return;
    const more = fresh(seen);
    if (more > A_PAGE) return; // something else has come
    if (Date.now() < (more > 6 ? end + SHUTS_MS : end)) continue; // on a slow PC the list is still seen for a moment after it has closed
    if (more > 6) return;
    await press();
    notes.push('The first Enter only closed the suggestions, so it was pressed once more.');
    return;
  }
}

/** The same for those who type by themselves, see pen/watch.js. @returns how many of the letters were in the browser's own bar, -1 when they may still be there */
async function outOfBar(bob, typed, signal) {
  const w = front(bob), zone = w && isBrowser(w) ? zoneOf(await now(bob, signal, { where: true }), w) : '';
  return zone === 'address' || zone === 'bar' ? clearBar(bob, typed, w, signal) : 0;
}

module.exports = { typeInto, outOfBar, SEARCHES };
