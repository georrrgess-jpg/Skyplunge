'use strict';
// A head start. When the words of a sentence are there, he still waits a moment to be sure that no more of them come
// (../over.js), and until 9.2 he did nothing meanwhile. Now that moment is used:
//   - what costs nothing is got ready in any case: the picture, the guides, all that would go to the model,
//   - and where it is likely enough that they are done, the model is asked already. Its reply is kept back. Nothing is shown,
//     said or done, until it is certain that this was all, and that the very same thing would be asked now, to the letter.
// If they go on after all, the reply is thrown away and nobody hears of it. It is paid for all the same, so he keeps count of how
// often that happens, for questions and for work on the PC by themselves, and stops asking early where it happens too often.
// The question itself is made by those who always make it, chat.js and agent.js, on a stand-in of theirs that can change nothing.
const { Goal } = require('../goal');
const { ABOUT_NOW } = require('../chat');

const LIVES_MS = 6000; // no pause inside a sentence is longer than that
const OWN_MS = 3000; // and so long after they are done it is either wanted or not
const FRAME_MS = 1500; // an older picture is taken anew
const STEP = 0.15; // how much one more or less counts
// What one in vain costs at Balanced: 0.03 cents for a question, 0.23 for work with a picture. So work has to be far surer.
const MOST_VAIN = { ask: 0.34, desk: 0.14 };

/** The time in it may have moved on by a minute. */
const keyOf = (body) => JSON.stringify(body).replace(/\d{1,2}:\d{2}\s[AP]M/, '');
const over = () => Object.assign(new Error('aborted'), { code: 'aborted' });

class HeadStart {
  constructor(talk) {
    Object.assign(this, { talk, now: null, vain: { ask: 0.1, desk: 0 }, told: { early: 0, used: 0, vain: 0 } });
    const { socket } = talk;
    if (!socket?.create) return;
    // Whoever asks gets the reply that is on its way, when it is one to exactly that.
    const { create } = socket;
    socket.create = (body, options = {}) => (options.early ? null : this.take(body, options)) || create.call(socket, body, options);
    if (talk.agent) talk.agent.early = (signal) => this.frame(signal);
  }

  // --- what it may cost ---------------------------------------------------------------------------
  /** Whether the model may be asked before they are certainly done. */
  may(lane) {
    const { talk } = this, { agent, settings } = talk;
    if (settings.get('pace') === 'saver' || settings.sparing || settings.sessionSaver || !(agent.spent < agent.limit)) return false;
    if (this.vain[lane] > MOST_VAIN[lane]) return false;
    // Work is only sent early for those who seldom stop inside a sentence. For the others he learns nothing but the numbers.
    return lane === 'ask' || !talk.stops.usual;
  }

  /** It was all they wanted to say, or not. Counted also when nothing was sent, so that he finds back when they have changed. */
  counts(it, vain) {
    if (it.counted) return;
    it.counted = true;
    this.vain[it.lane] += STEP * ((vain ? 1 : 0) - this.vain[it.lane]);
    if (it.sent) this.told[vain ? 'vain' : 'used']++;
  }

  // --- from the words to the request --------------------------------------------------------------
  /**
   * The words are there, and he waits.
   * @param lanes which of them may begin: early on, before the words are final, only a question may
   * @param sure false when more is likely to come: then only what is free
   */
  come(text, { lanes = ['ask', 'desk'], sure = true } = {}) {
    if (this.now?.text === text) return;
    this.drop();
    const { talk } = this;
    if (!talk.active || !talk.speculative() || talk.agent.assistPrivate?.()) return;
    const lane = talk.foresee(text);
    if (!lanes.includes(lane) || (lane === 'desk' && talk.holdScreen())) return;
    const it = this.now = { text, lane, sure, ctl: new AbortController(), sent: null, heard: [], shot: null, at: Date.now(), acted: talk.agent.actedAt, title: talk.input.foregroundTitle(), session: talk.agent.thrift?.session };
    it.timer = setTimeout(() => this.now === it && this.drop(), LIVES_MS);
    it.timer.unref?.();
    // After those who are still at this very sentence.
    setImmediate(() => {
      if (it.ctl.signal.aborted) return;
      Promise.resolve(lane === 'ask' ? this.question(it) : this.work(it)).catch((e) => e.code === 'aborted' || console.error('Head start:', e.message));
    });
  }

  /** The same question as chat.js will ask in a moment, asked by a stand-in that keeps nothing. */
  question(it) {
    const { chat } = this.talk, own = Object.create(chat), { ask } = Object.getPrototypeOf(chat); // not what a part has put around it, which goes by the real one
    if (!ask || ABOUT_NOW.test(it.text) || !this.may('ask')) return null; // a search costs a cent and more
    Object.assign(own, { ask, kept: new Map(chat.kept), sources: null, socket: { accountSignal: chat.owner, create: (body) => (body.tools ? null : this.send(it, body), new Promise(() => {})) } });
    void own.ask(it.text, { signal: it.ctl.signal }).catch(() => {});
    return null;
  }

