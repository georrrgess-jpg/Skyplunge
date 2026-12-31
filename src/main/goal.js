'use strict';
// What a job is for, in the user's own words, for as long as it runs. What they add or put right on the way is kept
// beside it and never in its place, and a question in between changes nothing. The model hears it again after every
// interruption, on a fresh page and every so many steps; and nothing is called done while a part of it is plainly open.
const { leftOut, unsaid } = require('./asked');
const { ticked } = require('./sense/ticked');

const EVERY = 10; // turns without a word of it, and he is told again
const MOST = 8; // things said on the way that are kept word for word
const SHORT = 240, SAID = 160;
const KEPT = 60; // so many lines of a job that broke off are kept, see long/ledger.js; with more of them the first are gone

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
    this.before = ''; // what was done for it before it broke off, or null when that is not known in full
  }

  /** A job that broke off and goes on now. @param lines the commands that worked then, as the ledger has kept them */
  static again(text, said = [], lines = []) {
    const goal = Object.assign(new Goal(text), { before: lines.length < KEPT ? lines.join('\n') : null, due: true });
    goal.said = said.map(({ text: t, how }) => ({ text: String(t), how, at: -1 })); // how much was done by then counts from another beginning
    return goal;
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

  /** The parts of the first wish that have left no trace in what was done, whatever he says about them. @param now the trail */
  unseen(now) {
    return this.before === null || this.said.length ? [] : ticked(this.text, { text: () => `${this.before}\n${now.text()}` }).missing.slice(0, 2);
  }

  /**
   * What of it is plainly open, although he wants to call it done. Each thing is brought up once.
   * @param now the trail: what was done  @param words with which he wants to finish  @param at how many things are done by now
   * @param titles of the windows that are open: “Cloudbox” from "in Cloudbox …" is where it happens and not something to put in
   * @returns { parts, values, broken, sums: those of the values that are amounts, of which he says himself that they are in }: `broken` is what they had forbidden and what seems to have been done
   */
  open(now, words, at, { titles = '' } = {}) {
    let trail = now;
    if (this.before) trail = { text: () => `${this.before}\n${now.text()}` };
    const once = (list) => list.filter((x) => !this.raised.has(x) && this.raised.add(x)), fixes = this.said.filter((s) => s.how === 'fix').map((s) => s.text);
    const off = fixes.some((f) => OFF.test(f.replace(/’/g, "'")));
    // What they have changed may have replaced what the first words ask for.
    const known = this.before !== null, parts = off || !known ? [] : leftOut(this.text, trail, words), values = fixes.length || parts.length || !known ? [] : unsaid(this.text, trail, words, titles);
    if (fixes.length) parts.splice(0, parts.length, ...parts.map((p) => `${p}”, with the change “${short(fixes.at(-1), 80)}`));
    const said = new Set(telling(words));
    for (const s of this.said) {
      if (s.how !== 'add' && s.how !== 'fix') continue;
      const some = leftOut(s.text, trail, words);
      if (some.length) parts.push(...some);
      // Nothing at all has been done since, and his last words do not touch on it.
      else if (at <= s.at && !telling(s.text).some((w) => said.has(w))) parts.push(s.text.replace(/[.!?\s]+$/, ''));
      else if (!parts.length) values.push(...unsaid(s.text, trail, words, titles));
    }
    // The whole wish, part by part. Only when nobody has changed it since: then its first words may no longer be what they want;
    // and not when a part has failed before, as he knows of that.
    const { missing, broken } = known && !fixes.length && !/\bfailed\b/.test(this.before) ? ticked(this.text, trail, words) : { missing: [], broken: [] };
    if (!parts.length && !values.length) parts.push(...missing);
    const fresh = once(values);
    return { parts: once(parts).slice(0, 2), values: fresh, sums: fresh.filter((v) => /^\d/.test(v) && words.includes(v)), broken: once(broken) };
  }
}

module.exports = { Goal, telling, EVERY };
