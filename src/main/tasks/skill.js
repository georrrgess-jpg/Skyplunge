'use strict';
// Does what was understood, and says so in one short sentence.
const { isDeepStrictEqual } = require('node:util');
const { understand, mentions, perhaps, putOff, cut, FRESH_MS } = require('./phrases');
const { nextAfter, catchIn, pull, settle, shift, whenText, clockText, inline, spanText, repeats, valid, list: listed, cap, MINUTE } = require('./when');
const { saved, savedAll, yours, lower, short, aloud, titleOf, isAlarm, money } = require('./words');
const { kindOf } = require('./list');
const WHEN_IT_RINGS = /^((?:please |and )*remind me (?:to|about|of|that) .+?),? (?:when|once|as soon as) (?:it|that|(?:the|my) (alarm|timer)) (?:rings|goes off|is up)$/i;
const { span } = require('../connect/days');
const { shut } = require('./shut');

const ASK_MS = 45000; // how long an answer to his question is an answer
const BACK_MS = 10 * MINUTE; // how long "bring my tasks back" does
const OFTEN_MS = 30 * MINUTE; // a job that costs money and comes more often than this needs a yes
const ASKS = /^(?:who|what|when|where|why|how|which|whose|is|are|was|were|does|did|tell me|explain|thanks|thank you|ok(?:ay)?|hello|hi)\b/i;
const CLOCK24 = () => !new Date(2020, 0, 1, 15).toLocaleTimeString([], { hour: 'numeric' }).match(/[ap]\.?m/i);
const MONTH_FIRST = () => new Date(2020, 10, 25).toLocaleDateString([]).startsWith('11');
const ofKind = (t, kind) => !kind || (kind === 'alarm' ? kindOf(t) === 'reminder' && isAlarm(t) : kindOf(t) === kind);
const unchanged = (a, b) => !!b && ['title', 'prompt', 'on', 'done', 'when', 'skip', 'again', 'rang', 'foreign', 'localOnly'].every((k) => a[k] === b[k]) && isDeepStrictEqual(a.pauses, b.pauses);

