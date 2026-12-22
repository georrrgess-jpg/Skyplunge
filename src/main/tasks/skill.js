'use strict';
// Does what was understood, and says so in one short sentence.
const { understand, mentions, cut, FRESH_MS } = require('./phrases');
const { pull, settle, shift, whenText, inline, spanText, list: listed, cap, dayKey } = require('./when');
const { saved, yours, lower, short, forBob, titleOf, isAlarm } = require('./words');
const { kindOf } = require('./list');

const ASK_MS = 45000; // how long an answer to his question is an answer
const CLOCK24 = () => !new Date(2020, 0, 1, 15).toLocaleTimeString([], { hour: 'numeric' }).match(/[ap]\.?m/i);
const MONTH_FIRST = () => new Date(2020, 10, 25).toLocaleDateString([]).startsWith('11');

class TaskSkill {
  /**
   * @param deps { list, runner, note(text) for the model, panel: { show(ids), open(), close(), isOpen(), pin(on) }, now, request: () => the number of the request being handled }
   */
  constructor({ list, runner, panel, note = () => {}, now = Date.now, request = () => 0, h24 = CLOCK24(), monthFirst = MONTH_FIRST() }) {
    Object.assign(this, { list, runner, panel, note, now, request, h24, monthFirst });
    this.touched = null; // { ids, at, request } the tasks "it" stands for
    this.asked = null; // { ask, at, request, ... } a question that waits for its answer
  }

  /** Only what was said straight after counts: a request about something else ends it. */
  fresh(x, ms) {
    return x && this.now() - x.at < ms && this.request() - x.request <= 1 ? x : null;
  }

