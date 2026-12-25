'use strict';
// Notes to cards. The model writes them, piece by piece, and gives with each the words of the notes that
// it rests on; what does not stand there is thrown away here, so that nobody learns something made up. From a topic alone
// the cards are general knowledge, and say so.
const { stem, split: apart, EMPTY } = require('../memory/words');
const { parted } = require('../learn/words');
const { blot } = require('../memory/secrets');
const { wordsOf } = require('./grading');
const { isWrong } = require('./ways');
const { compile } = require('../drawing/formula');

const PIECE = 9000, PIECES = 5, A_PIECE = 14, SHORTEST = 120; // letters, pieces, cards, letters
const BRIEF = `You make study cards from somebody's notes, for a quiz that is spoken aloud.
Reply with {"cards":[{"q":"","a":"","also":[],"wrong":[],"hint":"","topic":"","from":""}]}.
- q: one clear question that can be understood without seeing the notes and has one right answer. Never "what do the notes say". The answer must not stand in it.
- a: the answer as one would say it, 1 to 12 words. also: up to 4 other ways to say the very same, such as a short form or the full name; [] if there are none.
- wrong: 3 wrong answers that somebody could take for it, alike in kind and length and plainly wrong; [] when the answer is a number or a year.
- hint: a nudge that does not give it away. topic: 1 to 3 words, and the same words for cards that belong together, 2 to 6 topics in all.
- from: the sentence of the notes it rests on, copied letter by letter.
- Only what stands in the notes. Leave out what is unclear, and add nothing you know from elsewhere. Write in the language of the notes.
- Take what matters for an exam: terms, causes, dates, steps, differences, formulas. No two cards about the same fact. Formulas stand between two $, such as $E = mc^2$.`;
const TOPIC = `You make study cards on a topic from general knowledge, for somebody who learns it.
Reply with {"name":"","cards":[{"q":"","a":"","also":[],"wrong":["","",""],"hint":"","topic":"","from":""}]}.
- name: the topic in 1 to 5 words. Keep to the level they name; without one, what a high school student learns.
- q: one clear question with one right answer. a: the answer as one would say it, 1 to 12 words; it must not stand in the question. also: up to 4 other ways to say the very same.
- wrong: 3 wrong answers that somebody could take for it, alike in kind and length and plainly wrong.
- from: one full sentence that states the fact and holds the answer word for word.
- hint: a nudge that does not give it away. topic: 1 to 3 words, 2 to 5 topics in all, the same words for cards that belong together.
- Only what is well established. Leave out what is disputed, what changes from year to year, and whatever you are not sure of, exact numbers above all.
- Take what matters most, from the basics to the finer points. No two cards about the same fact. Formulas stand between two $, such as $E = mc^2$. Write in the language of the topic.`;

const split = (s) => apart(parted(s));
const flat = (s) => split(s).join(' ');
const stems = (s) => split(s).filter((w) => !EMPTY.has(w)).map(stem);

/** @returns { pieces, used, all }: letters that go along, and how many there are */
function cut(notes) {
  const text = notes.replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim(), pieces = [];
  let at = 0;
  while (at < text.length && pieces.length < PIECES) {
    let to = Math.min(text.length, at + PIECE);
    if (to < text.length) {
      const near = text.slice(at + PIECE * 0.6, to), end = Math.max(near.lastIndexOf('\n\n'), near.lastIndexOf('. '), near.lastIndexOf('。'), near.lastIndexOf('\n'));
      if (end > 0) to = at + Math.floor(PIECE * 0.6) + end + 1;
    }
    pieces.push(text.slice(at, to).trim());
    at = to;
  }
  return { pieces: pieces.filter(Boolean), used: at, all: text.length };
}

