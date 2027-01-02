'use strict';
// What happens when a task's moment has come: a reminder rings, a job is
// announced, waits its turn and is then handed to Bob like any other request.
const EventEmitter = require('events');
const { kindOf } = require('./list');
const { repeats, isOver, nextAfter, clockText, list: listed, MINUTE } = require('./when');
const { toUrl } = require('../apps');
const { unsuccessful } = require('../jobs');
const { asksToBeTold } = require('../crew/endings');
const { timeFor, yours, lower, isAlarm, isVerb, short, aloud, money } = require('./words');

const ANNOUNCE_MS = 10000; // to say "not now"
const ANSWER_MS = 10 * MINUTE; // how long an unattended run waits for a yes
const LOCKED_MS = 2 * 3600e3; // a job waits this long for the PC to be unlocked, then it counts as missed
const LINGER_MS = 9000; // Bob stays up this long after a job he woke up for
const HEARD_MS = 2 * MINUTE; // "okay" is about what rang if it comes this soon
const QUESTION_MS = 60000; // how long a job holds back when Bob has just asked the user something
const OFTEN_MS = 30 * MINUTE; // what comes more often than this is announced out loud only once
const LEAST_USD = 0.01; // with less than this left for the day there is no point in starting
const GIVE_UP = 3; // a repeating job that fails this often in a row is switched off
const LOOK_MS = 150;
const BACK_MS = 4 * MINUTE; // nobody there for this long, and then somebody: they are back
const WATCH_MS = 4000;
const ASIDE_MOST = 15 * 60e3; // for a picture or research, after everything else is done
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Events: change() something about `live` is new
 * @param deps {
 *   list, agent, talk, settings, now,
 *   presence()      'here' | 'away' | 'locked'
 *   wake()          gets Bob up without a microphone; resolves to false when he can't
 *   rest()          sends him back to sleep
 *   tell(text, voice, localOnly) shows and speaks a line, also while he rests
 *   notify(title, body, id)   a Windows notification
 *   chime(kind)     'reminder' | 'timer' | 'job'
 *   costs(prompt)   whether doing this takes the model
 *   news            tells for free whether there is anything new for a task that waits for something, see ./news
 * }
 */
class Runner extends EventEmitter {
  constructor(deps) {
    super();
    Object.assign(this, { now: Date.now, costs: () => true, ANNOUNCE_MS, ANSWER_MS, LINGER_MS, QUESTION_MS, LOOK_MS, BACK_MS, WATCH_MS }, deps);
    this.live = new Map(); // id -> { state: 'ringing' | 'soon' | 'locked' | 'waiting' | 'running' | 'asking', text, until, at, of }
    this.queue = [];
    this.current = null; // { id, wish } the job in hand; `wish` is what the user wants with it: skip, now, later
    this.unheard = new Set(); // what rang with nobody there
    this.gone = null; // { at, locked } since when nobody has been there
    this.submitting = false;
    this.askedAt = 0; // when Bob last asked the user something
    this.jobs = []; // Bob's own line of jobs, as he tells it
    this.line = null; // { id, text, run, over } our place in it
    this.talk.on('jobs', (j) => {
      this.jobs = Array.isArray(j?.items) ? j.items : [];
      if (this.line && this.jobs.some((x) => x.id === this.line.id && ['done', 'failed'].includes(x.state))) this.line.over = true;
    });
    this.talk.on('caption', ({ kind }) => kind === 'ask' && (this.askedAt = this.now()));
  }

  /** Jobs of Bob's own that run or wait. */
  get others() {
    return this.jobs.filter((x) => ['running', 'waiting'].includes(x.state));
  }

  /** Research and the like, while it lasts. */
  get asides() {
    return this.talk.jobs?.asides || [];
  }

  /**
   * Whether a picture is being made or something looked up. What waits for more money is not going on.
   * @param by only what belongs to this run of a task
   */
  beside(by) {
    const { agent } = this, its = (x) => by === undefined || x.by === by;
    return !!(agent.studio?.job && its(agent.studio.job)) || this.asides.some((x) => its(x) && (x.state === 'background' || (x.state === 'waiting' && agent.spent < agent.limit)));
  }

  set(id, patch) {
    if (patch) this.live.set(id, { ...this.live.get(id), ...patch });
    else this.live.delete(id);
    this.emit('change');
  }

