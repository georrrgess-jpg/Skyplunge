'use strict';
// An exam tried out: so many questions, so much time, no help, and marked at the end. What can be told here is told here; the
// rest goes to the model in one question. One that is under way is still there after a restart, and its clock stood still.
const EventEmitter = require('events');
const crypto = require('crypto');
const { review } = require('./schedule');
const { judge, vocabulary, bare } = require('./grading');
const { ask, gapOf, recall, chosen, truthOf, line, mixed } = require('./ways');

const MOST = 50, USUAL = 15, A_MINUTE = 1; // questions, and minutes for each of them
const KEPT = 20; // results
const BRIEF = `You mark the open answers of a practice exam.
Reply with {"marks":[{"n":1,"mark":"right|almost|wrong","say":""}]}, one for each number.
- right: the meaning is there, in whatever words. almost: an important part is missing or not quite right. wrong: anything else.
- Go by the right answer given with each question, not by what you know from elsewhere.
- say: one short, plain sentence on what was missing or mixed up, at most 16 words; "" when it is right.`;
const clean = (s, most = 200) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, most);

/** Events: 'change', 'over' (result) when it has been marked */
class Exam extends EventEmitter {
  /** @param deps as for Quiz; decks.test keeps the one that goes on, decks.tests what came of the others */
  constructor({ decks, once = null, may = () => true, random = Math.random }) {
    super();
    Object.assign(this, { decks, once, may, random, now: null, shown: null, marking: false });
    const was = decks.test;
    if (Array.isArray(was?.items) && was.items.length && was.items.every((x) => (x.key?.a || decks.card(x.id)) && typeof x.q === 'string')) this.now = { ...was, i: Math.min(was.items.length - 1, was.i || 0), ends: was.left ? Date.now() + was.left : null, at: Date.now() };
    this.watch();
  }
  get going() {
    return !!this.now;
  }

  /** The cards of an exam: from every topic, as many as it has its share of, and in no order. */
  pickFrom(list, n, topics) {
    const by = new Map();
    for (const deck of list) for (const c of deck.cards) if (!topics?.length || topics.includes(c.topic)) by.set(`${deck.id} ${c.topic}`, [...(by.get(`${deck.id} ${c.topic}`) || []), { card: c, deck }]);
    const heaps = mixed([...by.values()].map((x) => mixed(x, this.random)), this.random), out = [];
    while (out.length < n && heaps.some((x) => x.length)) for (const heap of heaps) if (heap.length && out.length < n) out.push(heap.pop());
    return mixed(out, this.random);
  }
  /** @param o { n: questions, minutes: 0 for as long as they like, topics }  @returns how many there are */
  start(list, { n = USUAL, minutes = null, topics = null } = {}) {
    const some = this.pickFrom(list, Math.min(MOST, Math.max(1, Math.round(n) || USUAL)), topics);
    if (!some.length) return 0;
    const time = minutes === null ? Math.max(5, Math.ceil(some.length * A_MINUTE)) : Math.min(240, Math.max(0, minutes));
    const items = some.map(({ card, deck }, i) => {
      const long = recall(card) === 'flip', want = long ? (i % 3 === 2 ? 'truefalse' : 'choice') : ['choice', 'type', 'choice', 'truefalse', gapOf(card) ? 'gap' : 'type'][i % 5];
      const p = ask(card, want, deck.cards, { random: this.random });
      return { id: card.id, q: card.q, topic: card.topic, key: { a: card.a, also: card.also, from: card.from, general: card.general }, ...p, way: p.way === 'flip' ? 'type' : p.way, said: '', picked: null };
    });
    this.shown = null;
    this.now = { id: crypto.randomBytes(6).toString('hex'), name: list.length === 1 ? list[0].name : 'All decks', decks: list.map((d) => d.id), items, i: 0, minutes: time, left: time * 60e3, ends: time ? Date.now() + time * 60e3 : null, begun: Date.now(), at: Date.now() };
    this.keep();
    this.watch();
    return items.length;
  }

