'use strict';
// Changes a word or two within a text that is there already, and leaves the rest as it is: "Tuesday" becomes "Thursday" in a
// letter without the letter being written anew. The place is looked up in the text itself, selected, looked at once more, and
// read again afterwards. Words that are there more than once are asked about, not guessed at.
const { short } = require('./outline');
const { Aborted, sleep } = require('./input');
const { bare } = require('./arrivals');

const AROUND = 60, SETTLES_MS = 900, PIECES = 6; // letters that tell one place from another; so many changes at once
const stop = (text) => Object.assign(new Error(text), { missing: true, waited: true });
/** The same letters whichever quotes and spaces a program uses, one for one. */
const even = (s) => s.replace(/[‘’‚`´]/g, "'").replace(/[“”„]/g, '"').replace(/[\u00a0\u202f\u2009]/g, ' ');
const LETTER = /[\p{L}\p{N}_]/u;

/** Where the words stand. As whole words first, and only then as a part of one. @returns { at: [places], text: a function of a place that gives the words as they are there } */
function places(all, words) {
  const seek = (hay, needle) => {
    const at = [];
    for (let i = hay.indexOf(needle); i >= 0 && at.length < 200; i = hay.indexOf(needle, i + 1)) at.push(i);
    return at;
  };
  let hay = even(all), needle = even(words), at = seek(hay, needle);
  if (!at.length) (hay = hay.toLowerCase()), (needle = needle.toLowerCase()), (at = hay.length === all.length ? seek(hay, needle) : []);
  const whole = at.filter((i) => !(LETTER.test(all[i - 1] || '') && LETTER.test(words[0])) && !(LETTER.test(all[i + words.length] || '') && LETTER.test(words.at(-1))));
  return whole.length ? whole : at;
}

/** The words around a place on its own line that tell it from all others, or null. */
function context(all, i, n) {
  const line = all.slice(0, i).search(/[^\r\n\v\f]*$/), rest = /^[^\r\n\v\f]*/.exec(all.slice(i + n))[0], once = (s) => all.indexOf(s) === all.lastIndexOf(s);
  for (let k = 0; k <= AROUND; k = k ? k * 2 : 4) {
    const lead = Array.from(all.slice(Math.max(line, i - k), i)).join(''), tail = rest.slice(0, k);
    if (/^[\udc00-\udfff\u200d\ufe0f]/.test(lead) || /[\ud800-\udbff\u200d]$/.test(tail)) continue; // not in the middle of an emoji
    if (once(lead + all.slice(i, i + n) + tail)) return { lead, tail };
  }
  return null;
}

/** Puts `neu` in place of the `n` letters at `i`. @returns the text as it reads now */
async function put(bob, all, i, n, neu, { signal, at }) {
  const { uia, input } = bob, old = all.slice(i, i + n), window = String(input.foreground()), around = context(all, i, n);
  if (!around || /[\r\n\v\f]/.test(old)) throw stop(`“${short(old, 40)}” can’t be told from the same words elsewhere in the text; select it with the mouse and type over it`);
  const same = () => {
    if (signal.aborted) throw new Aborted();
    if (String(input.foreground()) !== window) throw stop('another window came to the front, so nothing was changed');
  };
  await bob.guard({ op: 'type', text: neu.replace(/\n+$/, '') }, at, signal);
  same();
  const got = await uia.reword({ text: old, ...around });
  if (got?.password) throw new Error('that is a password field; ask the user to change it themselves');
  if (got?.readonly) throw stop('this text can only be read here, so nothing was changed');
  if (!got?.done || got.text !== all) throw stop(`“${short(old, 40)}” could not be selected; select it with the mouse and type over it`);
  const marked = await uia.selection();
  same();
  if (even(marked?.text || '') !== even(old)) throw stop(`“${short(old, 40)}” did not stay selected, so nothing was changed`);
  if (!neu) await input.combo(['delete'], signal);
  else if (neu.length > 60 || neu.includes('\n')) await bob.insert({ text: neu }, signal);
  else await input.type(neu, signal);
  const want = all.slice(0, i) + neu + all.slice(i + n), reads = (t) => bare(t) === bare(want);
  let now = null;
  for (const end = Date.now() + SETTLES_MS; ; ) {
    await sleep(40);
    now = await uia.reword();
    if (signal.aborted) throw new Aborted();
    if ((now && reads(now.text)) || Date.now() >= end) break;
  }
  if (!now) throw stop('the program no longer tells its text; look whether it is right');
  if (!reads(now.text)) throw new Error(`after the change it reads “${short(now.text.slice(Math.max(0, i - 30), i + neu.length + 30).replace(/\s+/g, ' '), 90)}”; look at it, and ctrl+z takes it back`);
  return now.text;
}

async function read(bob) {
  const it = await bob.uia.reword?.();
  if (it?.password) throw new Error('that is a password field; ask the user to change it themselves');
  if (!it || !it.text) throw stop('the cursor is in nothing that tells its text; click into the text first, or select the words and type over them');
  if (it.readonly === true) throw stop('this text can only be read here');
  return it.text;
}

/** `change OLD => NEW` in the text that has the cursor. */
async function change(bob, old, neu, { signal, notes, at, every = false }) {
  const looks = /^(\*\*|__|\*|_)([^*_]+)\1$/.exec(neu || '');
  if (looks && even(looks[2]).trim() === even(old).trim()) throw stop(`the signs for bold would be written out as they are; \`mark ${short(old, 60)}\`, then \`key ${looks[1].length > 1 ? 'ctrl+b' : 'ctrl+i'}\``);
  const all = await read(bob), where = places(all, old);
  if (!where.length) throw stop(`the text with the cursor does not have “${short(old, 50)}”; read it, and give the words as they stand there`);
  if (where.length > 1 && !every) {
    const some = where.slice(0, 4).map((i) => `“${all.slice(Math.max(0, i - 18), i + old.length + 18).replace(/\s+/g, ' ').trim()}”`);
    throw stop(`“${short(old, 40)}” is there ${where.length} times: ${some.join(', ')}${where.length > 4 ? ' and more' : ''}. Give a few of the words around the right one on both sides, or add +all`);
  }
  if (where.length > 40) throw stop(`“${short(old, 40)}” is there ${where.length} times; use the program’s own replace, ctrl+h`);
  const always = bob.settings?.get('approval') === 'always' && !bob.granted;
  if (always) await bob.permit(neu ? `Changing “${short(old, 40)}” to “${short(neu, 40)}”?` : `Taking out “${short(old, 60)}”?`, signal);
  let text = all;
  for (const i of [...where].reverse()) {
    if (always) bob.granted = true; // that was the question for all of it
    let from = i, n = old.length;
    if (!neu && /[ \t]/.test(text[from - 1] || '') && /^(?:[ \t.,;:!?)]|$)/.test(text.slice(from + n, from + n + 1))) from--, n++; // no two spaces are left behind
    const there = text.slice(from, from + n);
    if (there === neu) continue;
    // A whole sentence that differs in one word: only that word is touched, so the rest keeps its look, its links and its marks.
    const part = neu ? apart(there, neu) : { skip: 0, n, neu };
    text = await put(bob, text, from + part.skip, part.n, part.neu, { signal, at });
  }
  if (always) bob.granted = false;
  notes.push(neu ? `“${short(old, 40)}” is “${short(neu, 40)}” now${where.length > 1 ? `, ${where.length} times` : ''}.` : `“${short(old, 40)}” is out${where.length > 1 ? `, ${where.length} times` : ''}.`);
}

