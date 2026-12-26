'use strict';
// What a job is for, in the user's own words, for as long as it runs. What they add or put right on the way is kept
// beside it and never in its place, and a question in between changes nothing. The model hears it again after every
// interruption, on a fresh page and every so many steps; and nothing is called done while a part of it is plainly open.
const { leftOut, unsaid } = require('./asked');

const EVERY = 10; // turns without a word of it, and he is told again
const MOST = 8; // things said on the way that are kept word for word
const SHORT = 240, SAID = 160;

const short = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const quoted = (s, n = SAID) => `“${short(s.trim().replace(/\s+/g, ' '), n)}”`;
// Words that say nothing about what a remark was for.
const EMPTY = /^(?:the|and|also|too|that|this|it|them|with|for|from|into|onto|you|can|could|please|make|put|add|sure|well|have|has|was|were|are|will|would|don|not|but|all|one|ones|its|there|then|just|about|when|done|what|bob)$/;
const telling = (s) => (String(s).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []).filter((w) => !EMPTY.test(w)).map((w) => w.replace(/(?:ing|ed|es|s)$/, ''));
/** Whether they took something back that was asked for at first: "don't send it", "no need to save". */
const OFF = /\b(?:don'?t|do not|no need|not|never|without|skip|leave (?:out|it)|instead|rather|forget)\b/i;

class Goal {
  constructor(text = '') {
    this.text = text;
    this.said = []; // { text, how: 'add' | 'fix' | 'answer' | 'maybe', at: how much was done by then }
    this.raised = new Set(); // what he has been reminded of already
    this.given = 0; // the turn in which the model last heard it
    this.due = false; // something came in between since then
  }

  /** @param at how many things had been done by then */
  hear(text, how, at = 0) {
    this.said.push({ text, how, at });
    this.due = true;
  }

  /** It was not meant for him after all. */
  takeBack(texts) {
    this.said = this.said.filter((s) => !texts.includes(s.text));
  }

  /** All of it, in the order in which it was said. */
  words() {
    return [this.text, ...this.said.map((s) => s.text)].filter(Boolean).join(' ');
  }

  /** For a job without interruptions the request itself; otherwise the whole of it, as there is more to do than the first words say. */
  request() {
    return this.said.length ? [this.text, ...this.said.map((s) => s.text)].filter(Boolean).join(' and ') : this.text;
  }

  /** Whether the model should hear it with this turn. @param turn how many there were so far */
  wanted({ turn, fresh }) {
    return !!this.text && turn > 0 && (fresh || this.due || turn - this.given >= EVERY);
  }

  told(turn) {
    this.given = turn;
    this.due = false;
  }

  /** One short line. @param left the stages of the plan that are still to come */
  line({ left = [], now = [] } = {}) {
    const about = (how) => this.said.filter((s) => how.includes(s.how) && !now.includes(s.text)).slice(-MOST).map((s) => quoted(s.text)).join(', ');
    const more = about(['add', 'maybe', 'answer']), other = about(['fix']);
    return `Your job, in their words: ${quoted(this.text, SHORT)}.${more ? ` They added: ${more}.` : ''}${other ? ` They corrected: ${other}; that counts over what was said before.` : ''}${left.length ? ` Still to come: ${short(left.join('; '), SHORT)}.` : ''} Finish all of it, and do nothing twice.`;
  }

  /**
   * What of it is plainly open, although he wants to call it done. Each thing is brought up once.
   * @param trail what was done  @param words with which he wants to finish  @param at how many things are done by now
   * @returns { parts, values }
   */
  open(trail, words, at) {
    const once = (list) => list.filter((x) => !this.raised.has(x) && this.raised.add(x)), fixes = this.said.filter((s) => s.how === 'fix').map((s) => s.text);
    const off = fixes.some((f) => OFF.test(f.replace(/’/g, "'")));
    // What they have changed may have replaced what the first words ask for.
    const parts = off ? [] : leftOut(this.text, trail, words), values = fixes.length || parts.length ? [] : unsaid(this.text, trail, words);
    if (fixes.length) parts.splice(0, parts.length, ...parts.map((p) => `${p}”, with the change “${short(fixes.at(-1), 80)}`));
    const said = new Set(telling(words));
    for (const s of this.said) {
      if (s.how !== 'add' && s.how !== 'fix') continue;
      const some = leftOut(s.text, trail, words);
      if (some.length) parts.push(...some);
      // Nothing at all has been done since, and his last words do not touch on it.
      else if (at <= s.at && !telling(s.text).some((w) => said.has(w))) parts.push(s.text.replace(/[.!?\s]+$/, ''));
      else if (!parts.length) values.push(...unsaid(s.text, trail, words));
    }
    return { parts: once(parts).slice(0, 2), values: once(values) };
  }
}

module.exports = { Goal, telling, EVERY };