  with(state) {
    return [...this.live].filter(([, v]) => v.state === state).map(([id]) => id);
  }

  ringing() {
    return this.with('ringing');
  }

  /** Those that rang a moment ago, with nothing else said since. An "okay" may be for them, but not for one of this morning. */
  heard() {
    return this.ringing().filter((id) => {
      const { heard, request } = this.live.get(id);
      return !!heard && this.now() - heard < HEARD_MS && (this.talk.request || 0) - request <= 1;
    });
  }

  soon() {
    return this.with('soon')[0] || null;
  }

  // --- reminders and timers ---------------------------------------------------
  /** @param line what to say instead of its title */
  due(task, at, line) {
    if (kindOf(task) === 'job') return this.run(task.id, { at });
    this.ring(task, at, line);
  }

  /**
   * Says something that nobody has asked for just now. Never while a question of Bob's is open: an "okay" to
   * this would be taken as a yes to that. It waits until that is settled.
   * @param still whether it is worth saying by then
   * @returns true when it was said at once, else a promise of whether it was said at all
   */
  say(line, voice, still = () => true, localOnly = false) {
    const tell = () => {
      this.talk.cameUp?.();
      this.tell(line, voice, localOnly);
    };
    this.talk.cameUp?.(); // its card and its sound are there at once
    if (!this.agent.approval) return tell(), true;
    return (async () => {
      for (let calm = 0; calm < 6; calm++) {
        await sleep(this.LOOK_MS);
        if (this.agent.approval) calm = 0;
      }
      if (!still()) return false;
      tell();
      return true;
    })();
  }

  ring(task, at = this.now(), line = timeFor(task)) {
    const others = this.company?.now() || {}, full = line, timer = kindOf(task) === 'timer';
    // With others looking on it is nobody's business what it is about: that there is one, and the rest afterwards.
    if (others.seen) line = timer ? 'A timer is up.' : 'There is a reminder for you.';
    this.list.mark(task.id, { rang: at });
    this.set(task.id, { state: 'ringing', text: '', at, heard: 0 });
    if (!others.taped) this.chime(timer ? 'timer' : 'reminder');
    const rings = () => this.live.get(task.id)?.state === 'ringing' && this.live.get(task.id).at === at;
    const heard = (said) => said && rings() && this.set(task.id, { heard: this.now(), request: this.talk.request || 0 });
    const said = this.say(line, others.heard ? '' : undefined, rings);
    if (others.seen) {
      this.company.after(() => {
        if (!rings()) return;
        const told = this.say(full, this.company.now().heard ? '' : undefined, rings);
        told === true ? heard(true) : told.then(heard);
        this.emit('told', task.id);
      });
      return;
    }
    said === true ? heard(true) : said.then(heard);
    if (this.presence() === 'here') return;
    this.notify(kindOf(task) === 'timer' ? 'Time’s up' : task.title, kindOf(task) === 'timer' ? task.title : line, task.id);
    this.unheard.add(task.id);
    this.heed();
  }

  // --- when they are back ---------------------------------------------------------
  /** "Remind me when I'm back": the ones that wait for somebody to sit down. */
  forBack() {
    return this.list.items.filter((t) => t.on && !t.done && !t.rang && !t.again && t.when?.type === 'back');
  }

  /**
   * Keeps an eye on the chair, only while something waits for it.
   * @param boot the PC has just been switched on, so whoever sits there has come back
   */
  heed(boot = false) {
    if (boot) this.gone = { at: 0, locked: true };
    if (this.forBack().length || this.unheard.size) {
      this.eye ||= setInterval(() => this.glance(), this.WATCH_MS);
      this.eye.unref?.();
    } else {
      clearInterval(this.eye);
      this.eye = this.gone = null;
    }
  }

  glance() {
    const there = this.presence(), was = this.gone;
    if (there !== 'here') return void (this.gone = { at: was ? was.at : this.now(), locked: !!was?.locked || there === 'locked' });
    this.gone = null;
    if (was && (was.locked || this.now() - was.at >= this.BACK_MS)) this.back();
    else if (!was) this.unheard.clear(); // they were only reading, and heard it
    this.heed();
  }