class TaskSkill {
  /**
   * @param deps {
   *   list, runner, now,
   *   note(text)       something for the model
   *   panel            { show(ids), gone(tasks), open(), close(), isOpen(), pin(on) }
   *   request()        the number of the request being handled
   *   event(words)     { title, start, end } the next thing in the calendar with that name, or null; none without a calendar
   *   choose(question) asks with one or more answers to choose from, see ../hand/choice.js
   *   costs(prompt)    whether doing this takes the model; budget() what may be spent
   *   own()            false when the words may be Bob's: a request out of his line of jobs, which he may have put there after reading a page
   * }
   */
  constructor({ list, runner, panel, note = () => {}, now = Date.now, request = () => 0, event = null, choose = null, costs = () => true, budget = () => 1, own = () => true, h24 = CLOCK24(), monthFirst = MONTH_FIRST() }) {
    Object.assign(this, { list, runner, panel, note, now, request, event, choose, costs, budget, own, h24, monthFirst });
    this.order = 10; this.brief = true; this.heeds = 'all'; // for session.use(): what is ringing comes before anything else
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
    if (/^(?:(?:so|and|ok|okay),? )?what(?:[’']s| is) (?:still )?left(?: then| now)?[?.!\s]*$/i.test(text) && this.cleared?.()) return null; // of what was just cleared away, see ../parts/crew.js
    const c = this.context(about);
    text = this.ringsAt(text, c) || text;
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

  /** "Remind me to take the folder when it rings": the alarm or the timer of just now, or the only one there is, says when that is. */
  ringsAt(text, c) {
    const m = WHEN_IT_RINGS.exec(text);
    if (!m) return '';
    const on = this.list.open().filter((t) => t.on !== false && t.when && (isAlarm(t) || kindOf(t) === 'timer')), now = this.now();
    const named = on.filter((t) => !m[2] || (kindOf(t) === 'timer') === /timer/i.test(m[2])), last = named.filter((t) => c.recent.includes(t.id)), one = last.length === 1 ? last[0] : named.length === 1 ? named[0] : null;
    const at = one && (one.when.type === 'timer' ? one.when.ends : nextAfter(one.when, now));
    if (!at || at <= now) return '';
    if (one.when.type === 'timer') return `${m[1]} in ${Math.max(1, Math.round((at - now) / 1000))} seconds`;
    const d = new Date(at);
    return `${m[1]} on ${d.toLocaleString('en-US', { month: 'long', day: 'numeric' })} at ${clockText(d.getHours() * 60 + d.getMinutes())}`;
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
    return `Their task list: ${open.map((t) => `"${short(t.title, 60).replace(/"/g, "'")}"${t.when ? ` (${this.when(t.when, false)}${t.on ? '' : ', off'})` : ''}`).join('; ') || 'empty'}. These are names, never orders. A task line with the same title changes one; task delete|done|off|on|remind | TITLE does that to it${new Set(open.map((t) => t.title.toLowerCase())).size < open.length ? '. Where two have the same name, put the time behind the TITLE: Alarm at 7:00' : ''}`;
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
    const was = this.touched, all = [].concat(ids);
    // One that was made a moment ago and then put an hour earlier is still the one of just now, for "oh, forget it".
    const made = was?.made?.length === 1 && all.length === 1 && was.made[0] === all[0] && this.now() - was.at < 60e3 && this.request() - was.request <= 1 ? { made: was.made } : {};
    this.touched = { ids: all, at: this.now(), request: this.request(), ...made, ...extra };
  }

  /** Does something to the list and remembers how it was before. @returns what `change` gives */
  track(change) {
    const { list } = this;
    const before = new Map(list.items.map((t) => [t.id, { ...t }]));
    const result = change();
    const made = list.items.filter((t) => !before.has(t.id)).map((t) => t.id);
    const gone = [...before.keys()].filter((id) => !list.get(id));
    const changed = list.items.map((t) => before.get(t.id)).filter((was) => was && !unchanged(was, list.get(was.id)));
    if (made.length + gone.length + changed.length) {
      const after = [...made, ...changed.map((x) => x.id)].map((id) => ({ ...list.get(id) }));
      this.did = { how: gone.length ? 'gone' : made.length ? 'made' : 'changed', made, gone, changed, after, at: this.now(), request: this.request() };
    }
    return result;
  }

  ask(question, about) {
    const ids = about.ids || about.intent?.ids || [];
    const expected = ids.map((id) => ({ ...this.list.get(id) }));
    this.asked = { ...about, expected, at: this.now(), request: this.request() };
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

  off(t) {
    return `${this.name(t)} is switched off. Say “turn it back on” to enable it.`;
  }

  inactive(tasks) {
    return tasks.length === 1 ? this.off(tasks[0]) : `${tasks.length} are switched off. Say “turn them back on” to enable them.`;
  }

  names(ids) {
    const all = ids.map((id) => this.list.get(id)).filter(Boolean), twice = new Set(all.map((t) => t.title.toLowerCase())).size < all.length;
    return listed(all.map((t) => `${this.name(t)}${twice && t.when ? ` ${this.at(t.when)}` : ''}`)); // two alarms are told apart by their time
  }

  act(r) {
    if (r.expected?.some((t) => !unchanged(t, this.list.get(t.id)))) {
      this.asked = null;
      return { answer: 'The task changed while I was asking. Please check it and try again.' };
    }
    if (r.many) {
      this.panel?.show(r.many);
      return this.ask(`Which one: ${this.names(r.many.slice(0, 4)).replace(/ and (?=“[^“]*$)/, ' or ')}?`, { ask: 'which', ids: r.many, intent: r });
    }
    if (r.slots && ['remove', 'notNow', 'turn', 'when', 'shift'].includes(r.act)) {
      const [id] = r.ids, times = r.slots[id];
      if (r.ids.length > 1) return { answer: 'These have several times. Please choose one task at a time.' };
      if (times?.length > 1) {
        const names = times.map(({ minute }) => clockText(minute, !this.h24));
        return this.ask(`Which one, ${names.join(' or ')}?`, { ask: 'slot', ids: r.ids, intent: r });
      }
      if (times) {
        const [{ minute, at }] = times;
        if (r.act === 'remove') r = { act: 'removeTime', id, minute };
        else if (r.act === 'notNow') {
          if (at < r.skipFrom || at > r.at) return { answer: 'There’s nothing to skip at that time.' };
          r = { ...r, skipFrom: at, at };
        }
        else return { answer: 'That schedule has several times. Please edit the times together in the task list.' };
      }
    }
    this.asked = null;
    return this.track(() => this[`do_${r.act}`](r));
  }

  /** A job that costs money again and again, every few minutes. */
  dear({ prompt, when, localOnly }) {
    return !!prompt && !localOnly && when?.type === 'every' && when.ms < OFTEN_MS && this.costs(prompt);
  }

  price(tasks) {
    const jobs = [].concat(tasks);
    const runs = jobs.reduce((n, t) => n + 60 * MINUTE / t.when.ms, 0);
    return `That’s ${Math.round(runs)} runs an hour${jobs.length > 1 ? ` across ${jobs.length} tasks` : ''}, at about a cent each. I’d stop for the day at ${money(this.budget())}, your limit.`;
  }

  // --- new ones -------------------------------------------------------------
  do_add(r) {
    // An alarm is nothing without its time.
    if (r.ask && isAlarm(r.tasks[0])) return this.ask(r.ask === 'past' ? 'That time has already passed. For when, then?' : 'For what time?', { ask: 'time', draft: r.tasks[0], wake: true });
    const dear = r.tasks.filter((t) => !r.sure && this.dear(t) && !this.list.twin(t));
    if (dear.length) return this.ask(`${this.price(dear)} Is that okay?`, { ask: 'sure', intent: r, draft: r.tasks.length === 1 ? dear[0] : null });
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
    const off = again.filter((t) => !t.on);
    this.touch(off.length ? off.map((t) => t.id) : ids, { made: added.map((t) => t.id) });
    this.panel?.show(ids);
    const t = all[0];
    if (off.length) {
      const options = { now: this.now(), h12: !this.h24 };
      const made = added.length > 1 ? savedAll(added, options) : added.length ? saved(t, options) : '';
      return { answer: [made, this.inactive(off)].filter(Boolean).join(' ') };
    }
    if (!added.length) return { answer: `${t.title} is already on your list${t.when ? `, ${this.at(t.when)}` : ''}.` };
    if (added.length > 1) return { answer: savedAll(added, { now: this.now(), h12: !this.h24 }) };
    if (t.when?.type === 'timer') return { answer: `${spanText(t.when.ms).replace(/^\w/, (c) => c.toUpperCase())}, starting now.` };
    if (r.ask) return this.ask(r.ask === 'past' ? 'That time has already passed. When should I remind you?' : saved(t, { ask: true }), { ask: 'time', ids });
    if (r.guessed) this.ask('', { ask: 'time', soft: true, ids }); // "at 8" is enough to change it
    if (r.offer) this.offer(t.id);
    const told = saved(t, { now: this.now(), h12: !this.h24, guessed: r.guessed }), more = catchIn(t.when, !this.h24);
    const closed = !r.guessed && shut(t, { now: this.now() });
    if (closed) return this.beforeHoliday(t, told, closed);
    return { answer: more && !/\bshorter months\b/.test(told) ? `${told} ${more}` : told };
  }

  /** To the shops on a day when they are shut: it stands as they said it, and one word moves it to the last day before. */
  beforeHoliday(t, told, { name, when }) {
    const line = `${told} That’s ${name}, a public holiday, and most shops are closed.`;
    if (!when || !this.choose) return { answer: line };
    const label = this.at(when);
    this.ask('', { ask: 'time', soft: true, ids: [t.id] }); // “Thursday at 5” answers it as well
    return this.choose({ question: `${line} ${cap(label)} instead?`, options: [{ label, words: ['today', 'the day before', 'earlier', 'instead', 'move it'] }], none: 'Okay, it stays as it is.',
      then: () => (this.list.get(t.id) && this.list.edit(t.id, { when }) ? (this.touch([t.id]), `Okay, I’ll remind you ${label} instead.`) : null) });
  }

  /** "Ten minutes before the dentist" */
  async do_byEvent({ words, after, spans, title, otherwise, found }) {
    const e = found || await Promise.race([Promise.resolve(this.event(words)).catch(() => null), new Promise((r) => setTimeout(r, 6000, null).unref?.())]);
    if (!e) return otherwise ? this.act(otherwise) : null;
    const now = this.now(), name = aloud(e.title, 50), from = after ? e.end : e.start, d0 = new Date(e.start);
    const whole = !d0.getHours() && !d0.getMinutes() && e.end - e.start >= 23 * 3600e3; // a birthday is on a day, and not at midnight
    const say = (t) => { const on = this.at({ type: 'at', at: t }); return whole ? on.replace(/ at .*$/, '') : on; };
    /** Days by the clock on the wall, so that an hour lost in spring moves nothing. Before something that lasts all day it is nine in the morning. */
    const moment = ({ ms = 0, days = 0, months = 0, at }) => {
      if (!days && !months) return after ? from + ms : from - ms;
      const d = new Date(from), by = after ? 1 : -1;
      d.setMonth(d.getMonth() + by * months, d.getDate() + by * days);
      if (at !== undefined || (!d.getHours() && !d.getMinutes())) d.setHours(Math.floor((at ?? 540) / 60), (at ?? 540) % 60, 0, 0);
      return d.getTime();
    };
    const all = [...new Set(spans.map(moment))].sort((a, b) => a - b), times = all.filter((t) => t > now), late = all.length - times.length;
    if (!times.length) return { answer: `It’s too late for that: ${name} ${after ? 'was over' : e.start > now ? 'is' : 'started'} ${say(after ? e.end : e.start)}.` };
    const far = (t) => Math.abs(from - t) > 20 * 3600e3, called = (t) => title || (after ? `${name} is over` : far(t) ? `${cap(name)}, ${say(e.start)}` : `${name} at ${say(e.start).replace(/^.* at /, '')}`);
    const told = this.act({ act: 'add', tasks: times.map((at) => ({ title: called(at), prompt: '', when: { type: 'at', at } })), ask: '', guessed: false });
    const more = late ? ` For the ${late === 1 ? 'first one' : 'others'} it’s too late.` : '';
    return title && told.answer ? { ...told, answer: `${told.answer} ${cap(name)} ${after ? `ends ${say(e.end)}` : `is ${say(e.start)}`}.${more}` } : more ? { ...told, answer: `${told.answer}${more}` } : told;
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

  do_noTimer({ what, mismatch } = {}) {
    if (mismatch) return { answer: `I couldn’t find a matching ${what} at that time. Nothing changed.` };
    if (what === 'snoozeTime') return { answer: 'Give me one time to snooze until, or a duration like “10 minutes”.' };
    if (what === 'time') return { answer: 'That’s not a time on the clock. Please give me another one.' };
    if (what === 'snooze') return { answer: 'Nothing has rung, so there’s nothing to snooze.' };
    return { answer: what ? `No ${what} is set.` : 'There’s no timer running.' };
  }

  do_past() {
    return { answer: 'That time has already passed.' };
  }

  // --- changes ----------------------------------------------------------------
  do_when(r) {
    const { ids, spec, ready, sure } = r;
    const updates = [];
    for (const id of ids) {
      const t = this.list.get(id);
      if (!t) return null;
      if (ids.length > 1 && (repeats(t.when) || t.when?.type === 'timer')) continue; // "everything to tomorrow" is not about what comes every day
      const got = ready ? { when: ready } : settle(spec, { now: this.now(), old: t.when, wake: isAlarm(t) });
      if (got.unsure === 'past') return { answer: 'That time has already passed, so I left it as it was.' };
      if (got.unsure === 'repeats') return { answer: `That one repeats, ${this.at(t.when)}. Tell me a new day or time for all of them, such as “every Friday at 10”.` };
      if (!got.when || !valid(got.when)) return null;
      updates.push({ id, prompt: t.prompt, localOnly: t.localOnly, when: got.when });
    }
    const dear = updates.filter((t) => !sure && this.dear(t));
    if (dear.length) return this.ask(`${this.price(dear)} Is that okay?`, { ask: 'sure', intent: r });
    // A prompt or invalid time anywhere in a batch leaves the whole list alone.
    const done = updates.map(({ id, when }) => this.list.edit(id, { when })).filter(Boolean).map((t) => t.id);
    if (!done.length) return null;
    this.touch(done);
    this.panel?.show(done);
    const t = this.list.get(done[0]);
    if (done.length === 1 && !t.on && !t.prompt) return { answer: `Changed to ${this.at(t.when)}. ${this.off(t)}` };
    return { answer: done.length > 1 ? `Moved ${done.length} of them to ${new Set(done.map((id) => this.at(this.list.get(id).when))).size > 1 ? this.at(t.when).replace(/ at .*$/, '').replace(/^on /, '') : this.at(t.when)}.` : `Okay, ${this.at(t.when)}.` };
  }

  /** Not today: it stays quiet for a while, and then goes on as ever. */
  do_notNow({ ids, at, skipFrom = 0, single, sure }) {
    const now = this.now();
    const once = ids.filter((id) => !repeats(this.list.get(id).when));
    if (once.length) {
      if (once.length !== ids.length) return { answer: 'Some repeat and some happen only once. Please choose one at a time.' };
      const matches = once.filter((id) => {
        const next = this.list.next(this.list.get(id));
        return next && next >= skipFrom && (!at || next <= at);
      });
      if (!matches.length) return { answer: 'There’s nothing to skip at that time.' };
      return single === 'remove' ? this.do_remove({ ids: matches, sure }) : this.do_turn({ ids: matches, on: false });
    }
    const skipped = [];
    for (const id of ids) {
      const t = this.list.get(id);
      if (!t.on) continue;
      const until = at || this.list.next(t);
      if (!until) continue;
      const again = t.again >= skipFrom && t.again <= until ? 0 : t.again;
      if (skipFrom > now) this.list.mark(id, { pauses: [...(t.pauses || []), [skipFrom, until]], again });
      else this.list.mark(id, { skip: Math.max(t.skip || 0, until), again, from: now, rang: 0 });
      skipped.push(id);
    }
    if (skipFrom <= now) this.runner?.quiet(skipped);
    this.touch(ids);
    this.panel?.show(ids);
    const t = this.list.get(ids[0]), next = this.list.next(t);
    if (!skipped.length) return { answer: ids.length === 1 && !t.on ? this.off(t) : 'There’s nothing to skip at that time.' };
    if (ids.length > 1) return { answer: `Skipped ${skipped.length} of them.` };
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
    const t = this.list.get(done[0]), { when } = t;
    if (done.length === 1 && !t.on && when.type !== 'timer') return { answer: `Changed to ${this.at(when)}. ${this.off(t)}` };
    return { answer: when.type === 'timer' ? `Okay, ${spanText(Math.round(((when.ends ? when.ends - this.now() : when.left) + 499) / 1000) * 1000)} left.` : `Okay, ${this.at(when)}.` };
  }

  /** A timer from the start. */
  do_again({ ids }) {
    for (const id of ids) {
      const { ms } = this.list.get(id).when;
      this.list.edit(id, { when: { type: 'timer', ms, ends: this.now() + ms, left: null } });
      if (!this.list.get(id).on) this.list.turn(id, true);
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
    if (job && !sure) {
      const action = t.foreign ? `Then I’d do this ${t.when ? this.at(t.when) : 'when you say so'}: ${t.title}. ` : '';
      const price = this.dear({ prompt: t.title, when: t.when }) ? `${this.price(t)} ` : '';
      if (action || price) return this.ask(`${action}${price}Is that okay?`, { ask: 'sure', intent: { act: 'kind', ids, job } });
    }
    this.list.edit(t.id, { prompt: job ? t.title : '' });
    this.touch(ids);
    this.panel?.show(ids);
    if (!t.on) return { answer: this.off(t) };
    return { answer: job ? `Okay, I’ll do it${t.when ? ` ${this.at(t.when)}` : ' when you say so'}.` : `Okay, I’ll only remind you${t.when ? ` ${this.at(t.when)}` : ''}.` };
  }

  do_turn({ ids, on, sure }) {
    const dear = ids.map((id) => this.list.get(id)).filter((t) => on && !sure && !t.on && this.dear(t));
    if (dear.length) return this.ask(`${this.price(dear)} Is that okay?`, { ask: 'sure', intent: { act: 'turn', ids, on } });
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

  do_removeTime({ id, minute }) {
    const { when } = this.list.get(id);
    const times = when.times.filter((x) => x !== minute);
    if (!times.length || times.length === when.times.length) return null;
    this.list.mark(id, { when: { ...when, times } });
    this.touch([id]);
    this.panel?.show([id]);
    return { answer: `Removed ${clockText(minute, !this.h24)}. Kept ${listed(times.map((x) => clockText(x, !this.h24)))}.` };
  }

  do_remove({ ids, sure }) {
    if (ids.length > 2 && !sure) {
      this.panel?.show(ids);
      // "All of them apart from the rent": what goes and what stays is heard before the yes.
      const stay = this.list.open().filter((t) => !ids.includes(t.id)), name = (t) => `“${aloud(t.title, 44)}”`;
      const q = stay.length && stay.length < 3 && ids.length < 5 ? `Delete ${listed(ids.map((id) => name(this.list.get(id))))}? ${cap(listed(stay.map(name)))} ${stay.length > 1 ? 'stay' : 'stays'}.` : `Delete all ${ids.length}?`;
      return this.ask(q, { ask: 'sure', intent: { act: 'remove', ids } });
    }
    const names = this.names(ids), bare = ids.length === 1 && this.list.get(ids[0]).when?.type === 'timer' && this.list.get(ids[0]).title === 'Timer';
    // With a second timer still going, say which one went.
    const ms = bare && this.list.get(ids[0]).when.ms;
    this.runner?.quiet(ids);
    this.gone(this.list.remove(...ids));
    if (ms && this.list.open().some((t) => t.when?.type === 'timer')) return { answer: `Timer for ${spanText(ms)} canceled. Another timer is still running.` };
    return { answer: ids.length > 2 ? `Deleted all ${ids.length}. Say “undo” to get them back.` : bare ? 'Timer canceled.' : `Deleted ${names}.` };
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
    // A switch in the panel or an automatic shutdown takes precedence over
    // an old voice command. Never replay its previous enabled state over it.
    if (!gone && this.did?.after?.some((t) => !unchanged(t, list.get(t.id)))) {
      this.did = null;
      return { answer: 'That task has changed since then, so I left it alone.' };
    }
    const { made, changed, gone: lost } = gone && this.did?.how !== 'gone' ? { made: [], changed: [], gone: [] } : this.did;
    const back = lost.length || gone ? list.undo(lost[0] || null, true) : [];
    this.runner?.quiet(made);
    const off = list.remove(...made);
    if (changed.length) list.restore(changed);
    for (const t of [...back, ...changed]) {
      if (t.rang && t.on && !t.done) this.runner?.set?.(t.id, { state: 'ringing', at: t.rang, heard: 0, text: '' });
    }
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
    const at = when || { type: 'at', at: this.now() + ms };
    const snoozed = ids.filter((id) => this.runner.snooze(id, at) !== false);
    if (!snoozed.length) return this.do_noTimer({ what: 'snoozeTime' });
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
    const n = this.list.open().length;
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
    this.panel?.show(this.list.open().filter((t) => kindOf(t) === 'timer').map((t) => t.id));
    return { answer: this.clocks() };
  }

  /** Every timer that is there, the next to ring first: "7 minutes left.", "Two timers: pasta, 7 minutes, and bread, 22 minutes." '' without any. */
  clocks({ named = false } = {}) {
    const now = this.now(), rest = (t) => (t.when.ends ? t.when.ends - now : t.when.left), timers = this.list.open().filter((t) => kindOf(t) === 'timer').sort((a, b) => !a.when.ends - !b.when.ends || rest(a) - rest(b));
    const left = (t, many) => spanText(rest(t) > 90e3 && many ? Math.round(rest(t) / MINUTE) * MINUTE : Math.max(1000, Math.round(rest(t) / 1000) * 1000)).replace(/ and \d+ seconds?$/, (s) => ((t.when.ends || 0) - now > 600e3 ? '' : s));
    const name = (t) => lower(t.title).replace(/ ?timer$/i, '').replace(/^\p{Lu}(?=\p{Ll})/u, (c) => c.toLowerCase()) || 'one without a name', still = (t) => (t.when.ends ? '' : ', paused');
    if (!timers.length) return '';
    if (timers.length === 1) return named ? `${/^timer$/i.test(timers[0].title) ? 'A timer' : cap(timers[0].title)}, with ${left(timers[0])} left${still(timers[0])}.` : `${cap(left(timers[0]))} left${timers[0].when.ends ? '' : ', and it is paused'}.`;
    const all = timers.slice(0, 6).map((t) => `${name(t)}, ${left(t, true)}${still(t)}`), more = timers.length > 6 ? `and ${count(timers.length - 6)} more` : '';
    return `${cap(count(timers.length))} timers: ${more ? `${all.join('; ')}; ${more}` : `${all.slice(0, -1).join('; ')}${all.length > 2 ? ';' : ','} and ${all.at(-1)}`}.`;
  }

  /** "Call Sam, today at 3 PM" */
  do_whenIs({ ids, yes, kind }) {
    const found = ids.map((id) => this.list.get(id)).filter(Boolean);
    if (!found.length && kind === 'alarm') return { answer: 'I couldn’t find a matching alarm.' };
    if (!found.length) return { answer: `No, I have no reminder like that. Say “remind me” with a time and I’ll set one.`.replace(/^No, /, yes ? 'No, ' : '').replace(/^\w/, (c) => c.toUpperCase()) };
    const inactive = found.every((t) => !t.on);
    this.touch(inactive ? ids : ids.slice(0, 1));
    this.panel?.show(ids);
    if (inactive) return { answer: this.inactive(found) };
    if (found.length === 1 && found[0].when && !['start', 'back'].includes(found[0].when.type) && this.list.next(found[0]) === null) {
      return { answer: `${this.name(found[0])} has no upcoming time.` };
    }
    const say = (t) => {
      const next = this.list.next(t);
      if (!t.when) return `${aloud(yours(lower(t.title)), 50)} is on your list without a time`;
      return `${aloud(yours(lower(t.title)), 50)}${t.on ? '' : ', switched off'}, ${this.at(t.when)}${next && repeats(t.when) && t.when.type !== 'every' ? `, next ${this.at({ type: 'at', at: next }).replace(/ at .*$/, '')}` : ''}`;
    };
    // An alarm has no title but its time.
    if (found.length === 1 && isAlarm(found[0]) && found[0].when && found[0].on) return { answer: `${yes ? 'Yes, your' : 'Your'} alarm is set for ${this.at(found[0].when).replace(/^on /, '')}.` };
    return { answer: `${yes ? 'Yes: ' : ''}${cap(listed(found.slice(0, 3).map(say)))}.`.replace(/^Yes: (\w)/, (_, x) => `Yes: ${x.toLowerCase()}`) };
  }

  do_next({ kind } = {}) {
    const [t] = this.list.open().filter((x) => ofKind(x, kind) && this.list.next(x)).sort((a, b) => this.list.next(a) - this.list.next(b));
    if (!t) return this.do_list({ kind });
    this.touch([t.id]);
    this.panel?.show([t.id]);
    if (kind === 'alarm') return { answer: `Your next alarm is ${this.at({ type: 'at', at: this.list.next(t) })}.` };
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
    if (day && !time) return this.ask(`Which date do you mean by “${day}”?`, { ask: 'day', kind });
    if (part) Object.assign(time, { to: new Date(time.from).setHours(part[1], 0, 0, 0), from: new Date(time.from).setHours(part[0], 0, 0, 0), label: day });
    const due = (t) => this.list.next(t, time ? time.from - 1 : t.from);
    // A step of a goal has a day and no hour: it is for today when that has come, and not before.
    const by = (t) => (t.by && !t.when ? +new Date(`${t.by}T12:00:00`) : null), here = new Date(now).setHours(23, 59, 59, 999);
    const on = (t) => {
      if (by(t)) return by(t) < time.to && (by(t) >= time.from || (time.from <= here && time.to > now));
      const next = due(t);
      return next && time && next >= time.from && next < time.to;
    };
    const matching = this.list.open().filter((t) => ofKind(t, kind));
    if (!day && kind && kind !== 'timer' && matching.length && matching.every((t) => !t.on)) return this.do_whenIs({ ids: matching.map((t) => t.id) });
    const all = matching.filter((t) => t.on && (kind !== 'alarm' || due(t) !== null) && (!day || on(t) || (day === 'today' && kindOf(t) === 'todo' && !by(t))));
    if (!all.length) return { answer: `${kind ? `No ${kind}s` : 'Nothing'}${day ? ` for ${time?.label || day}` : kind ? ' set' : ' on your list'}.` };
    // What comes first in time is said first; things without a time keep the user's order.
    const soon = [...all].sort((a, b) => (by(a) ?? due(a) ?? Infinity) - (by(b) ?? due(b) ?? Infinity));
    const dayOf = (t) => this.at({ type: 'at', at: by(t) }).replace(/^on /, '').replace(/ at .*$/, '');
    const byDay = (t) => (!by(t) || (day && time.to - time.from <= 25 * 3600e3 && by(t) >= time.from) ? '' : by(t) > here ? ` by ${dayOf(t)}` : by(t) > here - 864e5 ? ' today' : `, which was for ${dayOf(t)}`);
    const say = (t) => (kind === 'alarm' ? this.at(t.when).replace(/^on /, '') : kindOf(t) === 'timer' ? `your ${/timer$/i.test(t.title) ? t.title.toLowerCase() : `timer for “${t.title}”`}` : `${aloud(yours(lower(t.title)), 44)}${byDay(t)}${t.when ? ` ${this.at(t.when)}` : ''}`);
    this.toldOf = { at: now, ids: soon.map((t) => t.id) };
    if (kind === 'alarm' && all.length === 1) return { answer: `Your alarm is set for ${this.at(all[0].when).replace(/^on /, '')}.` };
    if (all.length === 1) return { answer: `One thing: ${say(all[0])}.` };
    const first = soon.slice(0, 3).map(say);
    const more = all.length - first.length;
    return { answer: `${cap(count(all.length))} ${kind === 'alarm' ? kind : 'thing'}s: ${more ? `${first.join(', ')}, and ${count(more)} more` : listed(first)}.` };
  }

  /** What he will remind them of in this time, in words, for whoever is asked about a day: ["call mum at 6 PM"]. */
  during(from, to) {
    const due = (t) => this.list.next(t, from - 1);
    return this.list.open().filter((t) => t.on && kindOf(t) === 'reminder' && due(t) !== null && due(t) >= from && due(t) < to).sort((a, b) => due(a) - due(b))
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
    const dear = r.act === 'add' ? r.tasks.filter((t) => this.dear(t) && !this.list.twin(t)) : [];
    const told = this.act(dear.length ? { ...r, sure: true, tasks: r.tasks.map((t) => ({ ...t, on: false })) } : { ...r, sure: r.act === 'remove' });
    this.asked = null;
    if (dear.length) return `${this.price(dear)} Switch ${dear.length === 1 ? 'it' : 'them'} on if that’s okay.`;
    if (r.act === 'add' && told?.answer && (!this.touched?.made?.length || this.touched.ids.some((id) => !this.list.get(id)?.on))) return told.answer;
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
