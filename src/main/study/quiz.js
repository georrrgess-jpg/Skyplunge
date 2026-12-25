'use strict';
// One quiz: asks, hears the answer, says how it was, and goes on. What it says is told to whoever shows
// or speaks it; it knows nothing of windows and voices. One answer at a time. How a card is asked is in ways.js.
const EventEmitter = require('events');
const { review, round, hard } = require('./schedule');
const { judge, vocabulary, bare } = require('./grading');
const { ask, steps, chosen, truthOf, line, WAYS } = require('./ways');

const LATER = 3; // so many cards on, a missed one comes again
const AGAIN = 2; // times at most
const MOST = 40; // cards of one round
const MEANING = `You judge whether somebody knew the answer to a study question. They answered aloud or typed in a hurry.
Reply with {"mark":"right|almost|wrong|other","say":""}.
- right: the meaning is there, in whatever words, with or without details. almost: an important part is missing or not quite right. wrong: a wrong answer. other: plainly no try at an answer, but a request or a remark about something else.
- Go by the right answer given to you and the passage of their notes, not by what you know from elsewhere.
- say: one short, kind, plain sentence to them, at most 14 words, about what was good or missing. No praise like "great job", no repeating of the whole answer.`;
const RIGHT = ['Right.', 'Yes, that’s it.', 'Correct.', 'That’s right.', 'Exactly.'];
const WRONG = ['Not quite.', 'Not this time.', 'No, but it comes back.'];
const end = (s) => (/[.!?…]$/.test(s) ? s : `${s}.`);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const WORSE = { right: 0, almost: 1, wrong: 2 };
const plainly = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\b(?:the|and|of)\b/g, ' ').split(' ').filter(Boolean).map((w) => w.replace(/s$/, ''));
/** Whether a topic is the one they name: "cells" is "Cell biology". */
const near = (topic, said) => { const has = plainly(topic); return plainly(said).length > 0 && plainly(said).every((w) => has.includes(w)); };
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

/** The hard ones, the worst first, or those that sit. */
function picked(cards, today, pick) {
  const bad = hard(cards, today);
  return (pick === 'hard' ? bad : cards.filter((c) => c.marks.length && !bad.includes(c))).slice(0, 20);
}

/** One round. How many were known is told by the first try of each, or by the recall where one was recognised first. */
class Round {
  constructor(more) {
    Object.assign(this, { tally: new Map(), hinted: '', flipped: false, held: false, last: null, missed: new Set(), at: Date.now(), ends: new AbortController(), asking: null, unsure: null, posed: null }, more);
    this.all = new Set(this.queue.map((x) => x.id)).size;
  }
  count(mark) {
    return [...this.tally.values()].filter((m) => m === mark).length;
  }
  get done() { return this.tally.size; }
  get right() { return this.count('right'); }
  get almost() { return this.count('almost'); }
  get wrong() { return this.count('wrong'); }
  /** How much of it is behind them, 0 to 1: a card that comes again is not over. */
  get part() { return this.all ? 1 - new Set(this.queue.map((x) => x.id)).size / this.all : 1; }
}

/** Events: 'change' when there is something new to show */
class Quiz extends EventEmitter {
  /** @param deps { decks: the store, once: see text/once.js, may() whether the model may be asked } */
  constructor({ decks, once = null, may = () => true, random = Math.random }) {
    super();
    Object.assign(this, { decks, once, may, random });
    this.now = null;
    // Its cards were all put away: then it is over. A moment later, for an answer that is just being marked ends it itself.
    decks.on('change', () => this.now && setImmediate(() => this.now && !this.card && this.stop()));
  }

  get going() {
    return !!this.now;
  }