  context() {
    const t = this.fresh(this.touched, FRESH_MS);
    return {
      now: this.now(), h24: this.h24, monthFirst: this.monthFirst, list: this.list,
      recent: (t?.ids || []).filter((id) => this.list.get(id)),
      pending: this.fresh(this.asked, ASK_MS),
      ringing: this.runner?.ringing() || [], soon: this.runner?.soon() || null,
      open: this.panel?.isOpen() || false, undo: !!t?.undo,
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

  /** For session.use(): null, or what to do about it. */
  match(text) {
    if (this.runner?.submitting) return null; // Bob is reading a task to himself
    const r = understand(text, this.context());
    if (r) return { care: r.care, run: async () => this.act(r) };
    // The model may know what is meant, if it knows what is on the list.
    if (this.list.items.length && mentions(text)) return { care: 'soon', run: async () => void this.note(this.outline()) };
    return null;
  }

  outline() {
    const open = this.list.open().slice(0, 25);
    return `Their task list: ${open.map((t) => `"${short(t.title, 60)}"${t.when ? ` (${this.when(t.when, false)}${t.on ? '' : ', off'})` : ''}`).join('; ') || 'empty'}. A task line with the same title changes one; task delete|done|off|on | TITLE does that to it`;
  }

  touch(ids, extra = {}) {
    this.touched = { ids: [].concat(ids), at: this.now(), request: this.request(), ...extra };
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
    return `“${short(t.title, 44)}”`;
  }

  names(ids) {
    return listed(ids.map((id) => this.list.get(id)).filter(Boolean).map((t) => this.name(t)));
  }

  act(r) {
    if (r.many) {
      this.panel?.show(r.many);
      return this.ask(`Which one: ${this.names(r.many.slice(0, 4)).replace(/ and (?=“[^“]*”$)/, ' or ')}?`, { ask: 'which', ids: r.many, intent: r });
    }
    this.asked = null;
    return this[`do_${r.act}`](r);
  }

  // --- new ones -------------------------------------------------------------
  do_add(r) {
    // An alarm is nothing without its time.
    if (r.ask && isAlarm(r.tasks[0])) return this.ask(r.ask === 'past' ? 'That time has already passed. For when, then?' : 'For what time?', { ask: 'time', draft: r.tasks[0], wake: true });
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
    if (added.length > 1) return { answer: `Added ${added.length} things to your list.` };
    if (t.when?.type === 'timer') return { answer: `${spanText(t.when.ms).replace(/^\w/, (c) => c.toUpperCase())}, starting now.` };
    if (r.ask) return this.ask(r.ask === 'past' ? 'That time has already passed. When should I remind you?' : saved(t, { ask: true }), { ask: 'time', ids });
    if (r.guessed) this.asked = { ask: 'time', soft: true, ids, at: this.now(), request: this.request() }; // "at 8" is enough to change it
    return { answer: saved(t, { now: this.now(), h12: !this.h24, guessed: r.guessed }) };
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

  do_past() {
    return { answer: 'That time has already passed.' };
  }

  // --- changes ----------------------------------------------------------------
  do_when({ ids, spec, ready }) {
    const done = [];
    for (const id of ids) {
      const t = this.list.get(id);
      const wake = /^(?:alarm|wake up)$/i.test(t.title);
      const got = ready ? { when: ready } : settle(spec, { now: this.now(), old: t.when, wake });
      if (got.unsure === 'past') return { answer: 'That time has already passed, so I left it as it was.' };
      if (got.unsure === 'repeats') return { answer: `That one repeats, ${this.at(t.when)}. Tell me a new day or time for all of them, such as “every Friday at 10”.` };
      if (!got.when) return null;
      if (this.list.edit(id, { when: got.when })) done.push(id);
    }
    if (!done.length) return null;
    this.touch(done);
    this.panel?.show(done);
    const t = this.list.get(done[0]);
    return { answer: done.length > 1 ? `Moved ${done.length} of them to ${this.at(t.when)}.` : `Okay, ${this.at(t.when)}.` };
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
    const t = this.list.get(ids[0]);
    const own = t.prompt; // what Bob does stays as it is; only the card gets another name
    this.list.edit(t.id, { title });
    if (own) this.list.edit(t.id, { prompt: own });
    this.touch(ids);
    this.panel?.show(ids);
    return { answer: `Renamed it to ${this.name(t)}.` };
  }

  do_kind({ ids, job }) {
    const t = this.list.get(ids[0]);
    if (!!t.prompt === job) return { answer: job ? 'That’s already how it is.' : 'It’s only a reminder already.' };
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

  do_remove({ ids }) {
    const names = this.names(ids), some = ids.length > 1;
    this.runner?.quiet(ids);
    this.list.remove(...ids);
    this.touch([], { undo: true });
    this.panel?.show([]);
    return { answer: some ? `Deleted all ${ids.length}. Say “undo” to get them back.` : `Deleted ${names}.` };
  }

  do_clearDone() {
    const gone = this.list.clearDone();
    this.touch([], { undo: gone.length > 0 });
    this.panel?.show([]);
    return { answer: gone.length ? `Cleared ${count(gone.length)} finished ${gone.length === 1 ? 'task' : 'tasks'}.` : 'There was nothing finished to clear.' };
  }

  do_undo() {
    const back = this.list.undo();
    if (!back.length) return null;
    this.touch(back.map((t) => t.id));
    this.panel?.show(back.map((t) => t.id));
    return { answer: back.length > 1 ? `Brought back ${back.length} of them.` : `${this.name(back[0])} is back.` };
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

  /** "Three things: buy milk, call Sam today at 3 PM, and your email check every weekday." */
  do_list({ kind, day }) {
    this.panel?.open();
    const now = this.now();
    const on = (t) => {
      const next = this.list.next(t);
      return next && dayKey(new Date(next)) === dayKey(new Date(day === 'tomorrow' ? new Date(now).setDate(new Date(now).getDate() + 1) : now));
    };
    const all = this.list.open().filter((t) => t.on && (!kind || kindOf(t) === kind) && (!day || on(t) || (day === 'today' && kindOf(t) === 'todo')));
    if (!all.length) return { answer: `${kind ? `No ${kind}s` : 'Nothing'}${day ? ` for ${day}` : kind ? ' set' : ' on your list'}.` };
    // What comes first in time is said first; things without a time keep the user's order.
    const soon = [...all].sort((a, b) => (this.list.next(a) ?? Infinity) - (this.list.next(b) ?? Infinity));
    const say = (t) => (kindOf(t) === 'timer' ? `your ${t.title.toLowerCase()}` : `${short(yours(lower(t.title)), 44)}${t.when ? ` ${this.at(t.when)}` : ''}`);
    if (all.length === 1) return { answer: `One thing: ${say(all[0])}.` };
    const first = soon.slice(0, 3).map(say);
    const more = all.length - first.length;
    return { answer: `${cap(count(all.length))} things: ${more ? `${first.join(', ')}, and ${count(more)} more` : listed(first)}.` };
  }

  // --- typed into the panel -----------------------------------------------------
  /** What the add field would make of this text. @returns { act, tasks } or null; it knows the same phrases and takes anything else as a new task */
  read(text) {
    const c = { ...this.context(), pending: null };
    const r = understand(text, c);
    if (r && (r.tasks || r.act === 'askTitle' || r.act === 'askSpan' || !/^(?:open|close|list|run|dismiss|snooze|skip|now)$/.test(r.act))) return r;
    const front = pull(text, { now: c.now, h24: c.h24, monthFirst: c.monthFirst, ends: 'front' });
    const got = cut(front.found ? front.rest.replace(/^(?:to|,) /, '') : text, c, front.spec, { terse: false });
    const title = titleOf(got.rest);
    if (!title) return null;
    const t = got.spec.found ? settle(got.spec, { now: c.now }) : {};
    const when = t.when || null;
    return { act: 'add', guessed: !!t.guessed, ask: '', tasks: [{ title, prompt: when && forBob(got.rest) ? got.rest : '', when }] };
  }

  /** @returns a short line for under the field, or '' */
  enter(text) {
    const r = this.read(String(text).slice(0, 400));
    if (!r) return '';
    if (r.act === 'askTitle') return 'Add a few words about what it is.';
    if (r.act === 'askSpan') return 'For how long? Try “timer 10 minutes”.';
    const ask = r.ask;
    const told = this.act(r);
    this.asked = null;
    if (r.act === 'add' && !r.many) return ask === 'past' ? 'That time has already passed, so it has none yet.' : ask ? 'Added. Click it to set a time.' : '';
    return told?.answer || '';
  }
}

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const count = (n) => NUMBERS[n] || String(n);

module.exports = { TaskSkill, CLOCK24, MONTH_FIRST };