  /** Puts it down for a restart, with the time that is left. */
  keep() {
    const { now } = this;
    if (now) {
      now.at = Date.now();
      const { ends, ...rest } = now;
      this.decks.test = { ...rest, left: ends ? Math.max(1000, ends - Date.now()) : 0 };
    } else this.decks.test = null;
    this.decks.changed();
    this.emit('change');
  }
  watch() {
    clearTimeout(this.timer);
    if (!this.now?.ends) return;
    this.timer = setTimeout(() => this.now && !this.marking && this.hand({ late: true }).catch(() => {}), Math.max(0, this.now.ends - Date.now()));
    this.timer.unref?.();
  }
  close() {
    clearTimeout(this.timer);
    if (this.now) this.keep();
  }

  get item() {
    return this.now?.items[this.now.i] || null;
  }
  get line() {
    return this.item ? line(this.item, this.item) : '';
  }
  go(i) {
    if (!this.now || this.marking || !Number.isInteger(i)) return;
    this.now.i = Math.min(this.now.items.length - 1, Math.max(0, i));
    this.keep();
  }
  /** Whether a sentence picks one of the answers to choose from. */
  chooses(text, spoken = false) {
    const { item } = this;
    return item?.way === 'choice' ? chosen(text, item.options, { spoken }) >= 0 : item?.way === 'truefalse' && truthOf(text) !== 0;
  }
  /** Puts an answer down; nothing is said about it. @returns false when it was none that can be meant */
  reply(text, { i = this.now?.i, spoken = false } = {}) {
    const item = this.now?.items[i];
    if (!item || this.marking) return false;
    const said = clean(text, 1000);
    if (!said) Object.assign(item, { said: '', picked: null });
    else if (item.way === 'choice') {
      const at = chosen(said, item.options, { spoken });
      if (at < 0) return false;
      Object.assign(item, { picked: at, said: item.options[at] });
    } else if (item.way === 'truefalse') {
      const truth = truthOf(said);
      if (!truth) return false;
      Object.assign(item, { picked: truth > 0, said: truth > 0 ? 'True' : 'False' });
    } else Object.assign(item, { said, spoken });
    this.keep();
    return true;
  }
  get answered() {
    return this.now ? this.now.items.filter((x) => x.said).length : 0;
  }

  /** What can be told without the model: 'right', 'almost', 'wrong', 'none' or 'unsure'. */
  markOf(item, card, others) {
    if (!item.said) return 'none';
    if (item.way === 'choice') return item.picked === item.right ? 'right' : 'wrong';
    if (item.way === 'truefalse') return item.picked === item.truth ? 'right' : 'wrong';
    const found = judge(card, item.said, { spoken: !!item.spoken, others });
    return found === 'spelled' ? 'right' : found;
  }

  /** Marks it. @param late the time was up  @returns the result */
  async hand({ late = false } = {}) {
    const { now, decks } = this;
    if (!now || this.marking) return null;
    this.marking = true;
    clearTimeout(this.timer);
    this.emit('change');
    try {
      const cards = now.items.map((x) => decks.card(x.id)), others = vocabulary(cards.filter(Boolean).map((x) => x.card));
      const items = now.items.map((x, i) => {
        // A card that was put away or changed meanwhile: it is marked as it was asked.
        const now = cards[i]?.card, card = now && (!x.key || now.a === x.key.a) ? now : { a: '', also: [], from: '', ...x.key, id: x.id, q: x.q };
        return { id: x.id, q: x.q, topic: x.topic, way: x.way, options: x.options || null, right: x.right ?? null, given: x.given || '', truth: x.truth ?? null, gap: x.gap || '', said: x.said, picked: x.picked, a: card.a, from: card.from, general: !!card.general, mark: card.a ? this.markOf(x, card, others) : 'none', say: '' };
      });
      await this.judged(items);
      const seen = now.items.map((x, i) => (cards[i] ? { ...cards[i], item: items[i] } : null)).filter((x) => x && !/none|unsure/.test(x.item.mark));
      const before = new Map(seen.map(({ card }) => [card.id, { ...card, marks: [...card.marks] }]));
      for (const { card, deck, item } of seen) decks.put(card.id, review(card, item.mark, decks.today, decks.examOf(deck), item.way)), decks.studied();
      const result = { id: now.id, name: now.name, decks: now.decks, at: Date.now(), ms: Math.max(0, Date.now() - now.begun), minutes: now.minutes, late, items };
      this.before = { id: now.id, cards: before };
      this.now = null;
      decks.tests = [result, ...(decks.tests || [])].slice(0, KEPT);
      this.shown = result.id;
      this.marking = false;
      this.keep();
      this.emit('over', result);
      return result;
    } finally {
      this.marking = false;
    }
  }
  /** Those that nobody here can tell go out in one question. Without the model they stay for themselves to say. */
  async judged(items) {
    const open = items.filter((x) => x.mark === 'unsure').slice(0, 40);
    if (!open.length || !this.once || !this.may()) return;
    const list = open.map((x, i) => `${i + 1}. Question: ${x.q}\n   Right answer: ${x.a}\n   Their answer: ${bare(x.said).slice(0, 500)}`).join('\n');
    const got = await this.once.data(BRIEF, { answers: list }, `Mark these ${open.length}.`).catch((e) => void console.error('Study:', e.message));
    for (const m of Array.isArray(got?.marks) ? got.marks : []) {
      const item = open[Number(m?.n) - 1];
      if (item && ['right', 'almost', 'wrong'].includes(m.mark)) Object.assign(item, { mark: m.mark, say: typeof m.say === 'string' ? clean(m.say, 160) : '' });
    }
  }
  /** They say themselves how one was. */
  settle(id, i, mark) {
    const { decks } = this, result = decks.tests.find((x) => x.id === id), item = result?.items[i], at = item && decks.card(item.id);
    if (!item || !['right', 'almost', 'wrong'].includes(mark)) return;
    const before = this.before?.id === id && this.before.cards.get(item.id);
    if (at && (before || item.mark === 'unsure')) decks.put(item.id, review(before || at.card, mark, decks.today, decks.examOf(at.deck), item.way));
    Object.assign(item, { mark, say: mark === 'right' ? 'Counted as right.' : item.say });
    decks.changed();
    this.emit('change');
  }
  drop() {
    if (!this.now) return;
    this.now = null;
    clearTimeout(this.timer);
    this.keep();
  }

