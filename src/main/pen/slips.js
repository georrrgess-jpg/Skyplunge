'use strict';
// How a person types: in bursts, with a breath after a sentence, now and then a longer one to think, and
// with a slip that is seen and put right. Only a plan is made here; ./pen.js carries it out.
//
// A slip is put right before the word is over wherever it is no word, as Word and Google Docs
// change such words themselves once a space follows, and then nobody knows how many letters to
// take back. Only words that exist, such as "form" for "from", may stand a little longer.

const { later } = require('../later');

const SPEEDS = { steady: 42, natural: 62, quick: 95 }; // words a minute
const EVERY = { natural: 15, few: 55, none: 0 }; // about so many words to a slip
const QUICKEST = 24;
const EVEN = 50; // how steady the hand is, of 100, when nobody says
const THINK_MS = 2300; // a thinking pause at the natural speed; who types faster thinks faster

const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const LETTER = /\p{L}/u;
/** Which keys lie beside each one, and under which hand, on the keyboard that is in use. @param rows its letters, row by row */
function keyboard(rows) {
  const near = {}, hand = {};
  rows.forEach((row, r) => Array.from(row).forEach((c, i) => {
    const at = (k, n) => Array.from(rows[k] || '')[n];
    near[c] = [at(r, i - 1), at(r, i + 1), at(r + 1, i - 1), at(r + 1, i), at(r - 1, i), at(r - 1, i + 1)].filter((x) => x && LETTER.test(x));
    hand[c] = i < 5 ? 'l' : 'r';
  }));
  return { near, hand };
}
const KEYBOARDS = new Map();
const keysOf = (rows) => {
  if (rows?.length !== 3 || rows.join('').length < 20) rows = ROWS;
  const id = rows.join('|');
  if (!KEYBOARDS.has(id)) KEYBOARDS.set(id, keyboard(rows));
  return KEYBOARDS.get(id);
};

const EASY = new Set('th he in er an re on at en nd ti es or te of ed is it al ar st to nt ng se ha as ou io le ve co me de hi ri ro ic ne ea ra ce'.split(' '));
const TAKEN_FOR = { from: 'form', form: 'from', than: 'then', then: 'than', their: 'there', there: 'their', quite: 'quiet', quiet: 'quite', of: 'if', on: 'in', in: 'on', is: 'it', or: 'of', now: 'not' };
// The word that comes to mind first, and is thought better of.
const FIRST_THOUGHT = { large: 'big', begin: 'start', began: 'started', difficult: 'hard', important: 'crucial', quickly: 'fast', often: 'usually', however: 'but', because: 'since', help: 'support', show: 'tell', many: 'several', perhaps: 'maybe', small: 'little', whole: 'entire', happy: 'glad', speak: 'talk', finished: 'done', nearly: 'almost', choose: 'pick', strange: 'odd', beautiful: 'lovely', bought: 'got', children: 'kids', house: 'home', answer: 'reply', enough: 'plenty', quiet: 'calm', bright: 'light', early: 'soon' };
const KINDS = { near: 0.42, swap: 0.3, twice: 0.14, missed: 0.14, word: 1 };

// The hands know these as a whole. A long word is spelled out.
const KNOWN = new Set('the and that with this have from they will would there their what about which when your were been said you for are was not but his her had has can all one our out get she him who how now it is to of in'.split(' '));

/** Numbers around 1, some of them a good deal larger, as the times between keys are. */
function wobble(random, spread) {
  const n = Math.sqrt(-2 * Math.log(1 - random() * 0.9999)) * Math.cos(2 * Math.PI * random());
  return Math.exp(Math.max(-2.2, Math.min(2.4, n)) * spread);
}
const pick = (list, random) => list[Math.floor(random() * list.length) % list.length];
const like = (c, model) => (model === model.toUpperCase() && model !== model.toLowerCase() ? c.toUpperCase() : c);

/** One of the kinds that may happen, as often as each does. */
function kindOf(kinds, random) {
  const may = ['near', 'swap', 'twice', 'missed'].filter((k) => kinds?.[k] !== false), all = may.reduce((n, k) => n + KINDS[k], 0);
  let at = random() * all;
  return may.find((k) => (at -= KINDS[k]) < 0) || may.at(-1);
}

