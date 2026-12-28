'use strict';
// Typing that is looked after. Letters get lost in a busy program, a page takes the cursor away half way, a search
// box still has the last search in it, and Enter takes the suggestion instead of what was typed. Where the box says
// what is in it, that is read back, and only what went wrong is put right. Anywhere else it is typed as ever.
const { short } = require('./outline');
const { Aborted, sleep } = require('./input');
const { stirred } = require('./again');
const { ready, moved, zoneOf, front, read, back, gone: covered, covers, EDIT, LONG } = require('./meant-field');
const { isBrowser } = require('./apps');

const PIECE = 12, IN_BROWSER = 4, IN_DOCUMENT = 8; // so many letters go out at once: fewer where a bar of the browser's own can take the cursor
const LOOK_MS = 700, BLIND_MS = 1500; // how long a busy program gets for one look, and how long he waits until one tells something
const SEARCHES = /\b(?:search|find|look ?up|filter|address and search bar|address bar|go to|url|query|suche\w*|suchen|rechercher?|buscar|cerca|zoeken|pesquisar)\b/i;
const GOES_ON = /\b(?:add|append|also|as well|refine|narrow|at the end|behind|after|continue)\b/i; // then what is there stays
const ARRIVED_MS = 60, LATE_MS = 800; // how long a box holds still before it is put right, when the last letters are there and when they are not
const SILENT_MS = 300, AWAY_MS = 200, MOST_MS = 4000; // it shows nothing at all; the cursor is elsewhere; the longest that is waited
const UNKNOWN_MS = 350; // a page that moves the cursor has none for a moment, which is no reason to look away
const LISTED_MS = 230; // the letters and the suggestions for them are in the picture by then
const SHUTS_MS = 300;
const LIFTS_MS = 400; // the list of the browser's bar is off the page by then
const A_PAGE = 600; // dots of the small copy: that is more than a list
const SWALLOW_MS = 420; // after so long without any answer an Enter has only closed the suggestions

const bare = (s) => (s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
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
  return async () => {
    for (const end = Date.now() + SHUTS_MS; ; await sleep(8)) {
      const is = at();
      home ||= is;
      if (is === home) return true;
      if (is || Date.now() >= end) return false;
    }
  };
};

/**
 * Whether the cursor is still where the letters are meant to go, asked before every few of them. Each look begins when the
 * letters before it are out, and the next ones wait for its answer. So however fast he types and however busy the program
 * is, no more than one handful goes astray.
 * @param wrong whether what has the keyboard is another field  @param lenient letters go on where Windows has stopped telling anything
 * @returns { still, gone: what has the cursor instead, blind: nobody can tell any longer }
 */
function guard(bob, signal, wrong, { options, lenient = false } = {}) {
  const { input, uia } = bob, same = staying(bob), eyes = { gone: null, blind: false };
  const home = String(input.foreground?.() || ''), physical = () => (input.share && input.raw ? String(input.raw.foreground() || '') : home);
  let next = null;
  // While the user is in a window of their own, see desk/share.js, that one has the keyboard, and it says nothing about his.
  const look = async () => {
    for (const end = Date.now() + BLIND_MS; ; await sleep(15)) {
      const his = physical() === home, r = his ? await uia.focused({ patience: LOOK_MS, ...options }) : null;
      if (!his || physical() !== home) return { theirs: true };
      if (r || Date.now() >= end || signal?.aborted) return { r };
    }
  };
  eyes.still = async () => {
    if (!(await same())) return false;
    if (!uia.focused || eyes.blind) return true;
    let got = next && (await next); // before the first letters there has been a look already, see ready()
    for (; got?.theirs && !input.share?.away(); got = await look()) if (!(await same())) return false;
    if (signal?.aborted) return true; // which ends it by itself
    if (got && !got.theirs) {
      if (got.r && wrong(got.r)) eyes.gone = got.r;
      else if (!got.r) eyes.blind = true;
      if (eyes.gone || (eyes.blind && !lenient) || !(await same())) return false;
    }
    next = sleep(2).then(look).catch(() => ({}));
    return true;
  };
  return eyes;
}

/** @returns how many of the letters went out before the guard said no */
async function letters({ input }, text, signal, eyes, piece) {
  let sent = text.length;
  await input.type(text, signal, async (n) => (await eyes.still()) || ((sent = n), false), piece);
  return sent;
}

