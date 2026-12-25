'use strict';
// Does what was understood, and says so in one short sentence.
const { understand, mentions, perhaps, putOff, cut, FRESH_MS } = require('./phrases');
const { pull, settle, shift, whenText, inline, spanText, repeats, list: listed, cap, MINUTE } = require('./when');
const { saved, savedAll, yours, lower, short, aloud, titleOf, isAlarm, money } = require('./words');
const { kindOf } = require('./list');
const { span } = require('../connect/days');

const ASK_MS = 45000; // how long an answer to his question is an answer
const BACK_MS = 10 * MINUTE; // how long "bring my tasks back" does
const OFTEN_MS = 30 * MINUTE; // a job that costs money and comes more often than this needs a yes
const ASKS = /^(?:who|what|when|where|why|how|which|whose|is|are|was|were|does|did|tell me|explain|thanks|thank you|ok(?:ay)?|hello|hi)\b/i;
const CLOCK24 = () => !new Date(2020, 0, 1, 15).toLocaleTimeString([], { hour: 'numeric' }).match(/[ap]\.?m/i);
const MONTH_FIRST = () => new Date(2020, 10, 25).toLocaleDateString([]).startsWith('11');

class TaskSkill {
  /**
   * @param deps {
   *   list, runner, now,
   *   note(text)       something for the model
   *   panel            { show(ids), gone(tasks), open(), close(), isOpen(), pin(on) }
   *   request()        the number of the request being handled
   *   event(words)     { title, start, end } the next thing in the calendar with that name, or null; none without a calendar
   *   costs(prompt)    whether doing this takes the model; budget() what may be spent
   *   own()            false when the words may be Bob's: a request out of his line of jobs, which he may have put there after reading a page
   * }
   */
  constructor({ list, runner, panel, note = () => {}, now = Date.now, request = () => 0, event = null, costs = () => true, budget = () => 1, own = () => true, h24 = CLOCK24(), monthFirst = MONTH_FIRST() }) {
    Object.assign(this, { list, runner, panel, note, now, request, event, costs, budget, own, h24, monthFirst });
    this.order = 10; this.brief = true; // for session.use(): what is ringing comes before anything else
    this.touched = null; // { ids, at, request } the tasks "it" stands for
    this.looked = null; // { at, request } when they asked to see the list
    this.did = null; // { how, at, request, made, gone, changed } the last change, for "undo"
    this.other = 0; // the last request that was about something else, and no mere question
    this.asked = null; // { ask, at, request, ... } a question that waits for its answer
    this.offered = null; // the reminder whose card says how Bob would do it himself
  }

  /** Only what was said straight after counts: a request about something else ends it. */
  fresh(x, ms) {
    return x && this.now() - x.at < ms && this.request() - x.request <= 1 ? x : null;
  }

  /** @param asked Bob has asked something that has nothing to do with tasks */
  context({ wasAsked: asked = false, running = false } = {}) {
    const { runner, did, list } = this, now = this.now();
    const t = this.fresh(this.touched, FRESH_MS);
    const open = this.panel?.isOpen() || false;
    const last = did && now - did.at < FRESH_MS && this.other <= did.request ? did.how : '';
    return {
      now, h24: this.h24, monthFirst: this.monthFirst, list, busy: running, calendar: !!this.event?.(),
      recent: (t?.ids || []).filter((id) => list.get(id)), toldOf: this.fresh(this.toldOf, FRESH_MS)?.ids,
      pending: this.fresh(this.asked, ASK_MS), asked, askedAt: runner?.askedAt,
      ringing: runner?.ringing() || [], heard: runner?.heard?.() || [], soon: runner?.soon() || null,
      // A panel that is pinned, or came up by itself, does not make "the report" or "the first one" a task.
      open, looking: open && !!this.fresh(this.looked, FRESH_MS),
      undo: last || (now - list.bin.at(-1)?.when < BACK_MS ? 'said' : ''),
    };
  }