  /** One friendly line about all of it: what they wanted to hear now, and what rang in an empty room. */
  back() {
    const mine = this.forBack(), left = [...this.unheard].map((id) => this.list.get(id)).filter((t) => t && this.live.get(t.id)?.state === 'ringing');
    this.unheard.clear();
    for (const t of mine.filter((x) => kindOf(x) === 'job')) this.run(t.id);
    const now = this.now(), fresh = mine.filter((t) => kindOf(t) !== 'job'), all = [...fresh, ...left];
    for (const t of fresh) {
      this.list.mark(t.id, { rang: now });
      this.set(t.id, { state: 'ringing', text: '', at: now, heard: 0 });
    }
    if (!all.length) return;
    this.emit('back', all.map((t) => t.id));
    this.chime('reminder');
    const clock = (t) => clockText(new Date(this.live.get(t.id).at).getHours() * 60 + new Date(this.live.get(t.id).at).getMinutes(), this.h12?.() ?? true);
    const name = (t) => (kindOf(t) === 'timer' ? `your ${lower(t.title).toLowerCase()}` : yours(lower(aloud(t.title, 50))));
    const [one] = all, rings = () => all.some((t) => this.live.get(t.id)?.state === 'ringing');
    const line = all.length > 1 ? `${all.length} things are waiting: ${listed(all.slice(0, 3).map(name))}${all.length > 3 ? ' and more' : ''}.` : !left.length ? timeFor(one) : kindOf(one) === 'timer' ? `Your ${lower(one.title).toLowerCase()} ended at ${clock(one)}.` : `At ${clock(one)} you wanted to be reminded: ${name(one)}.`;
    const heard = (said) => said && all.filter((t) => this.live.get(t.id)?.state === 'ringing').forEach((t) => this.set(t.id, { heard: this.now(), request: this.talk.request || 0 }));
    const said = this.say(`Welcome back. ${line}`, undefined, rings);
    said === true ? heard(true) : said.then(heard);
  }

  /** Seen it: a reminder for one day is finished, one that repeats waits for the next time. */
  dismiss(id) {
    const t = this.list.get(id);
    this.set(id, null);
    if (!t) return;
    if (t.last?.how === 'missed') this.list.mark(id, { last: null });
    if (kindOf(t) === 'timer') this.list.forget(id);
    else this.list.tick(id);
  }

  /** A bare "stop" with nothing else going on. For a timer or an alarm that is all the answer it needs; a reminder still has to be done. */
  hush() {
    const over = this.heard().filter((id) => kindOf(this.list.get(id)) === 'timer' || isAlarm(this.list.get(id)));
    over.forEach((id) => this.dismiss(id));
    return over.length;
  }

  /** @param when a rule for one more time */
  snooze(id, when) {
    const t = this.list.get(id);
    if (!t?.on || t.done || !when || repeats(when)) return false;
    const now = this.now(), at = nextAfter(when, now);
    // Leave the bell alone until a real new time is known. A timer needs an
    // absolute deadline even when the answer was "until half past seven".
    const back = when.type === 'back' && !repeats(t.when) && t.when?.type !== 'timer';
    if (!back && !Number.isFinite(at)) return false;
    if (t.when?.type === 'timer') {
      this.list.edit(id, { when: { type: 'timer', ms: at - now, ends: at, left: null } });
    } else if (!back && (repeats(t.when) || t.when?.type === 'back')) {
      this.list.mark(id, { rang: 0, again: at, from: now });
    } else this.list.edit(id, { when });
    this.set(id, null);
    return true;
  }

  /** It was ticked off, switched off or deleted while something was going on with it. */
  quiet(ids) {
    for (const id of ids) {
      if (this.current?.id === id) {
        if (this.live.get(id)?.state === 'running' || this.live.get(id)?.state === 'asking') this.talk.stopEverything();
        else this.current.wish = 'drop';
      }
      this.queue = this.queue.filter((q) => q.id !== id);
      if (this.live.has(id) && this.current?.id !== id) this.set(id, null);
    }
  }

  /** Bob is being closed: nobody is told anything any more. */
  end() { this.over = true; }

