'use strict';
// How Bob listens for as little as possible. OpenAI has two ways of writing down what is said.
// One gives the words while they are spoken, and costs almost four times as much as the other, which
// begins once a piece of speech is over. So the dear one is for when words are needed at once: while he
// works, asks for a yes, or talks as if on the phone ("stop!"). All the rest goes the thrifty way:
//   - a piece is sent off at the short pause that ear.js notices, well before the turn is over, so its
//     words come about when the turn ends,
//   - if they go on talking, the next piece follows, and the pieces are joined. No sound is sent twice,
//   - what is quiet between and after the pieces is not sent at all.
// Is the thrifty way refused, slow, or does it leave a piece unanswered, the other one takes over what is
// not written down yet. And is it the other one that is refused, the thrifty way does everything. Whoever listens to a Listener cannot tell which of the two it was.
const { Transcriber, friendly, reasonOf, LISTEN_PER_MINUTE, LATE_MS } = require('./openai');
const { Ear } = require('./ear');
const { isUnfinished } = require('./local');
const { VERBS } = require('./asked');
const { spelled } = require('./spelled');
const { mended } = require('./mended');

const THRIFTY_PER_MINUTE = 0.0045;
const BLOCK_MS = 32; // of sound, as capture.js sends it
const RING = 8; // blocks kept while nobody speaks, ~260 ms: the soft beginning of the next word is in there
const ENOUGH = 10; // blocks with a voice, ~320 ms, for a piece of its own. A shorter bit is hard to make out by itself
const VALID = 2; // blocks after the first three, see turns.js: fewer were a cough, and that is never sent off
const TRAILS = 8; // blocks for which the speech detector may still hear a voice that has ended
const PIECE_MS = 2500; // a piece that takes longer than this goes the other way
const SLOW_MS = 600, SAMPLES = 4; // when half of the pieces take longer than this, the dear way is worth it
const REST_MS = 10 * 60e3; // until the thrifty way is tried again
const BREATH_MS = 380; // a shorter pause is none between two sentences

// The words that go on with a sentence. A piece of its own gets a capital letter and a full stop that nobody meant.
const GOES_ON = /^(?:a|an|the|and|or|but|so|then|to|of|in|on|at|for|from|with|without|by|into|onto|about|as|if|when|because|that|which|who|than|is|are|was|were|will|would|can|could|it|its|my|your|his|her|our|their|this|these|those|me|him|us|them|you|please|also|not|up|down|off|out|over|under|left|right|again|back|now|after|before|until|while|instead|too|one|two|three|percent|minutes?|hours?|seconds?|degrees)\b/i;
const ASKS = new RegExp(`^(?:${VERBS})\\b`, 'i');
const small = (s) => s.charAt(0).toLowerCase() + s.slice(1);

/** The sentence as they meant it: addresses written as such, and "Monday, no, I mean Tuesday" is Tuesday. */
const meant = (text, spelling = (t) => t) => (text ? spelling(mended(spelled(text))) : text);

