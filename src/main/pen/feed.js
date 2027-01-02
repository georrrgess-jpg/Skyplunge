'use strict';
// A text that is still being written while he types it. The model's words come a few letters at a time; what is handed
// on is only what can no longer change its meaning: whole sentences and whole lines. Held back are an open ** or `, a
// list, a table and a piece of code until they are over, and half of an escape.
const EventEmitter = require('events');
const { sentences } = require('../text/demands');
const { unescapeText } = require('../unescape');
const { shut, ENDS } = require('./units');

const ROW = /^\s*\|/, ITEM = /^\s*(?:[-*•◦▪+]|\(?\d{1,3}[.)])(?:\s|$)/, FENCE = /^\s*```/, MORE = /^(?:\s{2,}|\t)\S/;
const MAYBE = /^\s*(?:[-*•◦▪+#>|`]|\(?\d{1,3}(?:[.)]|$)|$)/; // a line that begins so may yet turn out to be one of these
const SHORTEST = 12; // letters; "No." by itself is no beginning

/**
 * How much of a text may be typed although more of it is coming: so many letters from its beginning.
 * @param whole it comes in whole sentences, so the last one is over as well  @param singly which points of a list are typed one by one
 */
function ripe(text, { whole = false, singly = null } = {}) {
  const lines = text.split('\n');
  let at = 0, out = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i], run = [FENCE, ROW, ITEM].find((re) => re.test(line)), ends = i < lines.length - 1 || whole;
    if (run && !(run === ITEM && singly?.test(line))) {
      let end = i + 1;
      if (run === FENCE) while (end < lines.length && !FENCE.test(lines[end])) end++;
      else while (end < lines.length && (run.test(lines[end]) || (run === ITEM && (MORE.test(lines[end]) || (!lines[end].trim() && /\S/.test(lines.slice(end).join('')) && ITEM.test(lines.slice(end).find((l) => l.trim()))))))) end++;
      // What comes after it has to have begun as something else, or one more row could follow.
      const next = lines.slice(run === FENCE ? end + 1 : end).find((l) => l.trim());
      if (run === FENCE ? end >= lines.length - 1 : next === undefined || (MAYBE.test(next) && end >= lines.length - 2)) return out;
      const last = run === FENCE ? end : end - 1;
      for (; i < last; i++) at += lines[i].length + 1;
      out = at + lines[i].length;
      at = out + 1;
      continue;
    }
    if (ends && (i < lines.length - 1 || !MAYBE.test(line) || (run && singly))) {
      if (i === lines.length - 1 && !ENDS.test(line) && !ITEM.test(line)) return out;
      if (line.trim() && shut(line)) out = at + line.length;
      else if (line.trim()) return out; // marks across lines are no marks, but nobody can tell yet
    } else if (!MAYBE.test(line)) {
      // The last sentence may go on ("at 5 p.m. on Monday"), so only the ones before it count.
      for (const [, to] of sentences(line).slice(0, -1)) if (/^\s+\S/.test(line.slice(to)) && shut(line.slice(0, to))) out = at + to;
    }
    at += line.length + 1;
  }
  return out;
}

class Feed extends EventEmitter {
  /** @param how what stood before the text, as "+slow "  @param dress what is done to each piece before it is typed, such as the spelling of a dialect */
  constructor({ how = '', dress = null } = {}) {
    super();
    Object.assign(this, { raw: '', all: '', open: true, broken: false, how, waiting: '', dress, singly: null });
  }

  /** More of what the model writes, with its escapes. */
  add(raw) {
    if (!this.open) return;
    this.raw += raw;
    if (/[\s.!?…\\]/.test(raw)) this.look();
  }
  /** That was all of it. @param broken the reply broke off, so that the rest is missing */
  end(broken = false) {
    if (!this.open) return;
    Object.assign(this, { open: false, broken });
    this.look();
    this.emit('more');
    this.emit('over');
  }

  look() {
    // Half of an escape, or a path that is not over yet, would read otherwise with its next letter.
    const raw = this.open ? this.raw.replace(/(?:\\+|\\n\s*)$/, '') : this.raw, text = unescapeText(raw);
    const to = this.open || this.broken ? ripe(text, { singly: this.singly }) : text.length;
    if (to <= this.all.length || (this.open && !this.all && to < SHORTEST)) return;
    this.waiting += text.slice(this.all.length, to);
    this.all = text.slice(0, to);
    this.emit('more');
  }

  /** What has become ready since the last time. */
  take() {
    const { waiting } = this;
    this.waiting = '';
    return waiting && this.dress ? this.dress(waiting) : waiting;
  }
  /** What has come and is not handed over yet, whole or not. */
  get rest() {
    const text = this.waiting + (this.broken ? '' : unescapeText(this.raw).slice(this.all.length));
    return text && this.dress ? this.dress(text) : text;
  }
  /** The line as the model wrote it. */
  get line() {
    return `live ${this.how}${this.raw}`;
  }
}

module.exports = { Feed, ripe };
