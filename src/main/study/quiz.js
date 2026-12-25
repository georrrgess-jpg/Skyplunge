'use strict';
// One quiz: asks, hears the answer, says how it was, and goes on. What it says is told to whoever shows
// or speaks it; it knows nothing of windows and voices. One answer at a time.
const EventEmitter = require('events');
const { review, round, hard } = require('./schedule');
const { judge, vocabulary, bare } = require('./grading');

const LATER = 3; // so many cards on, a missed one comes again
const AGAIN = 2; // times at most
const MEANING = `You judge whether somebody knew the answer to a study question. They answered aloud or typed in a hurry.
Reply with {"mark":"right|almost|wrong|other","say":""}.
- right: the meaning is there, in whatever words, with or without details. almost: an important part is missing or not quite right. wrong: a wrong answer. other: plainly no try at an answer, but a request or a remark about something else.
- Go by the right answer given to you and the passage of their notes, not by what you know from elsewhere.
- say: one short, kind, plain sentence to them, at most 14 words, about what was good or missing. No praise like "great job", no repeating of the whole answer.`;
const RIGHT = ['Right.', 'Yes, that’s it.', 'Correct.', 'That’s right.', 'Exactly.'];
const WRONG = ['Not quite.', 'Not this time.', 'No, but it comes back.'];
const end = (s) => (/[.!?…]$/.test(s) ? s : `${s}.`);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const plainly = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\b(?:the|and|of)\b/g, ' ').split(' ').filter(Boolean).map((w) => w.replace(/s$/, ''));
/** Whether a topic is the one they name: "cells" is "Cell biology". */
const near = (topic, said) => { const has = plainly(topic); return plainly(said).length > 0 && plainly(said).every((w) => has.includes(w)); };
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

/** The hard ones, the worst first, or those that sit. */
function picked(cards, today, pick) {
  const bad = hard(cards, today);
  return (pick === 'hard' ? bad : cards.filter((c) => c.marks.length && !bad.includes(c))).slice(0, 20);
}

/** Events: 'change' when there is something new to show */
class Quiz extends EventEmitter {
  /** @param deps { decks: the store, once: see text/once.js, may() whether the model may be asked } */
  constructor({ decks, once = null, may = () => true }) {
    super();
    Object.assign(this, { decks, once, may });
    this.now = null;
  }

  get going() {
    return !!this.now;
  }

  /**
   * @param list decks to ask from  @param o { all: also what is not due, pick: 'hard' or 'easy', most: so many }
   * @returns the first question, or '' when nothing is due
   */
  start(list, { all = false, pick = '', most = 0 } = {}) {
    const { today } = this.decks, cards = [];
    for (const deck of list) cards.push(...(pick ? picked(deck.cards, today, pick) : round(deck.cards, today, { exam: this.decks.examOf(deck), all })).map((c) => ({ id: c.id, deck: deck.id, times: 0 })));
    if (!cards.length) return '';
    if (most) cards.splice(most);
    this.stop();
    this.now = {
      list, name: list.length === 1 ? list[0].name : 'All decks', queue: cards.slice(0, 40), done: 0, right: 0, almost: 0, wrong: 0, hinted: '', last: null, missed: new Set(),
      others: vocabulary(list.flatMap((d) => d.cards)), at: Date.now(), ends: new AbortController(), asking: null, unsure: null,
    };
    return this.next();
  }

  /** The card that is asked now. One that was deleted meanwhile is passed over. */
  get card() {
    const { now } = this;
    while (now?.queue.length) {
      const found = this.decks.card(now.queue[0].id);
      if (found) return found.card;
      now.queue.shift();
    }
    return null;
  }
  get left() {
    return this.now ? this.now.queue.length : 0;
  }

  next() {
    this.now.hinted = '';
    this.now.unsure = null;
    this.emit('change');
    return this.card?.q || '';
  }

  /** What a sentence would be, without doing anything: 'right' is certain enough to come before anything else it might mean. */
  reads(text, spoken = false) {
    return this.card ? judge(this.card, text, { spoken, others: this.now.others }) : '';
  }

