'use strict';
// The decks, in a file on this PC: cards with the passage of the notes they rest on, and when each comes back.
const crypto = require('crypto');
const EventEmitter = require('events');
const { read, writeSync } = require('../safe-file');
const { fresh, dayOf, dueOn, topics, stages, NEW_A_DAY } = require('./schedule');

const SAVE_MS = 400, AGAIN_MS = 60e3, DAYS = 400, BIN = 20, MOST_CARDS = 400, MOST_DECKS = 100, MOST_REST = 60000;
const text = (v, most) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, most);
const whole = (v) => (Number.isInteger(v) ? v : null);
const id = () => crypto.randomBytes(6).toString('hex');

/** What was written to explain a card, see explain.js. */
function soundWhy(w) {
  const why = String(w?.why ?? '').trim().slice(0, 900);
  if (!why) return null;
  const f = w.figure, lines = (Array.isArray(f?.lines) ? f.lines : []).map((l) => text(l, 300)).filter(Boolean).slice(0, 24);
  return { why, example: text(w.example, 500), hook: text(w.hook, 300), doubt: text(w.doubt, 300), figure: lines.length ? { kind: text(f.kind, 20), title: text(f.title, 120), lines } : null };
}
/** How a card stood before it was recognised today, see schedule.js. */
const soundWas = (w) => (w && Number.isFinite(w.ease) && Number.isFinite(w.gap) ? { ease: Math.min(2.8, Math.max(1.3, w.ease)), gap: Math.min(365, Math.max(0, w.gap)), due: whole(w.due), first: whole(w.first), last: whole(w.last) } : null);

/** A card as it may stand in the file, whoever wrote it. null when it is none. */
function sound(c) {
  const q = text(c?.q, 400), a = text(c?.a, 400);
  if (!q || !a) return null;
  const f = fresh(), within = (v, lo, hi, usual) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : usual);
  return {
    id: /^[0-9a-f]{12}$/.test(c.id) ? c.id : id(), q, a,
    also: (Array.isArray(c.also) ? c.also : []).map((x) => text(x, 200)).filter((x) => x && x !== a).slice(0, 6),
    hint: text(c.hint, 200), topic: text(c.topic, 60) || 'General', from: text(c.from, 700),
    ease: within(c.ease, 1.3, 2.8, f.ease), gap: within(c.gap, 0, 365, 0), due: whole(c.due), first: whole(c.first), last: whole(c.last),
    marks: (Array.isArray(c.marks) ? c.marks : []).filter((m) => [0, 0.5, 0.75, 1].includes(m)).slice(-8), was: soundWas(c.was),
    wrong: (Array.isArray(c.wrong) ? c.wrong : []).map((x) => text(x, 200)).filter((x) => x && x.toLowerCase() !== a.toLowerCase()).slice(0, 5), general: c.general === true, why: soundWhy(c.why),
  };
}
const soundDeck = (d) => ({
  id: /^[0-9a-f]{12}$/.test(d?.id) ? d.id : id(), name: text(d?.name, 80) || 'My notes', source: text(d?.source, 200), left: text(d?.left, 200),
  exam: whole(d?.exam), pace: Number.isInteger(d?.pace) && d.pace >= 3 && d.pace <= 50 ? d.pace : NEW_A_DAY, example: d?.example === true, best: Number(d?.best) > 0 ? Number(d.best) : 0, made: Number(d?.made) || Date.now(), cards: (Array.isArray(d?.cards) ? d.cards : []).map(sound).filter(Boolean).slice(0, MOST_CARDS),
  rest: typeof d?.rest === 'string' ? d.rest.slice(0, MOST_REST) : '', // notes that no cards have been made from yet
});

/** Events: 'change' */
class Decks extends EventEmitter {
  constructor(file, { now = Date.now } = {}) {
    super();
    Object.assign(this, { file, now, decks: [], days: {}, reminded: null, bin: [], trouble: '', sat: {}, test: null, tests: [] });
    try {
      const saved = read(file, { copy: true }) || {};
      this.decks = (Array.isArray(saved.decks) ? saved.decks : []).map(soundDeck);
      this.days = Object.fromEntries(Object.entries(saved.days || {}).filter(([d, n]) => /^\d+$/.test(d) && n > 0).slice(-DAYS));
      this.reminded = whole(saved.reminded);
      this.sat = Object.fromEntries(Object.entries(saved.sat || {}).filter(([d, n]) => /^\d+$/.test(d) && Array.isArray(n) && n.length === 4 && n.every(Number.isInteger)).slice(-DAYS));
      this.test = saved.test && typeof saved.test === 'object' ? saved.test : null;
      this.tests = (Array.isArray(saved.tests) ? saved.tests : []).filter((x) => typeof x?.id === 'string' && Array.isArray(x.items) && x.items.every((i) => typeof i?.q === 'string'));
    } catch (e) {
      console.error('Study cards:', e.message);
    }
  }

  get today() {
    return dayOf(this.now());
  }