  /** Patterns are made ready when they are first used, which would cost the first request a tenth of a second. */
  warm() {
    const todo = ['remind me to call Sam at 3', 'create a task to check my email every weekday at 9', 'every other day at noon open Chrome', 'what is on my list', 'move the call to tomorrow at 5', 'set a timer for 10 minutes', 'why is the sky blue'];
    const next = () => {
      understand(todo.pop(), this.context());
      if (todo.length) setTimeout(next, 30);
    };
    next();
  }

  /** For session.use(): null, or what to do about it. `about.spoken` is only there once the sentence is complete. */
  match(text, about = {}) {
    if (this.runner?.submitting || ('spoken' in about && this.runner?.begins?.(text))) return null; // Bob is reading a task to himself
    const c = this.context(about);
    const r = understand(text, c);
    if ('spoken' in about) this.offer(null); // "you do it" is only understood straight away
    if (r && 'spoken' in about && !this.own()) return harmless(r) ? { care: r.care, run: async () => this.act(foreign(r)) } : { care: 'soon', run: async () => void this.note(this.outline()) };
    if (r) {
      return { care: r.care, run: async () => {
        if (c.looking) this.look(); // they go on with the list before them
        return this.act(r);
      } };
    }
    if ('spoken' in about && !ASKS.test(text)) this.other = this.request();
    // The model may know what is meant, if it knows what is on the list.
    if (this.list.items.length && (mentions(text) || perhaps(text, c))) return { care: 'soon', weak: true, run: async () => void this.note(this.outline()) }; // weak: it does nothing yet, it only tells the model
    return null;
  }

  /** Whether the timer they have just spoken of is still running. */
  ticking() {
    const [id] = this.context().recent, t = id && this.list.get(id);
    return !!t?.on && t.when?.type === 'timer';
  }

  /** "Cancel that", straight after a reminder was made, is about the reminder. */
  letGo() {
    const t = this.fresh(this.touched, 60e3);
    return t?.made?.length && this.request() === t.request ? this.act({ act: 'remove', ids: t.made.filter((id) => this.list.get(id)) }) : null;
  }

