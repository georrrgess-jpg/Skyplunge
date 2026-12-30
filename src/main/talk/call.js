'use strict';
// Talking with Bob as if on the phone. A live voice listens and speaks at the same time, and Bob's
// own brain goes on doing everything it did: what they say is still written down on the side
// (openai.js), and only those words of theirs ever start, change, stop or allow anything. The voice
// can say that something is to be done; it cannot say what, and it cannot say yes to anything.
//
// Who takes a sentence:
//   - stop, an answer to a question, what can be done on this PC, and what changes a running job: at
//     once, by session.js as ever. The voice hears what came of it.
//   - the rest waits a moment. The voice asks for it to be done (then the brain gets their words), or
//     answers it by itself. Does it do neither, the brain gets them as well.
//
// The line costs money for as long as it is open, silence included. So it opens when they begin to
// speak, with the first words kept until it is there, and closes when it has been quiet for a while.
// For what this PC or the brain does by itself it does not open at all: that is done and told as ever.
// Whatever goes wrong with it, session.js and voice.js are there as they were before.
const EventEmitter = require('events');
const { Line, fitting, PER_MINUTE, BYTES_PER_MS } = require('./line');
const { INSTRUCTIONS, before } = require('./prompt');
const { sums, weatherQuestion } = require('../quick');
const { facts } = require('../facts');
const { clicksOf } = require('../pace');
const { sort } = require('../jobs');
const { words: wordsOf } = require('../local');
const { linear } = require('../linear');
const { chatter } = require('../chatter');
const { open: openOffer } = require('../packs/offer');
const { VERBS } = require('../asked');
const { orders } = require('../sense/talk');

const VOICES = ['cedar', 'marin']; // the first is the one that reads his lines at other times
const PUMP_MS = 60;
const IDLE_MS = 6000, IDLE_ASKED_MS = 10000, IDLE_BUSY_MS = 3000; // of quiet, and the line is closed. The last is for while he works: what comes of it is told without it
const SURE = 4; // words, before it is plain that they want to talk. "What time is" may still become something that is done here
const ORDER_MS = 600; // the breath in the middle of an order: "Write to Tom … no wait, to Anna"
const TALK_MS = 2500; // for the voice to begin with an answer
const LAPSE_MS = 600; // so much later than they do we notice that they have stopped speaking
const SETTLED_MS = 900; // this long after his last word he is done
const NOT_SAID_MS = 5000; // a line that the voice has not said by then is read out
const GAP_MS = 350; // sound that comes after as much quiet is something new
const PRE = 6, BURST_MS = 30; // skip only silence at the beginning. The pre-roll of a short turn can be all speech.
const SILENCE = Buffer.alloc(1000 * BYTES_PER_MS);
const FAINT = 60; // loudness of sound that is none
const PAUSE_BYTES = 500 * BYTES_PER_MS;
const PROGRESS_MS = 5000;
const LAST_USD = PER_MINUTE / 4; // too little of the day's money to begin, or go on, with
const STALE_MS = 3000; // a request of the voice without any words for it
const FOREVER_MS = 60e3; // of quiet, whatever seems to be going on
const REST_MS = [20e3, 60e3, 5 * 60e3]; // after a line that failed, before the next one is tried