/** Whether the card rests on these notes. @returns the passage, or '' */
function rests(card, notes) {
  const all = flat(notes), from = flat(String(card.from || ''));
  if (from.length < 8 || !all.includes(from)) return '';
  const there = new Set(split(notes).map(stem)), near = new Set(split(card.from).map(stem));
  // A number must stand in that very passage; of the other words, most of them in the notes.
  const numbers = wordsOf(card.a).filter((w) => /^\d/.test(w)), inPassage = new Set(wordsOf(card.from));
  if (numbers.some((n) => !inPassage.has(n))) return '';
  const words = stems(card.a).filter((w) => !/^\d/.test(w));
  if (words.length && words.filter((w) => there.has(w)).length / words.length < 0.6) return '';
  if (/[\p{sc=Thai}\p{sc=Lao}\p{sc=Khmer}\p{sc=Myanmar}]/u.test(card.a) && !all.includes(flat(card.a))) return ''; // single letters say little there
  if (words.length && !words.some((w) => near.has(w)) && !stems(card.q).some((w) => near.has(w))) return '';
  return String(card.from).trim();
}

/** Two cards that ask for the same. */
function twins(a, b) {
  if (flat(a.q) === flat(b.q)) return true;
  if (flat(a.a) !== flat(b.a)) return false;
  const x = new Set(stems(a.q)), y = new Set(stems(b.q)), both = [...x].filter((w) => y.has(w)).length;
  return both / Math.max(1, Math.min(x.size, y.size)) >= 0.5;
}

const LEANS = /\b(?:the|these|this|my|your|our) (?:notes?|text|passage|paragraph|document|slides?|chapter|section|page|table|figure|image|excerpt)\b|\b(?:mentioned|shown|described|listed|given) (?:above|below|here|earlier)\b|\b(?:above|below) (?:statement|list)\b|\bof the following\b|\baccording to (?:the author|it|this|them)\b/i;
const EMPTY_Q = new Set('it its this that these those they them he she his her there here one thing things happen happens mean means called call name does did do is are was were be when where why how what which who whom many much long'.split(' '));
/** Whether the question can be understood by itself: "What does it do?" names nothing, and "Which of the following" has nothing following. */
function clear(q) {
  if (LEANS.test(q)) return false;
  return split(q).some((w) => !EMPTY.has(w) && !EMPTY_Q.has(w)) && split(q).length >= 3;
}

/** The wrong answers that may be kept: none that could count as right, and no two alike. */
const wrongOnes = (c) => (Array.isArray(c.wrong) ? c.wrong : []).filter((x, i, all) => typeof x === 'string' && x.trim() && x.length < 200 && all.findIndex((y) => flat(String(y)) === flat(x)) === i && isWrong({ q: c.q, a: c.a, also: [] }, x)).slice(0, 4);
/** A sum that a computer can check: false when the answer on the card is not what comes out. */
function sumsUp(c) {
  const sum = /^(?:what is|how much is|calculate|work out)\s+\$?([\d\s.+\-*/^()×÷·−]+)\$?\s*[?.]?$/i.exec(c.q.trim()), said = Number(c.a.replace(/[$,\s]/g, '').replace('−', '-'));
  if (!sum || !Number.isFinite(said)) return true;
  try {
    const is = compile(sum[1], []).run({});
    return is === null || Math.abs(is - said) <= Math.abs(is) * 0.006 + 1e-9;
  } catch {
    return true;
  }
}

/** What may stay of cards from general knowledge. */
function checkedTopic(cards, had = []) {
  const out = [];
  for (const c of Array.isArray(cards) ? cards.slice(0, 60) : []) {
    if (typeof c?.q !== 'string' || typeof c?.a !== 'string' || !c.q.trim() || !c.a.trim() || c.a.length > 200 || !clear(c.q) || !sumsUp(c)) continue;
    if ((` ${flat(c.q)} `.includes(` ${flat(c.a)} `) && split(c.a).length < 5) || [...had, ...out].some((o) => twins(o, c))) continue;
    const hint = typeof c.hint === 'string' && !` ${flat(c.hint)} `.includes(` ${flat(c.a)} `) ? c.hint : '';
    out.push({ ...c, hint, from: typeof c.from === 'string' ? c.from : '', general: true, wrong: wrongOnes(c), also: (Array.isArray(c.also) ? c.also : []).filter((x) => typeof x === 'string') });
  }
  return out;
}