  /** An answer. @returns what to say, '' when there is nothing to say, or null when it was none */
  async answer(text, { spoken = false } = {}) {
    const { now, card } = this;
    if (!card || now.asking) return '';
    if (now.unsure) return this.settle(text);
    now.at = Date.now();
    const found = judge(card, text, { spoken, others: now.others });
    if (found === 'right') return this.marked('right', text);
    if (found === 'spelled') return this.marked('right', text, `Right. It’s spelled “${card.a}”.`);
    if (found === 'wrong') return this.marked('wrong', text);
    const { signal } = now.ends;
    let got = null;
    if (this.once && this.may()) {
      now.asking = text;
      this.emit('change');
      got = await this.once.data(MEANING, { question: card.q, 'right answer': [card.a, ...card.also].join('; '), notes: card.from || card.a, 'their answer': bare(text).slice(0, 600) }, 'Judge their answer.', { signal }).catch((e) => void (signal.aborted || console.error('Study:', e.message)));
      now.asking = null;
      if (this.now !== now || this.card !== card) return ''; // stopped, or the card is gone
    }
    if (got?.mark === 'other') return this.emit('change'), null;
    if (!['right', 'almost', 'wrong'].includes(got?.mark)) {
      // Nobody there who could tell, so they say it themselves.
      now.unsure = text;
      this.emit('change');
      return `The card says: ${end(card.a)} Did you have it? Say yes or no.`;
    }
    const say = typeof got.say === 'string' ? got.say.replace(/\s+/g, ' ').trim().slice(0, 140) : '';
    return this.marked(got.mark, text, got.mark === 'right' ? `Right.${say && !/^right\b/i.test(say) ? ` ${end(say)}` : ''}` : say && end(say));
  }

