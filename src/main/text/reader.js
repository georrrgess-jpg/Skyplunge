'use strict';
// Reads a text aloud, word for word and without the model: a few sentences at a time, so that it
// starts at once and a stop costs nothing but the sentence he is in. When somebody speaks he falls
// silent, as always; was it only a cough, he goes on by himself with the sentence he was in.

const FIRST = 170, PIECE = 300, LONGEST = 460; // letters
const AHEAD_MS = 2600; // the next piece is made this long before the last one is over
const LOOK_MS = 90;
const KEPT_MS = 10 * 60e3; // so long "go on" finds the place again

/** What a voice can say of a text: its words, with marks and addresses left to `speakable`. */
const clean = (text) => String(text)
  .replace(/\r\n?/g, '\n')
  .replace(/^[ \t]*(?:[-*•◦▪·–]|#{1,6})[ \t]+/gm, '')
  .replace(/^[ \t]*[-=_*]{3,}[ \t]*$/gm, '')
  .replace(/\[([^\]]+)\]\(https?:[^)]+\)/g, '$1');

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

/** @returns the pieces to read, the first one short */
function pieces(text) {
  const out = [];
  const seg = new Intl.Segmenter(undefined, { granularity: 'sentence' });
  for (const paragraph of clean(text).split(/\n+/)) {
    let fresh = true; // a paragraph begins a piece of its own, unless what came before is very short
    for (const { segment } of seg.segment(paragraph.trim())) {
      for (let s of breaths(segment, out.length ? LONGEST : FIRST * 1.5)) {
        if (!/[\p{L}\p{N}]/u.test(s)) continue;
        // A heading or a line of a list has no full stop, and would run into the next.
        if (fresh && out.length && !/[.!?:;,…]["”’)]*$/.test(out.at(-1))) out[out.length - 1] += '.';
        const last = out.at(-1), room = out.length === 1 ? FIRST : PIECE;
        if (last && last.length + s.length < room && (!fresh || last.length < 60)) out[out.length - 1] = `${last} ${s}`;
        else out.push(s);
        fresh = false;
      }
    }
  }
  return out;
}

class Reader {
  /** @param deps { speaker, talk, agent, settings, now } */
  constructor(deps) {
    Object.assign(this, { now: Date.now }, deps);
    this.state = 'off'; // 'on', 'held' while somebody speaks, 'paused'
    this.all = [];
    this.i = 0; // the piece that goes next
    const { talk, agent } = this;
    talk.on('hearing', (on) => (on ? this.hold() : this.cough()));
    talk.on('transcript', ({ text, final }) => {
      if (!final || this.state !== 'held') return;
      if (text) (this.words = true), this.heard++; // they mean something; whoever takes it decides
      else setTimeout(() => this.state === 'held' && this.resume(), 60);
    });
    // It was not for him after all.
    agent.on('finished', () => this.state === 'held' && agent.ended?.op === 'ignore' && this.resume());
    talk.on('stopped', () => this.stop());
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
    this.all = pieces(text);
    this.i = 0;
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

  /** The one that is being heard now. */
  at() {
    const now = this.now();
    const heard = this.begins.filter((b) => b.at <= now);
    return heard.length ? heard.at(-1).i : this.begins[0]?.i ?? this.i;
  }

  feed() {
    if (this.state !== 'on') return;
    const { speaker } = this, left = this.first ? 0 : speaker.left();
    if (left === Infinity) return;
    // What could not be known when it was handed over: when it begins.
    const next = this.begins.at(-1);
    if (next && !next.shown) {
      next.shown = true;
      this.show(next.i);
    }
    if (left > AHEAD_MS) return;
    if (this.i >= this.all.length) {
      if (!left) this.over();
      return;
    }
    const mode = speaker.mode(), wanted = this.settings.get('voice');
    this.begins.push({ i: this.i, at: this.now() + left });
    this.mine = true;
    speaker.say(this.all[this.i], { more: !this.first, as: mode === 'off' ? (wanted === 'windows' ? 'windows' : 'natural') : '' });
    this.mine = false;
    this.first = false;
    this.i++;
  }

  /** The words come up on the bar as they are heard. */
  show(i) {
    const text = this.all[i], wait = Math.max(0, (this.begins.find((b) => b.i === i)?.at || 0) - this.now());
    setTimeout(() => this.state === 'on' && this.at() === i && this.talk.emit('caption', { kind: 'done', text, voice: '', mood: 'happy' }), wait + 5);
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
    this.i = 0;
  }

  /** @param what one of 'pause', 'stop', 'on', 'back', 'start', 'skip'  @returns whether there was something to do */
  act(what) {
    const here = this.state === 'on' ? this.at() : this.i;
    if (what === 'pause') return this.pause();
    if (what === 'stop') return this.stop();
    if (what === 'on') return this.state === 'on' ? true : this.resume();
    this.hush();
    if (what === 'back') return this.resume(here);
    if (what === 'start') return this.resume(0);
    return this.resume(here + 1) || (this.over(), true);
  }

  close() {
    clearInterval(this.timer);
  }
}

module.exports = { Reader, pieces };