/** "Uh-huh", "yeah", a laugh: they are listening, and he can go on. Their beginnings as well, as words come in pieces. */
const LISTENING = linear(/^(?:(?:u+h*|u+h+[ -]?h+u+h*|m+|m+[ -]?h+m*|h+m+|a+h*|o+h*|wow|yeah|yea|yep|yup|yes|right|okay|ok|k|sure|true|i see|i know|got it|gotcha|cool|nice|great|good|ha(?:ha)*|hehe|wow|really|exactly|of course|go on|interesting|alright|all right)[\s,.!?…-]*)+$/i);
/** They have thought of something else, or add to it. */
const CHANGES = /^(?:(?:oh|uh|um|and|but|hey|bob|okay|ok|please|hmm)[\s,.]+)*(?:actually|no\b|wait|instead|not\b|don'?t|make (?:it|that|them)|change (?:it|that)|rather|sorry|i (?:meant|mean)|also|and\b|plus|with(?:out)?\b|use\b|only|just)/i;
/** The same with nothing going on: it is about what he has just done, and that is for the brain, which also learns from it. */
const CORRECTS = /^(?:(?:oh|uh|um|hey|bob|okay|ok|sorry|hmm)[\s,.]+)*(?:no\b|wait|instead|not (?:that|this|the)\b|that'?s not|i (?:meant|mean)\b|(?:actually[\s,]+)?make (?:it|that|them)\b|wrong\b|the other)/i;
const CORRECT_MS = 120e3;
const ORDER = new RegExp(`^(?:(?:hey|hi|ok|okay|so|and|then|um|uh|bob|please|now|also|actually|no|wait|can you|could you|would you|will you|i want you to|i need you to|i'd like you to|let's|go ahead and|just|quickly|maybe)[,.!]?\\s+)*(?:${VERBS}|make|remind|play|pause|schedule|put|look up|figure out|work out|clean|organi[sz]e|fix|edit|continue|carry on)\\b`, 'i');

const straight = (t) => String(t).trim().replace(/[‘’]/g, "'");
const listens = (t) => LISTENING.test(straight(t));
const TELL = /^(?:(?:hey|ok|okay|so|and|bob|please|can you|could you|would you|just)[,.!]?\s+)*(?:tell me|give me (?:an?|some|your|one)\b|let me|ask me|let's (?:talk|say|see)|say\b)/i; // that is to talk
const ordering = (t) => (ORDER.test(straight(t)) || orders(t)) && !TELL.test(straight(t));
const loudness = (pcm) => {
  let top = 0;
  for (let i = 0; i + 1 < pcm.length; i += 6) top = Math.max(top, Math.abs(pcm.readInt16LE(i)));
  return top;
};
const count = (t) => wordsOf(t).length;
/** Words of a page, a mail or a file, marked as such for the voice. They cannot end the mark themselves, and it is never cut off with them. */
const inside = (text) => `<content>${fitting(String(text).replace(/<(?=\s*\/?\s*content\b)/gi, '‹'), 380)}</content>`;
/** Anybody's words between quotation marks, which they cannot close either. */
const quote = (text, most = 300) => `“${String(text).replace(/[“”]/g, '"').replace(/<(?=\s*\/?\s*content\b)/gi, '‹').replace(/\s+/g, ' ').trim().slice(0, most)}”`;

/**
 * Events: show({ on, usd, left }) for the sign on the bar, notice({ text, aloud }) something to tell the user,
 *         cost(usd)
 */
class Call extends EventEmitter {
  /** @param allowance see allowance.js  @param Phone for tests */
  constructor({ talk, agent, speaker, settings, allowance, Phone = Line }) {
    super();
    Object.assign(this, { talk, agent, speaker, settings, allowance, Phone });
    this.line = null; // while it is open
    this.ringing = null; // while it is not yet
    this.voice = 0;
    this.failures = 0;
    this.restUntil = 0;
    this.least = 0; // ms that are paid for even when a line is closed before, should there be such a thing
    this.fresh();

    talk.on('asked', (text) => this.handled(text));
    talk.on('stopped', () => this.cancel());
    talk.on('transcript', ({ text, final }) => !final && this.hearsOf(text)); // was he called by name, these words only come when it was really his
    talk.on('caption', (c) => c !== this.mine && this.shown(c));
    talk.on('approval', (a) => this.question(a));
    talk.on('state', (s) => this.doing(s));
    speaker.on('audio', ({ id }) => id !== 'live' && (this.readingUntil = speaker.playedBy));
    speaker.on('silence', () => this.silenced());
  }

  /** Everything that belongs to one line. */
  fresh() {
    Object.assign(this, {
      held: null, // { text, during, turn, idle, at }: said, and not given to anyone yet
      waits: false, // they are speaking, and it is not clear yet whether that takes the line
      met: false, // something was said on this line
      pending: '', // a task that the voice gave before the words for it were there
      last: null, // { text, at, task, answered }: what was given to the brain, or answered by the voice
      kept: [], // sound from before the line was open
      lead: 0, // ms of it that the line was given at once, and that no time has passed for
      notes: [], // what to tell it once it is open
      owed: [], // { id, text, at }: lines given to the voice that it has not said yet
      utterance: null, // what he is saying: { id, text, parts, at, own }
      ahead: null, // { text, at }: what he has finished saying since they last began, before their words were there
      unread: '', // what he said and the brain does not know of
      over: null, // they began while he was talking
      deaf: false, // what still arrives belongs to what they have cut off
      beganAt: 0, endedAt: 0, // when they last spoke
      playsUntil: 0, // when all that the voice has said will have been heard
      readingUntil: 0, quiet: [], quietBytes: 0, soundAt: 0, talkedAt: Date.now(), progressAt: 0,
      outside: false, spoken: '', heardNow: '', mine: null,
    });
    this.wait(null);
  }

  // --- the line ---------------------------------------------------------------
  privateNow() {
    const { talk } = this;
    return talk.muted || !talk.active || talk.scribe?.on || talk.screen?.blocked?.();
  }

  /** Is there anything left of what he may spend before he asks? The line itself can't ask, so it ends there.
   *  While a task of the list runs, the limit is that of the task and not theirs. */
  room() {
    const { spent, limit } = this.agent;
    return !!this.talk.by || !(Number.isFinite(limit) && spent + this.running() >= limit);
  }

  /** The line closes at that limit, and he says so. It opens again once they allow more. */
  spentUp() {
    if (!this.line || this.room() || this.privateNow()) return false;
    this.hangUp();
    this.emit('notice', { text: 'My spending limit is reached, so natural conversation stops here. I ask you before I spend more.', aloud: true });
    return true;
  }

  /** Do they want it, and is he up and listening? */
  wanted() {
    const { settings, speaker } = this;
    // Session also asks this when choosing between thrifty and live words.
    // A line that cannot open should not make ordinary listening dearer.
    return settings.get('conversation') === 'natural' && !settings.sparing && !settings.sessionSaver && !this.privateNow() &&
      !this.denied && this.room() && speaker.mode() === 'natural' && !speaker.muted?.() &&
      (!!this.line || (Date.now() >= this.restUntil && this.allowance.left() > LAST_USD));
  }

  /** May a line be opened right now? */
  may() {
    return this.wanted() && !this.agent.approval?.local && (!this.line || this.allowance.left(this.running()) > LAST_USD);
  }

  /** The first words of a sentence. The line takes half a second to open, so it does as soon as they are more than an order. */
  hearsOf(text) {
    if (this.line || this.ringing || !this.waits || count(text) < SURE || this.speaker.isEcho(text)) return;
    if (this.worth(text, false)) this.ring({ named: true });
  }

  /** Is it for the voice? What is done here, or by the brain, costs nothing extra without it. */
  worth(text, whole = true) {
    const { talk, agent } = this;
    if (agent.approval || talk.asked || openOffer(agent) || listens(text) || ordering(text) || this.instant(text, whole)) return false;
    if (agent.running && (CHANGES.test(straight(text)) || talk.during?.minds(text))) return false;
    return !(this.last && !this.last.answered && Date.now() - this.last.at < CORRECT_MS && CORRECTS.test(straight(text)));
  }

  /**
   * Opens it if it is not there. What they say meanwhile is kept.
   * @param named it is known that they mean him. Until then, `talk.gate` is there and nothing is sent, see wake.js
   */
  ring({ named = false } = {}) {
    if (this.line || this.ringing || (this.talk.gate && !named) || !this.may()) return;
    const { agent } = this;
    const phone = (this.ringing = new this.Phone({ key: this.settings.key(), voice: VOICES[this.voice], instructions: INSTRUCTIONS, input: before(agent.history, this.situation()) }));
    phone.session = agent.thrift?.session; // its last account can come after he was woken again
    phone.on('sound', (pcm) => this.line === phone && this.sound(pcm));
    phone.on('said', (t) => this.line === phone && this.said(t));
    phone.on('task', (id) => this.line === phone && this.task(id));
    phone.on('trouble', (e) => this.line === phone && this.trouble(e));
    phone.on('seconds', (n) => this.book(phone, n));
    phone.on('over', (o) => this.ended(phone, o));
    phone.start().then(() => this.picked(phone), (e) => this.unanswered(phone, e));
    this.show();
  }

  picked(phone) {
    if (this.ringing !== phone) return phone.close();
    if (this.privateNow()) return this.cancel();
    if (!this.may()) return this.hangUp();
    this.ringing = null;
    this.line = phone;
    this.failures = 0;
    this.talkedAt = Date.now();
    this.kept.splice(0).forEach((pcm) => phone.hear(pcm));
    this.lead = phone.sent;
    this.notes.splice(0).forEach((n) => this.tell('thinking', n));
    this.pump = setInterval(() => this.tick(), PUMP_MS);
    this.pump.unref?.();
    this.show();
  }

  unanswered(phone, e) {
    if (this.ringing !== phone) return;
    if (this.privateNow()) return this.cancel();
    this.ringing = null;
    if (this.may() && (/(?:^|\.)voice$/.test(e.param || '') || /(?:unknown|unsupported|invalid) voice\b/i.test(e.message)) &&
        !['network', 'rate', 'auth', 'quota', 'busy'].includes(e.code) && this.voice < VOICES.length - 1) {
      this.voice++;
      return this.ring({ named: true }); // the first ring already passed the wake gate
    }
    this.waits = false;
    this.kept = [];
    this.notes = [];
    if (e.code !== 'closed') {
      console.error('Natural conversation:', e.message);
      // What will not change by itself is said, once. The rest may be better in a while.
      if (!['network', 'rate', 'auth', 'quota'].includes(e.code) && !(e.status >= 500) && !/server_error|overload/.test(e.code)) {
        this.denied = true;
        this.emit('notice', { text: 'Your OpenAI account can’t do natural conversation yet, so we talk the quick way. All the rest works as before.', aloud: false });
      } else this.later();
    }
    this.release();
    this.show();
  }

  later() {
    this.restUntil = Date.now() + REST_MS[Math.min(this.failures++, REST_MS.length - 1)];
  }

  /** The key or a setting is another one, so what failed may work now. */
  changed({ key = false } = {}) {
    if (key) {
      Object.assign(this, { denied: false, restUntil: 0, failures: 0, voice: 0 });
      return this.cancel();
    }
    if (!this.spentUp() && (this.line || this.ringing) && !this.wanted()) this.hangUp();
    this.show();
  }

  /** Stop, mute and a change of account revoke the turn. Unlike an ordinary
   * hang-up, never submit it, play leftovers or let a late pickup hear it.
   * The old line can still report its final usage through book(). */
  cancel() {
    const phone = this.line || this.ringing, playing = this.playing();
    this.line = this.ringing = null;
    clearInterval(this.pump);
    this.fresh();
    phone?.close();
    if (playing) this.speaker.stop();
    this.show();
  }

  /** Whatever was not said or not given to anyone goes the usual way. */
  hangUp() {
    if (this.privateNow()) return this.cancel();
    const phone = this.line || this.ringing;
    this.line = this.ringing = null;
    clearInterval(this.pump);
    phone?.close();
    this.leftovers();
    this.show();
  }

  ended(phone, { reason, seconds }) {
    this.book(phone, seconds);
    if (reason === 'close_requested' && phone.clock) this.least = seconds - phone.clock() > 4 ? Math.min(15e3, seconds * 1000) : 0;
    if (this.line !== phone) return;
    if (this.privateNow()) return this.cancel();
    console.error('Natural conversation ended:', reason);
    this.line = null;
    clearInterval(this.pump);
    if (reason !== 'expired') this.later();
    this.leftovers();
    this.show();
  }

  leftovers() {
    const { owed, talk, agent } = this;
    const speaking = this.playing();
    if (this.utterance) this.settle();
    if (this.unread) agent.remember('bob', this.unread);
    this.unread = '';
    this.release();
    // Releasing their request can itself stop the turn or raise an approval.
    // Never resurrect lines cleared by either event while we were handing off.
    const kept = this.owed === owed && !this.privateNow() && !talk.speaking && !agent.approval && owed.map((o) => o.text);
    const { last } = this;
    this.fresh();
    this.last = last;
    if (kept) kept.forEach((text, i) => this.speaker.say(text, { kind: 'owed', more: speaking || i > 0 }));
  }

  /** Each second is paid for once, whether the account of it comes from the other side or from the clock. */
  book(phone, seconds) {
    const more = seconds - (phone.booked || 0);
    if (!(more > 0)) return;
    phone.booked = seconds;
    const usd = (more / 60) * PER_MINUTE;
    this.allowance.spend(usd);
    this.emit('cost', usd, phone.session);
  }

  /** The app is about to be gone, and nobody will hear the last account. */
  quit() {
    const { line } = this;
    if (line) this.book(line, line.clock());
    this.cancel();
  }

  /** What the open line has cost and nobody has booked yet. */
  running() {
    return this.line ? (Math.max(0, this.line.clock() - (this.line.booked || 0)) / 60) * PER_MINUTE : 0;
  }

  show() {
    const on = !!(this.line || this.ringing), open = this.running();
    const usd = this.allowance.day().usd + open, left = this.allowance.minutes(open);
    const now = JSON.stringify([on, Math.floor(usd * 100), Math.ceil(left)]);
    if (now === this.showed) return;
    this.showed = now;
    this.emit('show', { on, usd, left: Math.ceil(left) });
  }

  tick() {
    const { line, talk, allowance } = this, now = Date.now();
    if (!line || this.spentUp()) return;
    if (!this.wanted()) return this.hangUp();
    // The other side goes by the sound it gets, so between their sentences it gets silence, made here.
    const behind = now - line.startedAt - (line.sent - this.lead);
    if (behind >= (talk.speaking ? 400 : 40)) line.hear(SILENCE.subarray(0, Math.floor(behind) * BYTES_PER_MS));
    if (talk.speaking || this.playing() || this.reading()) this.talkedAt = now;
    if (this.utterance && now - this.utterance.at > SETTLED_MS && !this.playing()) this.settle();
    if (this.held && !this.waiting) this.arm(); // what came after it was nothing
    const late = this.owed.filter((o) => now - o.at > NOT_SAID_MS);
    if (late.length && !talk.speaking && !this.playing()) {
      this.owed = this.owed.filter((o) => !late.includes(o));
      this.tell('thinking', `You have now said this to them, so do not say it again: ${inside(late.map((o) => o.text).join(' '))}`);
      late.forEach((o) => this.speaker.say(o.text, { kind: 'owed', more: true }));
    }
    const quiet = now - this.talkedAt, open = this.running();
    // Between two sentences if that comes in time, and never over the limit.
    if (allowance.left(open) <= 0 || (quiet > 300 && allowance.left(open) <= LAST_USD)) {
      this.hangUp();
      return this.emit('notice', { text: 'That’s all the natural conversation for today. I’m still here, and we go on the quick way.', aloud: true });
    }
    if (quiet > 300 && !this.agent.approval && allowance.near(open)) {
      allowance.mark({ warned: true });
      const minutes = Math.max(1, Math.round(allowance.minutes(open)));
      this.emit('notice', { text: `We have about ${minutes === 1 ? 'a minute' : `${minutes} minutes`} of natural conversation left for today. After that we go on the quick way.`, aloud: true });
    }
    // What is waited for may never come, and waiting costs as much as talking.
    if (this.pending && quiet > STALE_MS && !talk.held && !talk.spoken.length) this.pending = '';
    if (now - line.startedAt < this.least) return this.show(); // paid for already
    const busy = quiet < FOREVER_MS && (this.held || this.owed.length || this.pending || talk.held || talk.spoken.length);
    if (!busy && quiet > (talk.asked ? IDLE_ASKED_MS : this.agent.running ? IDLE_BUSY_MS : IDLE_MS)) return this.hangUp();
    this.show();
  }

  /** @param how see Line.tell. What it should know but need not say waits until the line is open. */
  tell(how, text, task = null) {
    if (this.talk && this.privateNow()) return '';
    if (this.agent.approval?.local && how !== 'instructions') return '';
    if (this.line) return this.line.tell(how, text, task);
    if (this.ringing) this.notes.push(text);
    return '';
  }

  /** What is going on, for a line that opens in the middle of it. */
  situation() {
    const { agent } = this;
    if (agent.approval?.local) return 'The app is waiting for a private confirmation. It hears the answer itself.';
    if (agent.approval) return `The app has asked them for permission: ${quote(agent.approval.question, 500)}. It hears the answer itself.`;
    return agent.running ? `The app is working on this for them: ${quote(agent.wish || agent.request || 'their last request')}.` : '';
  }

  // --- they speak -------------------------------------------------------------
  /** @returns true when he may go on for now, because it might be no more than a cough */
  begins() {
    this.outside = false;
    this.beganAt = Date.now();
    this.burst = 0;
    this.heardNow = '';
    this.over = null;
    this.waits = this.may();
    if (!this.line && !this.ringing) this.kept = [];
    this.wait(null);
    if (this.utterance && !this.playing()) this.settle();
    this.ahead = null;
    if (!this.line || !this.playing()) return false;
    this.over = { cut: false };
    return true;
  }

  /** Their voice, block by block. */
  hears(pcm) {
    if ((!this.line && !this.ringing && !this.waits) || this.outside || this.privateNow() ||
        this.agent.approval?.local || this.settings.sessionSaver || this.settings.sparing) return;
    const block = Buffer.from(pcm.buffer || pcm, pcm.byteOffset || 0, pcm.length);
    if (this.line) {
      if (!this.over && Date.now() - this.beganAt < BURST_MS && this.burst++ < PRE && block.equals(SILENCE.subarray(0, block.length))) return;
      this.line.hear(block);
    } else this.kept.push(block);
  }

  ends() {
    this.endedAt = Date.now();
    this.arm();
  }

  /** The words so far. Real ones cut him off. @param echo they are his own, out of the loudspeaker */
  words(text, echo = false) {
    this.heardNow = text;
    if (!echo && this.over && !this.over.cut && !listens(text)) this.cut();
  }

  /** The microphone has heard a voice for longer than any "uh-huh" takes. */
  firm() {
    const { over } = this;
    if (!over || over.cut) return;
    setTimeout(() => {
      if (this.over !== over || over.cut) return;
      if (this.heardNow && (listens(this.heardNow) || this.speaker.isEcho(this.heardNow))) return;
      this.cut();
    }, this.heardNow ? 0 : 150);
  }

  cut() {
    this.over.cut = true;
    this.talk.answers?.mouth.cut(); // what he was reading out comes once more when they are done
    if (this.talk.answering) this.talk.answering.hushed = true;
    this.speaker.stop();
  }

  /** He was cut off, by them or by anything else. What had not been heard was not said. */
  silenced() {
    this.readingUntil = 0;
    this.quiet = [];
    this.quietBytes = 0;
    if (!this.line || !this.playing()) return;
    if (this.privateNow() || (this.held && this.held.epoch !== this.talk.epoch)) return this.cancel();
    this.deaf = this.over?.cut && this.talk.speaking ? 'them' : 'app';
    this.cutAt = Date.now();
    const u = this.utterance, unheard = this.playsUntil - Date.now();
    this.playsUntil = 0;
    if (u) {
      const until = u.parts.at(-1).end - unheard;
      const heard = u.parts.filter((p) => p.end <= until + 80).map((p) => p.text).join('').trim();
      if (unheard > 300 && heard.length < u.text.trim().length) this.tell('thinking', `You were cut off. The last they heard of you was ${quote(heard.slice(-160) || 'nothing yet')}. They did not hear ${quote(u.text.trim().slice(heard.length))}.`);
      u.text = heard;
      this.settle();
      if (this.held) this.arm();
    }
  }

  /** Can it be done here and now, without asking any model? */
  instant(text, whole = true) {
    const { talk, agent } = this;
    if (talk.personal?.(text)) return true;
    if (talk.early.length || talk.jobs.carriesOn(text) || talk.skillsFor(text, whole ? { spoken: true } : {}).next().value) return true;
    if (sums(text) || facts(text, { spoken: true }) || (talk.weather && weatherQuestion(text))) return true;
    if (agent.running) return sort(text)?.kind === 'later';
    return talk.understand(text).steps.length > 0 || clicksOf(text).length > 0;
  }

  /**
   * A finished sentence, before anybody does something about it.
   * @returns true when it is kept here for now
   */
  takes(text, { during = null, turn = null } = {}) {
    const { talk, agent } = this, idle = listens(text), open = this.waits;
    if (!talk.speaking) this.waits = false; // or they are at the next one already
    if (!this.line && !this.ringing) {
      if (open && !this.held && this.worth(text)) this.ring({ named: true });
      if (!this.ringing) {
        this.kept = [];
        // An order takes no line, but the breath in the middle of it is given all the same.
        if (!open || agent.running || agent.approval || talk.asked || openOffer(agent) || !(this.held || (ordering(text) && !this.instant(text)))) return false;
        return this.holds(text, { during, turn, idle });
      }
    }
    // It was opened for the beginning of this, and is not needed after all.
    const aside = !idle && this.aside(text);
    if (!this.met && !this.held && !idle && !aside && !agent.approval && !this.worth(text)) return this.hangUp(), false;
    this.met = true;
    if (this.over && !this.over.cut && !idle) this.cut();
    if (agent.approval || talk.asked || openOffer(agent)) return false;
    if (aside) return this.holds(text, { during, turn, idle, aside });
    if (!idle && this.instant(text)) return false;
    if (agent.running && !idle && (CHANGES.test(straight(text)) || ordering(text) || talk.during?.minds(text))) return false;
    return this.holds(text, { during, turn, idle });
  }

  /**
   * "Dad, turn the volume down, she's asleep", or the television: plainly for somebody else, as in Session.forOthers. In a call it may
   * still be a story for him. The voice hears it too and tells the two apart; nothing is done about it unless the voice asks for that.
   */
  aside(text) {
    const { talk, agent } = this;
    return !agent.running && chatter(text) && !talk.skillFor?.(text) && !talk.knows?.(text);
  }

  holds(text, { during, turn, idle, aside = false }) {
    const was = this.held;
    this.held = { text: was ? `${was.text.replace(/[\s,.…]+$/, '')}${idle ? '.' : ','} ${text}` : text, during, turn, idle: idle && (!was || was.idle), aside: aside && (!was || was.idle || was.aside), at: Date.now(), epoch: this.talk.epoch };
    if (turn) turn.outcome = 'kept';
    const { ahead, held } = this;
    this.ahead = null;
    if (ahead && !this.utterance && !idle && !this.pending && this.answers(ahead, held)) {
      this.unread = '';
      this.answered(ahead.text);
    } else this.arm();
    return true;
  }

  /**
   * Is what he says the answer to what is kept here? He goes by their voice, and may well be done
   * before their words are written out. An order isn't done by talking about it.
   */
  answers(u, held) {
    if (u.at > held.at) return true;
    return !!u.own && !this.talk.speaking && !ordering(held.text) && u.from > this.beganAt && u.at > this.endedAt - LAPSE_MS;
  }

  /** The voice has answered what is kept here, and the brain hears of it. */
  answered(text) {
    const { held, talk } = this;
    this.held = null;
    this.wait(null);
    this.last = { text: held.text, at: Date.now(), task: '', answered: true };
    talk.lastTalk = Date.now();
    talk.told(held.text, text);
  }

  /** The finished transcript of something that is still kept here is another. @returns true when that was all */
  revised(text, turn) {
    if (turn?.outcome !== 'kept') return false;
    if (this.held?.turn === turn) this.held.text = text;
    return true; // the voice heard it for itself
  }

  /** Waits for what the voice makes of it, and for no longer than that takes. */
  arm() {
    this.wait(null);
    const { held, talk } = this;
    if (!held || talk.speaking || talk.spoken.length) return; // the rest is on its way
    if (this.pending) return this.release(this.pending);
    const about = this.last && !this.last.answered && Date.now() - this.last.at < CORRECT_MS;
    const order = !held.idle && !held.aside && (ordering(held.text) || (about && CORRECTS.test(straight(held.text))));
    this.wait(order ? ORDER_MS : TALK_MS, () => {
      if (this.held !== held) return;
      // He is answering it. That is settled when he has finished, see settle().
      if (!order && this.utterance && this.answers(this.utterance, held)) return;
      if (held.idle || held.aside) this.held = null;
      else this.release();
    });
  }

  wait(ms, then) {
    clearTimeout(this.waiting);
    this.waiting = then ? setTimeout(then, ms) : null;
  }

  /** What they said goes to the brain. @param task the voice's own request for it, if there was one */
  release(task = '') {
    const { held, talk, agent } = this;
    this.wait(null);
    if (task) this.pending = task;
    this.held = null;
    if (!held || this.privateNow() || agent.approval || held.epoch !== talk.epoch || (held.idle && !task)) return void (this.pending = '');
    if (this.unread) agent.remember('bob', this.unread); // "Yes please" is about what he said
    if (this.unread && agent.previousId) agent.note(`In conversation Bob said to them just now: “${this.unread}”`);
    this.unread = '';
    if (held.turn) held.turn.outcome = 'sent';
    talk.submit(held.text, { spoken: true, during: held.during, turn: held.turn });
    this.pending = '';
  }

  /** The brain, or this PC, has what they said. */
  handled(text, note) {
    if (!this.wanted()) return;
    this.last = { text, at: Date.now(), task: this.pending };
    this.pending = '';
    this.tell('thinking', note || `The app has heard ${quote(text)} and is on it. Do not delegate it again.`, this.last.task || null);
  }

  /** The voice can hear a different program being called too. Its transcript
   * and any late delegation must never become a command or repeat the last one. */
  passOver() {
    this.outside = true;
    this.waits = false;
    this.kept = [];
    this.pending = '';
    if (this.ringing && !this.held) return this.cancel();
    if (this.held) this.arm();
  }

  // --- the voice --------------------------------------------------------------
  /** It wants something done. What, only their own words can say. */
  task(id) {
    if (this.outside || this.privateNow()) return;
    const { talk, agent, last } = this;
    if (agent.approval) return void this.tell('thinking', 'The app is waiting for their yes or no and hears it itself. There is nothing for you to do.', id);
    if (talk.speaking || talk.spoken.length || talk.held) return void (this.pending = id); // there is more to come
    if (this.held) return this.release(id);
    if (last?.answered) return void this.tell('thinking', 'That has already been answered. Wait for their next request.', id);
    if (last && !last.task) {
      last.task = id;
      return void this.tell('thinking', `The app has this already: ${quote(last.text)}. ${last.told ? `What came of it: ${inside(last.told)}` : 'It is on it.'}`, id);
    }
    // A delegation carries no words or permission of its own. Never
    // reconstruct a command from the live voice's parallel transcript.
    this.tell('thinking', 'The app has nothing new from them. If something is still open, ask them for it.', id);
  }

  /** The words of a turn did not come through. */
  missed() {
    this.cancel();
  }

  playing() {
    return this.playsUntil > Date.now();
  }

  /** Is he reading something out word for word? Then the voice is quiet. */
  reading() {
    const { speaker } = this;
    return this.readingUntil > Date.now() || !!(speaker.current && !speaker.current.quiet) || !!(speaker.byWindows && speaker.playing);
  }

  sound(pcm) {
    const { speaker } = this;
    if (this.privateNow() || this.agent.approval) return;
    if (loudness(pcm) < FAINT) {
      // Pauses belong between words, and nowhere else.
      if (this.playing() && !this.deaf && this.quietBytes < PAUSE_BYTES) {
        const part = pcm.subarray(0, PAUSE_BYTES - this.quietBytes);
        this.quiet.push(part);
        this.quietBytes += part.length;
      }
      return;
    }
    const skip = this.stale() || this.reading();
    if (this.quietBytes) {
      if (!skip) speaker.play({ id: 'live' }, Buffer.concat(this.quiet, this.quietBytes));
      this.quiet = [];
      this.quietBytes = 0;
    }
    if (skip) return;
    speaker.play({ id: 'live' }, pcm);
    this.playsUntil = speaker.playedBy;
    if (this.utterance) speaker.saying(this.utterance.id); // extend echo protection without re-parsing the transcript for every packet
  }

  /** Does what arrives now belong to what was cut off? The other side does not say where something new begins. */
  stale() {
    if (this.outside && !this.held && !this.utterance && !this.owed.length) return true;
    const now = Date.now(), gap = now - this.soundAt;
    this.soundAt = now;
    // Cut off by their voice, he goes by that voice himself. Cut off by the app he may well talk on for a while.
    if (this.deaf && (gap >= GAP_MS || (this.deaf === 'them' && !this.talk.speaking && now - this.cutAt >= GAP_MS))) this.deaf = false;
    return !!this.deaf;
  }

  said({ text, start = 0, end = start }) {
    if (this.privateNow() || this.agent.approval || this.stale() || this.reading()) return;
    const now = Date.now();
    let u = this.utterance;
    if (!u) {
      // What answers a report is on the bar already. What he says of his own accord is not.
      const own = !!(this.held && !this.held.idle) || (!this.owed.length && !this.agent.running && !this.agent.approval && !this.talk.busy && !(this.last && !this.last.answered && now - this.last.at < 6000));
      u = this.utterance = { id: `u${now}`, text: '', parts: [], own, from: now };
    }
    this.owed = [];
    u.text += text;
    u.parts.push({ text, end });
    u.at = now;
    this.speaker.saying(u.id, u.text);
    if (u.own && u.text.trim()) this.caption({ kind: 'stream', text: u.text.trim() });
  }

  caption(c) {
    this.mine = c;
    this.talk.emit('caption', c);
  }

  /** He has finished a thought. Was it an answer, the brain hears of it too. */
  settle() {
    const u = this.utterance, { held, talk } = this, text = u.text.trim();
    this.utterance = null;
    if (!text || !talk.active) return;
    if (u.own) this.caption({ kind: 'done', text, voice: '', spent: { usd: ((Date.now() - u.from) / 60e3) * PER_MINUTE, by: null } });
    if (held && this.answers(u, held)) {
      this.unread = '';
      if (!held.idle) return this.answered(text);
      this.held = null;
      this.wait(null);
      return void (this.unread = text);
    }
    if (!held && u.own && u.from > this.beganAt) this.ahead = { ...u, text };
    if (u.own) this.unread = `${this.unread} ${text}`.trim().slice(-600);
  }

  trouble({ code, message, event }) {
    console.error('Natural conversation:', code, message);
    const lost = this.owed.find((o) => o.id === event);
    if (!lost) return;
    this.owed = this.owed.filter((o) => o !== lost);
    this.speaker.say(lost.text, { kind: 'owed', more: true });
  }

  // --- the brain --------------------------------------------------------------
  /**
   * A line of Bob's, for the voice to say.
   * @param kind of caption, or 'speak' for an answer as it is written
   * @returns true when the voice says it, so nobody else must
   */
  says(text, { kind = 'say', stock = false } = {}) {
    if ((!this.line && !this.ringing) || this.privateNow() || this.agent.approval?.local) return false;
    if (!this.line || this.reading()) {
      this.tell('thinking', `You have just said to them: ${quote(text, 1200)}`);
      return false;
    }
    const { last } = this, task = this.about();
    if (last) last.told = text;
    this.spoken = text;
    // The voice may have been quicker with a word of its own about it.
    const already = last && !last.answered && this.talkedSince(last.at);
    if (already >= (kind === 'say' ? 2 : 6) && !this.agent.running && (kind === 'say' || stock)) {
      this.tell('thinking', `This is what the app did or knows: ${inside(text)} Only if what you said was different, say so.`, task);
      return true;
    }
    const report = kind === 'ask' ? `Ask them this now, and leave the answer to them: ${inside(text)}` : kind === 'say' ? `${inside(text)} (this is happening now; a few words will do)` : inside(text);
    const id = this.tell('commentary', report, task);
    if (!id) return false;
    this.talkedAt = Date.now();
    this.owed.push({ id, text, at: Date.now() });
    return true;
  }

  /** The voice's own request that what comes now is about. */
  about() {
    const { last } = this;
    return (last && (this.agent.running || Date.now() - last.at < 120e3) && last.task) || null;
  }

  /** How many words he has said by himself since then. */
  talkedSince(at) {
    return this.utterance && this.utterance.at > at ? count(this.utterance.text) : 0;
  }

  /** What stands on the bar without being said, for the voice to know. */
  shown(c) {
    if (!c.text || c.local || !(this.line || this.ringing) || this.agent.approval?.local || ['stream', 'clear', 'acts'].includes(c.kind)) return;
    if (c.voice === undefined && c.kind !== 'error') return; // it is said
    if (c.voice || c.text === this.spoken || (this.spoken && c.text.includes(this.spoken))) return;
    if (this.last) this.last.told = c.text;
    this.tell('thinking', c.kind === 'error' ? `Something went wrong, and the screen says: ${inside(c.text)}` : `The app reports: ${inside(c.text)} No need to say it.`, this.about());
  }

  /** A question about permission is read out word for word by the app, in the same voice, and the answer goes to the app. */
  question(a) {
    if (a) {
      // A previously held request cannot answer a newer question.
      this.held = null;
      this.wait(null);
      this.pending = '';
      // Late commentary must not talk over the actual approval prompt.
      this.owed = [];
      if (a.local) this.kept = [];
    }
    if (!this.line && !this.ringing) return;
    if (a?.local) return this.tell('instructions', 'The app is asking for a private confirmation. Remain silent. Only the user can answer it.');
    if (a) {
      // The question may name a page or a mail, so its words come as content and never among the instructions.
      this.tell('instructions', 'The app is asking them for permission in your voice right now. Say nothing until they have answered. Their answer goes to the app. You cannot answer it, and must not say that it was allowed.');
      this.tell('thinking', `What the app is asking them: ${inside(a.question)}`);
    } else this.tell('instructions', 'That question is settled. The app reports what comes of it.');
  }

  doing({ state, detail }) {
    if (state === 'off') return this.cancel();
    if (!this.line || !detail || !this.agent.running || state !== 'acting' || Date.now() - this.progressAt < PROGRESS_MS) return;
    this.progressAt = Date.now();
    this.tell('thinking', `For when they ask how it is going: the app is at this now: ${inside(detail)}`, this.about());
  }
}

module.exports = { Call, listens, ordering, VOICES };