  /** Whether they had it, by their own word. */
  settle(text) {
    const said = this.now.unsure;
    if (/^(?:yes|yeah|yep|yup|i did|right|correct|sure|of course)\b/i.test(text.trim())) return this.marked('right', said, 'Good.');
    if (/^(?:almost|nearly|half|partly|kind of|sort of|a bit)\b/i.test(text.trim())) return this.marked('almost', said, 'Okay, half of it.');
    if (/^(?:no|nope|not? really|i didn't|i did not|wrong)\b/i.test(text.trim())) return this.marked('wrong', said, 'Okay, it comes back.', false);
    return 'Did you have it? Yes or no?';
  }

  /** Notes how it was, and goes on to the next one. @param tell whether the right answer is still to be told */
  marked(mark, text, say = '', tell = true) {
    const { now, card, decks } = this, item = now.queue.shift(), deck = decks.get(item.deck), before = { ...card, marks: [...card.marks] };
    if (mark === 'right' && now.hinted) mark = 'almost', (say = say || 'Right, with a little help.');
    decks.put(card.id, review(card, mark, decks.today, deck && decks.examOf(deck)));
    if (item.times === 0) now[mark]++, now.done++, decks.studied();
    if (mark === 'wrong') now.missed.add(card.id);
    const again = mark === 'wrong' && item.times < AGAIN;
    if (again) now.queue.splice(Math.min(LATER, now.queue.length), 0, { ...item, times: item.times + 1 });
    now.last = { id: card.id, before, item, mark, said: text, q: card.q, a: card.a, from: card.from, again, first: item.times === 0 };
    const known = mark === 'right' ? say || RIGHT[now.done % RIGHT.length] : [say || (mark === 'almost' ? 'Almost.' : WRONG[now.done % WRONG.length]), tell && `It’s ${end(card.a)}`].filter(Boolean).join(' ');
    now.last.say = known;
    return this.onward(known);
  }

  onward(said) {
    if (this.card) {
      const q = this.next();
      return said ? `${said}\n${q}` : q;
    }
    return `${said}\n${this.finish()}`.trim();
  }

  // --- what they may say meanwhile ---
  hint() {
    const { card, now } = this;
    const words = card.a.split(/\s+/);
    now.at = Date.now();
    now.hinted = card.hint ? end(card.hint) : /^\d/.test(card.a) ? 'It’s a number.' : `It begins with ${card.a.charAt(0).toUpperCase()}${words.length > 1 ? ` and has ${words.length} words` : ` and has ${card.a.length} letters`}.`;
    this.emit('change');
    return now.hinted;
  }
  repeat() {
    this.now.at = Date.now();
    return this.card.q;
  }
  skip() {
    this.now.queue.push(this.now.queue.shift());
    return this.left === 1 ? `That’s the last one. ${this.card.q}` : this.next();
  }
  blank() {
    if (this.now.unsure) return this.marked('wrong', this.now.unsure, 'Okay, it comes back.', false);
    return this.marked('wrong', '', 'No problem.');
  }
  /** The last one counts as right after all. */
  mine() {
    const { last } = this.now;
    if (!last) return 'You haven’t answered one yet.';
    if (last.mark === 'right') return 'I have it down as right.';
    const { decks, now } = this, deck = decks.get(last.item.deck), i = now.queue.findIndex((x) => x.id === last.id);
    if (!deck || !decks.card(last.id)) return 'That card is gone.';
    decks.put(last.id, review(last.before, 'right', decks.today, decks.examOf(deck)));
    if (last.first) now[last.mark]--, now.right++;
    now.missed.delete(last.id);
    if (last.again && i >= 0) now.queue.splice(i, 1);
    last.mark = 'right';
    last.say = 'Counted as right.';
    if (!this.card) return `Okay, that counts. ${this.finish()}`;
    this.emit('change');
    return `Okay, that counts.\n${this.card.q}`;
  }
  /** What their own notes say, about the last card, or about this one once they have seen it. */
  explain() {
    const { last } = this.now;
    if (!last) return `Answer first, then I’ll tell you. ${this.card.q}`;
    return last.from ? `Your notes say: ${end(last.from)}\n${this.card.q}` : `This card has no notes with it.\n${this.card.q}`;
  }
  /** "Ask me the hard ones", "only the history ones": what is left becomes that. */
  only(pick) {
    const { now, decks } = this, { list } = now, at = now.queue.map((x) => x.id), said = pick === 'hard' ? 'hard' : pick === 'easy' ? 'easier' : '';
    now.at = Date.now();
    const want = said ? list.flatMap((d) => picked(d.cards, decks.today, pick).map((c) => ({ id: c.id, deck: d.id }))) : list.flatMap((d) => d.cards.filter((c) => near(c.topic, pick)).map((c) => ({ id: c.id, deck: d.id })));
    if (!want.length) return `${pick === 'hard' ? 'You haven’t had trouble with any so far.' : pick === 'easy' ? 'There are none yet that you know for sure.' : `I have no cards about ${pick} here.`}\n${this.card.q}`;
    now.queue = want.slice(0, 20).map((x) => ({ ...x, times: now.queue[at.indexOf(x.id)]?.times || (x.id === now.last?.id ? 1 : 0) }));
    // The one they have just answered is not asked again at once.
    if (now.queue.length > 1 && now.queue[0].id === now.last?.id) now.queue.push(now.queue.shift());
    return `${said ? `The ${said} ones` : cap(this.card.topic)}, ${many(now.queue.length, 'card')}.\n${this.next()}`;
  }
  /** How the one before was, once more. */
  before() {
    const { last } = this.now;
    this.now.at = Date.now();
    return `${last ? `${end(last.q)} ${end(cap(last.a))}` : 'This is the first one.'}\n${this.card.q}`;
  }
  how() {
    const { done, right } = this.now;
    return done ? `${right} of ${done} right so far, and ${this.left} to go.\n${this.card.q}` : `That’s the first of ${this.left}.\n${this.card.q}`;
  }

  finish() {
    const { now, decks } = this, over = this.over(true);
    if (!now.done) return 'Okay, another time.';
    const missed = [...now.missed].map((id) => decks.card(id)?.card).filter(Boolean), topics = [...new Set(missed.map((c) => c.topic))].filter((t) => t !== 'General');
    const text = [`That’s it: ${now.right} of ${now.done} right${now.almost ? `, ${now.almost} almost` : ''}.`, missed.length ? `${topics.length ? cap(topics.slice(0, 2).join(' and ')) : many(missed.length, 'card')} ${topics.length > 1 || (!topics.length && missed.length > 1) ? 'come' : 'comes'} back tomorrow.` : ''].filter(Boolean).join(' ');
    over.text = text;
    this.emit('change');
    return text;
  }

  /** Ends it without a word. @returns how it went, which the page shows */
  over(whole = false) {
    const { now } = this;
    now?.ends.abort();
    this.now = null;
    this.result = now && { name: now.name, done: now.done, right: now.right, almost: now.almost, wrong: now.wrong, whole, text: '' };
    return this.result;
  }
  stop() {
    if (!this.now) return;
    this.over();
    this.emit('change');
  }

  /** For the page. The answer goes along only once it has been told. */
  view() {
    const { now, card } = this;
    if (!now || !card) return null;
    const { last } = now;
    return {
      name: now.name, id: card.id, q: card.q, topic: card.topic, hint: now.hinted || '', done: now.done, left: this.left, right: now.right, almost: now.almost, wrong: now.wrong,
      again: now.queue[0].times > 0, checking: !!now.asking, unsure: now.unsure ? { said: now.unsure, a: card.a } : null, last: last && { mark: last.mark, said: last.said, q: last.q, a: last.a, from: last.from, say: last.say },
    };
  }
}

module.exports = { Quiz, many, near };