/** Two pieces of what was said. @param gap how long it was quiet between them, in ms */
function join(a, b, gap = 0) {
  if (!a || !b) return a || b;
  const bare = a.replace(/[\s.…]+$/, ''), over = /[?!]["”’)]*$/.test(bare) && gap >= BREATH_MS;
  if (over) return `${bare} ${b}`;
  const open = bare.replace(/[\s,?!]+$/, '');
  if (GOES_ON.test(b)) return `${/,$/.test(bare) ? bare : open} ${small(b)}`;
  if (/^\p{Ll}/u.test(b) || isUnfinished(a.replace(/[.…]+$/, ''))) return `${open} ${b}`;
  if (gap >= BREATH_MS) return `${bare.replace(/,$/, '')}. ${b}`;
  return ASKS.test(b) ? `${open}, ${small(b)}` : `${open} ${b}`;
}
const joined = (pieces) => pieces.reduce((text, p) => join(text, p.text.trim(), p.gap), '');

/**
 * The thrifty way. A take is what is said in one turn: { pieces, open, ring, mark, ended, voiced }, and a
 * piece { sound, seconds, text, sent, done, gap }.
 * Events: those of a Transcriber, partial(text, all) with whether that is all so far, and trouble(error)
 */
class Pieces extends Transcriber {
  constructor(getKey) {
    super(getKey);
    this.ear = new Ear();
    this.times = []; // how long the last ones took, in ms
    this.worked = false;
  }

  model() {
    return { model: 'gpt-transcribe' };
  }

  reset() {
    super.reset();
    for (const p of this.waiting || []) clearTimeout(p.timer);
    this.waiting = []; // sent off and not written down yet, in this order
  }

  replay() {
    if (this.takes.some((t) => t.ended && Date.now() - t.ended > LATE_MS)) this.giveUp();
    for (const p of this.takes.flatMap((t) => t.pieces)) {
      if (p.done) continue;
      delete p.id;
      p.text = '';
      p.sound.forEach((audio) => this.append(audio));
      if (p.sent) this.off(p, true);
    }
  }

  append(audio) {
    this.send({ type: 'input_audio_buffer.append', audio });
  }

  /** @param voice whether the speech detector hears one in it; undefined when nobody says */
  audio(pcm, voice) {
    let t = this.takes.at(-1);
    if (!t || t.ended) {
      this.takes.push((t = { pieces: [], open: null, ring: [], mark: this.mark, heard: 0, run: 0, loud: 0, gap: 0, told: false }));
      this.ear.start();
    }
    this.ear.hear(pcm);
    const loud = this.ear.quietFor === 0;
    t.told ||= voice !== undefined;
    if (voice) t.heard++;
    t.run = voice ? t.run + 1 : 0;
    t.loud = loud ? t.loud + 1 : 0;
    if (!t.open) {
      t.gap++;
      t.ring.push(pcm);
      if (t.ring.length > RING) t.ring.shift();
      // A door is loud as well, but not for long. What has gone by until he is sure is still in the ring.
      if (voice === undefined ? loud : t.run > 1 || t.loud > 3) this.begin(t);
      return;
    }
    const p = t.open;
    this.put(p, pcm);
    if (loud || voice) p.voiced++;
    p.still = voice ? 0 : p.still + 1;
    if (voice || !this.ear.paused || p.voiced < ENOUGH || (t.told && t.heard < VALID)) return;
    if (this.ear.quietFor <= TRAILS || p.still >= 4) this.cut(t); // they may also just have become very soft
  }

  begin(t) {
    const p = (t.open = { sound: [], seconds: 0, text: '', voiced: 0, still: 0, gap: t.gap * BLOCK_MS });
    t.pieces.push(p);
    t.ring.splice(0).forEach((pcm) => this.put(p, pcm));
  }

  put(p, pcm) {
    const audio = Buffer.from(pcm).toString('base64');
    p.sound.push(audio);
    p.seconds += pcm.byteLength / 48000;
    this.append(audio);
  }

  /** This much is said. */
  cut(t) {
    const p = t.open;
    Object.assign(t, { open: null, gap: this.ear.quietFor, run: 0, loud: 0 });
    p.sent = Date.now();
    if (this.ws) this.off(p);
  }

  off(p, again = false) {
    Object.assign(p, { at: Date.now(), again });
    this.waiting.push(p);
    this.send({ type: 'input_audio_buffer.commit' });
    this.emit('seconds', p.seconds, THRIFTY_PER_MINUTE); // what is taken back before that is not written down, and not paid
    p.timer = setTimeout(() => this.emit('trouble', Object.assign(new Error('it takes too long'), { code: 'slow' })), PIECE_MS);
    p.timer.unref?.();
  }

  commit(voiced) {
    let t = this.takes.at(-1);
    if (!t || t.ended) this.takes.push((t = { pieces: [], ring: [], mark: this.mark }));
    if (!t.open && !t.pieces.length && t.ring.length) this.begin(t);
    if (t.open) this.cut(t);
    Object.assign(t, { ended: Date.now(), voiced, ring: [] });
    this.ws?.prod?.(1000);
    if (this.down) this.emit('error', this.down);
    this.expire(t);
    this.check();
  }

  discard() {
    const t = this.takes.at(-1);
    this.send({ type: 'input_audio_buffer.clear' });
    if (t && !t.ended) {
      this.takes.pop();
      // A pause may already have committed part of this recording. Keep
      // its place for late replies, but release the audio and never let a
      // cancelled turn's timeout switch the next one to live transcription.
      for (const p of t.pieces) {
        clearTimeout(p.timer);
        Object.assign(p, { discarded: true, sound: [], text: '' });
      }
    }
    this.emit('partial', '');
  }

  /** Which piece an answer is for. They are told apart by a number that they get in the order in which they were sent. */
  piece(id) {
    const p = this.waiting.find((x) => x.id === id) || this.waiting.find((x) => !x.id);
    if (p) p.id = id;
    return p;
  }

  onEvent(e) {
    if (/^(?:transcription_)?session\.updated$/.test(e.type)) return void (this.unsure = false);
    const what = /^conversation\.item\.input_audio_transcription\.(delta|completed|failed)$/.exec(e.type)?.[1];
    if (e.type === 'input_audio_buffer.committed') return void this.piece(e.item_id);
    if (what) {
      const p = this.piece(e.item_id);
      if (!p) return;
      if (p.discarded) {
        if (what !== 'delta') this.done(p, '');
        return;
      }
      if (what === 'failed') return void this.emit('trouble', friendly(0, e.error?.code, e.error?.message));
      if (what === 'delta') p.text += e.delta;
      else this.done(p, e.transcript || '');
      const t = this.takes.find((x) => x.pieces.includes(p)); // or it was taken back
      if (!t) return;
      if (!t.ended || !t.pieces.every((x) => x.done)) this.emit('partial', joined(t.pieces), !t.open && t.pieces.every((x) => x.done));
      return this.check();
    }
    if (e.type !== 'error') return;
    if (e.error?.code === 'input_audio_buffer_commit_empty') {
      const p = this.waiting.find((x) => !x.id);
      if (p) this.done(p, ''), this.check();
      return;
    }
    const error = friendly(0, e.error?.code, e.error?.message, e.error?.param);
    if (this.cure(e, error)) return;
    this.emit(['auth', 'quota'].includes(error.code) ? 'error' : 'trouble', error);
  }

  done(p, text) {
    clearTimeout(p.timer);
    this.waiting = this.waiting.filter((x) => x !== p);
    if (p.discarded) return;
    Object.assign(p, { done: true, text, sound: [] });
    this.worked = true;
    if (p.again) return;
    this.times.push(Date.now() - p.at);
    if (this.times.length > 8) this.times.shift();
  }

  /** How long a piece usually takes, or null while he can't say. */
  get usual() {
    return this.times.length < SAMPLES ? null : [...this.times].sort((a, b) => a - b)[this.times.length >> 1];
  }

  /** Hands on what is complete, in the order in which it was said. */
  check() {
    for (let t; (t = this.takes[0])?.ended && t.pieces.every((p) => p.done); ) {
      this.takes.shift();
      clearTimeout(t.timer);
      const text = joined(t.pieces);
      if (text) this.emit('heard', text, t.voiced);
      this.emit('final', text, { text, ended: t.ended, voiced: t.voiced, mark: t.mark });
    }
  }

  /** @returns what is not written down, for the other way: what there is of it, and the sound of the rest */
  release() {
    const left = this.takes;
    this.takes = [];
    this.reset();
    this.send({ type: 'input_audio_buffer.clear' });
    return left.map((t) => {
      clearTimeout(t.timer);
      const n = t.pieces.findIndex((p) => !p.done), known = n < 0 ? t.pieces : t.pieces.slice(0, n), rest = n < 0 ? [] : t.pieces.slice(n);
      const sound = [...rest.flatMap((p) => p.sound), ...t.ring.map((pcm) => Buffer.from(pcm).toString('base64'))];
      return { sound, seconds: sound.reduce((s, audio) => s + Buffer.byteLength(audio, 'base64') / 48000, 0), ended: t.ended, voiced: t.voiced, mark: t.mark, before: { text: joined(known), gap: rest[0]?.gap ?? t.gap * BLOCK_MS } };
    });
  }
}

/** Both ways as one. By itself it is the one with live words; `thrifty` says whether the other may be used at all. */
class Listener extends Transcriber {
  constructor(getKey) {
    super(getKey);
    this.pieces = new Pieces(getKey);
    this.pieces.keywords = this.words;
    this.thrifty = () => false; // is that what they want?
    this.lively = () => false; // are the words needed while they are spoken, right now?
    this.refused = false;
    this.only = false; // the live words are refused, so the thrifty way is the only one
    this.onlySince = 0;
    this.restUntil = 0;
    this.now = null; // what is being said: { mark, thrifty }
    this.order = []; // turns that are over: { mark, text, turn }, as both ways may be at work at once
    this.later = []; // to be taken over once nobody speaks
    const { pieces } = this;
    pieces.on('partial', (text, all) => this.emit('partial', text, all));
    pieces.on('heard', (text, voiced) => this.emit('heard', text, voiced));
    pieces.on('final', (text, u) => this.final(text, u));
    pieces.on('seconds', (s, rate) => this.emit('seconds', s, rate));
    pieces.on('lost', () => this.forget());
    pieces.on('error', (e) => this.emit('error', e));
    pieces.on('back', () => this.emit('back'));
    pieces.on('trouble', (e) => this.takeOver(e));
    pieces.on('noted', (line) => this.emit('noted', line));
    this.on('lost', () => (this.order = []));
  }

  // The names to listen for are set from outside, and are for both.
  get keywords() {
    return this.words;
  }

  set keywords(list) {
    this.words = list;
    if (this.pieces) this.pieces.keywords = list;
  }

  configure(about) {
    super.configure(about);
    this.pieces.configure(about);
  }

  /** Is something still being written down? */
  get writing() {
    return this.turns.length > 0 || this.pieces.takes.length > 0;
  }

  /** May the thrifty way be used at the moment? */
  may() {
    if (this.only) return true;
    if (!this.thrifty() || this.refused || Date.now() < this.restUntil) return false;
    if (!(this.pieces.usual > SLOW_MS)) return true;
    this.pieces.times = [];
    this.restUntil = Date.now() + REST_MS;
    return false;
  }

  async start() {
    this.wanted = true;
    const may = this.may(), lines = [];
    if (may) lines.push(this.pieces.start().catch((e) => {
      if (['network', 'auth', 'quota'].includes(e.code) || !this.wanted) throw e;
      return this.takeOver(e);
    }));
    if (!this.only && (!may || this.lively() || this.takes.length)) lines.push(super.start());
    await Promise.all(lines);
  }

  /** The words may be needed at once in a moment, so the line for that had better be there. */
  expect() {
    if (this.wanted && !this.only && this.may()) super.start().catch(() => {}); // it says so once it matters
  }

  audio(pcm, voice) {
    if (!this.now) {
      this.mark = this.pieces.mark = {};
      this.now = { mark: this.mark, thrifty: this.may() && (this.only || !this.lively()) };
    }
    if (this.now.thrifty) return this.pieces.audio(pcm, voice);
    super.audio(pcm);
  }

  commit(voiced) {
    const { now } = this;
    this.now = null;
    if (now) this.order.push({ mark: now.mark });
    now?.thrifty ? this.pieces.commit(voiced) : super.commit(voiced);
    this.catchUp();
  }

  discard() {
    const { now } = this;
    this.now = null;
    now?.thrifty ? this.pieces.discard() : super.discard();
    this.catchUp();
  }

  // --- the live words, where others have been written down before them ---------------
  full(text, u) {
    const { before } = u?.mark || (u && !u.ended && this.now?.mark) || {};
    return before ? join(before.text, text, before.gap) : text;
  }

  partial(text, u) {
    super.partial(this.full(text, u), u);
  }

  revised(text, u) {
    super.revised(meant(this.full(text, u), this.spelling), u);
  }

  /** In the order in which it was said, whichever way it took. */
  final(text, u) {
    const mine = this.order.find((x) => x.mark === u.mark);
    if (!mine) return this.deliver(this.full(text, u), u);
    Object.assign(mine, { text: this.full(text, u), turn: u });
    while (this.order[0]?.turn) {
      const next = this.order.shift();
      this.deliver(next.text, next.turn);
    }
  }

  /** Keep the words from both listening paths before spelling, learned names or
   * corrections. A shortcut may require the complete request in their own words. */
  deliver(text, turn) {
    turn.original = text;
    super.final(meant(text, this.spelling), turn);
  }

  // --- when the thrifty way does not work ----------------------------------------------
  takeOver(why) {
    const { pieces, now } = this;
    if (this.only && !['model_not_found', 'permission'].includes(why.code)) {
      if (why.code === 'slow') return; // there is no other way, so it may take its time
      this.emit('noted', `A piece of speech was not written down: ${reasonOf(why)}`);
      pieces.release(); // half a sentence may mean the opposite, so it is asked for once more
      this.forget();
      return void this.emit('error', Object.assign(new Error('I didn’t catch that. Please say it again.'), { code: 'late' }));
    }
    this.only = false;
    if (!pieces.worked && why.code !== 'slow') this.refused = true; // this account can't have it
    this.restUntil = Date.now() + REST_MS;
    this.emit('noted', `Thrifty listening does not work: ${why.code === 'slow' ? why.message : reasonOf(why)}`);
    this.later.push(...pieces.release());
    if (now?.thrifty) now.thrifty = false;
    this.catchUp(true);
    if (this.refused) pieces.stop();
    return super.start().catch((e) => this.emit('error', e));
  }

  /**
   * The live words are refused, for good and not by chance. What was being said goes the thrifty way, and all that
   * follows: a "stop" then counts at the next short pause and not in the middle of a word, but it counts.
   */
  refusal(error) {
    const { pieces, now } = this, bounced = Date.now() - this.onlySince < REST_MS;
    if (this.refused || bounced || !(this.unsure || ['model_not_found', 'permission'].includes(error.code))) return super.refusal(error);
    this.only = true;
    this.onlySince = Date.now();
    this.emit('noted', `Live listening does not work, so the thrifty way does it all: ${reasonOf(error)}`);
    const { takes, ws } = this;
    this.takes = [];
    this.ws = null;
    this.reset();
    ws?.close();
    for (const t of takes) {
      clearTimeout(t.timer);
      pieces.mark = t.mark;
      t.sound.forEach((audio) => pieces.audio(Buffer.from(audio, 'base64')));
      if (t.ended) pieces.commit(t.voiced);
    }
    if (now) (now.thrifty = true), (pieces.mark = now.mark);
    pieces.start().catch((e) => this.emit('error', e));
  }

  /** @param all when nothing has been said the live way that this could get into */
  catchUp(all = false) {
    if (this.now && !all) return;
    if (this.takes.at(-1) && !this.takes.at(-1).ended) return;
    for (const t of this.later.splice(0)) {
      t.mark.before = t.before;
      if (t.sound.length || !t.ended) this.adopt(t);
      else this.final('', { text: '', mark: t.mark, voiced: t.voiced, ended: t.ended });
    }
  }

  forget() {
    this.order = [];
    this.emit('lost');
  }

  stop() {
    super.stop();
    this.pieces.stop();
    Object.assign(this, { now: null, order: [], later: [] });
  }

  renew() {
    super.renew();
    this.pieces.renew();
  }
}

module.exports = { Listener, Pieces, join, meant, GOES_ON, THRIFTY_PER_MINUTE, LISTEN_PER_MINUTE, SLOW_MS };