  /** And the first look at a job, up to the point at which the model is asked. */
  async work(it) {
    const { agent, socket } = this.talk;
    if (agent.running || agent.inbox.length || Object.hasOwn(agent, 'turn')) return;
    const own = Object.create(agent), { signal } = it.ctl;
    Object.assign(own, {
      emit: () => true, by: null, running: true, halted: false, interrupted: false, inbox: [it.text], history: [...agent.history], facts: [...agent.facts], intervening: [...agent.intervening], spots: [...agent.spots],
      sideNotes: [...agent.sideNotes, ...this.talk.notesFor(it.text), this.talk.pointsTo?.(it.text)].filter(Boolean), ledger: null, outside: { hear() {}, add() {} }, guided: new Set(agent.guided),
      early: null, warmed: agent.warmed,
      socket: {
        ready: () => socket.ready(), get generation() { return socket.generation; },
        create: async (body) => {
          // What goes on from an earlier page of the conversation is not sent twice: the server may only keep the last one.
          if (it.sure && it.shot && !body.previous_response_id && this.may('desk')) this.send(it, body);
          throw over();
        },
      },
      modelShot: async (s) => (it.shot = await agent.modelShot.call(own, s)),
    });
    own.freshStart();
    Object.assign(own, { goal: new Goal(it.text), wish: it.text, done: 0, batch: null, offered: null, tips: null });
    signal.addEventListener('abort', () => ((own.halted = true), own.ctl?.abort()), { once: true });
    await own.turn();
  }

  send(it, body) {
    if (it.ctl.signal.aborted || it.sent || it.stirred) return;
    const { talk } = this;
    Object.assign(it, { sent: Date.now(), key: keyOf(body), body });
    this.told.early++;
    it.reply = talk.socket.create(body, {
      early: true, aside: it.lane === 'ask', signal: it.ctl.signal,
      beforeSend: () => { if (it.ctl.signal.aborted) throw over(); },
      onDelta: (kind, delta) => (it.onDelta ? it.onDelta(kind, delta) : it.heard.push([kind, delta])),
      onLate: (r) => (it.onLate ? it.onLate(r) : this.pay(it, r)),
    });
    it.reply.then((r) => { it.whole = r; }, () => { it.dead = true; }); // then it is asked in the ordinary way
  }

  /** There is a sound again, which may be a cough or the rest of the sentence: what has not been sent yet waits with him. */
  stirs() {
    if (this.now) this.now.stirred = true;
  }

  // --- wanted or not --------------------------------------------------------------------------------
  /** They are done, and this is what they have said. */
  meant(text) {
    const it = this.now;
    if (!it) return;
    if (it.text !== text) return this.drop();
    it.meant = true;
    clearTimeout(it.timer);
    it.timer = setTimeout(() => this.now === it && this.drop(), OWN_MS); // it went to somebody else after all
    it.timer.unref?.();
    if (!it.sent) this.counts(it, false);
  }

  /** The picture that was got ready, while the screen is still as it shows it. */
  async frame(signal) {
    const it = this.now, { agent, input, screen } = this.talk, shot = it?.lane === 'desk' && it.meant && it.shot;
    if (!shot || agent.wish !== it.text || agent.underWay || agent.actedAt !== it.acted || Date.now() - it.at > FRAME_MS) return null;
    it.shot = null; // once
    if (shot.front !== agent.inFrontNow()) return null;
    try {
      screen.checkShot?.(shot);
      const now = shot.plain && (await agent.glimpse({ calm: true }));
      if (signal.aborted || shot.front !== agent.inFrontNow() || input.foregroundTitle() !== it.title) return null;
      if (now && require('../agent').moved(shot.plain, now, shot, input.area?.(input.foreground()))) return null;
      agent.saw = shot.saw;
      return shot;
    } catch {
      return null; // that frame is gone
    }
  }

  /** @returns the reply that is on its way when it is one to this request, or null */
  take(body, { onDelta, onLate, signal, beforeSend } = {}) {
    const it = this.now;
    if (!it?.meant || !it.sent) return null;
    if (it.dead || signal?.aborted || it.key !== keyOf(body)) {
      if (it.dead || it.body.instructions === body.instructions) this.drop(); // the one that it was made for, and something has changed
      return null;
    }
    this.now = null;
    clearTimeout(it.timer);
    this.counts(it, false);
    const { thrift } = this.talk.agent;
    if (thrift) thrift.led = { asked: it.text, ms: Date.now() - it.sent }; // or the server would seem to be that much quicker
    return new Promise((resolve, reject) => {
      const stop = () => it.ctl.abort();
      it.onLate = onLate;
      try {
        beforeSend?.(); // the window, the limit: whoever may not ask now gets nothing
        signal?.addEventListener('abort', stop, { once: true });
        for (const [kind, delta] of it.heard.splice(0)) onDelta?.(kind, delta);
        it.onDelta = onDelta;
      } catch (e) {
        it.onLate = (r) => this.pay(it, r);
        if (it.whole) this.pay(it, it.whole);
        stop();
        return void reject(e);
      }
      it.reply.then(resolve, reject).finally(() => signal?.removeEventListener('abort', stop));
    });
  }

  /** They went on, or stopped him, or it was for somebody else. Nothing is left of it but what it cost. */
  drop() {
    const it = this.now;
    if (!it) return;
    this.now = null;
    clearTimeout(it.timer);
    this.counts(it, true);
    it.heard = [];
    if (it.whole) this.pay(it, it.whole);
    it.ctl.abort();
  }

  pay(it, response) {
    const { talk } = this, { thrift } = talk.agent;
    if (!response?.usage || it.paid) return;
    it.paid = true;
    talk.addCost(thrift.cost(it.body.model, response, it.body.service_tier), true, null, 'think', it.session);
  }
}

module.exports = { HeadStart };
