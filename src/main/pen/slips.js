'use strict';
// How a person types: in bursts, with a breath after a sentence, and with a slip now and then
// that is seen and put right. Only a plan is made here; ./pen.js carries it out.
//
// A slip is put right before the word is over wherever it is no word, as Word and Google Docs
// change such words themselves once a space follows, and then nobody knows how many letters to
// take back. Only words that exist, such as "form" for "from", may stand a little longer.

const { later } = require('../later');

const SPEEDS = { steady: 42, natural: 62, quick: 95 }; // words a minute
const EVERY = { natural: 15, few: 55, none: 0 }; // about so many words to a slip
const QUICKEST = 24;

const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const NEAR = {};
ROWS.forEach((row, r) => [...row].forEach((c, i) => {
  NEAR[c] = [row[i - 1], row[i + 1], ROWS[r + 1]?.[i - 1], ROWS[r + 1]?.[i], ROWS[r - 1]?.[i], ROWS[r - 1]?.[i + 1]].filter(Boolean);
}));
const HAND = Object.fromEntries([...'qwertasdfgzxcvb'].map((c) => [c, 'l']).concat([...'yuiophjklnm'].map((c) => [c, 'r'])));
const EASY = new Set('th he in er an re on at en nd ti es or te of ed is it al ar st to nt ng se ha as ou io le ve co me de hi ri ro ic ne ea ra ce'.split(' '));
const TAKEN_FOR = { from: 'form', form: 'from', than: 'then', then: 'than', their: 'there', there: 'their', quite: 'quiet', quiet: 'quite', of: 'if', on: 'in', in: 'on', is: 'it', or: 'of', now: 'not' };

// The hands know these as a whole. A long word is spelled out.
const KNOWN = new Set('the and that with this have from they will would there their what about which when your were been said you for are was not but his her had has can all one our out get she him who how now it is to of in'.split(' '));

/** Numbers around 1, some of them a good deal larger, as the times between keys are. */
function wobble(random, spread) {
  const n = Math.sqrt(-2 * Math.log(1 - random() * 0.9999)) * Math.cos(2 * Math.PI * random());
  return Math.exp(Math.max(-2.2, Math.min(2.4, n)) * spread);
}
const pick = (list, random) => list[Math.floor(random() * list.length) % list.length];
const like = (c, model) => (model === model.toUpperCase() && model !== model.toLowerCase() ? c.toUpperCase() : c);

/** A wrong start of a word and how many letters of it are right: { typed, right }, or null */
function wrongly(word, random) {
  const at = 1 + Math.floor(random() * (word.length - 1)), c = word[at], next = word[at + 1];
  const on = (i) => word.slice(i, i + Math.floor(random() * 4)); // so much more before it is seen
  const kind = random();
  let typed;
  if (kind < 0.42) {
    const wrong = NEAR[c.toLowerCase()];
    if (!wrong) return null;
    typed = word.slice(0, at) + like(pick(wrong, random), c) + on(at + 1);
  } else if (kind < 0.72 && next && next !== c) typed = word.slice(0, at) + next + c + on(at + 2);
  else if (kind < 0.86) typed = word.slice(0, at + 1) + c + on(at + 1); // twice
  else if (next && next !== c) typed = word.slice(0, at) + next + on(at + 2); // left out
  else return null;
  let right = 0;
  while (right < typed.length && typed[right] === word[right]) right++;
  return right < typed.length ? { typed, right } : null;
}

const letters = later(() => new Intl.Segmenter('en', { granularity: 'grapheme' }));

/**
 * @param o { slips: 'natural' | 'few' | 'none', speed: words a minute, random }
 * @returns steps to be taken one after another: { put, wait } types one letter, { back: true, wait } takes the last one away.
 *          `wait` is the time before it, in ms. In the end exactly `text` stands there.
 */