  // --- what was missed ----------------------------------------------------------
  /** The PC was off or asleep. One line about all of it, once somebody is there; nothing runs by itself. */
  async missed(items) {
    for (const { task, at } of items) this.list.mark(task.id, { last: { at, how: 'missed', text: '' }, ...(kindOf(task) === 'job' ? {} : { rang: at }) });
    for (let i = 0; !this.over && this.presence() !== 'here' && i < 86400; i++) await sleep(this.LOOK_MS * 10);
    if (this.over) return; // Bob is being closed. It stays noted as missed
    const still = items.filter(({ task }) => this.list.get(task.id)?.last?.how === 'missed');
    if (!still.length) return;
    const time = ({ at }) => clockText(new Date(at).getHours() * 60 + new Date(at).getMinutes(), this.h12?.() ?? true);
    const jobs = still.filter(({ task }) => kindOf(task) === 'job');
    for (const { task, at } of still) if (kindOf(task) !== 'job') this.set(task.id, { state: 'ringing', text: `Missed at ${time({ at })}`, at, heard: 0 });
    const waits = ({ task }) => (kindOf(task) === 'job' ? this.list.get(task.id)?.last?.how === 'missed' : this.live.get(task.id)?.state === 'ringing');
    const heard = (said) => said && still.filter((s) => kindOf(s.task) !== 'job' && waits(s)).forEach(({ task }) => this.set(task.id, { heard: this.now(), request: this.talk.request || 0 }));
    const say = (line) => {
      const said = this.say(line, undefined, () => still.some(waits));
      said === true ? heard(true) : said.then(heard);
    };
    const [one] = still;
    const name = ({ task }) => (kindOf(task) === 'timer' ? `your ${lower(task.title).toLowerCase()}` : yours(lower(aloud(task.title, 40))));
    this.emit('missed', still.map((s) => s.task.id), jobs.map((s) => s.task.id));
    if (!jobs.length) this.chime('reminder');
    if (still.length > 1) say(`While I was off, ${still.length} things came up: ${listed(still.slice(0, 3).map(name))}${still.length > 3 ? ' and more' : ''}. ${jobs.length > 1 ? 'Should I do the ones for me now?' : jobs.length ? `Should I ${isVerb(jobs[0].task.title) ? name(jobs[0]) : `run “${short(jobs[0].task.title, 40)}”`} now?` : 'They’re on your list.'}`);
    else if (jobs.length) say(`I was off at ${time(one)}, when it was time to ${isVerb(one.task.title) ? name(one) : `run “${aloud(one.task.title, 40)}”`}. Should I do it now?`);
    else say(kindOf(one.task) === 'timer' ? `Your timer ended at ${time(one)}, while I was off.` : `While I was off, at ${time(one)}, you wanted to be reminded: ${name(one)}.`);
  }

  // --- jobs -----------------------------------------------------------------------
  /** @param asked true when the user wants it right now, so there is nothing to announce */
  run(id, { asked = false, at = this.now() } = {}) {
    const t = this.list.get(id);
    if (!t?.prompt || this.current?.id === id || this.queue.some((q) => q.id === id)) return;
    if (t.last?.how === 'missed') this.list.mark(id, { last: null });
    // Editing a waiting task must not spend this occurrence on a new action.
    this.queue[asked ? 'unshift' : 'push']({ id, asked, at, prompt: t.prompt });
    if (this.current) this.set(id, { state: 'waiting', text: 'Waits for the one before it' });
    this.pump();
  }

  /** "Stop" just before one begins. Bob may be asleep then, with no session that could end. */
  callOff() {
    const id = this.soon();
    if (!id || this.talk.active) return;
    this.skip(id);
    this.tell('Okay, not this time.', '');
  }

  skip(id) {
    if (this.current?.id === id) this.current.wish = 'skip';
    else this.quiet([id]);
  }

  begin(id) {
    if (this.current?.id === id) this.current.wish = 'now';
  }

  putOff(id, ms) {
    if (this.current?.id === id) Object.assign(this.current, { wish: 'later', ms });
  }

  async pump() {
    if (this.current || !this.queue.length) return;
    const { prompt, ...job } = this.queue.shift();
    this.current = job;
    const { epoch } = this.talk;
    try {
      await this.work(job, prompt);
    } catch (e) {
      console.error('A task went wrong:', e);
      this.finish(job, { how: 'failed', text: e.message });
    }
    this.current = this.line = null;
    this.set(job.id, null);
    // After a stop only what is announced first may still come.
    if (this.talk.epoch !== epoch) for (const q of this.queue.splice(0)) q.asked ? this.set(q.id, null) : this.queue.push(q);
    if (this.queue.length) this.pump();
    else this.windDown(job);
  }

