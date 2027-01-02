'use strict';
// Hears how people go on: about what is on hand (see ./follow.js), and with an answer to a question of his that has
// several answers (see ./choice.js). What names a timer, an alarm or a reminder that is there comes before everybody
// else, who would make a second one. All the rest is only for what nobody else understands.
const { follow } = require('./follow');
const { choice } = require('./choice');

const ASK_MS = 60e3; // how long an answer to his question is an answer
const listed = (all) => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} or ${all.at(-1)}`);

class HandSkill {
  /**
   * @param deps { hand, now, own() false when the words are not the user's, others(text) whether another skill or a plan has it,
   *   dropped(id) what was taken off that list a moment ago, told() the entries he has just listed, in that order, named(words) whether that is the name of a program, extra(text) → { run } for questions about what he has just said, ask(options) see ChoiceSkill }
   */
  constructor(deps) {
    Object.assign(this, { now: Date.now, own: () => true, others: () => false, told: () => null, named: () => false, justNow: () => true, extra: () => null, dropped: () => [] }, deps);
    this.order = 8.41; this.brief = true; this.heeds = 'all';
    this.missing = null; // { add, entry, at } what was not on the list they asked about
  }

  match(text, about = {}) {
    const real = 'spoken' in about;
    if (about.wasAsked || this.inside || (real && !this.own())) return null;
    const missing = this.missing && this.now() - this.missing.at < ASK_MS ? this.missing : null;
    if (real) this.missing = null;
    const r = this.hand.still(() => follow(text, { hand: this.hand, now: this.now, running: !!about.running, missing, told: this.told, named: this.named, dropped: this.dropped, justNow: (e) => this.justNow(e, real), fresh: (e) => this.now() - e.at < 2 * ASK_MS })) || (!about.running && this.extra(text)) || null;
    if (!r || (!r.first && this.elsewhere(text, about))) return null;
    return { care: 'certain', hand: true, ...(r.whole && { whole: true }), run: async () => {
      if (r.ask) return this.ask({ question: `Which one: ${listed(r.ask.options.map((o) => name(o, r.ask.options)))}?`, many: true, refine: false, ...r.ask, then: async (some) => {
        const all = [];
        for (const o of some) all.push(said(await r.ask.then(o.h))?.answer);
        return all.some(Boolean) ? { answer: [...new Set(all.filter(Boolean))].join(' ') } : null;
      } });
      const told = await r.run();
      if (told && r.then) this.missing = { ...r.then, at: this.now() };
      return said(told);
    } };
  }

  /** Whether somebody else understands it. They are asked as while listening, so that nothing happens by it. */
  elsewhere(text, about) {
    this.inside = true;
    try {
      return !!this.others(text, about);
    } finally {
      this.inside = false;
    }
  }
}
const said = (told) => (!told ? null : typeof told === 'string' ? { answer: told } : told);
/** Two of one name are told apart by their time. */
const name = (o, all) => `“${o.label}”${all.filter((x) => x.label === o.label).length > 1 && o.h.entry.state ? ` ${o.h.entry.state()}` : ''}`;

/** The one question that is open. Whoever asks it says what follows from each answer. */
class ChoiceSkill {
  constructor({ now = Date.now, own = () => true } = {}) {
    Object.assign(this, { now, own, open: null });
    this.order = 0.5; this.brief = true; this.heeds = 'all';
  }
  /**
   * @param q { question, options, many, refine, verbs, then([options], how) → what he says, none: what he says to a no, explain() → what he says to "what would go where" }
   * @returns what a skill gives back to have it asked
   */
  ask(q) {
    this.open = { ...q, choice: choice(q), at: this.now(), again: 0 };
    return { answer: q.question };
  }
  /** Whether this is an answer to the question that is open, for whoever hears a "no" before the skills do. */
  awaits(text) {
    const q = this.open;
    return !!q && this.now() - q.at <= ASK_MS && this.own() && !!q.choice.read(text);
  }
  match(text, about = {}) {
    const q = this.open, real = 'spoken' in about;
    if (!q || (real && !this.own())) return null;
    if (this.now() - q.at > ASK_MS) return (this.open = null);
    const r = q.choice.read(text);
    if (real) this.open = null; // whatever they say, it was the answer
    if (!r) return null;
    return { care: 'certain', run: async () => {
      if (r.none) return said(q.none === undefined ? 'Okay, I’ll leave it.' : q.none);
      if (r.pick) return said(await q.then(r.pick, r.how));
      if (r.show && q.explain) return this.ask(q), said(await q.explain());
      if (q.again > 1) return said('Then I’ll leave it as it is.');
      this.ask(q).again = 0;
      this.open.again = q.again + 1;
      const some = r.among?.length && r.among.length < q.options.length ? r.among : q.options;
      return said(`Which one: ${listed(some.slice(0, 5).map((o) => o.label))}?`);
    } };
  }
}

module.exports = { HandSkill, ChoiceSkill };