/** What is left of a change when the words that both begin and end with are taken off. Something is always left to be selected. */
function apart(old, neu) {
  const cut = (s) => s.match(/[\p{L}\p{N}_'’]+|\s+|[^\p{L}\p{N}_\s]/gu) || [], a = cut(old), b = cut(neu);
  let from = 0, to = 0;
  while (from < a.length - 1 && from < b.length - 1 && a[from] === b[from]) from++;
  while (to < a.length - from - 1 && to < b.length - from - 1 && a[a.length - 1 - to] === b[b.length - 1 - to]) to++;
  while (from && (!/[\p{L}\p{N}]/u.test(a[from]) || !/[\p{L}\p{N}]/u.test(b[from]))) from--; // a space or a comma alone is no good handle
  return { skip: a.slice(0, from).join('').length, n: a.slice(from, a.length - to).join('').length, neu: b.slice(from, b.length - to).join('') };
}

/** The pieces in which two texts differ, word by word: [{ i, n, neu }] from the front, or null when they are different texts. */
function differences(was, neu) {
  const cut = (s) => s.match(/[\p{L}\p{N}_'’]+|\s+|[^\p{L}\p{N}_\s]/gu) || [], a = cut(was), b = cut(neu);
  let from = 0, to = 0;
  while (from < a.length && from < b.length && a[from] === b[from]) from++;
  while (to < a.length - from && to < b.length - from && a[a.length - 1 - to] === b[b.length - 1 - to]) to++;
  const x = a.slice(from, a.length - to), y = b.slice(from, b.length - to);
  if (x.length * y.length > 4e6) return null;
  // The longest row of words that both have, and what lies between them.
  const best = Array.from({ length: x.length + 1 }, () => new Uint16Array(y.length + 1));
  for (let i = x.length - 1; i >= 0; i--) for (let k = y.length - 1; k >= 0; k--) best[i][k] = x[i] === y[k] ? best[i + 1][k + 1] + 1 : Math.max(best[i + 1][k], best[i][k + 1]);
  const out = [];
  let i = 0, k = 0, at = a.slice(0, from).join('').length, open = null;
  while (i < x.length || k < y.length) {
    if (i < x.length && k < y.length && x[i] === y[k]) {
      // A space or a sign between two changes belongs to them.
      if (open && !/[\p{L}\p{N}]/u.test(x[i]) && !/[\r\n]/.test(x[i])) open.tail = (open.tail || '') + x[i];
      else open = null;
      at += x[i].length, i++, k++;
      continue;
    }
    if (!open) out.push((open = { i: at, n: 0, neu: '', tail: '' }));
    if (open.tail) (open.n += open.tail.length), (open.neu += open.tail), (open.tail = '');
    if (k >= y.length || (i < x.length && best[i + 1][k] >= best[i][k + 1])) (open.n += x[i].length), (at += x[i].length), i++;
    else (open.neu += y[k]), k++;
  }
  // Nothing can be selected where something only comes in: the word before it goes along, or the one behind.
  for (const d of out) {
    delete d.tail;
    if (d.n) continue;
    const before = /[\p{L}\p{N}]+[^\S\r\n]*$|[^\s]$/u.exec(was.slice(0, d.i)), behind = /^[^\S\r\n]*[^\s]+/.exec(was.slice(d.i));
    if (before) (d.i -= before[0].length), (d.n = before[0].length), (d.neu = before[0] + d.neu);
    else if (behind) (d.n = behind[0].length), (d.neu += behind[0]);
    else return null;
  }
  return out;
}

/**
 * A long text that is to read nearly the same: only what differs is changed. @returns false when it is another text, and then nothing was done
 */
async function revise(bob, value, neu, { signal, notes, at, name }) {
  const now = await bob.uia.reword?.().catch(() => null), lines = (s) => s.replace(/\r\n?/g, '\n').trimEnd();
  if (!now || now.password || now.readonly === true || !lines(now.text).startsWith(lines(value || '').slice(0, 200))) return false;
  const eol = /\r\n|\r|\n/.exec(now.text)?.[0] || '\n', want = lines(neu).replace(/\n/g, eol), was = now.text.trimEnd(), some = differences(was, want);
  if (!some || some.length > PIECES || some.reduce((n, d) => n + d.n, 0) > was.length * 0.3 || some.some((d) => /[\r\n\v]/.test(was.slice(d.i, d.i + d.n)) || /[\r\n]/.test(d.neu))) return false;
  if (!some.length) return notes.push(`"${name}" reads so already.`), true;
  let text = now.text;
  for (const d of [...some].reverse()) text = await put(bob, text, d.i, d.n, d.neu, { signal, at });
  notes.push(`Only what differs was changed in "${name}": ${some.slice(0, 3).map((d) => `“${short(was.slice(d.i, d.i + d.n), 25)}” → “${short(d.neu, 25)}”`).join(', ')}${some.length > 3 ? ' and more' : ''}.`);
  return true;
}

/** `mark WORDS ... WORDS`: selects from the first words to the last in the text that has the cursor, so that the next step is about exactly these. */
async function mark(bob, first, last, { signal, notes }) {
  const all = await read(bob), from = places(all, first);
  if (!from.length) throw stop(`the text with the cursor does not have “${short(first, 50)}”; read it, and give the words as they stand there`);
  let spans = from.map((i) => ({ i, end: i + first.length }));
  if (last) spans = from.map((i) => { const to = places(all.slice(i + first.length), last)[0]; return to === undefined ? null : { i, end: i + first.length + to + last.length }; }).filter(Boolean);
  if (!spans.length) throw stop(`“${short(last, 50)}” does not come after “${short(first, 40)}” there`);
  if (spans.length > 1) throw stop(`“${short(first, 40)}” is there ${spans.length} times; give a few words more`);
  const [{ i, end }] = spans, text = all.slice(i, end), around = context(all, i, text.length), window = String(bob.input.foreground());
  const got = around && await bob.uia.reword({ text, ...around });
  if (signal.aborted) throw new Aborted();
  if (got?.password) throw new Error('that is a password field; leave it to the user');
  const marked = got?.done && String(bob.input.foreground()) === window ? await bob.uia.selection() : null;
  if (even(marked?.text || '').replace(/\s+/g, ' ').trim() !== even(text).replace(/\s+/g, ' ').trim()) throw stop('these words could not be selected that way; click before the first word, then click after the last one with +shift');
  notes.push(`Selected: “${short(text.replace(/\s+/g, ' '), 90)}”. Nothing else is.`);
}

module.exports = { mark, apart, change, revise, differences, places };