/** A wrong start of a word and how many letters of it are right: { typed, right }, or null */
function wrongly(word, random, keys, kinds) {
  const at = 1 + Math.floor(random() * (word.length - 1)), c = word[at], next = word[at + 1];
  const on = (i) => word.slice(i, i + Math.floor(random() * 4)); // so much more before it is seen
  const kind = kindOf(kinds, random);
  let typed;
  if (kind === 'near') {
    const wrong = keys.near[c.toLowerCase()];
    if (!wrong?.length) return null;
    typed = word.slice(0, at) + like(pick(wrong, random), c) + on(at + 1);
  } else if (kind === 'swap' && next && next !== c) typed = word.slice(0, at) + next + c + on(at + 2);
  else if (kind === 'twice') typed = word.slice(0, at + 1) + c + on(at + 1);
  else if (kind === 'missed' && next && next !== c) typed = word.slice(0, at) + next + on(at + 2);
  else return null;
  let right = 0;
  while (right < typed.length && typed[right] === word[right]) right++;
  return right < typed.length ? { typed, right } : null;
}

const letters = later(() => new Intl.Segmenter('en', { granularity: 'grapheme' }));
/** About so many words to a slip. @param slips 'natural', 'few', 'none', or how many in a hundred words */
const everyOf = (slips) => (typeof slips === 'number' ? (slips > 0 ? Math.max(4, 100 / slips) : 0) : EVERY[slips] ?? EVERY.natural);
/** How long the thinking takes in all, in ms, on the average. */
function thinking(text, { thinks = 0, speed = SPEEDS.natural } = {}) {
  if (!thinks) return 0;
  const ends = (text.match(/[.!?…]["”’')]*\s/g) || []).length, lines = (text.match(/\n+\s*\S/g) || []).length;
  return (ends * 0.45 + lines * 0.4) * (thinks / 100) * THINK_MS * (0.6 + thinks / 100) * Math.min(3, SPEEDS.natural / speed);
}

/**
 * @param o { slips: 'natural' | 'few' | 'none' or a number in a hundred words, kinds: { near, swap, twice, missed, word } those that are false do not happen,
 *   speed: words a minute, steady: 0 to 100, thinks: 0 to 100, rephrase: 0 to 100, rows: the letters of the keyboard,
 *   carry: what one piece of a text hands to the next, random }
 * @returns steps to be taken one after another: { put, wait } types one letter, { back: true, wait } takes the last one away.
 *          `wait` is the time before it, in ms. In the end exactly `text` stands there.
 */
function plan(text, { slips = 'natural', kinds = null, speed = SPEEDS.natural, steady = EVEN, thinks = 0, rephrase = 0, rows = null, carry = {}, random = Math.random } = {}) {
  const steps = [], every = everyOf(slips), keys = keysOf(rows), spread = 0.05 + 0.5 * (1 - steady / 100), uneven = spread / 0.3;
  let before = carry.before || '', mood = carry.mood || 1, ease = 1, due = Number.isFinite(carry.due) ? carry.due : every * (0.4 + random());
  let changes = Number.isFinite(carry.changes) ? carry.changes : 12 + random() * 20;
  const put = (c, extra = 0, think = 0) => {
    const a = before.toLowerCase(), b = c.toLowerCase();
    let wait = 1;
    if (EASY.has(a + b)) wait = 0.68;
    else if (a === b) wait = 0.8;
    else if (keys.hand[a] && keys.hand[a] === keys.hand[b]) wait = 1.12;
    else if (/[a-z]/.test(b)) wait = 0.92;
    if (b !== c) wait += 0.55; // shift
    if (/[^\p{L}\s]/u.test(c)) wait += /[.,]/.test(c) ? 0.15 : 0.8;
    if (/[.!?…]/.test(before) && c === ' ') wait += 0.5;
    if (a === ' ') wait += 0.35;
    wait = 1 + (wait - 1) * Math.min(1.2, 0.3 + uneven * 0.7);
    steps.push({ put: c, wait: wait * mood * ease * wobble(random, spread) + extra * Math.min(1.4, 0.35 + uneven * 0.65), ...(think && { think }) });
    before = c;
  };
  const back = (n, first) => {
    for (let i = 0; i < n; i++) steps.push({ back: true, wait: i ? (i > 5 ? 0.36 : 0.62) * wobble(random, 0.18) : first });
    before = '';
  };
  const words = text.match(/\s+|\S+/g) || [];
  let { ended = false, clause = false, paragraph = false } = carry;
  const quick = Math.min(3, SPEEDS.natural / speed), dwell = () => THINK_MS * (0.6 + thinks / 100) * (0.55 + random() * 0.9) * quick;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (/^\s/.test(w)) {
      for (const c of w) put(c, c === '\n' && !w.startsWith('\n\n', w.indexOf('\n')) ? 1.5 : 0);
      if (w.includes('\n')) paragraph = true;
      continue;
    }
    mood = Math.max(0.78, Math.min(1.3, mood + (random() - 0.5) * 0.16 * Math.min(1.5, uneven) + (1 - mood) * 0.12)); // faster and slower for a while
    const lower = w.toLowerCase().replace(/[^a-z']/g, '');
    ease = KNOWN.has(lower) ? 0.78 : lower.length > 9 ? 1.14 : 1;
    // A breath: after a sentence, after a comma, and now and then before a long word.
    let breath = i === 0 && !paragraph && !ended && !clause ? 0 : paragraph ? 5 + random() * 7 : ended ? 2.5 + random() * 5 : clause ? 0.6 + random() * 1.6 : w.length > 7 && random() < 0.16 ? 1.5 + random() * 3 : random() < 0.02 ? 3 + random() * 4 : 0;
    let think = thinks && ((paragraph && random() * 100 < thinks * 0.85) || (ended && !paragraph && random() * 100 < thinks * 0.45)) ? dwell() : 0;
    const start = (s) => [...letters().segment(s)].forEach(({ segment }) => {
      put(segment, breath, think);
      breath = think = 0;
    });
    const m = /^([(“"‘']*)([A-Za-z]{2,})(['’][a-z]+)?([^\w@/\\]*)$/.exec(w) || /^([(“"‘'«„¿¡]*)(\p{L}{4,})(['’]\p{L}+)?([^\p{L}\p{N}@/\\]*)$/u.exec(w);
    due -= 1;
    changes -= 1;
    const other = kinds?.word !== false && m && !m[3] && TAKEN_FOR[m[2]], next = words[i + 2], late = other && !m[1] && !m[4] && words[i + 1] === ' ' && /^[a-z]{2,8}(?![\p{L}\p{N}'’@])/u.test(next || '');
    const thought = m && !m[1] && !m[3] && (FIRST_THOUGHT[m[2]] || (m[2].length > 4 && m[2] === w && /^[a-z]+$/.test(w) && 'again'));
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
    } else if (rephrase && thought && changes <= 0) {
      // Another word first, or the same one taken back and weighed once more. No space follows it, so the program lets it stand.
      const first = thought === 'again' ? m[2] : thought;
      start(first);
      let right = 0;
      while (thought !== 'again' && first[right] && first[right] === m[2][right]) right++;
      back(first.length - right, 5 + random() * 5);
      [...(m[2].slice(right) + m[4])].forEach((c, k) => put(c, k ? 0 : 2.4 + random() * 3));
      changes = (60 - rephrase * 0.5) * (0.6 + random() * 0.8);
    } else {
      const plain = m && Array.from(m[2]).every((c) => c.length === 1) && m[2].normalize('NFC') === m[2];
      const slip = every && due <= 0 && plain && m[2].length >= 4 ? wrongly(m[2], random, keys, kinds) : null;
      if (slip) {
        start(m[1] + slip.typed);
        back(slip.typed.length - slip.right, 1.5 + random() * 1.7);
        const rest = m[2].slice(slip.right) + (m[3] || '') + m[4];
        [...letters().segment(rest)].forEach(({ segment }, k) => put(segment, k ? 0 : 0.7 + random() * 0.6));
        due = every * (0.5 + random());
      } else start(w);
    }
    paragraph = false;
    ended = /[.!?…]["”’')]*$/.test(w);
    clause = /[,;:–—]["”’')]*$/.test(w);
  }
  Object.assign(carry, { before, mood, due, changes, ended, clause, paragraph });
  // Five letters are a word. What is put right counts as well, so that a minute holds as many words as was said.
  const all = steps.reduce((n, s) => n + s.wait, 0), scale = all ? (Array.from(text).length * 12000) / speed / all : 0;
  for (const s of steps) {
    s.wait = Math.max(QUICKEST, Math.round(s.wait * scale)) + Math.round(s.think || 0);
    delete s.think;
  }
  return steps;
}

module.exports = { plan, thinking, SPEEDS, EVERY, TAKEN_FOR, ROWS };