/** Sends the letters, and stops when the cursor turns out to be somewhere else. @returns how many went out, the box, which may be another one by then, and whether nobody could tell any longer */
async function send(bob, box, before, line, signal) {
  const piece = inBrowser(bob) ? IN_BROWSER : PIECE;
  for (let sent = 0, turn = 0; ; turn++) {
    const at = box, eyes = guard(bob, signal, (r) => !(r.type === EDIT && covers(at, r)));
    sent += await letters(bob, line.slice(sent), signal, eyes, piece);
    const next = sent < line.length && turn < 2 && eyes.gone && (await tookAlong(bob, box, before + line.slice(0, sent), signal));
    if (!next) return { sent, box, blind: eyes.blind };
    box = next;
  }
}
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

/** Where a program does not tell what is written in it there is no reading back. The window and the kind of field are looked at all the same. */
async function unread(bob, was, text, signal) {
  const { input } = bob, w = front(bob), web = !!w && isBrowser(w), zone = zoneOf(was, w), astray = (r) => ['address', 'find', 'bar'].includes(zoneOf(r, w));
  const minds = was ? !!zone && !astray(was) : web, enter = minds && /[^\n]\n$/.test(text), line = enter ? text.slice(0, -1) : text;
  const eyes = minds ? guard(bob, signal, astray, { options: { where: true }, lenient: !web }) : { still: staying(bob) };
  const sent = await letters(bob, line, signal, eyes, web ? IN_DOCUMENT : PIECE);
  if (minds && (web || enter) && sent >= line.length) {
    // The last letters count as well, and Enter in the wrong field would send it off.
    const it = await (web ? sure : now)(bob, signal, { where: true });
    if (it && astray(it)) eyes.gone = it;
  }
  if (sent >= line.length && !eyes.gone) return void (enter && (await input.type('\n', signal)));
  const out = eyes.gone ? await takeOut(bob, eyes.gone, line.slice(0, sent), w, signal) : 0;
  throw cutShort(why(eyes), line.slice(sent - out));
}
const why = (eyes) => (eyes.gone ? 'the cursor went elsewhere' : eyes.blind ? 'the program stopped telling where the cursor is' : 'another window came to the front');
const cutShort = (reason, rest) => Object.assign(new Error(`${reason} while typing, so ${rest ? `“${short(rest, 60)}” was not typed` : 'Enter was not pressed'}; look before going on`), { missing: true, waited: true });

/** How many of his last letters stand in the browser's bar. It completes an address by itself behind them, and they may have gone behind one. */
function strayed(value, typed) {
  for (let i = Math.min(typed.length, value.length); i > 0; i--) if (value.startsWith(typed.slice(-i)) || value.endsWith(typed.slice(-i))) return i;
  return 0;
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
  const look = () => barNow(bob, w, signal);
  let at = await look(), out = 0;
  // What is still on its way arrives first.
  for (let i = 0, was; i < 10 && at.there && !(i && at.value === was); i++) (was = at.value), await sleep(25), (at = await look());
  for (let i = 0; i < 4 && at.there; i++) {
    const n = typeof at.value === 'string' ? strayed(at.value, typed) : -1;
    // One letter alone may be the beginning of the address just as well.
    if (!n || (i && n === 1 && at.value.length > 1)) return out;
    out = Math.max(out, n);
    await bob.input.combo(['esc'], signal);
    await sleep(40);
    at = await look();
  }
  return at.there && (typeof at.value !== 'string' || strayed(at.value, typed) > 1) ? -1 : out;
}

/**
 * Takes his own letters out of the field that they strayed into, and nothing else: only when it holds exactly the end
 * of what he had typed. @returns how many
 */
async function takeOut(bob, other, typed, w, signal) {
  if (['address', 'bar'].includes(zoneOf({ inPage: false, ...other }, w))) return Math.max(0, await clearBar(bob, typed, w, signal));
  const it = await now(bob, signal);
  if (!isBox(it) || it.type !== other.type || !covers(it, other) || !it.value) return 0;
  let n = 0;
  for (let i = Math.min(typed.length, it.value.length); i > 0 && !n; i--) if (it.value === typed.slice(-i)) n = i;
  if (n) await bob.input.taps('backspace', n, signal);
  return n;
}

/**
 * Looks at the box until what is in it has come to rest. A slow program may still be busy with the first letters, so
 * as long as only the end is missing it gets more time: what is on its way must not be typed twice.
 * @returns { it: what has the cursor, right, lost }
 */