  changed() {
    this.emit('change');
    this.timer ||= setTimeout(() => this.save(), SAVE_MS);
  }
  save() {
    clearTimeout(this.timer);
    this.timer = null;
    if (this.days[this.today]) this.sat[this.today] = stages(this.decks.flatMap((d) => d.cards));
    try {
      writeSync(this.file, JSON.stringify({ decks: this.decks, days: this.days, reminded: this.reminded, sat: this.sat, test: this.test, tests: this.tests }));
      if (this.trouble) (this.trouble = ''), this.emit('change');
    } catch (e) {
      console.error('Study cards could not be saved:', e.message);
      const was = this.trouble;
      this.trouble = e.code === 'ENOSPC' ? 'Your disk is full, so your cards and answers are not saved. I’ll try again.' : 'Your cards and answers could not be saved just now. I’ll try again.';
      if (this.trouble !== was) this.emit('change');
      this.timer = setTimeout(() => this.save(), AGAIN_MS);
      this.timer.unref?.();
    }
  }
  close() {
    if (this.timer) this.save();
  }

  get(deck) {
    return this.decks.find((d) => d.id === deck) || null;
  }
  /** The deck that is meant: by its name, a word of it, or its only one. */
  named(name) {
    const plain = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\b(?:my|the|notes?|cards?|deck|class|exam|test)\b/g, ' ').replace(/\s+/g, ' ').trim(), want = plain(name || '');
    if (!want) return null;
    const words = want.split(' '), all = this.decks.map((d) => [d, plain(d.name)]);
    return (all.find(([, n]) => n === want) || all.find(([, n]) => words.every((w) => n.split(' ').includes(w))) || all.find(([, n]) => n && n.split(' ').every((w) => words.includes(w))))?.[0] || null;
  }

  /** Throws when there is no room for one more. It is asked before anything is paid for. */
  spare() {
    if (this.decks.length >= MOST_DECKS) throw new Error('That is as many decks as I can keep. Delete one first.');
  }
  add({ name, source = '', left = '', cards, exam = null, example = false, rest = '' }) {
    this.spare();
    const deck = soundDeck({ name, source, left, exam, cards, example, rest });
    this.decks.unshift(deck);
    this.changed();
    return deck;
  }
  /** More cards for a deck that is there. @returns how many were new */
  extend(deck, cards) {
    const has = new Set(deck.cards.map((c) => c.q.toLowerCase())), more = cards.map(sound).filter((c) => c && !has.has(c.q.toLowerCase())).slice(0, MOST_CARDS - deck.cards.length);
    deck.cards.push(...more);
    this.changed();
    return more.length;
  }
  edit(deck, patch) {
    if ('name' in patch) deck.name = text(patch.name, 80) || deck.name;
    if ('left' in patch) deck.left = text(patch.left, 200);
    if ('rest' in patch) deck.rest = soundDeck({ rest: patch.rest }).rest;
    if ('exam' in patch) deck.exam = whole(patch.exam);
    if ('pace' in patch) deck.pace = soundDeck({ pace: Number(patch.pace) }).pace;
    this.changed();
  }
  card(cardId) {
    for (const deck of this.decks) {
      const card = deck.cards.find((c) => c.id === cardId);
      if (card) return { deck, card };
    }
    return null;
  }
  /** Changes the words of a card, or what it knows about itself. */
  put(cardId, patch) {
    const at = this.card(cardId), next = at && sound({ ...at.card, ...patch, id: at.card.id });
    if (!next) throw new Error('A card needs a question and an answer.');
    Object.assign(at.card, next);
    this.changed();
    return at.card;
  }

  remove(what) {
    const deck = this.get(what), at = deck ? null : this.card(what);
    if (deck) this.bin.push({ deck, at: this.decks.indexOf(deck) }), (this.decks = this.decks.filter((d) => d !== deck));
    else if (at) this.bin.push({ card: at.card, from: at.deck.id, at: at.deck.cards.indexOf(at.card) }), (at.deck.cards = at.deck.cards.filter((c) => c !== at.card));
    else return false;
    this.bin = this.bin.slice(-BIN);
    this.changed();
    return true;
  }
  undo() {
    const last = this.bin.pop();
    if (!last) return false;
    if (last.deck) this.decks.splice(last.at, 0, last.deck);
    else this.get(last.from)?.cards.splice(last.at, 0, last.card);
    this.changed();
    return true;
  }

  studied() {
    this.days[this.today] = (this.days[this.today] || 0) + 1;
  }
  /** Days in a row, today or up to yesterday. */
  streak() {
    let day = this.days[this.today] ? this.today : this.today - 1, n = 0;
    while (this.days[day]) n++, day--;
    return n;
  }

  /** An exam that is over no longer counts. */
  examOf(deck) {
    return deck.exam !== null && deck.exam >= this.today ? deck.exam : null;
  }
  due(deck) {
    return dueOn(deck.cards, this.today, this.examOf(deck), deck.pace);
  }
  allDue() {
    return this.decks.map((deck) => ({ deck, ...this.due(deck) })).filter((x) => x.all);
  }
  /** How many cards were new, being learned, nearly there and sitting, at the end of each of the last days. */
  history(days = 56) {
    const { today } = this, out = [], known = Object.keys(this.sat).map(Number).sort((a, b) => a - b);
    let last = null;
    for (const d of known) if (d <= today - days) last = this.sat[d];
    for (let d = today - days + 1; d <= today; d++) (last = d === today ? stages(this.decks.flatMap((x) => x.cards)) : this.sat[d] || last), last && out.push({ day: d, n: last });
    return out;
  }
  topics(deck) {
    return topics(deck.cards, this.today);
  }
}

module.exports = { Decks, sound };
