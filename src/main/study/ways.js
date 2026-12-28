'use strict';
// The ways one card can be asked: to choose from, true or false, with a gap in the sentence, to type, to flip. What is needed
// for them is made here from the other answers of the deck, and from what was written with the card when it was made.
const { judge, wordsOf, measured, yesNo } = require('./grading');
const { stage } = require('./schedule');
const { plain } = require('../learn/words');

const WAYS = { learn: 'Learn', flip: 'Flashcards', choice: 'Multiple choice', type: 'Type it', truefalse: 'True or false', gap: 'Fill the gap', pairs: 'Match pairs' };
const OPTIONS = 4, LEAST = 3; // answers to choose from
const LONG = 9; // words in an answer; one that is longer is no fun to type
const MONTH = /\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\b/i;

const cap = (s) => (/^\p{Ll}\p{L}+(?:\s|$)/u.test(s) ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const flat = (s) => plain(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const words = (s) => plain(s).split(/\s+/).filter(Boolean).length;
function mixed(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** What kind of answer it is. Only one of the same kind can be taken for it. */
function kindOf(card) {
  const a = plain(card.a).trim(), q = plain(card.q).toLowerCase();
  if (yesNo(a) && words(a) === 1) return 'yes';
  if (/^[12]\d{3}$/.test(a)) return 'year';
  if (/\d/.test(a) && MONTH.test(a)) return 'date';
  if (/\$/.test(card.a)) return 'formula';
  const m = /\d/.test(a) && measured(a);
  if (m) return `number ${m.unit}`;
  if (/^(?:who|whose|which (?:person|president|king|queen|scientist|composer|painter|writer|author))\b/.test(q)) return 'who';
  if (/^where\b/.test(q)) return 'where';
  return words(a) <= 4 ? 'term' : 'phrase';
}

/** What a question asks for: "planet" in "Which planet is …". Answers to the same are mixed up with each other. */
const asksFor = (q) => /\b(?:which|what)\s+(?!(?:is|are|was|were|do|does|did|has|have|can|will|would)\b)(\p{L}{3,})/iu.exec(plain(q))?.[1].toLowerCase().replace(/s$/, '') || '';

/** Whether something is surely no right answer to the card. */
function isWrong(card, x) {
  const a = flat(card.a), b = flat(x);
  if (!b || a === b || ` ${a} `.includes(` ${b} `) || ` ${b} `.includes(` ${a} `) || card.also.some((o) => flat(o) === b)) return false;
  if (` ${flat(card.q)} `.includes(` ${b} `)) return false; // it stands in the question, so it is a give-away
  const own = { q: plain(card.q), a: plain(card.a), also: card.also.map(plain) };
  return !/right|spelled|almost/.test(judge(own, plain(x)));
}

/** Other numbers of the same look: "1789" and "1792", "8 minutes" and "12 minutes". */
function nearby(card, random) {
  const a = plain(card.a), at = /\d[\d,]*(?:\.\d+)?/.exec(a);
  if (!at || (a.match(/\d+/g) || []).length > (/[.,]/.test(at[0]) ? at[0].split(/[.,]/).length : 1)) return [];
  const n = Number(at[0].replace(/,/g, '')), deep = at[0].split('.')[1]?.length || 0, year = /^[12]\d{3}$/.test(at[0]);
  const other = year ? [-3, 4, -11, 9, 21, -20, -50, 42].map((d) => n + d).filter((y) => n > 2030 || y <= new Date().getFullYear()) : deep === 0 && Math.abs(n) <= 12 ? [n - 2, n - 1, n + 1, n + 2, n + 4].filter((x) => x > 0) : [0.5, 0.75, 1.25, 1.5, 2, 3].map((f) => n * f);
  const show = (x) => (year ? String(x) : /,/.test(at[0]) || (x >= 10000 && !/^\d{5,}/.test(at[0])) ? x.toLocaleString('en-US', { minimumFractionDigits: deep, maximumFractionDigits: deep }) : x.toFixed(deep));
  // A round number among crooked ones would be known at once.
  const zeros = /0+$/.exec(at[0].replace(/\D/g, ''))?.[0].length || 0, round = (x) => (deep || !zeros ? x : Math.round(x / 10 ** (zeros - 1)) * 10 ** (zeros - 1));
  return mixed([...new Set(other.map(round).filter((x) => x !== n).map(show))], random).map((x) => a.slice(0, at.index) + x + a.slice(at.index + at[0].length));
}

/**
 * Wrong answers that could be right ones: of the same deck and the same kind first, then those that came with the card, then other numbers.
 * @param pool the cards of the deck  @returns up to `most` of them, none of which means the same as another
 */
function wrongs(card, pool, { most = OPTIONS - 1, random = Math.random } = {}) {
  const kind = kindOf(card), out = [], length = plain(card.a).length;
  if (kind === 'yes') return [yesNo(plain(card.a)) > 0 ? 'No' : 'Yes'];
  const take = (list) => {
    for (const x of list) {
      if (out.length >= most) return;
      if (isWrong(card, x) && out.every((o) => flat(o) !== flat(x) && isWrong({ q: '', a: o, also: [] }, x))) out.push(x);
    }
  };
  const like = (c) => Math.abs(plain(c.a).length - length) / Math.max(12, length), head = asksFor(card.q), sort = (c) => (c.topic === card.topic ? 2 : 0) - Math.abs(words(c.a) - words(card.a)) - (kind === 'phrase' ? like(c) * 2 : 0);
  const same = mixed(pool.filter((c) => c.id !== card.id && kindOf(c) === kind && (kind !== 'phrase' || like(c) < 0.7)), random).sort((a, b) => sort(b) - sort(a)), twin = head ? same.filter((c) => asksFor(c.q) === head) : [];
  // Another planet for a planet; then what was written for this very card; then whatever else is of its kind.
  for (const list of [twin.map((c) => c.a), mixed(card.wrong || [], random), same.map((c) => c.a)]) take(list);
  if (/^(?:year|number)/.test(kind)) take(nearby(card, random));
  return out;
}

/** @returns { options, right } to choose from, or null when there are too few that are good */
function choiceOf(card, pool, { random = Math.random, wrong = null } = {}) {
  const others = wrong || wrongs(card, pool, { random });
  if (others.length < (kindOf(card) === 'yes' ? 1 : LEAST - 1)) return null;
  const options = mixed([card.a, ...others], random);
  return { options: options.map(cap), right: options.indexOf(card.a) };
}

/** An answer that is right or is not. @returns { given, truth } or null */
function claimOf(card, pool, { random = Math.random } = {}) {
  if (kindOf(card) === 'yes') return null; // "yes: true or false?" only confuses
  if (random() < 0.5) return { given: cap(card.a), truth: true };
  const [x] = wrongs(card, pool, { most: 1, random });
  return x ? { given: cap(x), truth: false } : null;
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The sentence that the card rests on, with a gap where the answer stood, or '' */
function gapOf(card) {
  if (/_{3,}/.test(card.q)) return card.q;
  const from = card.from || '';
  if (from.length < 20 || from.length > 260) return '';
  for (const a of [card.a, ...card.also].sort((x, y) => y.length - x.length)) {
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${escape(a.trim())}(?![\\p{L}\\p{N}])`, 'giu'), cut = from.replace(re, '___');
    if (cut === from) continue;
    const others = [card.a, ...card.also].some((o) => ` ${flat(cut)} `.includes(` ${flat(o)} `));
    return !others && words(cut.replace(/_{3,}/g, '')) >= 4 && cut.split('___').length <= 3 && (cut.match(/\$/g) || []).length % 2 === 0 ? cut : '';
  }
  return '';
}

/** Recalled by typing or saying it, or by turning the card when the answer is too long for that. */
const recall = (card) => (words(card.a) > LONG ? 'flip' : 'type');
/**
 * How "Learn" asks a card in this round, one step after the other: what is new or was missed is recognised first and then
 * recalled; what sits a little is recalled in its sentence; what sits is only asked.
 */
function steps(card, nth = 0) {
  const at = stage(card), shaky = card.marks.length > 0 && card.marks.at(-1) < 0.75, gap = gapOf(card) && nth % 2 === 0 ? 'gap' : recall(card);
  if (at === 0 || shaky) return [nth % 4 === 3 ? 'truefalse' : 'choice', gap];
  return at === 1 ? [gap] : [recall(card)];
}

/**
 * A card as it is asked in this way, or in the next best one where that cannot be.
 * @returns { way, options, right } | { way, given, truth } | { way, gap } | { way }
 */
function ask(card, way, pool, { random = Math.random } = {}) {
  if (way === 'choice') {
    const made = choiceOf(card, pool, { random });
    if (made) return { way, ...made };
  }
  if (way === 'truefalse') {
    const made = claimOf(card, pool, { random });
    if (made) return { way, ...made };
  }
  if (way === 'gap') {
    const gap = gapOf(card);
    if (gap) return { way, gap };
  }
  return { way: way === 'flip' || (way !== 'type' && recall(card) === 'flip') ? 'flip' : 'type' };
}

// --- what they say when there is something to choose from ---
const NTH = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'], COUNT = ['one', 'two', 'three', 'four', 'five', 'six'];
const EAR = { ay: 'a', eh: 'a', hey: 'a', bee: 'b', be: 'b', see: 'c', sea: 'c', cee: 'c', dee: 'd', the: 'd', ee: 'e', ef: 'f', eff: 'f' }; // letters as they are heard
const LEAD = /^(?:(?:um+|uh+|hmm+|well|so|okay|ok|i (?:think|guess|believe|would say|say|choose|pick|take|go (?:for|with))|i'd (?:say|go (?:for|with))|let's (?:say|go with)|it's|it is|is it|that's|that would be|probably|maybe|(?:the |my )?(?:answer|option|letter|number|choice)(?: is| would be)?)\b[\s,.:]*)+/i;
const TAIL = /[\s,.!?]*(?:\b(?:i (?:think|guess|believe)|please|bob|maybe|probably|final answer)\b)?[\s.!?]*$/i;
/** Which of the options was meant, or -1. */
function chosen(text, options, { spoken = false } = {}) {
  const whole = String(text || '').replace(/[’‘]/g, "'").trim().toLowerCase(), said = whole.replace(LEAD, '').replace(TAIL, '').trim(), n = options.length;
  const same = options.findIndex((o) => flat(o) === flat(said || whole));
  if (same >= 0) return same; // "2" is the answer "2" before it is the second one
  const within = (i) => (i >= 0 && i < n ? i : -1), letter = said.replace(/^(?:the )?(?:letter )?/, '').replace(/[).]$/, '');
  if (/^[a-h]$/.test(letter)) return within(letter.charCodeAt(0) - 97);
  if (spoken && EAR[said]) return within(EAR[said].charCodeAt(0) - 97);
  const nth = /^(?:the )?(\w+?)(?: (?:one|answer|option|choice))?$/.exec(said)?.[1], one = / (?:one|answer|option|choice)$/.test(said);
  if (nth === 'last' && one) return n - 1;
  if (NTH.includes(nth) && (one || /^the /.test(said) || said === nth)) return within(NTH.indexOf(nth));
  const count = COUNT.includes(nth) ? COUNT.indexOf(nth) : /^[1-8]$/.test(nth || '') ? Number(nth) - 1 : -1;
  if (count >= 0 && !options.some((o) => /\d/.test(o))) return within(count);
  const fits = options.flatMap((o, i) => (/right|spelled/.test(judge({ q: '', a: plain(o), also: [] }, text, { spoken })) ? [i] : []));
  return fits.length === 1 ? fits[0] : -1;
}
/** 1 for "true", -1 for "false", 0 for neither. */
function truthOf(text) {
  const t = String(text || '').replace(/[’‘]/g, "'").trim().toLowerCase().replace(LEAD, '').replace(TAIL, '');
  return /^(?:true|t|right|correct|yes|yeah|yep)$/.test(t) ? 1 : /^(?:false|f|wrong|not true|no|nope|incorrect)$/.test(t) ? -1 : yesNo(text);
}

/** How it is said: the question, and what there is to choose from. */
function line(card, a) {
  if (a.way === 'choice') return `${card.q}\n${a.options.map((o, i) => `${'ABCDEF'[i]}: ${o.replace(/[.\s]+$/, '')}.`).join(' ')}`;
  if (a.way === 'truefalse') return `${card.q}\n“${a.given.replace(/[.\s]+$/, '')}”. True or false?`;
  return a.way === 'gap' ? `Fill the gap: ${a.gap}` : card.q;
}

/** Cards of which questions and answers can lie side by side: short, and no two with the same answer. */
function forPairs(cards) {
  const seen = new Set();
  return cards.filter((c) => plain(c.q).length <= 110 && plain(c.a).length <= 60 && !seen.has(flat(c.a)) && seen.add(flat(c.a)));
}

module.exports = { WAYS, ask, steps, wrongs, kindOf, choiceOf, claimOf, gapOf, recall, chosen, truthOf, line, forPairs, isWrong, mixed, cap };
