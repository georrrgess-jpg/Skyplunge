'use strict';
// Makes the new words for a text: what needs no model is done here, only the part they mean is touched, a long
// text goes in parts at the same time, and what can be checked of a wish is checked, and mended once.
const { letters, core } = require('./fit');
const { demands, together, met, checked, locate, items, lines, paragraphs, sentences, countOf, EMOJI, SIGN } = require('./demands');
const { editsIn, apply, differences, likeness } = require('./mistakes');
const { undressed, apart } = require('./writer');
const { own, pairs } = require('./compare');
const { codeOf, tongueOf } = require('./tongue');
const manner = require('../manner');

const PIECE = 2400; // letters; a longer text goes in parts of this size, so that it takes no longer than one of them
const LONG = 4000;
const SIDE_BY_SIDE = 6;
const BESIDE = 150; // letters of the sentence before a part and of the one after it, which the model sees and does not repeat
const PLANNED = 150; // words, from which on a text that is built anew is thought out first
const TOO_ALIKE = 0.6; // of the runs of three words: then two versions are no choice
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

/**
 * The patterns that measure a text take some tenths of a second the first time. That happens once, while Bob has to
 * wait anyway: for the selected text, and for the first words of the model.
 */
const SAMPLE = 'Dr. Lee said "we are late" on 3 May at 5 pm. The colour of the 12 boxes does not matter, see (Lee, 2019) and https://example.org.';
const steps = [() => manner.read('make this simpler in british english'), () => manner.brief({}, { text: SAMPLE }), () => manner.restore(SAMPLE, SAMPLE.replace('late', 'early'), {}), () => manner.judge(SAMPLE, SAMPLE.replace('does not', 'does'), { choice: { change: 'clearly' } })];
function warm(upTo) {
  while (steps.length > upTo) steps.shift()();
}
/** One of them at a time while nothing else is going on. */
function warmSlowly() {
  if (!steps.length) return;
  warm(steps.length - 1);
  setTimeout(warmSlowly, 400).unref?.();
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
    w = toDialect(w, how.original || text);
    if (w.part || w.spare) return this.partly(text, w, how);
    if (w.dialectOnly && !w.versions) {
      const made = await this.respelled(text, w, how);
      if (made || how.signal?.aborted) return made;
    }
    const wants = how.demands ? together(how.demands, w.demands || demands(w.wish, w)) : w.demands || demands(w.wish, w);
    how = { ...how, choice: choiceOf(w, how.choice) };
    if (how.choice.length && !wants.size && !wants.than && !w.to) Object.assign(wants, { than: how.choice.length, ...(how.choice.length === 'shorter' ? { loses: true } : {}) });
    if (w.versions) return this.several(text, w, { ...how, wants });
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
      const made = await this.make(text.slice(a, b), rest, { ...how, original: '', than: undefined, around: beside(text, a, b), onText: how.onText && ((t) => how.onText(text.slice(0, a) + t)) });
      if (made?.list) return { ...made, list: made.list.map((t) => text.slice(0, a) + t + text.slice(b)), out: text.slice(0, a) + made.out + text.slice(b) };
      return made?.out ? { ...made, out: text.slice(0, a) + made.out + text.slice(b) } : made;
    }
    const sides = [core(text.slice(0, a)), core(text.slice(b))];
    const done = await Promise.all(sides.map(({ words }) => (/[\p{L}\p{N}]/u.test(words) ? this.make(words, rest, { ...how, original: '' }) : { out: words, bad: [] })));
    if (done.some((d) => !d?.out && d?.out !== '')) return null;
    const [left, right] = sides.map((s, i) => s.lead + done[i].out + s.trail);
    return { out: left + text.slice(a, b) + right, bad: done.flatMap((d) => d.bad) };
  }

  /** @returns undefined when the reply was of no use, and it has to be written anew after all */
  async fixed(text, w, { rich, signal, onText, onCost, choice }) {
    const parts = text.length > LONG ? cut(text, PIECE * 2) : [text], own = choice?.dialect || manner.dialect(text)?.key;
    /** A spelling of another dialect is no mistake, and one that is put there in passing neither. */
    const ours = (edits) => (own ? edits.map(([a, b]) => [a, manner.swap(b, own, { spelling: true }).text]).filter(([a, b]) => a !== b) : edits);
    const all = await sideBySide(parts, async (part) => {
      const { lead, words, trail } = core(part);
      if (!words) return { text: part, done: [] };
      const reply = await this.writer.corrections(words, w.wish, { rich, signal, onCost, onText: parts.length === 1 ? (t) => onText?.(shown(editsIn(t).edits)) : undefined });
      const { edits, whole, none } = editsIn(reply);
      if (none) return { text: part, done: [] };
      if (whole !== undefined) return likeness(words, whole) > 0.6 ? { text: lead + undressed(whole, words) + trail, done: differences(words, whole) } : null;
      const made = apply(words, ours(edits));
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
    let none = 0, kept = 0;
    // Only where the text is built anew does each part have to know where the whole is going.
    const way = how.choice.change === 'wholly' || w.sentences?.some((s) => /^(?:links|flow)$/.test(s)) ? opening(text) : '';
    const all = await sideBySide(parts, async (part, i) => {
      const { lead, words, trail } = core(part), from = parts.slice(0, i).join('').length + lead.length;
      const made = words && (await this.whole(words, w, { ...how, place: [i + 1, parts.length], around: { before: beside(text, from, from).before }, way, onText: (t) => ((sofar[i] = lead + t), show()) }));
      if (!made?.out) none++;
      kept += made?.kept || 0;
      done.add(i);
      return { out: (sofar[i] = lead + (made?.out ?? words) + trail), bad: made?.bad || [] };
    }, how.signal);
    if (none === parts.length) return null;
    const left = none ? [{ what: 'left', say: `${none} of ${parts.length} parts could not be done and stayed as they were.` }] : [];
    return { out: all.map((x) => x.out).join(''), bad: [...left, ...all.flatMap((x) => x.bad)], parts: parts.length, kept };
  }

  /** What a reply looks like once the PC has put right what it can: see ../manner. */
  righted(t, text, w, { wants, choice }) {
    let out = settled(t, text, w);
    if (!w.to && !isQuote(text)) out = manner.restore(text, out, { choice }).text;
    else if (choice?.dialect) out = swappedTo(out, choice.dialect);
    if (wants.plain === 'emoji') out = NEAR.emoji(out);
    if (w.titled && lines(out).length === 1 && text.length > out.length * 1.5) out = `${out}\n\n${text}`; // only the title came
    return out;
  }

  /** What is not right about it: [{ what, say, fact, at }], the worst first. `say` is for the model. */
  judged(out, text, w, { wants, choice, original }) {
    const source = original && original !== text ? original : text, same = source === text;
    const bad = met(out, source, same ? wants : { ...wants, than: undefined });
    if (!same && wants.than) bad.push(...met(out, text, wants).filter((x) => x.what === 'length'));
    if (w.to) return [...checked(out, source, wants), ...bad, ...(choice.dialect ? manner.judge(source, out, { choice: { dialect: choice.dialect }, translated: true, less: true, free: true }).filter((x) => x.what === 'dialect') : [])];
    // A shape or a size that they named has its own rules, see ./demands.js.
    const sized = !!(wants.than || wants.size), formed = !!(w.shape || w.titled || FORMS.test(w.wish)), less = !!wants.loses, free = !!wants.free;
    const quote = isQuote(source);
    let more = manner.judge(quote ? bareOf(source) : source, quote ? bareOf(out) : out, { choice: sized ? { ...choice, length: undefined } : choice, sentences: w.sentences, less, free });
    more = more.filter((x) => !(x.what === 'length' && (sized || formed)) && !(formed && /^(?:paragraphs|missing)$/.test(x.what))).map((x) => (x.what === 'length' && !choice.length ? { ...x, what: 'grown' } : x));
    if (w.step) more = [...more.filter((x) => x.what !== 'level'), ...manner.judge(text, out, { choice: {}, step: w.step, less: true, free: true }).filter((x) => x.what === 'level')];
    if (less && wants.keep) more.push(...manner.judge(source, out, { less: false, free: true }).filter((x) => keeps(wants.keep, x) && !more.some((y) => y.say === x.say)));
    const gone = w.lost ? missing(w.lost, source, out) : null;
    if (gone) bad.push(gone);
    return [...more.filter((x) => !bad.some((y) => y.what === x.what)).map((x) => ({ ...x, fact: isFact(x) })), ...bad].sort((a, b) => !!b.fact - !!a.fact);
  }

  /** One reply for all of it, and a second one when something that can be checked is not right. What is still wrong about a fact then stays as they wrote it. */
  async whole(text, w, { wants, ...how }) {
    const { signal } = how, choice = how.choice || {}, source = how.original || text, all = { ...how, wants, choice };
    const words = countOf(text, 'word');
    const plan = !how.place && !w.titled && !w.shape && words >= PLANNED && (choice.change === 'wholly' || !!w.sentences?.some((s) => s === 'order' || s === 'point'));
    const brief = w.to ? inTongue(choice) : manner.brief(choiceSaid(choice, wants), { text, step: w.step, sentences: w.sentences });
    const about = { ...how, titled: w.titled, manner: brief, plan };
    const coming = this.writer.change(text, w.wish, about);
    if (steps.length) coming.catch(() => {}), setImmediate(warm, 0);
    const first = await coming;
    if (first === null || signal?.aborted) return null;
    const right = (t) => this.righted(t, source, { ...w, wish: w.wish }, all), look = (t) => this.judged(t, text, w, all);
    let out = right(first), bad = look(out), mended = false;
    if (bad.length) {
      const second = await this.writer.change(text, w.wish, { ...about, onText: undefined, onPlan: undefined, plan: false, mend: { out: first, bad: bad.slice(0, 6).map((x) => x.say) } }).catch((e) => {
        if (signal?.aborted) throw e;
        return null; // the first one is still something
      });
      if (signal?.aborted) return null;
      mended = true;
      if (second) {
        const next = right(second), still = look(next), facts = (list) => list.filter((x) => x.fact).length;
        if (facts(still) < facts(bad) || (facts(still) === facts(bad) && still.length <= bad.length)) (out = next), (bad = still);
      }
    }
    return { ...this.safe(out, source, bad, look, { to: w.to, wants }), ...(mended ? { mended } : {}) };
  }

  /** A fact that is still wrong: their own sentence takes its place again. `kept` tells how many, or 'all' when none of it could be used. */
  safe(out, source, bad, look, { to, wants }) {
    if (to || wants.free || !bad.some((x) => x.fact && x.hard !== false)) return { out, bad };
    const less = !!wants.loses, mended = own(source, out, { less });
    if (!mended) return { out: null, bad, kept: 'all' };
    const now = mended.text.trim();
    return { out: now, bad: look(now).filter((x) => x.what !== 'change'), kept: mended.kept };
  }

  /** A few versions in one reply. One with a wrong fact falls out, and so does one that is too much like another. */
  async several(text, w, { wants, ...how }) {
    const { signal } = how, choice = how.choice || {}, all = { ...how, wants, choice }, source = how.original || text;
    const brief = w.to ? inTongue(choice) : manner.brief(choiceSaid(choice, wants), { text, step: w.step, sentences: w.sentences });
    let wrong = false; // whether any fell out for a fact
    const good = [], others = (how.than || []).map(runs), seen = (list) => list.map((t) => this.righted(t, source, { ...w, wish: w.wish }, all)).filter((t) => t.trim() && t.trim() !== text.trim());
    const take = (list) => {
      for (const t of list) {
        const mine = runs(t), bad = this.judged(t, text, w, all);
        if (bad.some((x) => x.fact)) wrong = true;
        if (good.length >= w.versions || bad.some((x) => x.fact || x.what === 'language') || [...others, ...good.map((g) => g.runs)].some((r) => shared(mine, r) > TOO_ALIKE && mine.size > 3)) continue;
        good.push({ text: t, runs: mine, bad });
      }
    };
    const about = { ...how, manner: brief, versions: w.versions };
    const first = await this.writer.change(text, w.wish, { ...about, onText: how.onVersions && ((t) => how.onVersions(apart(t))), onPlan: undefined });
    if (first === null || signal?.aborted) return null;
    take(seen(first));
    let mended = false;
    if (good.length < Math.min(2, w.versions)) {
      const second = await this.writer.change(text, w.wish, { ...about, onText: undefined, onPlan: undefined, mend: { out: first.map((t, i) => `=== ${i + 1}\n${t}`).join('\n'), bad: ['They were too much alike, or a fact had changed in them.', ...new Set(first.flatMap((t) => this.judged(t, text, w, all).filter((x) => x.fact).map((x) => x.say)))].slice(0, 5) } }).catch((e) => {
        if (signal?.aborted) throw e;
        return null;
      });
      if (signal?.aborted) return null;
      mended = true;
      take(seen(second || []));
    }
    if (!good.length) return { out: null, bad: [], kept: 'all', alike: !wrong };
    return { out: good[0].text, list: good.map((g) => g.text), bad: [], ...(mended ? { mended } : {}) };
  }

  /** Another dialect of the same language: what the tables know for nothing, the words that depend on the sense in one small request. @returns undefined when it has to be written anew */
  async respelled(text, w, { signal, onCost, original }) {
    const key = w.choice.dialect, spelling = /\bspell/i.test(w.wish), made = manner.swap(text, key, { spelling });
    if (made.how === 'whole') return undefined;
    let out = made.text;
    const sense = spelling ? [] : [...new Set((made.open || []).map((o) => o.word))], asked = made.how === 'pairs' && sense.length > 0;
    if (asked) {
      const reply = await this.writer.senses(out, sense, manner.say(key), { signal, onCost }).catch((e) => {
        if (signal?.aborted) throw e;
        return ''; // the spelling is right all the same
      });
      if (signal?.aborted) return null;
      const held = (t) => sense.some((s) => t.toLowerCase().includes(s.toLowerCase()));
      const next = apply(out, editsIn(reply).edits.filter(([a, b]) => held(a) && b && b.length < a.length * 2 + 20)).text;
      if (!manner.facts(original || text, next, {}).length && !manner.swap(next, key).changes.length) out = next;
    }
    return { out, bad: [], changes: out === text ? [] : differences(text, out), free: !asked, dialect: key };
  }

  /**
   * For the live typing: a text or the rest of one in other words, checked like every rewrite.
   * @param o { wish, choice, step, sentences, around: { before, after }, signal, onCost,
   *   onPiece(text): the new text as it comes, whole sentences with the space before them, each only once its facts are right }
   * @returns { out, bad, kept }, or null when it can't be done
   */
  async rework(text, { wish, choice = {}, step = 0, sentences: built = null, around = null, signal, onCost, onPiece, rich = false } = {}) {
    const { lead, words, trail } = core(text);
    if (!words) return null;
    const w = toDialect({ wish, choice, step, sentences: built, demands: demands(wish) }, words), how = { rich, around, signal, onCost, choice: choiceOf(w, {}) };
    const wrap = (made) => (made?.out ? { ...made, out: lead + made.out + trail, kept: made.kept || 0 } : made && made.kept === 'all' ? { out: text, bad: made.bad, kept: 'all' } : null);
    const parts = words.length > PIECE ? cut(words, PIECE) : [words];
    if (!onPiece) return wrap(await this.make(words, w, how));
    const waiting = parts.map(() => []), closed = parts.map(() => false);
    let turn = 0, said = false;
    const say = (i, t) => {
      waiting[i].push(t);
      while (turn < parts.length) {
        for (const x of waiting[turn].splice(0)) (onPiece(said ? x : lead + x), (said = true));
        if (!closed[turn]) return;
        turn++;
      }
    };
    const all = await sideBySide(parts, async (part, i) => {
      const c = core(part), from = parts.slice(0, i).join('').length + c.lead.length, near = i ? { before: beside(words, from, from).before } : around;
      const made = await this.flowing(c.words, w, { ...how, around: near, place: parts.length > 1 ? [i + 1, parts.length] : null }, (t) => say(i, t));
      closed[i] = true;
      say(i, c.trail);
      return { ...made, out: c.lead + made.out + c.trail };
    }, signal);
    if (signal?.aborted) return null;
    const out = all.map((x) => x.out).join('');
    return { out: lead + out + trail, bad: this.judged(out, words, w, { wants: w.demands, choice: how.choice }).filter((x) => x.what !== 'change'), kept: all.reduce((n, x) => n + x.kept, 0) };
  }

  /** One part of it, handed on sentence by sentence. A pair of old and new is ready once the next one has begun, as only then is it clear what belongs together. */
  async flowing(text, w, { choice, ...how }, onPiece) {
    const wants = w.demands, less = !!wants.loses;
    let gone = '', kept = 0, told = 0, out = '', space = ''; // what stands between two sentences goes along with the second one
    const ready = (all, end) => {
      const list = pairs(text, all, { bare: true }), last = end ? list.length : list.findLastIndex((p) => p.was[1] > p.was[0] && p.is[1] > p.is[0]);
      const begun = sentences(all).length;
      if (!end && begun < 3) return;
      for (let i = told; i < last; i++) {
        const p = list[i], was = text.slice(...p.was);
        let is = all.slice(...p.is);
        const gap = /^\s*/.exec(all.slice(p.is[1]))[0] || (i < list.length - 1 ? ' ' : '');
        if (is) is = manner.restore(was, is, { choice }).text;
        const lost = was && !is ? !less && manner.facts(was, '', {}).length : false;
        if ((was && is && !wants.free && manner.facts(was, is, { less }).length) || (is && !was && !wants.free && manner.facts('', is, { less: true }).length) || lost) (is = was), kept++;
        if (is) onPiece(space + is), (out += space + is), (space = gap);
        told = i + 1;
      }
    };
    const brief = w.to ? inTongue(choice) : manner.brief(choiceSaid(choice, wants), { text, step: w.step, sentences: w.sentences });
    const reply = await this.writer.change(text, w.wish, { ...how, manner: brief, onText: (t) => ((gone = t), /[.!?…:]["”’)]?\s$|\n$/.test(t) && ready(undressed(t, text), false)) }).catch((e) => {
      if (how.signal?.aborted || !gone) throw e;
      return null; // what has come is used, the rest stays as it was
    });
    if (how.signal?.aborted) return { out, kept, bad: [] };
    if (reply === null) {
      // It broke off, or cannot be done: what was not handed on yet stays theirs.
      const list = pairs(text, undressed(gone, text), { bare: true }), from = told ? list[Math.min(told, list.length - 1)].was[0] : 0, rest = told >= list.length ? '' : text.slice(from);
      if (rest) onPiece(space + rest), (out += space + rest);
      return { out: out.trimEnd() || text, kept: kept + sentences(rest).length, bad: [] };
    }
    ready(reply, true);
    return { out: out.trimEnd(), kept, bad: [] };
  }
}

// --- what a wish means for this very text ----------------------------------------------------------------------
/** "Put this in British English" is a translation only when the text is in another language. */
function toDialect(w, text) {
  const key = w.choice?.dialect, aim = key ? key.slice(0, 2) : w.to && w.choice?.level ? codeOf(w.to) : '';
  if (!aim) return w;
  const mine = tongueOf(text), same = mine ? mine === aim : sameTongue(text, aim, key);
  const { to, spoken, ...d } = w.demands || {};
  if (same) return { ...w, to: undefined, demands: d, ...(w.to && key ? { same: true } : {}) };
  const name = w.to || manner.dialectOf?.(key)?.name || manner.say(key);
  return { ...w, dialectOnly: undefined, to: name, demands: { ...d, to: name } };
}
/** A few words are too few to tell a language by. Then the words of the dialect, or the small ones, have to say it. */
function sameTongue(text, aim, key) {
  const its = manner.dialect(text)?.key;
  if (its) return its.startsWith(aim);
  if (key && manner.swap(text, key).changes.length) return true;
  return aim === 'en' ? /\b(?:the|and|are|of|to|it|you|we|for|my|our|your|this|that|with|on|not|have)\b/i.test(text) && !/[^\x00-\x7f‘’“”–—…•]/.test(text) : false;
}
/** All that holds for it: what was chosen before, and what they say now. */
function choiceOf(w, before = {}) {
  const c = { ...before, ...w.choice };
  if (w.step && !w.choice?.level) delete c.level; // from where it stands, not from a level of before
  return c;
}
/** The length is said only when nothing more exact is known about it. */
const choiceSaid = (choice, wants) => (wants.size || !choice.length ? { ...choice, length: undefined } : choice);
/** They took the quotation itself to have it reworded, so it is not one that has to stay. */
const isQuote = (t) => /^["“„«][^"“”„«»]*["”“»][.,]?$/.test(t.trim());
const bareOf = (t) => t.trim().replace(/^["“„«]|["”“»](?=[.,]?$)/g, '');
const inTongue = ({ dialect, level }) => [dialect && `Write it as it is written in ${manner.say(dialect)}.`, level && manner.brief({ level }, { text: '' })].filter(Boolean).join('\n');
const swappedTo = (text, key) => { const made = manner.swap(text, key); return made.how === 'whole' ? text : made.text; };

/** The sentence before and the one behind a place, which the model sees so that the new words fit between them. */
function beside(text, a, b) {
  const all = sentences(text), before = all.filter(([, e]) => e <= a).at(-1), after = b < text.length && all.find(([s]) => s >= b);
  const cutTo = (t, end) => (t.length <= BESIDE ? t : end ? `…${t.slice(-BESIDE)}` : `${t.slice(0, BESIDE)}…`);
  return { before: before ? cutTo(text.slice(...before), true) : '', after: after ? cutTo(text.slice(...after)) : '' };
}
const OPENING = 10, WAYS = 24; // words of each paragraph, and how many paragraphs
const opening = (text) => paragraphs(text).slice(0, WAYS).map(([a, b]) => text.slice(a, b).split(/\s+/).slice(0, OPENING).join(' ')).join('\n');

/** Which of the findings are about facts, and which of these are sure enough to give a sentence back for. */
const FACTS = /^(?:facts?|numbers?|names?|quotes?|links?|code|citations?|dates?|money|units?|titles?|not|meaning|added|missing fact)$/;
const isFact = (x) => x.fact ?? (!!x.facts || FACTS.test(x.what));
const KIN = { number: /^(?:number|date|time)$/, date: /^(?:date|time|number)$/ }; // "keep the numbers" means 3 pm as well
const keeps = (kinds, x) => isFact(x) && (kinds.includes('all') || (x.facts || [{ kind: x.what.replace(/s$/, '') }]).some((f) => kinds.some((k) => f.kind === k || KIN[k]?.test(f.kind))));
/** These have a shape or a length of their own. */
const FORMS = /\b(?:e-?mail|mail|letter|memo|post|tweet|poem|haiku|song|rap|story|speech|script|prose|paragraphs?|faqs?|summar\w+|sum up|gist|outline|expand|elaborate|detail\w*|flesh|examples?|explain\w*|bullets?|points|list|table|lines?|merge|combine)\b/i;
const NOTHING = /^(?:the|a|an|my|our|his|her|their|its|your|and|or|of|in|on|at|to|for|about|with|that|this|all|bit|part|thing|line|sentence|word)$/i;
/** "You lost the budget": the sentence of theirs that has it, when it is not in the new text. @returns undefined when it is there, null when it never was */
function missing(what, source, out) {
  const words = (what.match(/[\p{L}\p{N}$€£.,%-]+/gu) || []).map((x) => x.replace(/[.,]+$/, '')).filter((x) => x && !NOTHING.test(x));
  const has = (t) => words.length > 0 && words.every((x) => t.toLowerCase().includes(x.toLowerCase().replace(/(?<=\w{3})s$/, '')));
  if (has(out)) return undefined;
  const at = sentences(source).map((s) => source.slice(...s)).find(has);
  return at ? { what: 'missing fact', fact: true, hard: false, say: `“${what}” has to be in it. The text says: “${at}”` } : undefined;
}
/** Whether their text ever had it. */
const had = (what, source) => missing(what, source, '') !== undefined;

/** Which facts of these kinds are no longer as they were. */
const kept = (kinds, source, out) => manner.judge(source, out, { less: false, free: true }).filter((x) => keeps(kinds, x));

const runs = (text) => {
  const all = text.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || [];
  return new Set(all.slice(2).map((w, i) => `${all[i]} ${all[i + 1]} ${w}`));
};
function shared(a, b) {
  if (!a.size || !b.size) return 0;
  let n = 0;
  for (const x of a) if (b.has(x)) n++;
  return n / Math.min(a.size, b.size);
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

module.exports = { Craft, warm, warmSlowly, settled, cut, spliced, without, swapped, toDialect, beside, had, kept, EMOJI };
