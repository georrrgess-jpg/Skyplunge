'use strict';
// What was held against Bob's "done" and still stands when he says it once more. He may be right and the look may have been
// wrong, so he is not held up a second time; but when nothing was done about it since, they hear of it instead of a plain "done".
const { ownsUp } = require('./aftermath');
const { short } = require('./outline');

const words = (s) => new Set(String(s).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []);
/** Two sentences about one thing, though somebody has put it another way. */
const alike = (a, b) => {
  const [x, y] = [words(a), words(b)], both = [...x].filter((w) => y.has(w)).length;
  return !!both && both / Math.min(x.size, y.size) >= 0.6;
};

class Qualms {
  constructor() {
    this.list = []; // { about, says, at, times, sure }
  }

  /**
   * @param about what is wrong, in the words it was told with  @param at how many things had been done by then
   * @param sure it goes by what was typed and not by anybody's judgement, so that once is enough
   * @param always also when he owns up to something, which may be something else
   */
  raise(about, at, { says = '', sure = false, before = '', always = false } = {}) {
    const old = this.list.find((x) => alike(x.about, about));
    this.list = [...this.list.filter((x) => x !== old), { about, at, says, sure, before, always, times: (old?.times || 0) + 1 }].slice(-6);
  }

  /** What a second look has found and nobody has gone into yet. */
  open(at) {
    return this.list.find((x) => x.at === at && x.times === 1 && !x.sure && !x.before) || null;
  }

  settle(x) {
    this.list = this.list.filter((y) => y !== x);
  }

  /** The question once more after such a look, with nothing done in between: then they should know what was seen before they say yes. */
  ask(question, at) {
    const x = this.list.find((s) => s.before === question && s.at === at);
    return x ? `${question} Please check first: ${short(x.about.replace(/[.\s]+$/, ''), 160)}.` : question;
  }

  /** The words for the end. */
  honest(text, at) {
    const left = this.list.filter((x) => x.at === at && (x.sure || x.times > 1)).filter((x) => x.always || !ownsUp(text));
    if (!left.length || !text) return text;
    return `${text.replace(/\s+$/, '')} ${left.slice(0, 2).map((x) => x.says || `I could not confirm one thing: ${short(x.about.replace(/[.\s]+$/, ''), 160)}.`).join(' ')}`;
  }
}

module.exports = { Qualms, alike };