  /**
   * @param list decks to ask from  @param o { all: also what is not due, pick: 'hard' or 'easy', topic, ids: these very cards, most: so many, way: see ways.js }
   * @returns the first question, or '' when nothing is due
   */
  start(list, { all = false, pick = '', most = 0, way = 'type', topic = '', ids = null } = {}) {
    const { today } = this.decks, cards = [];
    for (const deck of list) {
      const how = { exam: this.decks.examOf(deck), pace: deck.pace };
      const some = ids ? deck.cards.filter((c) => ids.includes(c.id)) : topic ? round(deck.cards.filter((c) => c.topic === topic), today, { ...how, all: true }) : pick ? picked(deck.cards, today, pick) : round(deck.cards, today, { ...how, all });
      cards.push(...some.map((c) => ({ id: c.id, deck: deck.id, times: 0 })));
    }
    if (!cards.length) return '';
    if (most) cards.splice(most);
    const queue = cards.slice(0, MOST), known = Object.hasOwn(WAYS, way) && way !== 'pairs' ? way : 'type';
    queue.forEach((x, i) => (x.steps = this.stepsOf(x.id, known, i)));
    this.stop();
    this.now = new Round({ list, way: known, name: `${list.length === 1 ? list[0].name : 'All decks'}${topic ? `, ${topic}` : ''}`, queue, others: vocabulary(list.flatMap((d) => d.cards)) });
    this.result = null;
    return this.next();
  }
  /** The ways in which a card is asked in this round, one after the other. */
  stepsOf(id, way, nth) {
    return way === 'learn' ? steps(this.decks.card(id).card, nth) : [way];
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

  /** How the card is put to them just now: { way, options … }, see ways.js. It stays the same until it is answered. */
  get posed() {
    const { now, card } = this, item = now?.queue[0];
    if (!card) return null;
    const key = `${card.id} ${item.times} ${item.steps.length} ${item.steps[0]}`;
    if (now.posed?.key !== key) now.posed = { key, ...ask(card, item.steps[0], this.decks.get(item.deck)?.cards || [], { random: this.random }) };
    return now.posed;
  }
  /** The question as it is said, with what there is to choose from. */
  get line() {
    return this.card ? line(this.card, this.posed) : '';
  }

  next() {
    Object.assign(this.now, { hinted: '', unsure: null, flipped: false });
    this.emit('change');
    return this.line;
  }

  /** What a sentence would be, without doing anything: 'right' is certain enough to come before anything else it might mean. */
  reads(text, spoken = false) {
    if (!this.card) return '';
    if (this.chooses(text, spoken)) return 'right';
    return judge(this.card, text, { spoken, others: this.now.others });
  }
  /** Whether it picks one of the answers that are there to choose from. */
  chooses(text, spoken = false) {
    const p = this.posed;
    return p?.way === 'choice' ? chosen(text, p.options, { spoken }) >= 0 : p?.way === 'truefalse' && truthOf(text) !== 0;
  }

  /** An answer. @returns what to say, '' when there is nothing to say, or null when it was none */
  async answer(text, { spoken = false } = {}) {
    const { now, card } = this;
    if (!card || now.asking) return '';
    if (now.unsure || now.flipped) return this.settle(text);
    now.at = Date.now();
    const { posed } = this;
    if (posed.way === 'choice' || posed.way === 'truefalse') return this.picked(text, spoken);
    const found = judge(card, text, { spoken, others: now.others });
    if (found === 'right') return this.marked('right', text);
    if (found === 'spelled') return this.marked('right', text, `Right. It’s spelled “${card.a}”.`);
    if (found === 'wrong') return this.marked('wrong', text);
    if (posed.way === 'flip') return this.flip(); // there they judge for themselves
    const { signal } = now.ends;
    let got = null;
    if (this.once && this.may()) {
      now.asking = text;
      this.emit('change');
      got = await this.once.data(MEANING, { question: posed.gap ? `${card.q} (${posed.gap})` : card.q, 'right answer': [card.a, ...card.also].join('; '), notes: card.from || card.a, 'their answer': bare(text).slice(0, 600) }, 'Judge their answer.', { signal }).catch((e) => void (signal.aborted || console.error('Study:', e.message)));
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

  /** One of the answers that were there to choose from, by its letter, its place or its words. */
  picked(text, spoken) {
    const { posed, card } = this, choice = posed.way === 'choice', i = choice ? chosen(text, posed.options, { spoken }) : truthOf(text);
    if (choice && i < 0 && /right|spelled/.test(judge(card, text, { spoken }))) return this.marked('right', text); // in words of their own
    if (choice ? i < 0 : !i) return choice ? 'Say the letter, or the answer itself.' : 'True or false?';
    posed.picked = choice ? i : i > 0;
    if (choice) return this.marked(i === posed.right ? 'right' : 'wrong', posed.options[i]);
    const right = (i > 0) === posed.truth;
    return this.marked(right ? 'right' : 'wrong', i > 0 ? 'True' : 'False', right ? (posed.truth ? 'Right, that’s true.' : `Right, that’s false. It’s ${end(card.a)}`) : posed.truth ? 'It’s true.' : 'It’s false.', !posed.truth);
  }

  /** The back of the card. Whether they had it is theirs to say. */
  flip() {
    const { now, card } = this;
    Object.assign(now, { flipped: true, at: Date.now() });
    this.emit('change');
    return `${end(cap(card.a))} Did you know it? Yes, almost, or not yet?`;
  }

  /** Whether they had it, by their own word. */
  settle(text) {
    const said = this.now.unsure || '', t = text.trim().replace(/[’‘]/g, "'");
    if (/^(?:i )?(?:knew|know|had|got) (?:it|that|this)\b/i.test(t)) text = 'yes';
    else if (/^(?:not yet|(?:i )?(?:didn't|don't|did not) know|(?:i )?(?:forgot|missed))\b/i.test(t)) text = 'no';
    if (/^(?:yes|yeah|yep|yup|i did|right|correct|sure|of course)\b/i.test(text.trim())) return this.marked('right', said, 'Good.');
    if (/^(?:almost|nearly|half|partly|kind of|sort of|a bit)\b/i.test(text.trim())) return this.marked('almost', said, 'Okay, half of it.');
    if (/^(?:no|nope|not? really|i didn't|i did not|wrong)\b/i.test(text.trim())) return this.marked('wrong', said, 'Okay, it comes back.', false);
    return 'Did you have it? Yes or no?';
  }

  /** Notes how it was, and goes on to the next one. @param tell whether the right answer is still to be told */
  marked(mark, text, say = '', tell = true) {
    const { now, card, decks, posed } = this, item = now.queue.shift(), deck = decks.get(item.deck), before = { ...card, marks: [...card.marks] }, first = !now.tally.has(card.id), { key, ...how } = posed;
    if (mark === 'right' && now.hinted) mark = 'almost', (say = say || 'Right, with a little help.');
    decks.put(card.id, review(card, mark, decks.today, deck && decks.examOf(deck), how.way));
    const was = now.tally.get(card.id), planned = item.times === 0;
    if (first) decks.studied();
    // Recognised and then not recalled is not known. What was missed and comes again does not count twice.
    if (first || (planned && WORSE[mark] > WORSE[was])) now.tally.set(card.id, mark);
    if (mark === 'wrong') now.missed.add(card.id);
    const again = mark === 'wrong' && item.times < AGAIN, rest = item.steps.slice(1);
    // Missed when it was to be recalled: it is recognised first now, in "Learn", and recalled after that.
    if (again) now.queue.splice(Math.min(LATER, now.queue.length), 0, { ...item, steps: now.way === 'learn' && !rest.length ? ['choice', item.steps[0]] : item.steps, times: item.times + 1 });
    else if (rest.length && mark !== 'wrong') now.queue.splice(Math.min(LATER + 1, now.queue.length), 0, { ...item, steps: rest });
    now.last = { id: card.id, before, item, was, mark, said: text, q: card.q, a: card.a, from: card.from, topic: card.topic, general: card.general, again, first: item.times === 0, how };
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
    return this.now.flipped ? this.flip() : this.line;
  }
  skip() {
    if (!this.card) return this.finish();
    this.now.queue.push(this.now.queue.shift());
    return this.left === 1 ? `That’s the last one. ${this.line}` : this.next();
  }
  blank() {
    if (this.now.unsure || this.now.flipped) return this.marked('wrong', this.now.unsure || '', 'Okay, it comes back.', false);
    return this.marked('wrong', '', 'No problem.');
  }
  /** The last one counts as right after all. */
  mine() {
    const { last } = this.now;
    if (!last) return 'You haven’t answered one yet.';
    if (last.mark === 'right') return 'I have it down as right.';
    const { decks, now } = this, deck = decks.get(last.item.deck), i = now.queue.findIndex((x) => x.id === last.id);
    if (!deck || !decks.card(last.id)) return 'That card is gone.';
    decks.put(last.id, review(last.before, 'right', decks.today, decks.examOf(deck), last.how.way));
    if (last.first) now.tally.set(last.id, 'right');
    now.missed.delete(last.id);
    if (last.again && i >= 0) {
      const rest = last.item.steps.slice(1);
      now.queue.splice(i, 1, ...(rest.length ? [{ ...last.item, steps: rest }] : [])); // what was planned after it is still to come
    }
    last.mark = 'right';
    last.say = 'Counted as right.';
    if (!this.card) return `Okay, that counts. ${this.finish()}`;
    this.emit('change');
    return `Okay, that counts.\n${this.line}`;
  }
  /** What their own notes say, about the last card, or about this one once they have seen it. */
  explain() {
    const { last } = this.now;
    if (!last) return `Answer first, then I’ll tell you. ${this.line}`;
    return last.from ? `${last.general ? 'In short' : 'Your notes say'}: ${end(last.from)}\n${this.line}` : `This card has no notes with it.\n${this.line}`;
  }
  /** "Ask me the hard ones", "only the history ones": what is left becomes that. */
  only(pick) {
    const { now, decks } = this, { list } = now, at = now.queue.map((x) => x.id), said = pick === 'hard' ? 'hard' : pick === 'easy' ? 'easier' : '';
    now.at = Date.now();
    const want = said ? list.flatMap((d) => picked(d.cards, decks.today, pick).map((c) => ({ id: c.id, deck: d.id }))) : list.flatMap((d) => d.cards.filter((c) => near(c.topic, pick)).map((c) => ({ id: c.id, deck: d.id })));
    if (!want.length) return `${pick === 'hard' ? 'You haven’t had trouble with any so far.' : pick === 'easy' ? 'There are none yet that you know for sure.' : `I have no cards about ${pick} here.`}\n${this.line}`;
    now.queue = want.slice(0, 20).map((x, i) => ({ ...x, steps: this.stepsOf(x.id, now.way, i), times: now.queue[at.indexOf(x.id)]?.times || (x.id === now.last?.id ? 1 : 0) }));
    now.all = new Set([...now.tally.keys(), ...now.queue.map((x) => x.id)]).size;
    // The one they have just answered is not asked again at once.
    if (now.queue.length > 1 && now.queue[0].id === now.last?.id) now.queue.push(now.queue.shift());
    return `${said ? `The ${said} ones` : cap(this.card.topic)}, ${many(now.queue.length, 'card')}.\n${this.next()}`;
  }
  /** "Multiple choice, please": what is left is asked like that. */
  switch(way) {
    const { now } = this;
    Object.assign(now, { way, at: Date.now() });
    now.queue.forEach((x, i) => (x.steps = this.stepsOf(x.id, way, i)));
    return `${WAYS[way]}.\n${this.next()}`;
  }
  /** How the one before was, once more. */
  before() {
    const { last } = this.now;
    this.now.at = Date.now();
    return `${last ? `${end(last.q)} ${end(cap(last.a))}` : 'This is the first one.'}\n${this.line}`;
  }
  how() {
    const { done, right } = this.now;
    return done ? `${right} of ${done} right so far, and ${this.left} to go.\n${this.line}` : `That’s the first of ${this.left}.\n${this.line}`;
  }

  finish() {
    const { now } = this, over = this.over(true);
    if (!now.done) return 'Okay, another time.';
    over.text = this.summary(now);
    this.emit('change');
    this.emit('done', over);
    return over.text;
  }
  summary(now) {
    const { decks } = this, missed = [...now.missed].map((id) => decks.card(id)?.card).filter(Boolean), topics = [...new Set(missed.map((c) => c.topic))].filter((t) => t !== 'General');
    return [`That’s it: ${now.right} of ${now.done} right${now.almost ? `, ${now.almost} almost` : ''}.`, missed.length ? `${topics.length ? cap(topics.slice(0, 2).join(' and ')) : many(missed.length, 'card')} ${topics.length > 1 || (!topics.length && missed.length > 1) ? 'come' : 'comes'} back tomorrow.` : ''].filter(Boolean).join(' ');
  }
  /** The very last one counts as right after all, when the round is over already. */
  amend() {
    const { ended, result, decks } = this, last = ended?.last, at = last && decks.card(last.id);
    if (!result || !at || last.mark === 'right') return;
    decks.put(last.id, review(last.before, 'right', decks.today, decks.examOf(at.deck), last.how.way));
    if (last.first) ended.tally.set(last.id, 'right');
    ended.missed.delete(last.id);
    Object.assign(last, { mark: 'right', say: 'Counted as right.' });
    Object.assign(result, this.counts(ended), { text: this.summary(ended) });
    this.emit('change');
  }
  counts(now) {
    return { done: now.done, right: now.right, almost: now.almost, wrong: now.wrong, missed: [...now.tally].filter(([, m]) => m !== 'right').map(([id]) => id), last: this.told(now.last) };
  }

  /** Ends it without a word. @returns how it went, which the page shows */
  over(whole = false) {
    const { now } = this;
    now?.ends.abort();
    this.now = null;
    this.ended = now;
    this.result = now && { at: Date.now(), name: now.name, whole, text: '', way: now.way, decks: now.list.map((d) => d.id), ...this.counts(now) };
    return this.result;
  }
  stop() {
    if (!this.now) return;
    this.over();
    this.emit('change');
  }

  /** The one before as the page shows it, with what was to choose from. */
  told(last) {
    if (!last) return null;
    const { id, mark, said, q, a, from, say, topic, general, how } = last;
    return { id, mark, said, q, a, from, say, topic, general: !!general, why: !!this.decks.card(id)?.card.why, ...how };
  }
  /** For the page. The answer goes along only once it has been told. */
  view() {
    const { now, card, posed } = this;
    if (!now || !card) return null;
    return {
      name: now.name, id: card.id, q: card.q, topic: card.topic, hint: now.hinted || '', done: now.done, left: this.left, right: now.right, almost: now.almost, wrong: now.wrong,
      kind: now.way, way: posed.way, options: posed.options || null, given: posed.given || '', gap: posed.gap || '', part: now.part, all: now.all, held: now.held, step: posed.key,
      back: now.flipped ? { a: card.a, from: card.from, general: card.general } : null,
      again: now.queue[0].times > 0, checking: !!now.asking, unsure: now.unsure ? { said: now.unsure, a: card.a } : null, last: this.told(now.last),
    };
  }
}

module.exports = { Quiz, many, near };
