'use strict';
// Hundreds of long patterns are held against every sentence, and nearly all of them fail at its first word. Chromium still
// makes each of them ready for that, which takes longer than the looking and was a good part of what his start cost. So
// the words that a pattern can begin with are read from the pattern itself, and it is only touched where the sentence
// begins with one of them. What fits stays the same: where the beginning is open, the pattern is always looked at.
const MOST = 1500; // ways to begin; with more of them it does not pay
const ANY = {}, OTHER = {}; // a sign that may be a letter, and one that is none

// Sign by sign, and without patterns: this reads half a million of them while he gets ready.
const isLetter = (c) => (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z'), isDigit = (c) => c >= '0' && c <= '9';

/** Reads a pattern. A way is a list of steps: { signs: [letters, ANY, OTHER] }, { ways }, { stop } where a word ends; each with `skips` and `again`. */
function read(source) {
  let i = 0;
  const letter = (c) => (isLetter(c) ? c.toLowerCase() : OTHER);
  const escaped = () => { // behind the backslash
    const c = source[i++];
    if (c === 'u' || c === 'x') i += c === 'x' ? 2 : 4;
    if (c === 'p' || c === 'P' || c === 'k') i = source.indexOf(c === 'k' ? '>' : '}', i) + 1;
    if (!i || i > source.length) throw new Error('ends in the middle');
    return 'sdWnrtfv'.includes(c) || !(isLetter(c) || isDigit(c)) ? OTHER : ANY;
  };
  const oneOf = () => { // behind "["
    const signs = new Set(source[i] === '^' ? [ANY] : []);
    while (source[i] !== ']') {
      if (i >= source.length) throw new Error('never closed');
      const c = source[i++];
      if (c === '\\') signs.add(escaped());
      else if (source[i] === '-' && source[i + 1] !== ']') {
        signs.add(isDigit(c) && isDigit(source[i + 1]) ? OTHER : ANY);
        i += 2;
      } else signs.add(letter(c));
    }
    i++;
    return { signs: [...signs] };
  };
  const ways = () => {
    const all = [[]];
    while (i < source.length && source[i] !== ')') {
      const c = source[i++], way = all.at(-1);
      let step;
      if (c === '|') { all.push([]); continue; }
      if (c === '^') { way.fromStart ??= !way.length; continue; }
      if (c === '$') step = { stop: true };
      else if (c === '(') {
        const kind = source[i] !== '?' ? '' : source[i + 1] === ':' ? '?:' : /^\?(?:<?[=!]|<\w+>)/.exec(source.slice(i, i + 40))[0];
        i += kind.length;
        const inner = ways();
        if (source[i++] !== ')') throw new Error('never closed');
        step = kind.endsWith('=') || kind.endsWith('!') ? null : { ways: inner }; // what only looks takes nothing of the sentence, and lets no more of them fit
      } else if (c === '[') step = oneOf();
      else if (c === '.') step = { signs: [ANY] };
      else if (c === '\\' && (source[i] === 'b' || source[i] === 'B')) step = source[i++] === 'b' ? { stop: true } : null;
      else if (c === '\\') {
        const again = isDigit(source[i]) || source[i] === 'k'; // what an earlier part has taken, which may be nothing
        step = { signs: [escaped()], skips: again };
      } else step = { signs: [letter(c)] };
      const times = '?*+{'.includes(source[i] || ' ') && /^(?:[?*+]|\{(\d+),?\d*\})\??/.exec(source.slice(i, i + 12));
      if (times) {
        i += times[0].length;
        if (step) Object.assign(step, { skips: step.skips || '?*'.includes(times[0][0]) || Number(times[1]) === 0, again: times[0][0] !== '?' });
      }
      if (step) way.push(step);
    }
    return all;
  };
  const all = ways();
  if (i < source.length) throw new Error('one bracket too many');
  return all;
}

/**
 * The first words that can fit a pattern.
 * @returns { whole: Set of words, starts: [how longer words begin] }, or null when it may begin with anything
 */
function opening(source) {
  const whole = new Set(), starts = new Set();
  let left = MOST * 10;
  /** @param from Set of what has been read of the first word  @returns the same behind this way, as far as the word may go on there */
  const walk = (way, from) => {
    let open = from;
    for (const step of way) {
      const next = new Set();
      if (step.ways) for (const w of step.ways) for (const word of walk(w, open)) next.add(word);
      else if (step.stop) for (const w of open) (w ? whole : next).add(w);
      else for (const sign of step.signs) for (const w of open) {
        if (sign === ANY && !w) throw new Error('anything');
        (sign === ANY ? starts : sign === OTHER ? whole : next).add(sign === ANY || sign === OTHER ? w : w + sign);
      }
      if (step.again) for (const w of next) if (!open.has(w)) starts.add(w); // once more, and who knows how often
      if (step.skips) for (const w of open) next.add(w);
      if ((left -= next.size + 1) < 0 || next.size > MOST) throw new Error('too many');
      if (!next.size) return next;
      open = next;
    }
    return open;
  };
  try {
    for (const way of read(source)) {
      if (!way.fromStart) return null;
      for (const w of walk(way, new Set(['']))) starts.add(w);
    }
  } catch { return null; }
  return starts.has('') || starts.size + whole.size > MOST ? null : { whole, starts: [...starts] };
}

let last = '', first = '';
/** The letters that a sentence begins with. All the patterns ask for those of the same one. */
function firstOf(text) {
  if (text !== last) {
    let n = 0;
    while (isLetter(text[n] || ' ')) n++;
    [last, first] = [text, text.slice(0, n).toLowerCase()];
  }
  return first;
}

/** A pattern like any other, but without "g" and "y", that is only held against a sentence whose first word can fit. */
class Opened extends RegExp {
  exec(said) {
    const text = String(said), word = firstOf(text);
    if (word) {
      this.known ??= new Map();
      let can = this.known.get(word);
      if (can === undefined) {
        if (this.begins === undefined) this.begins = opening(this.source);
        if (this.known.size > 300) this.known.clear();
        this.known.set(word, can = !this.begins || this.begins.whole.has(word) || this.begins.starts.some((s) => word.startsWith(s)));
      }
      if (!can) return null;
    }
    return super.exec(text);
  }

  static get [Symbol.species]() { return RegExp; }
}

const made = new Map();
/** The same for a pattern that stands in the middle of the code: made once. Never with words of the user in it, as all of them are kept. */
function opened(source, flags = 'i') {
  const all = made.get(flags) || made.set(flags, new Map()).get(flags);
  return all.get(source) || all.set(source, new Opened(source, flags)).get(source);
}

module.exports = { opening, Opened, opened };
