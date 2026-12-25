'use strict';
// Match pairs: questions on one side, answers on the other, a few at a time, with a clock that only counts. Found at the first
// go is recognised; taken for another first, a card comes back sooner.
const EventEmitter = require('events');
const { review, round } = require('./schedule');
const { forPairs, mixed, cap } = require('./ways');

const SIDE = 6, LEAST = 3, MOST = 18; // pairs side by side, and in one game

/** Events: 'change' */
class Pairs extends EventEmitter {
  constructor({ decks, random = Math.random }) {
    super();
    Object.assign(this, { decks, random, now: null, result: null });
  }
  get going() {
    return !!this.now;
  }

  /** @returns how many pairs there are, or 0 when they are too few */
  start(list, { topic = '', ids = null } = {}) {
    const { today } = this.decks, cards = [];
    for (const deck of list) {
      const some = deck.cards.filter((c) => (!topic || c.topic === topic) && (!ids || ids.includes(c.id)));
      cards.push(...round(some, today, { exam: this.decks.examOf(deck), pace: deck.pace, all: true, most: MOST * 2 }).map((c) => ({ card: c, deck })));
    }
    const fit = new Set(forPairs(cards.map((x) => x.card))), all = cards.filter((x) => fit.has(x.card)).slice(0, MOST);
    if (all.length < LEAST) return 0;
    const most = Math.max(1, Math.ceil(all.length / SIDE)), size = Math.ceil(all.length / most); // no last board with a single pair on it
    this.result = null;
    this.now = { list, name: list.length === 1 ? list[0].name : 'All decks', all: all.map((x) => ({ id: x.card.id, deck: x.deck.id, q: x.card.q, a: cap(x.card.a), slips: 0, done: false })), size, board: 0, slips: 0, at: Date.now(), spent: 0 };
    this.lay();
    return all.length;
  }
  lay() {
    const { now } = this, here = now.all.slice(now.board * now.size, (now.board + 1) * now.size);
    Object.assign(now, { left: here, right: mixed(here, this.random) });
    this.emit('change');
  }

  /** @param q, a places on either side  @returns { ok, board: a new one lies there, over } */
  match(q, a) {
    const { now, decks } = this, one = now?.left[q], other = now?.right[a];
    if (!one || !other || one.done || other.done) return { ok: false };
    if (one !== other) {
      one.slips++;
      now.slips++;
      this.emit('change');
      return { ok: false };
    }
    one.done = true;
    const at = decks.card(one.id);
    if (at) decks.put(one.id, review(at.card, one.slips ? 'almost' : 'right', decks.today, decks.examOf(at.deck), 'pairs')), decks.studied();
    if (now.left.some((x) => !x.done)) return this.emit('change'), { ok: true };
    if (now.all.every((x) => x.done)) return this.finish(), { ok: true, over: true };
    now.board++;
    this.lay();
    return { ok: true, board: true };
  }

  finish() {
    const { now, decks } = this, ms = Date.now() - now.at, each = ms / now.all.length, deck = now.list.length === 1 ? now.list[0] : null, best = deck?.best || 0;
    this.now = null;
    this.result = { name: now.name, decks: now.list.map((d) => d.id), n: now.all.length, ms, slips: now.slips, first: now.all.filter((x) => !x.slips).length, record: best > 0 && each < best, missed: now.all.filter((x) => x.slips).map((x) => x.id) };
    if (deck && (!best || each < best)) (deck.best = Math.round(each)), decks.changed();
    this.emit('change');
  }
  stop() {
    if (!this.now) return;
    this.now = null;
    this.emit('change');
  }

  view() {
    const { now } = this;
    if (!now) return null;
    const deck = now.list.length === 1 && now.list[0];
    return {
      name: now.name, board: now.board, boards: Math.ceil(now.all.length / now.size), done: now.all.filter((x) => x.done).length, all: now.all.length, slips: now.slips, ms: Date.now() - now.at, best: (deck && deck.best * now.all.length) || 0,
      left: now.left.map((x) => ({ text: x.q, done: x.done })), right: now.right.map((x) => ({ text: x.a, done: x.done })),
    };
  }
}

/** "Two and C", "3 is B": @returns { q, a } places, or null */
function pairIn(text) {
  const m = /^(?:um+ |i think |maybe )*(?:number )?(\d|one|two|three|four|five|six)(?: (?:and|is|goes with|with|to|belongs to|matches))* (?:letter )?([a-f]|bee|be|see|sea|dee|ee|eff)[.!]?$/i.exec(String(text).trim());
  if (!m) return null;
  const q = /\d/.test(m[1]) ? Number(m[1]) - 1 : ['one', 'two', 'three', 'four', 'five', 'six'].indexOf(m[1].toLowerCase()), a = 'abcdef'.indexOf({ bee: 'b', be: 'b', see: 'c', sea: 'c', dee: 'd', ee: 'e', eff: 'f' }[m[2].toLowerCase()] || m[2].toLowerCase());
  return q >= 0 && q < SIDE && a >= 0 ? { q, a } : null;
}

module.exports = { Pairs, pairIn };