async function settled(bob, box, before, line, signal) {
  const end = line.slice(-2), begun = Date.now();
  let last = null, still = 0;
  for (let wait = 12; ; wait = Math.min(120, wait * 1.6)) {
    await sleep(wait);
    const it = await now(bob, signal);
    // A busy program does not answer in time, and what asks it begins afresh after one that hung.
    if (!it && Date.now() - begun < (inBrowser(bob) || bob.uia.ready === false ? BLIND_MS : UNKNOWN_MS)) continue;
    if (!it || Date.now() - begun > MOST_MS) return { it, right: true, unsure: !it }; // nobody knows
    const here = it.type === EDIT && covers(box, it), sees = `${it.type} ${it.x} ${it.y} ${it.value}`;
    // Some pages take what is typed over into another box, all of it.
    if (it.type === EDIT && (typeof it.value !== 'string' ? here : holdsIt(it.value, line))) return here || (await alike(bob, box, signal)) ? { it, right: true } : { it, lost: true };
    still = sees === last ? still + wait : 0;
    last = sees;
    if (!here && still > AWAY_MS) return { it, lost: true };
    if (here && it.value === before && still > SILENT_MS) return { it, silent: true };
    if (here && it.value !== before && still > (it.value.endsWith(end) ? ARRIVED_MS : LATE_MS)) return { it };
  }
}

/** What is in a box that has not the cursor, or null when nobody can say. */
async function within(bob, box) {
  const list = await bob.uia.outline?.(bob.input.foreground(), { patience: 700 });
  return list?.items.find((r) => r.type === (box.combo ? 50003 : EDIT) && covers(r, box) && covers(box, r))?.value ?? null;
}

/**
 * The cursor went elsewhere: what is missing goes where it belongs, and what landed in another box comes out of there.
 * @returns false when nothing had to be done, or how many of the letters are out now: { sent }
 */
async function goBack(bob, box, before, line, sent, it, { signal, notes, enter }) {
  const { input } = bob, want = before + line, name = short(box.name || 'the box', 40), w = front(bob);
  const left = (more = 'the text may have gone elsewhere') => new Error(`the cursor left “${name}” while typing, so ${more}; look before going on`);
  if (it?.password) throw left();
  // The boxes of a code hand on the cursor by themselves, one digit in each.
  if (it?.type === EDIT && box.w < 110 && Math.abs(it.w - box.w) <= 6 && Math.abs(it.y - box.y) <= 6) return false;
  // The browser's bar comes first: his letters must not stay in it whatever becomes of the rest, and its list lies over the page.
  const zone = box.zone === 'address' ? '' : zoneOf(await sure(bob, signal, { where: true }), w), bar = zone === 'address' || (zone === 'bar' && inBrowser(bob));
  if (bar && (await clearBar(bob, before + line.slice(0, sent), w, signal)) < 0) throw left('some of it may still be in the address bar');
  // And one that is full may do so too, with all of it inside.
  const inside = await within(bob, box);
  if (typeof inside === 'string' && holdsIt(inside, line)) return false;
  let hidden = await covered(bob, box);
  for (const end = Date.now() + LIFTS_MS; bar && hidden && Date.now() < end; hidden = await covered(bob, box)) await sleep(40);
  if (hidden) {
    // A code that is complete sends itself. Enter would go to whatever has come instead.
    if (enter) throw left();
    notes.push(`“${name}” went away while typing; look whether it took the text.`);
    return false;
  }
  const other = !bar && isBox(it) && it.value.length <= LONG ? it : null;
  let home = await back(bob, box, signal);
  if (!home || typeof home.value !== 'string' || !want.startsWith(home.value) || home.value.length < before.length) throw left();
  const rest = want.slice(home.value.length), astray = rest.slice(0, Math.max(0, rest.length - (line.length - sent)));
  if (other && astray && other.value.endsWith(astray) && (astray.length > 1 || other.value === astray)) {
    if (!(await back(bob, other, signal))) throw left();
    await input.taps('backspace', astray.length, signal);
    home = await back(bob, box, signal);
    if (!home) throw left();
  }
  const out = rest ? (await send(bob, box, want.slice(0, home.value.length), rest, signal)).sent : 0;
  const note = `The cursor left “${name}” half way, so the rest was typed after going back to it.`;
  if (!notes.includes(note)) notes.push(note);
  return { sent: home.value.length - before.length + out };
}

/** Where he has just written something: the button for it is near, see which.js. */
const place = ({ input }, { x, y, w, h }) => ({ x, y, w, h, hwnd: input.foreground?.(), at: Date.now() });