  /** Whether Bob is in the middle of something. A pause between two of his jobs does not count as an end. A second picture would cut the first one off. */
  busy() {
    const { agent, talk } = this;
    return !!(agent.running || agent.approval || talk.busy > 0 || talk.answering || this.others.length || talk.speaking || talk.held || agent.studio?.job);
  }

  /** Whether Bob has just asked the user something. A job must not cut in before they have answered. */
  questioned() {
    return !!this.talk.asked && this.now() - this.askedAt < this.QUESTION_MS;
  }

  calledOff(job) {
    return ['skip', 'drop', 'later'].includes(job.wish) || !this.list.get(job.id);
  }

  /** Waits until `ready()`, or until the user wants something else. @returns true when it is ready */
  async until(job, ready) {
    while (!ready()) {
      if (this.calledOff(job)) return false;
      if (job.wish === 'now' && this.live.get(job.id)?.state === 'soon') return true;
      await sleep(this.LOOK_MS);
    }
    return !this.calledOff(job);
  }

  async work(job, prompt) {
    const { talk, list } = this;
    const t = list.get(job.id);
    const current = () => t && t.prompt === prompt && list.get(job.id) === t && (job.asked || (t.on && !t.done));
    if (!current()) return;
    // Keep the same decision through the countdown, waiting and submission.
    // Losing a window or an app in the meantime cannot authorize a paid retry.
    job.localOnly = t.localOnly || !this.costs(prompt);
    if (job.localOnly && !t.localOnly) list.mark(t.id, { localOnly: true }); // older saved shortcuts
    if (!job.asked && this.presence() === 'locked') {
      this.set(job.id, { state: 'locked', text: 'Waits until you unlock the PC' });
      const since = this.now();
      const go = await this.until(job, () => this.presence() !== 'locked' || this.now() - since > LOCKED_MS);
      if (!go) return this.dropped(job);
      if (!current()) return;
      if (this.now() - since > LOCKED_MS) return void this.missed([{ task: t, at: job.at }]);
    }
    // Nothing has changed since the last look, so nobody is told and nothing is paid.
    const { same, found } = !job.asked && !job.localOnly && this.news?.waits(t) ? await this.news.before(t) : {};
    if (this.calledOff(job)) return this.dropped(job);
    if (!current()) return;
    if (same) return void list.mark(job.id, { fails: 0, last: { ...t.last, at: this.now(), usd: 0 } });
    job.found = found;
    if (!job.asked && this.spentUp(job)) return this.tooMuch(job, t);
    if (!job.asked && this.questioned()) {
      this.set(job.id, { state: 'waiting', text: 'Waits for your answer' });
      if (!(await this.until(job, () => !this.questioned()))) return this.dropped(job);
    }
    let known = job.asked; // whether the user has heard that it is about to begin
    while (this.busy() || !known) {
      if (!current()) return;
      const { epoch } = talk;
      const busy = this.busy();
      if (!known) this.announce(job, t, busy);
      else this.set(job.id, { state: 'waiting', text: 'Waits until I’m free', until: 0 });
      let go = true;
      // The general queue replays plain text. Wait here so a local task keeps its restriction.
      const line = busy && !job.localOnly && (await this.inLine(job, t));
      if (line?.run) return this.finish(job, await line.run.over());
      if (line) {
        // It has left the line without its turn: the user took it out, or stopped everything. After a stop Bob needs a moment to let go.
        go = talk.epoch !== epoch && !this.calledOff(job) && (await this.until(job, () => !this.busy()));
      } else {
        let calm = 0;
        const end = this.now() + this.ANNOUNCE_MS;
        go = await this.until(job, () => {
          if (!busy) return talk.epoch !== epoch || this.now() >= end;
          calm = this.busy() ? 0 : calm + 1; // a pause between two steps is no end
          return calm * this.LOOK_MS >= 1200 || (calm > 1 && talk.epoch !== epoch);
        });
      }
      const stopped = talk.epoch !== epoch; // "stop", or a double Escape
      if (!go || (stopped && (job.asked || !busy))) return this.dropped(job);
      // They stopped what was going on before. That must not be followed by something else out of the blue.
      known = !stopped;
    }
    this.set(job.id, { state: 'running', text: '', until: 0, of: 0, at: 0 });
    if (!talk.active) {
      if ((await this.wake()) === false || !talk.active) return this.finish(job, { how: 'failed', text: 'I need your OpenAI key first. You can add it in Settings.' });
      this.woke = true;
    }
    if (this.calledOff(job) || !current()) return;
    this.finish(job, await this.perform(job, t));
  }