function plan(text, { slips = 'natural', speed = SPEEDS.natural, random = Math.random } = {}) {
  const steps = [], every = EVERY[slips] ?? EVERY.natural;
  let before = '', mood = 1, ease = 1, due = every * (0.4 + random());
  const put = (c, extra = 0) => {
    const a = before.toLowerCase(), b = c.toLowerCase();
    let wait = 1;
    if (EASY.has(a + b)) wait = 0.68;
    else if (a === b) wait = 0.8;
    else if (HAND[a] && HAND[a] === HAND[b]) wait = 1.12;
    else if (/[a-z]/.test(b)) wait = 0.92;
    if (b !== c) wait += 0.55; // shift
    if (/[^\p{L}\s]/u.test(c)) wait += /[.,]/.test(c) ? 0.15 : 0.8;
    if (/[.!?…]/.test(before) && c === ' ') wait += 0.5;
    if (a === ' ') wait += 0.35;
    steps.push({ put: c, wait: wait * mood * ease * wobble(random, 0.3) + extra });
    before = c;
  };
  const back = (n, first) => {
    for (let i = 0; i < n; i++) steps.push({ back: true, wait: i ? (i > 5 ? 0.36 : 0.62) * wobble(random, 0.18) : first });
    before = '';
  };
  const words = text.match(/\s+|\S+/g) || [];
  let ended = false, clause = false, paragraph = false;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (/^\s/.test(w)) {
      for (const c of w) put(c, c === '\n' && !w.startsWith('\n\n', w.indexOf('\n')) ? 1.5 : 0);
      if (w.includes('\n')) paragraph = true;
      continue;
    }
    mood = Math.max(0.78, Math.min(1.3, mood + (random() - 0.5) * 0.16 + (1 - mood) * 0.12)); // faster and slower for a while
    const bare = w.toLowerCase().replace(/[^a-z']/g, '');
    ease = KNOWN.has(bare) ? 0.78 : bare.length > 9 ? 1.14 : 1;
    // A breath: after a sentence, after a comma, and now and then before a long word.
    let breath = i === 0 ? 0 : paragraph ? 5 + random() * 7 : ended ? 2.5 + random() * 5 : clause ? 0.6 + random() * 1.6 : w.length > 7 && random() < 0.16 ? 1.5 + random() * 3 : random() < 0.02 ? 3 + random() * 4 : 0;
    const start = (s) => [...letters().segment(s)].forEach(({ segment }) => {
      put(segment, breath);
      breath = 0;
    });
    const m = /^([(“"‘']*)([A-Za-z]{2,})(['’][a-z]+)?([^\w@/\\]*)$/.exec(w);
    due -= 1;
    const other = m && !m[3] && TAKEN_FOR[m[2]], next = words[i + 2], late = other && !m[1] && !m[4] && words[i + 1] === ' ' && /^[a-z]{2,8}(?![\p{L}\p{N}'’@])/u.test(next || '');
    if (every && due <= 0 && late && random() < 0.5) {
      // Only the letters of the next word: nothing in them for the program to change.
      const more = ` ${/^[a-z]+/.exec(next)[0].slice(0, 1 + Math.floor(random() * 5))}`;
      start(other);
      for (const c of more) put(c);
      let right = 0;
      while (other[right] === w[right]) right++;
      back(other.length + more.length - right, 2.6 + random() * 2.4);
      for (const c of w.slice(right)) put(c, c === w[right] ? 0.8 : 0);
      due = every * (0.5 + random());
    } else {
      const slip = every && due <= 0 && m && m[2].length >= 4 ? wrongly(m[2], random) : null;
      if (slip) {
        start(m[1] + slip.typed);
        back(slip.typed.length - slip.right, 1.5 + random() * 1.7);
        const rest = m[2].slice(slip.right) + (m[3] || '') + m[4];
        [...rest].forEach((c, k) => put(c, k ? 0 : 0.7 + random() * 0.6));
        due = every * (0.5 + random());
      } else start(w);
    }
    paragraph = false;
    ended = /[.!?…]["”’')]*$/.test(w);
    clause = /[,;:–—]["”’')]*$/.test(w);
  }
  // Five letters are a word. What is put right counts as well, so that a minute holds as many words as was said.
  const all = steps.reduce((n, s) => n + s.wait, 0), scale = all ? (Array.from(text).length * 12000) / speed / all : 0;
  for (const s of steps) s.wait = Math.max(QUICKEST, Math.round(s.wait * scale));
  return steps;
}

module.exports = { plan, SPEEDS, EVERY, TAKEN_FOR };