  /** For the page. Nothing in it tells what is right. */
  view() {
    const { now, item } = this;
    if (!now) return null;
    return { id: now.id, name: now.name, i: now.i, n: now.items.length, answered: this.answered, left: now.ends ? Math.max(0, now.ends - Date.now()) : null, minutes: now.minutes, marking: this.marking, list: now.items.map((x) => ({ done: !!x.said })), item: { id: item.id, q: item.q, topic: item.topic, way: item.way, options: item.options || null, given: item.given || '', gap: item.gap || '', said: item.said, picked: item.picked } };
  }
  /** What came of one, with its topics. */
  result(id = this.shown) {
    const r = this.decks.tests.find((x) => x.id === id);
    return r ? { ...r, ...score(r.items) } : null;
  }
}

/** @returns { all, right, almost, wrong, none, unsure, part, topics: [{ topic, right, all }], missed: ids } */
function score(items) {
  const n = (m) => items.filter((x) => x.mark === m).length, worth = (list) => list.reduce((s, x) => s + (x.mark === 'right' ? 1 : x.mark === 'almost' ? 0.5 : 0), 0), by = new Map();
  for (const x of items) by.set(x.topic, [...(by.get(x.topic) || []), x]);
  return {
    all: items.length, right: n('right'), almost: n('almost'), wrong: n('wrong'), none: n('none'), unsure: n('unsure'), part: worth(items) / Math.max(1, items.length),
    topics: [...by].map(([topic, list]) => ({ topic, part: worth(list) / list.length, right: worth(list), all: list.length })).sort((a, b) => a.part - b.part || a.topic.localeCompare(b.topic)), missed: items.filter((x) => x.mark !== 'right').map((x) => x.id),
  };
}
/** How it went, aloud. */
function told(r) {
  const s = score(r.items), weak = s.topics.filter((t) => t.part < 0.6 && t.topic !== 'General').slice(0, 2).map((t) => t.topic), pct = Math.round(s.part * 100);
  return [r.late && 'Time is up.', `${Math.round(s.part * s.all * 2) / 2} of ${s.all} points, ${pct} percent.`, weak.length ? `Most was missed in ${weak.join(' and ')}.` : s.part === 1 ? 'Nothing was missed.' : '', s.unsure ? `${s.unsure === 1 ? 'One answer is' : `${s.unsure} answers are`} for you to judge.` : ''].filter(Boolean).join(' ');
}

module.exports = { Exam, score, told, USUAL };