  /** Says what is about to happen, with a moment to say no. */
  announce(job, t, busy) {
    const seconds = Math.round(this.ANNOUNCE_MS / 1000);
    const line = t.when?.type === 'start' ? `You wanted me to ${isVerb(t.title) ? yours(lower(aloud(t.title, 60))) : `run “${aloud(t.title, 40)}”`} when I start.` : timeFor(t);
    this.set(job.id, busy ? { state: 'waiting', text: 'Waits until I’m free', until: 0 } : { state: 'soon', text: '', until: this.now() + this.ANNOUNCE_MS, of: this.ANNOUNCE_MS });
    // Something for every five minutes would talk all day. After the first time its card says enough.
    if (t.last && t.when?.type === 'every' && t.when.ms < OFTEN_MS) return;
    this.chime('job');
    if (busy) this.say(`${line} I’ll do it when I’m finished here.`, undefined, () => this.live.get(job.id)?.state === 'waiting', job.localOnly);
    else this.tell(`${line} I’ll begin in ${seconds} seconds.`, `${line} I’ll begin in a moment.`, job.localOnly);
    if (this.presence() !== 'here') this.notify(t.title, busy ? 'Bob does it when he has finished something else.' : `Bob starts in ${seconds} seconds.`, job.id);
  }

  // --- what it may cost -------------------------------------------------------------
  /** All that runs by itself in one day may cost as much as the user's limit, and no more. */
  left() {
    return this.settings.get('budget') - this.list.spentToday();
  }

  spentUp(job) {
    return !job.localOnly && this.list.spentToday() > 0 && this.left() < LEAST_USD;
  }

  limitText() {
    return `Today’s limit of ${money(this.settings.get('budget'))} for tasks is used up`;
  }

  tooMuch(job, t) {
    const day = new Date(this.now()).toDateString();
    const text = this.limitText();
    if (this.toldDay !== day) {
      this.say(`${text}, so I’ll leave “${aloud(t.title, 40)}” for now. You can still start it yourself.`);
      if (this.presence() !== 'here') this.notify(t.title, `${text}. You can still start it yourself.`, job.id);
    }
    this.toldDay = day; // once is enough
    this.finish(job, { how: 'limit', text: `${text}.` });
  }

  // --- Bob's own line of jobs ---------------------------------------------------------
  /**
   * While Bob is busy, a job waits in his own line if he has one: the user sees it there and can take it out.
   * @returns null when there is no line, else { run } where `run` is there once it has begun
   */
  async inLine(job, t) {
    const { talk } = this;
    if (typeof talk.enqueue !== 'function') return null;
    const line = (this.line = { job, id: null, text: t.prompt, run: null, over: false });
    line.begin = () => (line.run = this.watch(job, t, line));
    try {
      line.id = talk.enqueue(t.prompt, { title: t.title });
    } catch (e) {
      console.error('A task found no place in the line:', e.message);
      return (this.line = null);
    }
    const waits = () => this.jobs.some((x) => x.id === line.id);
    await this.until(job, () => line.run || !waits());
    if (!line.run && waits()) talk.dropJob?.(line.id);
    return line;
  }

  /** The session is handed a request. Is it our job, whose turn in the line has come? */
  begins(text) {
    const { line } = this;
    if (!line || line.run || text !== line.text || this.jobs.some((x) => x.id === line.id)) return false;
    this.talk.by = line.job;
    line.begin();
    return true;
  }