/**
 * Types into what has the cursor, and sees to it that it is there.
 * @param text may end in a line break, for Enter  @param expect the field that it is for, see meant-field.js
 */
async function typeInto(bob, text, { signal, notes = [], shot, once = false, expect = null }) {
  const { input } = bob, enter = /\n$/.test(text), line = enter ? text.slice(0, -1) : text;
  const it = line ? await ready(bob, text, { signal, notes, expect }) : null;
  // The page may have gone on to its password since the step was looked at, as after the Enter of the line before.
  if (it?.password) throw new Error('that is a password field, so nothing was typed; ask the user to type it themselves');
  if (enter) moved(bob); // Enter goes on to something new
  let box = it && line.length <= LONG && !/[\n\t]/.test(line) ? { ...it, zone: zoneOf(it, front(bob)) } : null;
  if (!isBox(box) || box.value.length > LONG) return line ? unread(bob, it, text, signal) : void (await input.type(text, signal));

  const searches = SEARCHES.test(box.name || ''), clicked = bob.clicked && Date.now() - bob.clicked.at < 5000 && covers(box, bob.clicked);
  const untouched = !bob.typed || bob.typed === bob.clicked?.typed; // what he typed before that click went into another box
  let before = box.value;
  const empty = searches && enter && !once && bob.screen?.look && shot?.bounds ? Promise.resolve(bob.screen.look()).catch(() => null) : null;
  if (before.trim() && searches && clicked && untouched && !GOES_ON.test(bob.wish || '') && !line.startsWith(' ')) {
    await input.combo(['ctrl', 'a'], signal);
    notes.push(`“${short(before, 40)}” was still in the search box and has been replaced.`);
    before = '';
  }
  const begun = Date.now(), same = staying(bob);
  const went = await send(bob, box, before, line, signal), web = inBrowser(bob);
  let { sent } = went;
  box = went.box;
  if (!(await same()) && (enter || sent < line.length)) throw cutShort(why({}), line.slice(sent));
  const mute = bob.mute?.name === box.name && Date.now() < bob.mute.until; // it has shown before that it does not tell
  let state = mute ? { it: box, silent: true } : await settled(bob, box, before, line, signal), was = null;
  for (let i = 0; i < 3 && !state.right && !state.silent; i++) {
    if ((input.lastUserAt || 0) > begun) break; // the user has a hand in it
    const out = state.lost ? await goBack(bob, box, before, line, sent, state.it, { signal, notes, enter }) : state.it.value !== was && (await mend(bob, state.it, before, line, signal));
    if (!out && state.lost) state = { it: null, right: true };
    if (!out) break;
    ({ sent } = out);
    was = state.it?.value;
    state = await settled(bob, box, before, line, signal);
  }
  const name = short(box.name || 'the box', 40);
  if (state.lost && enter) throw new Error(`the cursor is no longer in “${name}”, so Enter was not pressed; look before going on`);
  if (state.lost) throw Object.assign(new Error(`the cursor is no longer in “${name}”, so not all of the text may be in it; look before going on`), { missing: true, waited: true });
  if (sent < line.length && went.blind && !state.it) throw cutShort(why(went), line.slice(sent));
  if (state.unsure && web && enter) throw new Error(`“${name}” no longer tells what is in it, so Enter was not pressed; look before going on`);
  if (state.unsure) notes.push(`“${name}” does not tell what is in it now. Check that the text is there.`);
  if (state.silent && !mute) bob.mute = { name: box.name, until: Date.now() + 60e3 };
  if (!state.right && !state.silent && !state.lost && typeof state.it?.value === 'string') notes.push(`“${short(box.name || 'The box', 40)}” now reads “${short(state.it.value, 60)}” and not what was typed. Check it.`);
  bob.filled = place(bob, box);
  if (enter) await submit(bob, box, before + line, state.it, { signal, notes, shot, empty, searches });
}

/** Takes out from where it goes wrong and types the rest again. @returns how many are out now: { sent }, or false when that is no matter of a few letters */
async function mend(bob, it, before, line, signal) {
  const { input } = bob, want = before + line, value = it?.value;
  if (typeof value !== 'string') return false;
  const p = common(value, want), wrong = value.length - p;
  if (p < before.length || wrong > 80 || (!p && !before)) return false;
  await input.combo(['end'], signal);
  if (wrong) await input.taps('backspace', wrong, signal);
  return { sent: p - before.length + (await send(bob, it, want.slice(0, p), want.slice(p), signal)).sent };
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
