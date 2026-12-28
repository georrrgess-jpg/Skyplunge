'use strict';
// Notices when somebody has typed one of their short marks, such as ";offer". It holds no more letters than the longest
// mark has, in memory only, and forgets them with every click, every arrow key and every change of the field.
const LONGEST = 24, SHORTEST = 2;
const letter = (c) => /[\p{L}\p{N}_]/u.test(c || '');

class Marks {
  /** @param list the marks, in any order */
  constructor(list = []) {
    this.set(list);
  }

  set(list) {
    this.list = [...new Set(list.map((m) => m.toLowerCase()))].filter((m) => m.length >= SHORTEST && m.length <= LONGEST).sort((a, b) => b.length - a.length);
    this.most = (this.list[0]?.length || 0) + 1; // one more, to see whether a mark stands in the middle of a word
    this.clear();
  }

  clear() { this.last = ''; this.waits = null; }

  /** @returns { mark, after } once one has been typed, else null. `after` was typed behind it already. */
  char(c) {
    if (!this.list.length) return null;
    const before = this.waits;
    this.waits = null;
    this.last = (this.last + c.toLowerCase()).slice(-this.most);
    const hit = this.list.find((m) => this.last.endsWith(m) && !(letter(m[0]) && letter(this.last.at(-m.length - 1))));
    if (hit) {
      // ";offer" and ";offer2": the longer one may be on its way. The same for a mark without a sign, which may be the start of a word.
      if (letter(hit[0]) || this.list.some((m) => m.length > hit.length && m.startsWith(hit))) { this.waits = hit; return null; }
      return this.#done(hit, '');
    }
    if (!before) return null;
    const goesOn = this.list.some((m) => m.length > before.length && m.startsWith(before + c.toLowerCase()));
    if (goesOn) return null;
    return letter(before[0]) && letter(c) ? null : this.#done(before, c);
  }

  /** Nothing more has come for a while. A mark that could be a word waits for the space after it. */
  still() {
    const hit = this.waits;
    if (!hit || letter(hit[0])) return null;
    return this.#done(hit, '');
  }

  back() { this.last = this.last.slice(0, -1); this.waits = null; }

  #done(mark, after) { this.clear(); return { mark, after }; }
}

/** What is wrong with a mark they would like to have, or ''. */
function wrong(mark, others = []) {
  const m = String(mark || '').trim();
  if (m.length < SHORTEST || m.length > LONGEST) return `A mark has ${SHORTEST} to ${LONGEST} letters.`;
  if (/\s/.test(m)) return 'A mark has no spaces in it.';
  if (/[\p{Cc}\p{Cf}]/u.test(m)) return 'That mark has a sign in it that can’t be typed.';
  if (others.some((o) => o.toLowerCase() === m.toLowerCase())) return `“${m}” is the mark of another template.`;
  if (/^\p{L}{2,3}$/u.test(m)) return 'So short a word would be taken for a mark while you write. Put a sign in front, such as “;”.';
  return '';
}

module.exports = { Marks, wrong, LONGEST, SHORTEST };