  // --- doing it -------------------------------------------------------------------------
  /**
   * Follows a run, from before it begins: what Bob says, how far he is, and that he keeps to the limit.
   * @param line its place in Bob's own line, if it came from there
   * @returns { end() to let go of it, over() resolving to { how, text, usd } when it is finished }
   */
  watch(job, t, line = null) {
    const { agent, talk, settings } = this;
    const seen = { how: 'done', text: '' };
    const pages = (job.pages = []); // what was opened for it
    const did = ({ cmd }) => agent.by === job && cmd?.op === 'open' && /^https:\/\//i.test(toUrl(cmd.target.split(/\s/)[0]) || '') && pages.push(toUrl(cmd.target.split(/\s/)[0]));
    // Its own pictures and research are part of it. The user may ask for something meanwhile, which is not.
    const own = new Set();
    // A question typed during a shortcut can change talk.by before the
    // shortcut reports its result. Its request context follows it throughout.
    const belongs = (by) => job.localOnly && talk.localTask ? talk.localTask() : by === job;
    let usd = 0;
    let picture = null, lost = null; // what belongs to it and came to nothing
    const away = this.presence() !== 'here';
    let unanswered = null, timer = null;
    const on = {
      spent: (s) => s.by === job && (usd += s.usd),
      caption: ({ kind, text, by }) => {
        if (!belongs(by)) return;
        if (['done', 'ask', 'error'].includes(kind) && text) Object.assign(seen, { how: { done: 'done', ask: 'asked', error: 'failed' }[kind], text });
      },
      made: ({ by, ok, stopped, text }) => {
        if (by === job) picture = ok ? null : { how: stopped ? 'stopped' : 'failed', text: text || 'The picture was not finished.' };
      },
      jobs: ({ items }) => {
        for (const x of this.asides) if (x.by === job) own.add(x.id);
        const bad = items.find((x) => own.has(x.id) && x.state === 'failed');
        if (bad) lost = { how: 'failed', text: `“${bad.title}” did not work out.` };
      },
      state: ({ state, detail }) => ['acting', 'thinking', 'watching', 'yielding', 'drawing'].includes(state) && this.live.get(job.id)?.state === 'running' && this.set(job.id, { text: state === 'yielding' ? 'Waits while you use the mouse' : detail || this.live.get(job.id).text }),
      plan: (p) => this.set(job.id, p ? { at: p.at, of: p.steps.length, text: p.steps[p.at - 1] } : { at: 0, of: 0 }),
      approval: (a) => {
        if (job.localOnly && a && (a.budget || !belongs(talk.by))) return;
        clearTimeout(timer);
        if (!a) return void (this.live.get(job.id)?.state === 'asking' && this.set(job.id, { state: 'running', text: '' }));
        if (unanswered) return void setImmediate(() => agent.answer(false, '', a.id)); // nobody is there, so asking again every ten minutes is no use
        this.set(job.id, { state: 'asking', text: a.question });
        if (this.presence() !== 'here') this.notify('Bob needs your OK', a.question, job.id);
        timer = setTimeout(() => {
          unanswered = a;
          agent.answer(false, 'nobody was there to answer; stop here and say what is left to do', a.id);
        }, this.ANSWER_MS);
      },
    };
    this.set(job.id, { state: 'running', text: '', until: 0, of: 0, at: 0 });
    for (const [name, fn] of Object.entries(on)) talk.on(name, fn);
    agent.on?.('did', did);
    const { epoch } = talk, spent = agent.spent, limit = agent.limit, budget = settings.get('budget');
    // Session restricts local tasks to the shortcut executor. Changing the
    // shared limit or leaving a note would affect unrelated requests meanwhile.
    const allowance = job.localOnly ? 0 : job.asked ? settings.get('budget') : Math.max(0, this.left());
    const note = `This is the task “${t.title}” from the user's list${job.asked ? '' : ', started by the clock'}.${away ? ' They may be away, so settle small things yourself' : ''}`;
    if (!job.localOnly) {
      agent.limit = Math.min(limit, spent + allowance);
      agent.note?.(note);
    }
    const end = () => {
      clearTimeout(timer);
      for (const [name, fn] of Object.entries(on)) talk.off(name, fn);
      agent.off?.('did', did);
      if (!job.localOnly) {
        if (agent.sideNotes) agent.sideNotes = agent.sideNotes.filter((n) => n !== note); // it was done without the model
        if (agent.limit < limit && settings.get('budget') === budget) agent.limit = limit; // one that they have set meanwhile stays
      }
      if (talk.by === job) talk.by = null;
    };
    const over = async (result) => {
      // Out of the line Bob says when a job is over. Should he forget to, ten quiet seconds are enough.
      const calmFor = () => (line && !line.over && talk.epoch === epoch ? 10000 / this.LOOK_MS : 3);
      // A local submit already awaited the last step, including any approval.
      for (let calm = 0, since = 0; !job.localOnly && calm < calmFor(); ) {
        await sleep(this.LOOK_MS);
        if (!this.beside(job) || agent.running) since = 0;
        else if (Date.now() - (since ||= Date.now()) > ASIDE_MOST) break;
        calm = agent.running || agent.approval || talk.busy > 0 || talk.answering || this.beside(job) || (!line && this.others.some((x) => x.state === 'running')) ? 0 : calm + 1;
      }
      // Research that there was no money left for would wait for ever.
      const over = this.asides.filter((x) => x.by === job);
      if (over.length) lost = { how: 'failed', text: `There was not enough left of the limit for “${over[0].title}”.` };
      over.forEach((x) => talk.dropJob?.(x.id));
      end();
      // A charge can arrive just before the next request. Running out of
      // today's money must not switch a repeating task off after three days.
      if (unanswered?.budget && !job.asked && !job.localOnly && usd >= allowance) return { how: 'limit', text: `${this.limitText()}.`, usd };
      if (unanswered) return { how: 'unanswered', text: `Stopped before “${short(unanswered.question.replace(/\?$/, ''), 90)}”, because nobody answered.`, usd };
      if (talk.epoch !== epoch) return { how: 'stopped', text: 'You stopped it.', usd };
      // A guarded submission can stop without emitting an error caption.
      if (unsuccessful(result)) return { how: 'failed', text: result.reason || result.text || 'I couldn’t finish the task.', usd };
      return { ...seen, ...picture, ...lost, usd };
    };
    return { over, end };
  }

