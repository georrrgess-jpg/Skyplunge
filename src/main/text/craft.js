'use strict';
// Makes the new words for a text: what needs no model is done here, only the part they mean is touched, a long
// text goes in parts at the same time, and what can be checked of a wish is checked, and mended once.
const { letters, core } = require('./fit');
const { demands, together, check, locate, items, lines, paragraphs, sentences, countOf, EMOJI, SIGN } = require('./demands');
const { editsIn, apply, differences, likeness } = require('./mistakes');
const { undressed } = require('./writer');

const PIECE = 2400; // letters; a longer text goes in parts of this size, so that it takes no longer than one of them
const LONG = 4000;
const SIDE_BY_SIDE = 6;
/** These are about the text as a whole and mean nothing for a part of it. */
const WHOLE = /\b(?:title|headline|subject|slogan|tagline|e-?mail|mail|letter|post|tweet|memo|poem|haiku|song|rap|story|summar\w+|sum up|gist|table|outline|agenda|minutes|faqs?|one-?liner|caption|speech|script|greeting|sign-?off|order|structure|rearrange|bullets?|points|list|half|intro(?:duction)?|conclusion|call to action|add|include|insert|mention|opening|ending|closing|thank\w*|first|last|merge|combine|repeat\w*|repetitions?|start|beginning|end|finish|complete|the (?:bit|part)|anything)\b/i;
const NEATER = /\b(?:formal|professional|proper|polish|improve|better|grammar|correct|fix|proofread|email|letter|sentence|title|business\w*)\b/i;
const SPEAKS = /^(?:hi|hey|hello|dear|can|could|would|will|please|pls|i|i'm|we|you|they|he|she|it|its|it's|thanks|thank|let|let's|do|does|did|don't|are|is|was|what|when|where|why|how|who|send|give|ok|okay|yes|no|sorry|just|sure|great|this|that|there|here|maybe)\b/i;

// --- without a model ------------------------------------------------------------------------------
const NEAR = { emoji: (t) => t.replace(/[ \t]?\p{Extended_Pictographic}[\p{Extended_Pictographic}\u200d\ufe0f\u{1f3fb}-\u{1f3ff}]*/gu, ''), hashtags: (t) => t.replace(/[ \t]?#[\p{L}\p{N}_]+/gu, ''), spaces: (t) => t.replace(/(\S)[ \t\u00a0]{2,}/g, '$1 ').replace(/[ \t\u00a0]+$/gm, ''), blank: (t) => t.replace(/\n(?:[ \t]*\n)+/g, '\n'),
  joined: (t) => t.split(/\n[ \t]*\n+/).map((p) => p.replace(/(\p{L})-\n[ \t]*(?=\p{Ll})/gu, '$1').replace(/[ \t]*\n[ \t]*/g, ' ').trim()).join('\n\n'), // a paragraph stays one
  bullets: (t) => t.replace(/^([ \t]*)(?:[-*•◦▪]|\d{1,3}[.)])[ \t]+/gm, '$1'),
  number: (t) => { let n = 0; return t.replace(/^([ \t]*)(?:(?:[-*•◦▪]|\d{1,3}[.)])[ \t]+)?(?=\S)/gm, (_, lead) => `${lead}${++n}. `); },
  sort: (t) => {
    const all = t.split('\n'), full = all.filter((l) => l.trim());
    if (full.length < 2) return null;
    const order = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }), numbered = full.every((l) => /^\s*\d{1,3}[.)]\s/.test(l));
    const sorted = full.map((l) => (numbered ? l.replace(/^\s*\d{1,3}[.)]\s+/, '') : l)).sort((a, b) => order.compare(a.replace(SIGN, '').trim(), b.replace(SIGN, '').trim()));
    let n = 0;
    return all.map((l) => (l.trim() ? (numbered ? `${n + 1}. ${sorted[n++]}` : sorted[n++]) : l)).join('\n');
  },
};
/** One name or word for another, everywhere, with its capital kept. Pronouns pull the verb along, so those are for the model. @returns null when it is not there */
function swapped(text, [from, to]) {
  if (/^(?:i|you|he|she|it|we|they|me|him|her|us|them|my|your|his|our|their|is|are|was|were|the|a|an|and|or)$/i.test(from)) return null;
  const rule = new RegExp(`(?<![\\p{L}\\p{N}])${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')}(?![\\p{L}\\p{N}])`, 'giu');
  if (!rule.test(text)) return null;
  return text.replace(rule, (was) => (/^\p{Lu}[^\p{Lu}]*$/u.test(was) && /^\p{Ll}/u.test(to) ? to.charAt(0).toUpperCase() + to.slice(1) : to));
}

