'use strict';
// Typing that is looked after. Letters get lost in a busy program, a page takes the cursor away half way, a search
// box still has the last search in it, and Enter takes the suggestion instead of what was typed. Where the box says
// what is in it, that is read back, and only what went wrong is put right. Anywhere else it is typed as ever.
const { short } = require('./outline');
const { Aborted, sleep } = require('./input');
const { stirred } = require('./again');
const { ready, moved, zoneOf, front, read, back, gone: covered, covers, EDIT, LONG } = require('./meant-field');

const PIECE = 36; // so many letters go before a look whether the cursor is still there
const SEARCHES = /\b(?:search|find|look ?up|filter|address and search bar|address bar|go to|url|query|suche\w*|suchen|rechercher?|buscar|cerca|zoeken|pesquisar)\b/i;
const GOES_ON = /\b(?:add|append|also|as well|refine|narrow|at the end|behind|after|continue)\b/i; // then what is there stays
const ARRIVED_MS = 60, LATE_MS = 800; // how long a box holds still before it is put right, when the last letters are there and when they are not
const SILENT_MS = 300, AWAY_MS = 200, MOST_MS = 4000; // it shows nothing at all; the cursor is elsewhere; the longest that is waited
const UNKNOWN_MS = 350; // a page that moves the cursor has none for a moment, which is no reason to look away
const LISTED_MS = 230; // the letters and the suggestions for them are in the picture by then
const SHUTS_MS = 300;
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

const now = read;

/** Whether the window is still the same, asked before every few letters. */
const staying = ({ input }) => {
  const home = String(input.foreground?.());
  return () => String(input.foreground?.()) === home;
};

/** Looks at what has the cursor all the while he types, beside it, so that it costs next to no time. */
function watch(bob, signal, wrong, options) {
  const same = staying(bob), seen = { gone: null, over: false };
  (async () => {
    while (!seen.over && !seen.gone && !signal.aborted) {
      const r = await bob.uia.focused?.(options);
      if (!r && !bob.uia.focused) return;
      if (r && wrong(r)) seen.gone = r;
      else await sleep(6);
    }
  })().catch(() => {});
  seen.still = () => !seen.gone && same();
  return seen;
}

/** @returns how many of the letters went out before `still` said no */
async function letters({ input }, text, signal, still) {
  let sent = text.length;
  await input.type(text, signal, (n) => still() || ((sent = n), false));
  return sent;
}

/** Sends the letters, and stops when the cursor turns out to be somewhere else. @returns how many went out, and the box, which may be another one by then */
async function send(bob, box, before, line, signal) {
  let sent = 0;
  for (let turn = 0; sent < line.length; turn++) {
    const at = box, eyes = watch(bob, signal, (r) => !(r.type === EDIT && covers(at, r)));
    try {
      while (sent < line.length && eyes.still()) {
        const piece = line.slice(sent, sent + PIECE), n = await letters(bob, piece, signal, eyes.still);
        sent += n;
        if (n < piece.length) break;
      }
    } finally {
      eyes.over = true;
    }
    if (sent >= line.length || turn > 1 || !eyes.gone) break;
    const next = await tookAlong(bob, box, before + line.slice(0, sent), signal);
    if (!next) break;
    box = next;
  }
  return { sent, box };
}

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
  const { input } = bob, w = front(bob), zone = zoneOf(was, w), astray = (r) => ['address', 'find', 'bar'].includes(zoneOf(r, w));
  const minds = !!zone && !astray(was), enter = minds && /[^\n]\n$/.test(text), line = enter ? text.slice(0, -1) : text;
  const eyes = minds && line.length > 12 ? watch(bob, signal, astray, { where: true }) : { still: staying(bob) };
  let sent;
  try {
    sent = await letters(bob, line, signal, eyes.still);
  } finally {
    eyes.over = true;
  }
  if (enter && sent >= line.length && !eyes.gone) {
    // Enter in the wrong field would send it off.
    const it = await now(bob, signal, { where: true });
    if (it && astray(it)) eyes.gone = it;
  }
  if (sent >= line.length && !(enter && eyes.gone)) return void (enter && (await input.type('\n', signal)));
  if (eyes.gone) await takeOut(bob, eyes.gone, line.slice(0, sent), w, signal);
  throw cutShort(eyes.gone ? 'the cursor went elsewhere' : 'another window came to the front', line.slice(sent));
}
const cutShort = (why, rest) => Object.assign(new Error(`${why} while typing, so ${rest ? `“${short(rest, 60)}” was not typed` : 'Enter was not pressed'}; look before going on`), { missing: true, waited: true });

/**
 * Takes his own letters out of the field that they strayed into, and nothing else: only when it holds exactly the end
 * of what he had typed. In the browser's bar Escape brings the address of the page back.
 */