  /** Hands the job to Bob. @returns { how, text, usd } */
  async perform(job, t) {
    const run = this.watch(job, t);
    try {
      this.submitting = true;
      const sent = this.talk.submit(t.prompt, { by: job, localOnly: job.localOnly });
      this.submitting = false;
      return await run.over(await sent);
    } finally {
      this.submitting = false;
      run.end();
    }
  }

  dropped(job) {
    const t = this.list.get(job.id);
    if (!t || job.wish === 'drop') return;
    if (job.wish === 'later') return void this.list.mark(job.id, { again: this.now() + job.ms, from: this.now() });
    this.finish(job, { how: 'skipped', text: '' });
  }

  finish(job, { how, text = '', usd = 0 }) {
    if (usd && !job.asked) this.list.spend(usd);
    const t = this.list.get(job.id);
    if (!t) return;
    const now = this.now();
    const failed = ['failed', 'unanswered'].includes(how) && !job.asked;
    const fails = failed ? t.fails + 1 : how === 'done' ? 0 : t.fails;
    const again = repeats(t.when) && !isOver(t.when, now);
    const patch = { fails, last: { at: now, how, text, usd } };
    if (again && fails >= GIVE_UP) Object.assign(patch, { on: false, fails: 0, last: { at: now, how: 'failed', usd, text: `Switched off after ${fails} tries that did not work. ${text}` } });
    // Something for one moment is over once it went well or was called off.
    if (!again && t.when && ['done', 'skipped', 'stopped'].includes(how)) patch.done = now;
    this.list.mark(job.id, patch);
    const seen = how === 'done' && this.news?.keep(t, { text, pages: job.pages, found: job.found });
    if (seen) this.list.mark(job.id, { seen });
    // What needs them always reaches them. That one went as planned, or did not, is only told where that is what they want:
    // a task that watches for something was set so that he speaks up.
    const wants = ['asked', 'unanswered'].includes(how) || this.ends?.() === 'all' || (this.ends?.() !== 'none' && how === 'done' && (seen || asksToBeTold(t.prompt)));
    if (this.presence() !== 'here' && wants) {
      const show = () => this.notify(how === 'done' ? t.title : `${t.title}: ${how === 'asked' ? 'Bob has a question' : 'not finished'}`, text || 'Done.', job.id);
      if (how !== 'done' || !this.holdNotice?.(show)) show();
    }
  }

  /** Back to sleep, if Bob only got up for this and nobody has started talking to him. */
  async windDown(job) {
    if (!this.woke) return;
    const { talk } = this;
    const { request } = talk;
    const asked = this.list.get(job.id)?.last?.how === 'asked';
    const end = this.now() + (asked ? 10 * MINUTE : this.LINGER_MS);
    while (this.now() < end || this.busy() || this.beside()) {
      await sleep(this.LOOK_MS);
      if (!talk.active) this.woke = false; // somebody has sent him to bed already
      if (this.current || !talk.active) return;
      if (talk.request !== request) break; // somebody has started to talk to him
    }
    this.woke = false;
    if (talk.request === request && !talk.stt?.wanted) this.rest();
  }
}

module.exports = { Runner };