// --- so that it stands there as the old one did ----------------------------------------------------------
const PAIRS = [['"', '"'], ['“', '”'], ['‘', '’'], ['„', '“'], ['«', '»'], ['(', ')'], ['[', ']'], ['*', '*'], ['_', '_'], ['`', '`']];
/** The quotation marks, list signs, blank lines and indents of the old text, and no full stop where a part of a sentence was. */
function settled(out, source, w = {}) {
  let t = out;
  const pair = PAIRS.find(([a, b]) => source.length > 2 && source.startsWith(a) && source.endsWith(b) && !source.slice(1, -1).includes(a) && !source.slice(1, -1).includes(b));
  if (pair && !t.startsWith(pair[0]) && !t.endsWith(pair[1])) t = `${pair[0]}${t}${pair[1]}`;
  if (!w.shape) {
    const sign = /^[ \t]*([-*•◦▪–])[ \t]+\S/m.exec(source)?.[1], after = /^[ \t]*\d{1,3}([.)])[ \t]+\S/m.exec(source)?.[1];
    if (sign) t = t.replace(/^([ \t]*)[-*•◦▪–](?=[ \t]+\S)/gm, `$1${sign}`);
    if (after) t = t.replace(/^([ \t]*\d{1,3})[.)](?=[ \t]+\S)/gm, `$1${after}`);
    const now = lines(t), was = lines(source);
    if (was.length > 1 && now.length === was.length) t = was.map(([a, b], i) => `${source.slice(i ? was[i - 1][1] : 0, a)}${t.slice(...now[i])}${i === was.length - 1 ? source.slice(b) : ''}`).join('');
    else if (was.length === 1 && now.length > 1 && !w.titled && !/\b(?:paragraphs?|lines?|split|break|list|poem|haiku|email|letter|expand|longer|story|stanza)\b/i.test(w.wish || '') && !/[.!?]/.test(source)) t = t.replace(/\s*\n\s*/g, ' ');
  }
  const end = /[.!?:;,…]["”’)]*$/, count = sentences(t).length;
  if (!/\b(?:finish|complete|full sentences?|punctuat\w*)\b/i.test(w.wish || '') && !/\n/.test(source.trim()) && !end.test(source) && count === 1 && /[^.]\.$/.test(t) && !/\b(?:[A-Z]\.|etc\.|p\.m\.|a\.m\.)$/.test(t) && (countOf(source, 'word') < 9 ? !NEATER.test(w.wish || '') || !SPEAKS.test(source) : /^\p{Ll}/u.test(source) && !NEATER.test(w.wish || ''))) t = t.slice(0, -1);
  if (/[,:;]$/.test(source) && /[^.]\.$/.test(t)) t = t.slice(0, -1) + source.at(-1);
  const first = /^(\p{Lu})(\p{Ll}[\p{L}'’]*|(?= ))/u.exec(t)?.[0];
  if (first && first !== 'I' && /^\p{Ll}/u.test(source) && !w.to && !SPEAKS.test(source) && countOf(source, 'word') < 13 && !new RegExp(`(?<=\\S )${first}\\b`, 'u').test(source)) t = first.charAt(0).toLowerCase() + t.slice(1);
  return t;
}

/** A long text in parts that together are all of it: [text, text, ...]. */
function cut(text, most = PIECE) {
  const spots = (all) => all.map(([, b]) => b + /^\s*/.exec(text.slice(b))[0].length);
  const out = [];
  let from = 0, last = 0;
  const ends = spots(paragraphs(text)), finer = spots(sentences(text));
  const put = (to) => to > from && (out.push(text.slice(from, to)), (from = to));
  for (const end of [...ends, text.length]) {
    if (end - from > most) {
      if (last > from) put(last);
      while (end - from > most * 1.3) {
        const s = finer.filter((x) => x > from + most * 0.4 && x <= from + most).at(-1);
        const space = text.lastIndexOf(' ', from + most);
        put(s || (space > from ? space + 1 : from + most));
      }
    }
    last = end;
  }
  put(text.length);
  return out;
}

/** What stands in for a part, or without it, with the blank lines around it in order. */
function without(text, [a, b]) {
  const before = text.slice(0, a), after = text.slice(b);
  if (!before.trim()) return after.replace(/^\s+/, '');
  if (!after.trim()) return before.trimEnd();
  const gap = Math.max(/\n*$/.exec(before.replace(/[ \t]+$/, ''))[0].length, /^\n*/.exec(after.replace(/^[ \t]+/, ''))[0].length);
  return `${before.trimEnd()}${gap ? '\n'.repeat(gap) : ' '}${after.trimStart()}`;
}
/** Two versions of one text put together: everything of `one`, but this part of `two`. `asIs`: that very sentence was liked, however many there are in each. @returns null when they are not built alike */
function spliced(one, two, part, asIs = false) {
  const a = locate(one, part), b = locate(two, part);
  if (!a || !b) return null;
  const alike = { paragraph: paragraphs, line: lines, item: items, sentence: sentences }[part.unit];
  if (!asIs && alike && alike(one).length !== alike(two).length) return null;
  return one.slice(0, a[0]) + two.slice(b[0], b[1]) + one.slice(a[1]);
}

class Craft {
  constructor({ writer }) {
    this.writer = writer;
  }

  /**
   * @param text the words, with marks when `rich`  @param w what was understood, see wishes.js
   * @param how { rich, original, before: the wishes so far, again, demands: what held until now, signal, onText(all so far), onCost(usd, kind) }
   * @returns { out, w, changes?: [[was, is]], bad: what is still not met }, null when it can't be done or { missing: true } when the text has no such part
   */
  async make(text, w, how = {}) {
    const near = this.near(text, w);
    if (near !== undefined) return near === null ? null : { out: near, bad: [] };
    if (w.part || w.spare) return this.partly(text, w, how);
    const wants = how.demands ? together(how.demands, w.demands || demands(w.wish, w)) : w.demands || demands(w.wish, w);
    if (w.fix && !how.again) {
      const made = await this.fixed(text, w, how);
      if (made || how.signal?.aborted) return made;
    }
    if (text.length > LONG && !wants.size && !w.shape && !w.titled && !WHOLE.test(w.wish) && !(how.original && how.original !== text)) return this.parted(text, w, { ...how, wants });
    return this.whole(text, w, { ...how, wants });
  }

  near(text, w) {
    if (w.swap) return swapped(text, w.swap) ?? undefined;
    if (!w.local) return undefined;
    const out = NEAR[w.local] ? NEAR[w.local](text) : letters(text, w.local);
    return out === null || !out.trim() ? null : out;
  }

  /** Only the part they mean goes out, so nothing else can change. */
  async partly(text, w, how) {
    const at = locate(text, w.part || w.spare);
    if (!at) return { missing: true };
    const { part, spare, ...bare } = w, [a, b] = at;
    const rest = { ...bare, demands: w.demands };
    if (part) {
      const made = await this.make(text.slice(a, b), rest, { ...how, original: '', onText: how.onText && ((t) => how.onText(text.slice(0, a) + t)) });
      return made?.out ? { ...made, out: text.slice(0, a) + made.out + text.slice(b) } : made;
    }
    const sides = [core(text.slice(0, a)), core(text.slice(b))];
    const done = await Promise.all(sides.map(({ words }) => (/[\p{L}\p{N}]/u.test(words) ? this.make(words, rest, { ...how, original: '' }) : { out: words, bad: [] })));
    if (done.some((d) => !d?.out && d?.out !== '')) return null;
    const [left, right] = sides.map((s, i) => s.lead + done[i].out + s.trail);
    return { out: left + text.slice(a, b) + right, bad: done.flatMap((d) => d.bad) };
  }

  /** @returns undefined when the reply was of no use, and it has to be written anew after all */
  async fixed(text, w, { rich, signal, onText, onCost }) {
    const parts = text.length > LONG ? cut(text, PIECE * 2) : [text];
    const all = await sideBySide(parts, async (part) => {
      const { lead, words, trail } = core(part);
      if (!words) return { text: part, done: [] };
      const reply = await this.writer.corrections(words, w.wish, { rich, signal, onCost, onText: parts.length === 1 ? (t) => onText?.(shown(editsIn(t).edits)) : undefined });
      const { edits, whole, none } = editsIn(reply);
      if (none) return { text: part, done: [] };
      if (whole !== undefined) return likeness(words, whole) > 0.6 ? { text: lead + undressed(whole, words) + trail, done: differences(words, whole) } : null;
      const made = apply(words, edits);
      return made.lost.length ? null : { ...made, text: lead + made.text + trail };
    }, signal);
    if (all.some((x) => !x)) return undefined;
    const out = all.map((x) => x.text).join('');
    return { out, bad: [], changes: differences(text, out) };
  }

  async parted(text, w, how) {
    const parts = cut(text), sofar = parts.map(() => ''), show = () => {
      const open = sofar.findIndex((t, i) => !done.has(i));
      how.onText?.(sofar.slice(0, open < 0 ? undefined : open + 1).join(''));
    }, done = new Set();
    let none = 0;
    const all = await sideBySide(parts, async (part, i) => {
      const { lead, words, trail } = core(part);
      const made = words && (await this.whole(words, w, { ...how, place: [i + 1, parts.length], onText: (t) => ((sofar[i] = lead + t), show()) }));
      if (!made) none++;
      done.add(i);
      return { out: (sofar[i] = lead + (made?.out ?? words) + trail), bad: made?.bad || [] };
    }, how.signal);
    if (none === parts.length) return null;
    const left = none ? [{ what: 'left', say: `${none} of ${parts.length} parts could not be done and stayed as they were.` }] : [];
    return { out: all.map((x) => x.out).join(''), bad: [...left, ...all.flatMap((x) => x.bad)], parts: parts.length };
  }

  /** One reply for all of it, and a second one when something that can be checked is not right. */
  async whole(text, w, { wants, ...how }) {
    const { signal } = how, first = await this.writer.change(text, w.wish, { ...how, titled: w.titled });
    if (first === null || signal?.aborted) return null;
    const right = (t) => {
      let out = settled(t, text, w);
      if (wants.plain === 'emoji') out = NEAR.emoji(out);
      if (w.titled && lines(out).length === 1 && text.length > out.length * 1.5) out = `${out}\n\n${text}`; // only the title came
      return out;
    };
    let out = right(first), bad = check(out, how.original || text, how.original ? { ...wants, than: undefined } : wants);
    if (how.original && wants.than) bad.push(...check(out, text, wants).filter((x) => x.what === 'length'));
    if (!bad.length) return { out, bad };
    const second = await this.writer.change(text, w.wish, { ...how, onText: undefined, mend: { out: first, bad: bad.map((x) => x.say) } }).catch((e) => {
      if (signal?.aborted) throw e;
      return null; // the first one is still something
    });
    if (signal?.aborted) return null;
    if (second) {
      const next = right(second), still = check(next, how.original || text, how.original ? { ...wants, than: undefined } : wants);
      if (still.length <= bad.length) (out = next), (bad = still);
    }
    return { out, bad, mended: true };
  }
}

const shown = (edits) => edits.map(([a, b]) => `${a} → ${b}`).join('\n');

/** Several at a time, in order. When one fails, so does all of it. */
async function sideBySide(all, work, signal) {
  const out = new Array(all.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(SIDE_BY_SIDE, all.length) }, async () => {
    while (next < all.length && !signal?.aborted) {
      const i = next++;
      out[i] = await work(all[i], i);
    }
  }));
  return out;
}

module.exports = { Craft, settled, cut, spliced, without, swapped, EMOJI };
