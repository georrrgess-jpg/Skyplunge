'use strict';
// Typing that is looked after. Letters get lost in a busy program, a page takes the cursor away half way, a search
// box still has the last search in it, and Enter takes the suggestion instead of what was typed. Where the box says
// what is in it, that is read back, and only what went wrong is put right. Anywhere else it is typed as ever.
const { short } = require('./outline');
const { Aborted, sleep } = require('./input');
const { stirred } = require('./again');

const EDIT = 50004;
const LONG = 300; // a box with more in it is a document
const PIECE = 36; // so many letters go before a look whether the cursor is still there
const SEARCHES = /\b(?:search|find|look ?up|filter|address and search bar|address bar|go to|url|query|suche\w*|suchen|rechercher?|buscar|cerca|zoeken|pesquisar)\b/i;
const GOES_ON = /\b(?:add|append|also|as well|refine|narrow|at the end|behind|after|continue)\b/i; // then what is there stays
const ARRIVED_MS = 60, LATE_MS = 800; // how long a box holds still before it is put right, when the last letters are there and when they are not
const SWALLOW_MS = 420; // after so long without any answer an Enter has only closed the suggestions

const bare = (s) => (s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const covers = (box, p) => Math.abs(p.x - box.x) <= (box.w + 8) / 2 && Math.abs(p.y - box.y) <= (box.h + 8) / 2;
const isBox = (r) => !!r && r.type === EDIT && !r.password && typeof r.value === 'string' && r.w > 0;
/** How much two texts have in common from the start. */
function common(a, b) {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i;
}

/** Whether a box holds what was typed. It may write numbers, spaces and capitals its own way. */
const holdsIt = (value, line) => value.includes(line) || (bare(line) ? bare(value).includes(bare(line)) : true);

const now = async (bob, signal) => {
  const r = await bob.uia.focused?.({ value: true });
  if (signal.aborted) throw new Aborted();
  return r;
};

/** Sends the letters, and stops when the cursor turns out to be somewhere else. */
async function send(bob, box, line, signal) {
  const { input } = bob, front = input.foreground?.();
  let look = null, gone = false;
  for (let i = 0; i < line.length && !gone; i += PIECE) {
    if (String(input.foreground?.()) !== String(front)) return;
    await input.type(line.slice(i, i + PIECE), signal);
    if (line.length <= PIECE) return;
    await look; // one behind, so that it costs next to no time
    look = Promise.resolve(bob.uia.focused?.()).then((r) => (gone = !!r && !(r.type === EDIT && covers(box, r)))).catch(() => {});
  }
}

/**
 * Looks at the box until what is in it has come to rest. A slow program may still be busy with the first letters, so
 * as long as only the end is missing it gets more time: what is on its way must not be typed twice.
 * @returns { it: what has the cursor, right, lost }
 */
async function settled(bob, box, line, signal) {
  const end = line.slice(-2);
  let last = null, still = 0, away = 0;
  for (let wait = 12; ; wait = Math.min(120, wait * 1.6)) {
    await sleep(wait);
    const it = await now(bob, signal);
    if (!it) return { it, right: true }; // nobody knows
    if (!(it.type === EDIT && covers(box, it))) {
      if (++away > 1) return { it, lost: true };
      continue;
    }
    away = 0;
    if (typeof it.value !== 'string' || holdsIt(it.value, line)) return { it, right: true };
    still = it.value === last ? still + wait : 0;
    last = it.value;
    if (still > (last.endsWith(end) ? ARRIVED_MS : LATE_MS)) return { it };
  }
}

/** Puts the cursor back at the end of the box. @returns what then has it, or null when it does not go there */
async function back(bob, box, signal) {
  const { uia, input } = bob;
  if ((await uia.lookAt?.(box.x, box.y, { ...box, value: undefined }))?.mine === false) return null;
  await input.click(box.x, box.y, { signal });
  let it = null;
  for (const end = Date.now() + 350; Date.now() < end; await sleep(15)) {
    it = await now(bob, signal);
    if (it && it.type === EDIT && covers(box, it)) break;
    it = null;
  }
  if (!it || it.password) return null;
  await input.combo(['end'], signal);
  return it;
}

/** The cursor went elsewhere half way: what is missing goes where it belongs, and what landed in another box comes out of there. */
async function goBack(bob, box, before, line, it, signal, notes) {
  const { input } = bob, want = before + line, name = short(box.name || 'the box', 40);
  const left = () => new Error(`the cursor left “${name}” while typing, so the text may have gone elsewhere; look before going on`);
  if (it?.password) throw left();
  // The boxes of a code hand on the cursor by themselves, one digit in each.
  if (it?.type === EDIT && box.w < 110 && Math.abs(it.w - box.w) <= 6 && Math.abs(it.y - box.y) <= 6) return;
  const other = isBox(it) && it.value.length <= LONG ? it : null;
  let home = await back(bob, box, signal);
  if (!home || typeof home.value !== 'string' || !want.startsWith(home.value) || home.value.length < before.length) throw left();
  const rest = want.slice(home.value.length);
  if (other && rest && other.value.endsWith(rest) && (rest.length > 1 || other.value === rest)) {
    if (!(await back(bob, other, signal))) throw left();
    await input.taps('backspace', rest.length, signal);
    home = await back(bob, box, signal);
    if (!home) throw left();
  }
  if (rest) await input.type(rest, signal);
  notes.push(`The cursor left “${name}” half way, so the rest was typed after going back to it.`);
}

/**
 * Types into what has the cursor, and sees to it that it is there.
 * @param text may end in a line break, for Enter
 */
async function typeInto(bob, text, { signal, notes = [], shot }) {
  const { input } = bob, enter = /\n$/.test(text), line = enter ? text.slice(0, -1) : text;
  const box = line && line.length <= LONG && !/[\n\t]/.test(line) ? await now(bob, signal) : null;
  if (!isBox(box) || box.value.length > LONG) return void (await input.type(text, signal));

  const searches = SEARCHES.test(box.name || ''), clicked = bob.clicked && Date.now() - bob.clicked.at < 5000 && covers(box, bob.clicked);
  let before = box.value;
  const empty = searches && enter && bob.screen?.look && shot?.bounds ? Promise.resolve(bob.screen.look()).catch(() => null) : null;
  if (before.trim() && searches && clicked && !bob.typed && !GOES_ON.test(bob.wish || '') && !line.startsWith(' ')) {
    await input.combo(['ctrl', 'a'], signal);
    notes.push(`“${short(before, 40)}” was still in the search box and has been replaced.`);
    before = '';
  }
  await send(bob, box, line, signal);
  let state = await settled(bob, box, line, signal);
  for (let i = 0; i < 2 && !state.right; i++) {
    if (state.lost) await goBack(bob, box, before, line, state.it, signal, notes);
    else if (!(await mend(bob, state.it, before, line, signal))) break;
    state = await settled(bob, box, line, signal);
  }
  if (!state.right && typeof state.it?.value === 'string') notes.push(`“${short(box.name || 'The box', 40)}” now reads “${short(state.it.value, 60)}” and not what was typed. Check it.`);
  bob.filled = { x: box.x, y: box.y, w: box.w, h: box.h, hwnd: input.foreground?.(), at: Date.now() }; // the button for it is near, see which.js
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
  if (typeof value === 'string' && value.length > want.length && value.toLowerCase().startsWith(want.toLowerCase())) {
    await input.combo(['delete'], signal);
    notes.push(`The box had added “${short(value.slice(want.length), 40)}” by itself, which was taken out before Enter.`);
  }
  const was = await empty, look = async () => Promise.resolve(bob.screen.look()).catch(() => null), title = input.foregroundTitle?.();
  const open = was && (await look()), changed = (a, b) => stirred(a, b, shot.bounds, { except: box });
  await press();
  if (!was || !searches || changed(was, open) < 30) return; // no list of suggestions was there
  for (const end = Date.now() + SWALLOW_MS; ; await sleep(45)) {
    if (signal.aborted) throw new Aborted();
    if (input.foregroundTitle?.() !== title) return;
    const [seen, has] = await Promise.all([look(), now(bob, signal)]);
    if (!has || has.type !== EDIT || !covers(box, has) || (typeof has.value === 'string' && bare(has.value) !== bare(want))) return;
    const to = changed(was, seen);
    if (to > 6 && changed(open, seen) > 6) return; // something else has come
    if (Date.now() < end) continue;
    if (to > 6) return;
    await press();
    notes.push('The first Enter only closed the suggestions, so it was pressed once more.');
    return;
  }
}

module.exports = { typeInto, SEARCHES };
