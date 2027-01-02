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
const BATCH = 8; // the thrifty model only starts at commit. Upload along the way in ~12 KB batches.
const ENOUGH = 10; // blocks with a voice, ~320 ms, for a piece of its own. A shorter bit is hard to make out by itself
const VALID = 2; // after the initial three, we can send early. Shorter follow-ups wait for Turns to validate them.
const TRAILS = 8; // blocks for which the speech detector may still hear a voice that has ended
const PIECE_MS = 2500; // a piece that takes longer than this goes the other way
const SLOW_MS = 600, SAMPLES = 4; // when half of the pieces take longer than this, the dear way is worth it
const REST_MS = 10 * 60e3; // until the thrifty way is tried again
const TEMPORARY = new Set(['network', 'rate', 'busy', 'slow']);
const ACCOUNT = new Set(['auth', 'quota', 'region']); // the same key cannot solve these on another model
const BREATH_MS = 380; // a shorter pause is none between two sentences

// The words that go on with a sentence. A piece of its own gets a capital letter and a full stop that nobody meant.
const GOES_ON = /^(?:a|an|the|and|or|but|so|then|to|of|in|on|at|for|from|with|without|by|into|onto|about|as|if|when|because|that|which|who|than|is|are|was|were|will|would|can|could|it|its|my|your|his|her|our|their|this|these|those|me|him|us|them|you|please|also|not|up|down|off|out|over|under|left|right|again|back|now|after|before|until|while|instead|too|one|two|three|percent|minutes?|hours?|seconds?|degrees)\b/i;
const ASKS = new RegExp(`^(?:${VERBS})\\b`, 'i');
const small = (s) => s.charAt(0).toLowerCase() + s.slice(1);

/** The sentence as they meant it: addresses written as such, and "Monday, no, I mean Tuesday" is Tuesday. */
const meant = (text, spelling = (t) => t) => (text ? spelling(mended(spelled(text))) : text);