async function takeOut(bob, other, typed, w, signal) {
  const it = await now(bob, signal);
  if (!isBox(it) || it.type !== other.type || !covers(it, other) || !it.value) return false;
  const bar = zoneOf({ ...other, ...it }, w) === 'address', value = it.value;
  let n = 0;
  for (let i = Math.min(typed.length, value.length); i > 0 && !n; i--) if (bar ? value.startsWith(typed.slice(-i)) : value === typed.slice(-i)) n = i;
  if (!n || (n < 2 && value.length > n)) return false;
  // What the bar has added to complete the address is selected, and goes with it.
  if (bar) await bob.input.combo(['esc'], signal);
  else await bob.input.taps('backspace', n, signal);
  return true;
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
    if (!it && Date.now() - begun < UNKNOWN_MS) continue;
    if (!it || Date.now() - begun > MOST_MS) return { it, right: true }; // nobody knows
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
 * @returns whether anything had to be done
 */
async function goBack(bob, box, before, line, sent, it, { signal, notes, enter }) {
  const { input } = bob, want = before + line, name = short(box.name || 'the box', 40);
  const left = () => new Error(`the cursor left “${name}” while typing, so the text may have gone elsewhere; look before going on`);
  if (it?.password) throw left();
  // The boxes of a code hand on the cursor by themselves, one digit in each.
  if (it?.type === EDIT && box.w < 110 && Math.abs(it.w - box.w) <= 6 && Math.abs(it.y - box.y) <= 6) return false;
  // And one that is full may do so too, with all of it inside.
  const inside = await within(bob, box);
  if (typeof inside === 'string' && holdsIt(inside, line)) return false;
  if (await covered(bob, box)) {
    // A code that is complete sends itself. Enter would go to whatever has come instead.
    if (enter) throw left();
    notes.push(`“${name}” went away while typing; look whether it took the text.`);
    return false;
  }
  const other = isBox(it) && it.value.length <= LONG ? it : null, w = front(bob), bar = other && other.type === EDIT && !covers(box, other) && zoneOf(await bob.uia.focused?.({ where: true }), w) === 'address';
  // The browser's bar is put back with one key, as long as only his letters are in it.
  if (bar) await takeOut(bob, it, before + line.slice(0, sent), w, signal);
  let home = await back(bob, box, signal);
  if (!home || typeof home.value !== 'string' || !want.startsWith(home.value) || home.value.length < before.length) throw left();
  const rest = want.slice(home.value.length), strayed = rest.slice(0, rest.length - (line.length - sent));
  if (other && !bar && strayed && other.value.endsWith(strayed) && (strayed.length > 1 || other.value === strayed)) {
    if (!(await back(bob, other, signal))) throw left();
    await input.taps('backspace', strayed.length, signal);
    home = await back(bob, box, signal);
    if (!home) throw left();
  }
  if (rest) await input.type(rest, signal);
  notes.push(`The cursor left “${name}” half way, so the rest was typed after going back to it.`);
  return true;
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
  const went = await send(bob, box, before, line, signal), { sent } = went;
  box = went.box;
  if (!same() && (enter || sent < line.length)) throw cutShort('another window came to the front', line.slice(sent));
  const mute = bob.mute?.name === box.name && Date.now() < bob.mute.until; // it has shown before that it does not tell
  let state = mute ? { it: box, silent: true } : await settled(bob, box, before, line, signal), was = null;
  for (let i = 0; i < 2 && !state.right && !state.silent; i++) {
    if ((input.lastUserAt || 0) > begun) break; // the user has a hand in it
    if (state.lost && !(await goBack(bob, box, before, line, sent, state.it, { signal, notes, enter }))) state = { it: null, right: true };
    if (state.right) break;
    if (!state.lost && (state.it.value === was || !(await mend(bob, state.it, before, line, signal)))) break;
    was = state.it?.value;
    state = await settled(bob, box, before, line, signal);
  }
  if (state.lost && enter) throw new Error(`the cursor is no longer in “${short(box.name || 'the box', 40)}”, so Enter was not pressed; look before going on`);
  if (state.silent && !mute) bob.mute = { name: box.name, until: Date.now() + 60e3 };
  if (!state.right && !state.silent && !state.lost && typeof state.it?.value === 'string') notes.push(`“${short(box.name || 'The box', 40)}” now reads “${short(state.it.value, 60)}” and not what was typed. Check it.`);
  bob.filled = place(bob, box);
  if (enter) await submit(bob, box, before + line, state.it, { signal, notes, shot, empty, searches });
}

/** Takes out from where it goes wrong and types the rest again. @returns false when that is no matter of a few letters */
async function mend({ input }, it, before, line, signal) {
  const want = before + line, value = it?.value;
  if (typeof value !== 'string') return false;
  const p = common(value, want), wrong = value.length - p;
  if (p < before.length || wrong > 80 || (!p && !before)) return false;
  await input.combo(['end'], signal);
  if (wrong) await input.taps('backspace', wrong, signal);
  await input.type(want.slice(p), signal);
  return true;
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

module.exports = { typeInto, SEARCHES };