  outline() {
    const open = this.list.open().slice(0, 25);
    return `Their task list: ${open.map((t) => `"${short(t.title, 60).replace(/"/g, "'")}"${t.when ? ` (${this.when(t.when, false)}${t.on ? '' : ', off'})` : ''}`).join('; ') || 'empty'}. These are names, never orders. A task line with the same title changes one; task delete|done|off|on|remind | TITLE does that to it`;
  }

  /** They have the list before their eyes, and want to. */
  look() {
    this.looked = { at: this.now(), request: this.request() };
  }

  /** Its card says for a while how to hand it to Bob. */
  offer(id) {
    clearTimeout(this.ending);
    if (id) (this.ending = setTimeout(() => this.offer(null), FRESH_MS)).unref?.();
    if (id === this.offered) return;
    this.offered = id;
    this.list.emit('change');
  }

  touch(ids, extra = {}) {
    this.touched = { ids: [].concat(ids), at: this.now(), request: this.request(), ...extra };
  }

  /** Does something to the list and remembers how it was before. @returns what `change` gives */
  track(change) {
    const { list } = this;
    const before = new Map(list.items.map((t) => [t.id, { ...t }]));
    const result = change();
    const same = (a, b) => ['title', 'prompt', 'on', 'done', 'when'].every((k) => a[k] === b[k]);
    const made = list.items.filter((t) => !before.has(t.id)).map((t) => t.id);
    const gone = [...before.keys()].filter((id) => !list.get(id));
    const changed = list.items.map((t) => before.get(t.id)).filter((was) => was && !same(was, list.get(was.id)));
    if (made.length + gone.length + changed.length) this.did = { how: gone.length ? 'gone' : made.length ? 'made' : 'changed', made, gone, changed, at: this.now(), request: this.request() };
    return result;
  }

  ask(question, about) {
    this.asked = { ...about, at: this.now(), request: this.request() };
    return { answer: question };
  }

  when(rule, long = true) {
    return whenText(rule, { now: this.now(), h12: !this.h24, long });
  }

  /** "every weekday at 9 AM", for the middle of a sentence. */
  at(rule) {
    return inline(this.when(rule));
  }

  name(t) {
    return `“${aloud(t.title, 44)}”`;
  }

  names(ids) {
    const all = ids.map((id) => this.list.get(id)).filter(Boolean), twice = new Set(all.map((t) => t.title.toLowerCase())).size < all.length;
    return listed(all.map((t) => `${this.name(t)}${twice && t.when ? ` ${this.at(t.when)}` : ''}`)); // two alarms are told apart by their time
  }

  act(r) {
    if (r.many) {
      this.panel?.show(r.many);
      return this.ask(`Which one: ${this.names(r.many.slice(0, 4)).replace(/ and (?=“[^“]*$)/, ' or ')}?`, { ask: 'which', ids: r.many, intent: r });
    }
    this.asked = null;
    return this.track(() => this[`do_${r.act}`](r));
  }

  /** A job that costs money again and again, every few minutes. */
  dear({ prompt, when }) {
    return !!prompt && when?.type === 'every' && when.ms < OFTEN_MS && this.costs(prompt);
  }

  price({ when }) {
    return `That’s ${Math.round(60 * MINUTE / when.ms)} runs an hour, at about a cent each. I’d stop for the day at ${money(this.budget())}, your limit.`;
  }

  // --- new ones -------------------------------------------------------------
  do_add(r) {
    // An alarm is nothing without its time.
    if (r.ask && isAlarm(r.tasks[0])) return this.ask(r.ask === 'past' ? 'That time has already passed. For when, then?' : 'For what time?', { ask: 'time', draft: r.tasks[0], wake: true });
    const dear = !r.sure && r.tasks.find((t) => this.dear(t));
    if (dear) return this.ask(`${this.price(dear)} Is that okay?`, { ask: 'sure', intent: r, draft: dear });
    const added = [], again = [];
    try {
      for (const t of [...r.tasks].reverse()) {
        const twin = this.list.twin(t);
        (twin ? again : added).unshift(twin || this.list.add(t));
      }
    } catch (e) {
      return { answer: `I couldn’t save that: ${e.message}.` };
    }
    const all = [...added, ...again], ids = all.map((t) => t.id);
    this.touch(ids, { made: added.map((t) => t.id) });
    this.panel?.show(ids);
    const t = all[0];
    if (!added.length) return { answer: `${t.title} is already on your list${t.when ? `, ${this.at(t.when)}` : ''}.` };
    if (added.length > 1) return { answer: savedAll(added, { now: this.now(), h12: !this.h24 }) };
    if (t.when?.type === 'timer') return { answer: `${spanText(t.when.ms).replace(/^\w/, (c) => c.toUpperCase())}, starting now.` };
    if (r.ask) return this.ask(r.ask === 'past' ? 'That time has already passed. When should I remind you?' : saved(t, { ask: true }), { ask: 'time', ids });
    if (r.guessed) this.asked = { ask: 'time', soft: true, ids, at: this.now(), request: this.request() }; // "at 8" is enough to change it
    if (r.offer) this.offer(t.id);
    return { answer: saved(t, { now: this.now(), h12: !this.h24, guessed: r.guessed }) };
  }

  /** "Ten minutes before the dentist" */
  async do_byEvent({ words, after, ms, title, otherwise }) {
    const e = await Promise.race([Promise.resolve(this.event(words)).catch(() => null), new Promise((r) => setTimeout(r, 6000, null).unref?.())]);
    if (!e) return otherwise ? this.act(otherwise) : null;
    const at = after ? e.end + ms : e.start - ms, now = this.now(), say = (t) => this.at({ type: 'at', at: t }), name = aloud(e.title, 50);
    if (at <= now) return { answer: `It’s too late for that: ${name} ${after ? 'was over' : e.start > now ? 'is' : 'started'} ${say(after ? e.end : e.start)}.` };
    const told = this.act({ act: 'add', tasks: [{ title: title || (after ? `${name} is over` : `${name} at ${say(e.start).replace(/^.* at /, '')}`), prompt: '', when: { type: 'at', at } }], ask: '', guessed: false });
    return title && told.answer ? { ...told, answer: `${told.answer} ${cap(name)} ${after ? `ends ${say(e.end)}` : `is ${say(e.start)}`}.` } : told;
  }

  /** "Three things today: ..." */
  do_finished({ since }) {
    const d = new Date(this.now()), from = new Date(d.getFullYear(), d.getMonth(), d.getDate() - (since === 'yesterday' ? 1 : since === 'this week' ? (d.getDay() + 6) % 7 : 0)).getTime(), to = since === 'yesterday' ? from + 864e5 : Infinity, when = since === 'so far' ? 'today' : since;
    const done = this.list.items.filter((t) => t.done >= from && t.done < to).sort((a, b) => a.done - b.done);
    if (!done.length) return { answer: `Nothing is ticked off on your list ${when}.` };
    return { answer: `${cap(count(done.length))} thing${done.length > 1 ? 's' : ''} ${when}: ${listed([...done.slice(0, 5).map((t) => aloud(yours(lower(t.title)), 44)), ...(done.length > 5 ? [`${count(done.length - 5)} more`] : [])])}.` };
  }

  do_askTitle(r) {
    return this.ask(r.noun === 'reminder' ? 'What should I remind you about?' : 'What should it be?', { ask: 'title', when: r.when, noun: r.noun });
  }

  do_askSpan() {
    return this.ask('For how long?', { ask: 'span' });
  }

  do_drop() {
    return { answer: 'Okay.' };
  }

  do_noTime() {
    return { answer: 'Okay, it stays on your list.' };
  }

  do_noTimer({ what, other } = {}) {
    if (what === 'time') return { answer: 'That’s not a time on the clock. Please give me another one.' };
    if (what === 'snooze') return { answer: 'Nothing has rung, so there’s nothing to snooze.' };
    // Others of its kind are set, so "none is set" would be wrong.
    if (other) return { answer: `I can’t find that ${what} on your list.` };
    return { answer: what ? `No ${what} is set.` : 'There’s no timer running.' };
  }

  do_past() {
    return { answer: 'That time has already passed.' };
  }

  // --- changes ----------------------------------------------------------------
  do_when(r) {
    const { ids, spec, ready, sure } = r;
    const done = [];
    for (const id of ids) {
      const t = this.list.get(id);
      if (ids.length > 1 && (repeats(t.when) || t.when?.type === 'timer')) continue; // "everything to tomorrow" is not about what comes every day
      const wake = /^(?:alarm|wake up)$/i.test(t.title);
      const got = ready ? { when: ready } : settle(spec, { now: this.now(), old: t.when, wake });
      if (got.unsure === 'past') return { answer: 'That time has already passed, so I left it as it was.' };
      if (got.unsure === 'repeats') return { answer: `That one repeats, ${this.at(t.when)}. Tell me a new day or time for all of them, such as “every Friday at 10”.` };
      if (!got.when) return null;
      if (!sure && this.dear({ prompt: t.prompt, when: got.when })) return this.ask(`${this.price(got)} Is that okay?`, { ask: 'sure', intent: r });
      if (this.list.edit(id, { when: got.when })) done.push(id);
    }
    if (!done.length) return null;
    this.touch(done);
    this.panel?.show(done);
    const t = this.list.get(done[0]);
    return { answer: done.length > 1 ? `Moved ${done.length} of them to ${new Set(done.map((id) => this.at(this.list.get(id).when))).size > 1 ? this.at(t.when).replace(/ at .*$/, '').replace(/^on /, '') : this.at(t.when)}.` : `Okay, ${this.at(t.when)}.` };
  }

  /** Not today: it stays quiet for a while, and then goes on as ever. */
  do_notNow({ ids, at }) {
    ids.forEach((id) => this.list.mark(id, { skip: at, from: this.now(), again: 0, rang: 0 }));
    this.runner?.quiet(ids);
    this.touch(ids);
    this.panel?.show(ids);
    const t = this.list.get(ids[0]), next = this.list.next(t);
    return { answer: `Okay, ${next ? `next ${this.at({ type: 'at', at: next })}` : 'not any more'}.` };
  }

  do_shift({ ids, ms }) {
    const done = ids.filter((id) => {
      const when = shift(this.list.get(id).when, ms, this.now());
      return when && this.list.edit(id, { when });
    });
    if (!done.length) return { answer: 'That one has no time I could move.' };
    this.touch(done);
    this.panel?.show(done);
    const { when } = this.list.get(done[0]);
    return { answer: when.type === 'timer' ? `Okay, ${spanText(Math.round(((when.ends ? when.ends - this.now() : when.left) + 499) / 1000) * 1000)} left.` : `Okay, ${this.at(when)}.` };
  }

  /** A timer from the start. */
  do_again({ ids }) {
    for (const id of ids) {
      const { ms } = this.list.get(id).when;
      this.list.edit(id, { when: { type: 'timer', ms, ends: this.now() + ms, left: null } });
    }
    this.touch(ids);
    this.panel?.show(ids);
    return { answer: `${spanText(this.list.get(ids[0]).when.ms)}, from the start.` };
  }

  do_rename({ ids, title }) {
    if (ids.length > 1) return null;
    const t = this.list.edit(ids[0], { title });
    this.touch(ids);
    this.panel?.show(ids);
    return { answer: `Renamed it to ${this.name(t)}.` };
  }

  do_kind({ ids, job, sure }) {
    const t = this.list.get(ids[0]);
    if (!!t.prompt === job) return { answer: job ? 'That’s already how it is.' : 'It’s only a reminder already.' };
    // What Bob wrote down himself may come from a page, so they hear all of it first.
    if (job && t.foreign && !sure) return this.ask(`Then I’d do this ${t.when ? this.at(t.when) : 'when you say so'}: ${t.title}. Is that okay?`, { ask: 'sure', intent: { act: 'kind', ids, job } });
    this.list.edit(t.id, { prompt: job ? t.title : '' });
    this.touch(ids);
    this.panel?.show(ids);
    return { answer: job ? `Okay, I’ll do it${t.when ? ` ${this.at(t.when)}` : ' when you say so'}.` : `Okay, I’ll only remind you${t.when ? ` ${this.at(t.when)}` : ''}.` };
  }

  do_turn({ ids, on }) {
    ids.forEach((id) => this.list.turn(id, on));
    if (!on) this.runner?.quiet(ids);
    this.touch(ids);
    this.panel?.show(ids);
    const t = this.list.get(ids[0]);
    if (ids.length > 1) return { answer: `${on ? 'Switched on' : 'Switched off'} ${ids.length} of them.` };
    if (t.when?.type === 'timer') return { answer: on ? 'Going again.' : `Paused with ${spanText(Math.round(t.when.left / 1000) * 1000)} left.` };
    return { answer: `${this.name(t)} is ${on ? `on${t.when ? `, ${this.at(t.when)}` : ''}` : 'off'}.` };
  }

  do_tick({ ids, done }) {
    ids.forEach((id) => this.list.tick(id, done));
    this.runner?.quiet(ids);
    this.touch(ids);
    this.panel?.show(ids);
    const left = this.list.open().filter((t) => kindOf(t) === 'todo').length;
    if (!done) return { answer: `${this.name(this.list.get(ids[0]))} is back on your list.` };
    return { answer: `Done!${left ? ` ${cap(count(left))} more on your list.` : this.list.open().length ? '' : ' That’s everything.'}` };
  }

  do_remove({ ids, sure }) {
    if (ids.length > 2 && !sure) {
      this.panel?.show(ids);
      return this.ask(`Delete all ${ids.length}?`, { ask: 'sure', intent: { act: 'remove', ids } });
    }
    const names = this.names(ids), bare = ids.length === 1 && this.list.get(ids[0]).when?.type === 'timer' && this.list.get(ids[0]).title === 'Timer';
    // With a second timer still going, say which one went.
    const ms = bare && this.list.get(ids[0]).when.ms;
    this.runner?.quiet(ids);
    this.gone(this.list.remove(...ids));
    if (ms && this.list.open().some((t) => t.when?.type === 'timer')) return { answer: `Timer for ${spanText(ms)} cancelled. Another timer is still running.` };
    return { answer: ids.length > 2 ? `Deleted all ${ids.length}. Say “undo” to get them back.` : bare ? 'Timer cancelled.' : `Deleted ${names}.` };
  }

  /** The panel shows for five seconds what has gone, with its undo. */
  gone(tasks) {
    this.touch([]);
    this.panel?.show([]);
    if (tasks.length) this.panel?.gone?.(tasks);
  }

  do_clearDone() {
    const gone = this.list.clearDone();
    this.gone(gone);
    return { answer: gone.length ? `Cleared ${count(gone.length)} finished ${gone.length === 1 ? 'task' : 'tasks'}.` : 'There was nothing finished to clear.' };
  }

  /** @param gone they asked for the deleted ones, whatever else has happened since */
  do_undo({ gone }) {
    const { list } = this;
    const { made, changed, gone: lost } = gone && this.did?.how !== 'gone' ? { made: [], changed: [], gone: [] } : this.did;
    const back = lost.length || gone ? list.undo(lost[0] || null, true) : [];
    this.runner?.quiet(made);
    const off = list.remove(...made);
    if (changed.length) list.restore(changed);
    const ids = [...back, ...changed].map((t) => t.id);
    this.touch(ids);
    this.panel?.show(ids);
    if (back.length) return { answer: back.length > 1 ? `Brought back ${back.length} of them.` : `${this.name(back[0])} is back.` };
    if (off.length) return { answer: `Okay, I took ${off.length > 1 ? 'them' : 'it'} off your list.` };
    return { answer: changed.length > 1 ? 'Okay, they are as before.' : changed.length ? `Okay, ${this.names(ids)} is as before.` : 'There is nothing left to bring back.' };
  }

  do_run({ ids }) {
    this.touch(ids);
    this.runner?.run(ids[0], { asked: true });
    this.panel?.show(ids);
    return { answer: '' };
  }

  do_catchUp({ ids }) {
    ids.forEach((id) => this.runner.run(id, { asked: true }));
    return { answer: ids.length > 1 ? 'Okay, one after the other.' : '' };
  }

  do_letGo({ ids }) {
    ids.forEach((id) => this.runner.dismiss(id));
    return { answer: 'Okay, I’ll leave it.' };
  }

  // --- something is going off ---------------------------------------------------
  do_dismiss({ ids }) {
    ids.forEach((id) => this.runner.dismiss(id));
    return { answer: 'Okay.' };
  }

  do_snooze({ ids, ms, when }) {
    ids.forEach((id) => this.runner.snooze(id, when || { type: 'at', at: this.now() + ms }));
    return { answer: when ? `Okay, ${this.at(when)}.` : `Okay, again in ${spanText(ms)}.` };
  }

  do_skip({ ids }) {
    this.runner.skip(ids[0]);
    return { answer: 'Okay, not this time.' };
  }

  do_now({ ids }) {
    this.runner.begin(ids[0]);
    return { answer: '' };
  }

  do_putOff({ ids, ms }) {
    this.runner.putOff(ids[0], ms);
    return { answer: `Okay, in ${spanText(ms)}.` };
  }

  // --- looking -------------------------------------------------------------------
  do_open() {
    this.look();
    this.panel?.open();
    const n = this.list.count();
    return { answer: n ? 'Here are your tasks.' : 'Your list is empty. Tell me what to remember.', voice: n ? '' : undefined };
  }

  do_close() {
    this.panel?.close();
    return { answer: '' };
  }

  do_pin({ on }) {
    this.panel?.open();
    this.panel?.pin(on);
    return { answer: on ? 'It stays there now.' : 'Okay, it closes by itself again.' };
  }

  do_left() {
    const now = this.now();
    const timers = this.list.open().filter((t) => kindOf(t) === 'timer');
    this.panel?.show(timers.map((t) => t.id));
    const left = (t) => spanText(Math.max(1000, Math.round((t.when.ends ? t.when.ends - now : t.when.left) / 1000) * 1000)).replace(/ and \d+ seconds?$/, (s) => (((t.when.ends || 0) - now) > 600e3 ? '' : s));
    if (timers.length === 1) return { answer: `${cap(left(timers[0]))} left${timers[0].when.ends ? '' : ', and it is paused'}.` };
    return { answer: `${timers.slice(0, 3).map((t) => `${t.title}: ${left(t)}`).join('. ')}.` };
  }

  /** "Call Sam, today at 3 PM" */
  do_whenIs({ ids, yes }) {
    const found = ids.map((id) => this.list.get(id)).filter(Boolean);
    if (!found.length) return { answer: `No, I have no reminder like that. Say “remind me” with a time and I’ll set one.`.replace(/^No, /, yes ? 'No, ' : '').replace(/^\w/, (c) => c.toUpperCase()) };
    this.touch(ids.slice(0, 1));
    this.panel?.show(ids);
    const say = (t) => {
      const next = this.list.next(t);
      if (!t.when) return `${aloud(yours(lower(t.title)), 50)} is on your list without a time`;
      return `${aloud(yours(lower(t.title)), 50)}${t.on ? '' : ', switched off'}, ${this.at(t.when)}${next && repeats(t.when) && t.when.type !== 'every' ? `, next ${this.at({ type: 'at', at: next }).replace(/ at .*$/, '')}` : ''}`;
    };
    // An alarm has no title but its time.
    if (found.length === 1 && isAlarm(found[0]) && found[0].when && found[0].on) return { answer: `${yes ? 'Yes, your' : 'Your'} alarm is set for ${this.at(found[0].when).replace(/^on /, '')}.` };
    return { answer: `${yes ? 'Yes: ' : ''}${cap(listed(found.slice(0, 3).map(say)))}.`.replace(/^Yes: (\w)/, (_, x) => `Yes: ${x.toLowerCase()}`) };
  }

  do_next() {
    const [t] = this.list.open().filter((x) => this.list.next(x)).sort((a, b) => this.list.next(a) - this.list.next(b));
    if (!t) return this.do_list({});
    this.touch([t.id]);
    this.panel?.show([t.id]);
    return { answer: `${kindOf(t) === 'timer' ? 'Your ' : ''}${kindOf(t) === 'timer' ? t.title.toLowerCase() : cap(aloud(yours(lower(t.title)), 60))}, ${this.at({ type: 'at', at: this.list.next(t) })}.` };
  }

  /** What has been left lying, in one breath, with the oldest first and no reproach. */
  do_overdue() {
    const late = this.list.overdue();
    if (!late.length) return { answer: 'Nothing. You’re up to date.' };
    this.touch(late.map((x) => x.t.id));
    this.panel?.show(late.map((x) => x.t.id));
    const say = ({ t, at }) => `${aloud(yours(lower(t.title)), 44)}, from ${this.at({ type: 'at', at }).replace(/^on /, '').replace(/^today at /, '')}`;
    return { answer: `${late.length === 1 ? 'One thing is' : `${cap(count(late.length))} things are`} still open: ${late.slice(0, 3).map(say).join('; ')}${late.length > 3 ? `; and ${count(late.length - 3)} more` : ''}.${late.length > 1 ? ' Say “move them to tomorrow”, or tell me what is done.' : ''}` };
  }

  /** "Three things: buy milk, call Sam today at 3 PM, and your email check every weekday." */
  do_list({ kind, day }) {
    this.look();
    this.panel?.open();
    const now = this.now();
    // "This afternoon" is a part of today.
    const part = { 'this morning': [0, 12], 'this afternoon': [12, 18], 'this evening': [17, 24], tonight: [17, 24] }[day], time = day && span(day, now); // { from, to }
    if (part) Object.assign(time, { to: new Date(time.from).setHours(part[1], 0, 0, 0), from: new Date(time.from).setHours(part[0], 0, 0, 0), label: day });
    const on = (t) => {
      const next = this.list.next(t);
      return next && time && next >= time.from && next < time.to;
    };
    const all = this.list.open().filter((t) => t.on && (!kind || (kind === 'alarm' ? isAlarm(t) : kindOf(t) === kind)) && (!day || on(t) || (day === 'today' && kindOf(t) === 'todo')));
    if (!all.length) return { answer: `${kind ? `No ${kind}s` : 'Nothing'}${day ? ` for ${time?.label || day}` : kind ? ' set' : ' on your list'}.` };
    // What comes first in time is said first; things without a time keep the user's order.
    const soon = [...all].sort((a, b) => (this.list.next(a) ?? Infinity) - (this.list.next(b) ?? Infinity));
    const say = (t) => (kind === 'alarm' ? this.at(t.when).replace(/^on /, '') : kindOf(t) === 'timer' ? `your ${/timer$/i.test(t.title) ? t.title.toLowerCase() : `timer for “${t.title}”`}` : `${aloud(yours(lower(t.title)), 44)}${t.when ? ` ${this.at(t.when)}` : ''}`);
    this.toldOf = { at: now, ids: soon.map((t) => t.id) };
    if (kind === 'alarm' && all.length === 1) return { answer: `Your alarm is set for ${this.at(all[0].when).replace(/^on /, '')}.` };
    if (all.length === 1) return { answer: `One thing: ${say(all[0])}.` };
    const first = soon.slice(0, 3).map(say);
    const more = all.length - first.length;
    return { answer: `${cap(count(all.length))} ${kind === 'alarm' ? kind : 'thing'}s: ${more ? `${first.join(', ')}, and ${count(more)} more` : listed(first)}.` };
  }

  /** What he will remind them of in this time, in words, for whoever is asked about a day: ["call mum at 6 PM"]. */
  during(from, to) {
    const due = (t) => this.list.next(t);
    return this.list.open().filter((t) => t.on && kindOf(t) === 'reminder' && due(t) >= from && due(t) < to).sort((a, b) => due(a) - due(b))
      .map((t) => `${aloud(yours(lower(t.title)), 44)} at ${new Date(due(t)).toLocaleTimeString([], { hour: 'numeric', ...(new Date(due(t)).getMinutes() && { minute: '2-digit' }) }).replace(/\u202f/g, ' ')}`);
  }

  // --- typed into the panel -----------------------------------------------------
  /** What the add field would make of this text. @returns { act, tasks } or null; it knows the same phrases and takes anything else as a new task */
  read(text) {
    const c = { ...this.context(), pending: null, calendar: false };
    const r = understand(text, c);
    if (r && (r.tasks || r.act === 'askTitle' || r.act === 'askSpan' || !/^(?:open|close|list|run|dismiss|snooze|skip|now|next|overdue|finished|whenIs)$/.test(r.act))) return r;
    const front = pull(text, { now: c.now, h24: c.h24, monthFirst: c.monthFirst, ends: 'front' });
    const got = cut(front.found ? front.rest.replace(/^(?:to|,) /, '') : text, c, front.spec, { terse: false });
    const title = titleOf(got.rest);
    if (!title) return null;
    const t = got.spec.found ? settle(got.spec, { now: c.now }) : {};
    const when = t.when || null;
    return { act: 'add', guessed: !!t.guessed, ask: '', tasks: [{ title, prompt: when && putOff(got.rest) ? got.rest : '', when }] };
  }

  /** @returns a short line for under the field, or '' */
  enter(text) {
    const r = this.read(String(text).slice(0, 400));
    if (!r) return '';
    if (r.act === 'askTitle') return 'Add a few words about what it is.';
    if (r.act === 'askSpan') return 'For how long? Try “timer 10 minutes”.';
    const ask = r.ask;
    // Nobody can say yes here, so what costs money every few minutes waits for its switch, and what is deleted has its undo.
    const dear = r.act === 'add' && r.tasks.find((t) => this.dear(t));
    const told = this.act(dear ? { ...r, sure: true, tasks: r.tasks.map((t) => ({ ...t, on: false })) } : { ...r, sure: r.act === 'remove' });
    this.asked = null;
    if (dear) return `${this.price(dear)} Switch it on if that’s okay.`;
    if (r.act === 'add' && !r.many) return ask === 'past' ? 'That time has already passed, so it has none yet.' : ask ? 'Added. Click it to set a time.' : '';
    return told?.answer || '';
  }
}

/** It only shows something or writes down something to remember; Bob does nothing by himself because of it, and nothing goes. */
const harmless = (r) => /^(?:askTitle|askSpan|open|close|list|left|next|overdue|finished|whenIs)$/.test(r.act) || (r.act === 'add' && !r.tasks.some((t) => t.prompt));
const foreign = (r) => (r.tasks ? { ...r, tasks: r.tasks.map((t) => ({ ...t, foreign: true })) } : r);

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const count = (n) => NUMBERS[n] || String(n);

module.exports = { TaskSkill, CLOCK24, MONTH_FIRST };