/** Two pieces of what was said. @param gap how long it was quiet between them, in ms */
function join(a, b, gap = 0) {
  // "… the meeting on Wednesday…" and "…is moved to Thursday": the dots only say that there was a pause.
  if (a && /^\s*(?:\.{2,}|…)\s*\p{L}/u.test(b)) return `${a.replace(/[\s,.…]+$/, '')} ${b.replace(/^[\s.…]+/, '')}`;
  if (!a || !b) return a || b;
  const bare = a.replace(/[\s.…]+$/, ''), over = /[?!]["”’)]*$/.test(bare) && gap >= BREATH_MS;
  if (over) return `${bare} ${b}`;
  const open = bare.replace(/[\s,?!]+$/, '');
  if (GOES_ON.test(b)) return `${/,$/.test(bare) ? bare : open} ${small(b)}`;
  if (/^\p{Ll}/u.test(b) || isUnfinished(a.replace(/[.…]+$/, ''))) return `${open} ${b}`;
  if (gap >= BREATH_MS) return `${bare.replace(/,$/, '')}. ${b}`;
  return ASKS.test(b) || /^no[.!?…]*$/i.test(b) ? `${open}, ${small(b)}` : `${open} ${b}`;
}
const joined = (pieces) => pieces.reduce((text, p) => join(text, p.text.trim(), p.gap), '');

/** A reply can arrive for the middle of a sentence before either end.
 * Replay contiguous gaps separately so we never pay again for known words,
 * and never lose a "not" between two gaps. The shared record holds no PCM. */
function unfinished(t) {
  clearTimeout(t.timer);
  const parts = [], missing = [];
  let run;
  function gap(at) {
    if (run) return run;
    const part = { text: '', gap: at };
    parts.push(part);
    missing.push((run = { part, sound: [] }));
    return run;
  }
  for (const p of t.pieces) {
    if (p.done) {
      parts.push({ text: p.text, gap: p.gap });
      run = null;
    } else {
      const { sound } = gap(p.gap);
      sound.push(...p.sound);
      if (p.pending.length) sound.push(Buffer.concat(p.pending).toString('base64'));
    }
  }
  if (!t.ended) {
    const { sound } = gap(t.gap * BLOCK_MS);
    if (t.ring.length) sound.push(Buffer.concat(t.ring).toString('base64'));
  }
  const { ended, voiced, mark } = t;
  const failed = t.pieces.some((p) => p.empty);
  if (!missing.length || (failed && ended)) return [{ ended, voiced, mark, sound: [], text: failed ? '' : joined(parts) }];
  const group = { parts, mark, voiced, ended, left: missing.length, failed };
  return missing.map(({ part, sound }, i) => ({
    sound,
    ended: ended || (i < missing.length - 1 ? Date.now() : undefined), voiced,
    mark: parts.length > 1 ? { group, part } : mark,
  }));
}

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
      if (p.sent) this.off(p, p.at !== undefined);
    }
  }

  append(audio) {
    this.send({ type: 'input_audio_buffer.append', audio });
  }

  /** @param voice whether the speech detector hears one in it; undefined when nobody says */
  audio(pcm, voice) {
    let t = this.takes.at(-1);
    if (!t || t.ended) {
      this.takes.push((t = { pieces: [], open: null, ring: [], mark: this.mark, heard: 0, loud: 0, gap: 0, told: false }));
      this.ear.start();
    }
    this.ear.hear(pcm);
    const loud = this.ear.quietFor === 0;
    t.told ||= voice !== undefined;
    if (voice) t.heard++;
    t.loud = loud ? t.loud + 1 : 0;
    if (!t.open) {
      t.gap++;
      t.ring.push(pcm);
      if (t.ring.length > RING) t.ring.shift();
      // One hit can be the only part of "no" after the pre-roll. Keep it
      // locally even when it is too soon to send it.
      if (voice === undefined ? loud : voice || t.loud > 3) this.begin(t);
      return;
    }
    const p = t.open;
    p.still = voice ? 0 : p.still + 1;
    // A short word may be followed by seconds of quiet in dictation. Keep
    // its ending and a rolling lead-in for the next word, not the entire gap.
    if (p.still > 4 && this.ear.quietFor > 4) {
      t.ring.push(pcm);
      if (t.ring.length > RING) t.ring.shift();
      return;
    }
    if (t.ring.length) p.pending.push(...t.ring.splice(0));
    p.pending.push(pcm);
    if (loud || voice) p.voiced++;
    // Capture can supply a whole pre-roll before it flags speech. Buffer
    // this locally so that a rejected click never needs an upload or clear.
    if (p.pending.length >= BATCH && (t.heard >= VALID || (!t.told && p.pending.length >= 2 * BATCH))) this.flush(p);
    if (voice || !this.ear.paused || p.voiced < ENOUGH || (t.told && t.heard < VALID)) return;
    if (this.ear.quietFor <= TRAILS || p.still >= 4) this.cut(t); // they may also just have become very soft
  }

  begin(t) {
    const p = (t.open = { sound: [], pending: t.ring.splice(0), seconds: 0, text: '', voiced: 0, still: 0, gap: t.gap * BLOCK_MS });
    t.pieces.push(p);
  }

  flush(p) {
    if (!p.pending.length) return;
    const pcm = Buffer.concat(p.pending), audio = pcm.toString('base64');
    p.pending = [];
    p.sound.push(audio);
    p.seconds += pcm.byteLength / 48000;
    this.append(audio);
  }

  /** This much is said. */
  cut(t) {
    const p = t.open;
    this.flush(p);
    Object.assign(t, { open: null, gap: this.ear.quietFor, loud: 0 });
    p.sent = true;
    this.off(p);
  }

  off(p, again = false) {
    if (!this.send({ type: 'input_audio_buffer.commit' })) return;
    Object.assign(p, { at: Date.now(), again });
    this.waiting.push(p);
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
    if (t && !t.ended) {
      if (t.open?.sound.length) this.send({ type: 'input_audio_buffer.clear' });
      this.takes.pop();
      this.abandon(t);
    }
    this.emit('partial', '');
  }

  clearEnded() {
    for (const t of this.takes) if (t.ended) this.abandon(t);
    super.clearEnded();
  }

  /** A pause may already have committed part of this recording. Keep an
   * unacknowledged piece's place for late replies, but no audio or timer. */
  abandon(t) {
    for (const p of t.pieces) {
      clearTimeout(p.timer);
      Object.assign(p, { discarded: true, sound: [], pending: [], text: '' });
      if (p.id && !p.done) this.done(p, '');
    }
  }

  /** Which piece an answer is for. They are told apart by a number that they get in the order in which they were sent. */
  piece(id) {
    if (!id || this.retired.has(id)) return;
    const p = this.waiting.find((x) => x.id === id) || this.waiting.find((x) => !x.id);
    if (p) p.id = id;
    return p;
  }

  onEvent(e) {
    if (/^(?:transcription_)?session\.updated$/.test(e.type)) return void (this.unsure = false);
    const what = /^conversation\.item\.input_audio_transcription\.(delta|completed|failed)$/.exec(e.type)?.[1];
    if (e.type === 'input_audio_buffer.committed') {
      const p = this.piece(e.item_id);
      if (p?.discarded) this.done(p, '');
      return;
    }
    if (what) {
      const p = this.piece(e.item_id);
      if (!p) return;
      if (p.discarded) {
        if (what !== 'delta') this.done(p, '');
        return;
      }
      if (what === 'failed') return this.refusal(friendly(0, e.error?.code, e.error?.message));
      if (what === 'delta') p.text += e.delta;
      else this.done(p, e.transcript || '');
      const t = this.takes.find((x) => x.pieces.includes(p)); // or it was taken back
      if (!t) return;
      if (t.pieces.some((x) => x.empty)) return this.check();
      // A later piece may finish first. Do not show or act on "send it"
      // while the piece that could say "do not" is still missing.
      const missing = t.pieces.findIndex((x) => !x.done);
      if (missing < 0) {
        if (!t.ended) this.emit('partial', joined(t.pieces), !t.open);
      } else if (t.pieces.indexOf(p) <= missing) this.emit('partial', joined(t.pieces.slice(0, missing + 1)), false);
      return this.check();
    }
    if (e.type !== 'error') return;
    if (e.error?.code === 'input_audio_buffer_commit_empty') {
      const p = this.waiting.find((x) => !x.id);
      if (p) {
        p.empty = true;
        this.done(p, '');
        this.check();
      }
      return;
    }
    const error = friendly(0, e.error?.code, e.error?.message, e.error?.param);
    if (this.cure(e, error)) return;
    this.refusal(error);
  }

  refusal(error) {
    if (!ACCOUNT.has(error.code)) return void this.emit('trouble', error);
    super.refusal(error);
  }

  done(p, text) {
    clearTimeout(p.timer);
    this.retire(p.id);
    this.waiting = this.waiting.filter((x) => x !== p);
    if (p.discarded) return;
    Object.assign(p, { done: true, text, sound: [], empty: !text.trim() });
    if (p.empty) return;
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
      const text = t.pieces.some((p) => p.empty) ? '' : joined(t.pieces);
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
    return left.flatMap(unfinished);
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
    this.on('lost', () => {
      this.clearEnded();
      pieces.clearEnded();
      this.order = [];
      this.later = [];
    });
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
    return !!(this.turns.length || this.takes.length || this.pieces.takes.length || this.later.length);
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
      if (e.code === 'network' || ACCOUNT.has(e.code) || !this.wanted) throw e;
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
    if (!now) return;
    this.now = null;
    this.order.push({ mark: now.mark });
    now.thrifty ? this.pieces.commit(voiced) : super.commit(voiced);
    this.catchUp();
  }

  discard() {
    const { now } = this;
    this.now = null;
    now?.thrifty ? this.pieces.discard() : super.discard();
    this.catchUp();
  }

  // A fragment of a recovered sentence must never trigger early action
  // or be treated as a standalone answer. Wait for all official versions.
  watch(u) {
    if (!u.mark?.group) super.watch(u);
  }

  partial(text, u) {
    if (!u?.mark?.group) super.partial(text, u);
  }

  revised(text, u) {
    super.revised(meant(text, this.spelling), u);
  }

  /** In the order in which it was said, whichever way it took. */
  final(text, u) {
    const { group, part } = u.mark || {};
    if (group) {
      part.text = text;
      if (!text) group.failed = true;
      group.voiced ??= u.voiced;
      if (--group.left) return;
      text = group.failed ? '' : joined(group.parts);
      u = { text, mark: group.mark, voiced: group.voiced, ended: group.ended || u.ended };
    }
    const mine = this.order.find((x) => x.mark === u.mark);
    if (!mine) return this.deliver(text, u);
    Object.assign(mine, { text, turn: u });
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
    if (!pieces.worked && !TEMPORARY.has(why.code)) this.refused = true; // this account can't have it
    this.restUntil = Date.now() + REST_MS;
    pieces.times = [];
    this.emit('noted', `Thrifty listening does not work: ${why.code === 'slow' ? why.message : reasonOf(why)}`);
    this.later.push(...pieces.release());
    if (now?.thrifty) now.thrifty = false;
    this.catchUp(true);
    pieces.disconnect(); // late failures on that socket cannot trigger another takeover
    return super.start().catch((e) => this.emit('error', e));
  }

  /**
   * The live words are refused, for good and not by chance. What was being said goes the thrifty way, and all that
   * follows: a "stop" then counts at the next short pause and not in the middle of a word, but it counts.
   */
  refusal(error) {
    const { pieces, now } = this, bounced = Date.now() - this.onlySince < REST_MS;
    if (ACCOUNT.has(error.code) || TEMPORARY.has(error.code)) return super.refusal(error);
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
    let late = false;
    for (const t of this.later.splice(0)) {
      // Waiting for the live line to finish another sentence can outlast
      // the replay window. Settle only the old turn, keeping the new one.
      if (t.ended && Date.now() - t.ended > LATE_MS) {
        late = true;
        this.final('', { text: '', mark: t.mark, voiced: t.voiced, ended: t.ended });
      } else if (t.sound.length || !t.ended) this.adopt(t);
      else this.final(t.text, { text: t.text, mark: t.mark, voiced: t.voiced, ended: t.ended });
    }
    if (late) this.emit('error', Object.assign(new Error('I didn’t catch that. Please say it again.'), { code: 'late' }));
  }

  forget() {
    this.order = [];
    this.emit('lost');
  }

  cancel(options) {
    super.cancel(options);
    this.pieces.cancel(options);
    Object.assign(this, { now: null, order: [], later: [] });
  }

  stop() {
    super.stop();
    this.pieces.stop();
    Object.assign(this, { now: null, order: [], later: [], only: false, onlySince: 0, refused: false, restUntil: 0 });
    Object.assign(this.pieces, { worked: false, times: [] });
  }

  renew() {
    super.renew();
    this.pieces.renew();
  }
}

module.exports = { Listener, Pieces, join, meant, GOES_ON, THRIFTY_PER_MINUTE, LISTEN_PER_MINUTE, SLOW_MS };