/** What may stay of what the model gave. */
function checked(cards, notes, had = []) {
  const out = [];
  for (const c of Array.isArray(cards) ? cards.slice(0, A_PIECE * 2) : []) {
    if (typeof c?.q !== 'string' || typeof c?.a !== 'string' || !c.q.trim() || !c.a.trim() || c.a.length > 200 || !clear(c.q)) continue;
    const from = rests(c, notes);
    if (!from) continue;
    const gives = ` ${flat(c.q)} `.includes(` ${flat(c.a)} `) && split(c.a).length < 5;
    if (gives || [...had, ...out].some((o) => twins(o, c))) continue;
    const hint = typeof c.hint === 'string' && !` ${flat(c.hint)} `.includes(` ${flat(c.a)} `) ? c.hint : '';
    out.push({ ...c, from, hint, general: false, wrong: wrongOnes(c), also: (Array.isArray(c.also) ? c.also : []).filter((x) => typeof x === 'string') });
  }
  return out;
}

/**
 * @param once see text/once.js  @param o { signal, had: cards that are there already, onPiece(done, all), onCards(cards, rest) after each piece, with the notes that are still to do }
 * @returns { cards, left: what was left out, in words, rest: the notes that are still to do }
 */
async function make(once, notes, { signal, had = [], onPiece = () => {}, onCards = () => {} } = {}) {
  const { pieces, used, all } = cut(blot(String(notes || '')));
  if (parted(pieces.join('\n')).length < SHORTEST) throw new Error('That is too little to make cards from. A paragraph or two will do.');
  const cards = [];
  let failed = 0, thrown = 0, trouble = null, open = 0;
  for (const [i, piece] of pieces.entries()) {
    if (signal?.aborted) break;
    onPiece(i, pieces.length);
    const topics = [...new Set([...had, ...cards].map((c) => c.topic))].slice(0, 12).join(', ');
    const most = Math.max(3, Math.min(A_PIECE, Math.ceil(piece.length / 220)));
    let got = null;
    try {
      got = await once.data(BRIEF, { notes: piece }, `Make up to ${most} cards, fewer if there is less in it.${topics ? ` Topics so far: ${topics}.` : ''}`, { signal });
    } catch (e) {
      if (signal?.aborted) break;
      trouble = e; // what is made already is worth keeping, and so are the notes that are left
      open = pieces.length - i;
      break;
    }
    const list = Array.isArray(got) ? got : got?.cards, good = checked(list, piece, [...had, ...cards]);
    if (!Array.isArray(list)) failed++;
    else thrown += Math.max(0, list.length - good.length);
    cards.push(...good);
    if (!signal?.aborted) onCards(good, pieces.slice(i + 1).join('\n\n'));
  }
  if (!cards.length && trouble) throw trouble;
  const share = Math.max(1, Math.floor((used / all) * 100));
  const left = [used < all && `I read the first ${share}% of the notes, about ${Math.round(used / 2500)} pages; the rest is left out`, failed > 0 && `${failed} of ${pieces.length} parts did not work`, open > 0 && `Something came in between, so ${open} of ${pieces.length} parts are still to do`].filter(Boolean).join('. ');
  return { cards, left, thrown, rest: open ? pieces.slice(-open).join('\n\n') : '' };
}

/**
 * Cards on a topic alone, from what is generally known.
 * @param topic as they said it, "The French Revolution, high school"  @returns { cards, name }
 */
async function fromTopic(once, topic, { signal, had = [], most = 14 } = {}) {
  const topics = [...new Set(had.map((c) => c.topic))].slice(0, 12).join(', '), asked = had.slice(-60).map((c) => c.q).join('\n');
  const got = await once.data(TOPIC, { topic: blot(String(topic).slice(0, 300)), ...(asked && { 'questions they have already': asked }) }, `Make ${most} cards on it.${topics ? ` Topics so far: ${topics}.` : ''}`, { signal });
  const name = typeof got?.name === 'string' ? got.name.replace(/\s+/g, ' ').trim().slice(0, 60) : '';
  return { cards: checkedTopic(got?.cards, had), name };
}

module.exports = { make, fromTopic, checkedTopic, cut, checked, rests, twins, PIECE, PIECES };
