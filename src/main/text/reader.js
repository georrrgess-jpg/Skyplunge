'use strict';
// Reads a text aloud, word for word and without the model: a few sentences at a time, so that it
// starts at once and a stop costs nothing but the sentence he is in. When somebody speaks he falls
// silent, as always; was it only a cough, he goes on by himself with the sentence he was in.

const { lines } = require('./spoken');

const FIRST = 170, PIECE = 300, LONGEST = 460; // letters
const AHEAD_MS = 2600; // the next piece is made this long before the last one is over
const LOOK_MS = 90;
const A_LETTER_MS = 62; // about so long takes a letter, until it is known better
const JUST_MS = 900; // "say that again" this early in a sentence means the one before
const PACES = [0.7, 0.85, 1, 1.17, 1.35]; // times his usual speed
const KEPT_MS = 10 * 60e3; // so long "go on" finds the place again

/** Cuts a long sentence where one would breathe. */
function breaths(sentence, most) {
  const out = [];
  let rest = sentence.trim();
  while (rest.length > most) {
    const part = rest.slice(0, most);
    const at = Math.max(part.lastIndexOf('; '), part.lastIndexOf(', '), part.lastIndexOf(': '), part.lastIndexOf(' – '), part.lastIndexOf(' - '));
    const cut = at > most * 0.4 ? at + 1 : part.lastIndexOf(' ') > 0 ? part.lastIndexOf(' ') : most;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

/** What is read one after the other, each no longer than a breath or two: [{ say, show, block }], see spoken.js. */
function steps(text) {
  return lines(text).flatMap((l, k) => {
    const parts = breaths(l.say, k ? LONGEST : FIRST * 1.5);
    return parts.map((say) => ({ ...l, say, show: parts.length > 1 ? say : l.show }));
  });
}

/** As many of them as go in one piece from the one at `i` on. A paragraph begins a piece of its own, unless what came before is very short. */
function piece(all, i) {
  let n = 1, say = all[i].say;
  const room = i ? PIECE : FIRST;
  for (let next; (next = all[i + n]) && say.length + next.say.length < room && (next.block === all[i + n - 1].block || say.length < 60); n++) {
    if (next.block !== all[i + n - 1].block && !/[.!?:;,…]["”’)]*$/.test(say)) say += '.';
    say += ` ${next.say}`;
  }
  return { i, n, say, show: all.slice(i, i + n).map((x) => x.show).join(' ') };
}

/** @returns the pieces to read, the first one short */
function pieces(text) {
  const all = steps(text), out = [];
  for (let i = 0; i < all.length; ) {
    const p = piece(all, i);
    out.push(p.say);
    i += p.n;
  }
  return out;
}

class Reader {
  /** @param deps { speaker, talk, agent, settings, now } */
  constructor(deps) {
    Object.assign(this, { now: Date.now }, deps);
    this.state = 'off'; // 'on', 'held' while somebody speaks, 'paused'
    this.all = [];
    this.i = 0; // the sentence that goes next
    this.into = 0; // ms of it that were heard before he fell silent
    this.pace = PACES.indexOf(1);
    const { talk, agent } = this;
    talk.on('hearing', (on) => (on ? this.hold() : this.cough()));
    talk.on('transcript', ({ text, final }) => {
      if (!final || this.state !== 'held') return;
      if (text) (this.words = true), this.heard++; // they mean something; whoever takes it decides
      else setTimeout(() => this.state === 'held' && this.resume(), 60);
    });
    // It was not for him after all.
    agent.on('finished', () => this.state === 'held' && agent.ended?.op === 'ignore' && this.resume());
    for (const e of ['stopped', 'hushed']) talk.on(e, () => this.stop());
    talk.on('state', ({ state }) => state === 'off' && this.stop());
    // Something else had to be said, such as a reminder: afterwards on with the same sentence.
    this.speaker.on('silence', () => this.state === 'on' && !this.mine && (this.i = this.at()));
  }

  /** Whether he is in the middle of it, or has only just stopped. */
  get active() {
    return this.state !== 'off';
  }

  /** Whether "again" or "next" can only be about this: he is reading, or was until this very sentence. */
  get fresh() {
    return this.state === 'on' || (this.state === 'held' && this.heard < 2);
  }

  get kept() {
    return !this.active && this.i < this.all.length && this.now() - this.stoppedAt < KEPT_MS;
  }

  begin(text) {
    this.stop();
    this.all = steps(text);
    this.i = this.into = 0;
    if (!this.all.length) return false;
    this.go();
    return true;
  }

  go() {
    this.state = 'on';
    this.begins = []; // when each piece is heard
    this.first = true;
    this.words = false;
    this.talk.setState?.('ready');
    clearInterval(this.timer);
    this.timer = setInterval(() => this.feed(), LOOK_MS);
    this.feed();
  }

  /** The sentence that is being heard now, and `into` how long already. Of a piece with several, by how many letters of it are over. */
  at() {
    const now = this.now(), k = this.begins.findLastIndex((b) => b.at <= now), b = this.begins[Math.max(0, k)];
    this.into = 0;
    if (!b) return this.i;
    if (k < 0) return b.i;
    const left = k === this.begins.length - 1 ? this.speaker.left() : 0, letters = b.say.length;
    const end = this.begins[k + 1]?.at ?? (Number.isFinite(left) && left > 0 ? now + left : b.at + (letters * A_LETTER_MS) / PACES[this.pace]);
    const a = Math.max(1, end - b.at) / letters; // ms for a letter
    let over = Math.max(0, now - b.at - 150) / a, i = b.i;
    for (; i < b.i + b.n - 1 && over >= this.all[i].say.length + 1; i++) over -= this.all[i].say.length + 1;
    this.into = over * a;
    return i;
  }

  feed() {
    if (this.state !== 'on') return;
    const { speaker } = this, left = this.first ? 0 : speaker.left();
    if (left === Infinity) return;
    // What could not be known when it was handed over: when it begins.
    const next = this.begins.at(-1);
    if (next && !next.shown) {
      next.shown = true;
      this.show(next);
    }
    if (left > AHEAD_MS) return;
    if (this.i >= this.all.length) {
      if (!left) this.over();
      return;
    }
    const mode = speaker.mode(), wanted = this.settings.get('voice');
    const p = piece(this.all, this.i), tempo = PACES[this.pace];
    this.begins.push({ ...p, at: this.now() + left });
    this.mine = true;
    speaker.say(p.say, { more: !this.first, as: mode === 'off' ? (wanted === 'windows' ? 'windows' : 'natural') : '', ...(tempo === 1 ? {} : { tempo }) });
    this.mine = false;
    this.first = false;
    this.i += p.n;
  }

  /** The words come up on the bar as they are heard. */
  show(b) {
    const text = b.show, wait = Math.max(0, b.at - this.now());
    setTimeout(() => this.state === 'on' && this.begins.findLast((x) => x.at <= this.now() + 5) === b && this.talk.emit('caption', { kind: 'done', text, voice: '', mood: 'happy' }), wait + 5);
  }

  hush() {
    clearInterval(this.timer);
    this.mine = true;
    this.speaker.stop();
    this.mine = false;
  }

  /** Somebody speaks. */
  hold() {
    if (this.state !== 'on') return;
    this.i = this.at();
    this.state = 'held';
    this.words = false;
    this.heard = 0;
    this.hush();
  }

  /** Nothing was said after all. */
  cough() {
    setTimeout(() => this.state === 'held' && !this.words && !this.talk.speaking && !this.talk.spoken.length && !this.talk.held && this.resume(), 80);
  }

  pause() {
    if (this.state === 'on') this.i = this.at();
    if (!this.active) return false;
    this.state = 'paused';
    this.hush();
    return true;
  }

  resume(i = this.i) {
    if (i >= this.all.length) return false;
    this.i = Math.max(0, i);
    this.go();
    return true;
  }

  stop() {
    if (!this.active) return false;
    if (this.state === 'on') this.i = this.at();
    this.state = 'off';
    this.stoppedAt = this.now();
    this.hush();
    return true;
  }

  over() {
    clearInterval(this.timer);
    this.state = 'off';
    this.all = [];
    this.begins = [];
    this.i = 0;
  }

  /** Another speed, from the sentence he is in. @param afresh counted from his usual one */
  hurry(what, afresh = false) {
    const usual = PACES.indexOf(1), from = afresh ? usual : this.pace;
    this.pace = what === 'normal' ? usual : Math.max(0, Math.min(PACES.length - 1, from + (what === 'faster' ? 1 : -1)));
  }

  /** @param what one of those of `onReading` in wishes.js  @returns whether there was something to do */
  act(what) {
    const here = this.state === 'on' ? this.at() : this.i, block = this.all[here]?.block, first = this.all.findIndex((x) => x.block === block);
    if (what === 'pause') return this.pause();
    if (what === 'stop') return this.stop();
    if (what === 'on') return this.state === 'on' ? true : this.resume();
    if (['faster', 'slower', 'normal'].includes(what)) {
      this.hurry(what);
      if (this.state === 'paused') return true;
    }
    const to = {
      back: this.into < JUST_MS && this.into > 0 ? here - 1 : here, earlier: here - 1, start: 0, skip: here + 1,
      'last paragraph': here > first ? first : this.all.findIndex((x) => x.block === this.all[Math.max(0, first - 1)]?.block),
      'next paragraph': this.all.findIndex((x) => x.block > block),
    }[what] ?? here;
    this.hush();
    return (to >= 0 && this.resume(Math.max(0, to))) || (this.over(), true);
  }

  close() {
    clearInterval(this.timer);
  }
}

module.exports = { Reader, pieces };
