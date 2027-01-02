'use strict';
// One calendar for all of Bob: the events that he keeps on this PC and those of the connected calendars, asked and changed in
// the same way. Whoever looks at a day (“what’s on tomorrow”, “am I free at 4”, the day widget, a reminder an hour before
// something, the model) looks here, so that nobody is called free where Bob himself has written something down.
// A connected calendar never gets an event of this PC by itself, and this PC keeps none of theirs.
const { Calendars } = require('../connect/calendar');
const { refuseSecret } = require('../memory/secrets');
const { Trouble } = require('../connect/net');
const { request } = require('../connect/selection');
const { dayKey, MINUTE } = require('../tasks/when');
const { dayOf } = require('../connect/days');
const { cut } = require('../connect/mail');
const { range, at } = require('./events');
const { intervals } = require('./planner');

const HERE = /^(?:this pc|here|local|on this pc|bob(?:['’]?s)?|own|private)$/i;
const FROM = 9001; // the numbers of events on this PC, far from those of the connected ones

/** What is in the book of this PC between two moments, in the shape that connected events have. */
function between(items, from, to) {
  const byId = new Map(items.map((x) => [x.id, x]));
  return intervals(items, { from, to }).map(({ id, start, end }) => {
    const x = byId.get(id), day = dayKey(new Date(start));
    return { id, uid: id, title: x.title, start, end, allDay: !x.time, ...(!x.time && { day, lastDay: day }), place: x.place || '', text: x.notes || '', busy: true, others: [], recurring: x.repeat !== 'once', ...(x.repeat !== 'once' && { series: dayKey(new Date(start)) }), local: true };
  });
}

/** What an event of this PC becomes with a new time, name, place or text. */
function patched(old, e) {
  const start = e.start === undefined ? null : new Date(e.start), out = { ...old };
  if (start && e.allDay) Object.assign(out, { day: e.day || dayKey(start), time: '', minutes: 60 });
  else if (start) Object.assign(out, { day: dayKey(start), time: at(start), minutes: Math.max(1, Math.min(1440, Math.round((e.end - e.start) / MINUTE))) });
  if (e.title) out.title = e.title.slice(0, 180);
  if (e.place !== undefined) out.place = String(e.place).slice(0, 240);
  if (e.text !== undefined) out.notes = String(e.text).slice(0, 4000);
  return out;
}

class Whole extends Calendars {
  /**
   * @param book { items(), save(item), drop(id) } what is kept on this PC
   * @param spoken(event) hears which event was told of last
   * @param remote() the connected calendars, or null when there are none
   */
  constructor({ book, remote, now, spoken = () => {} }) {
    super({ accounts: () => [...(this.remote()?.accounts?.() || []), this.here], ...(now && { now }) });
    this.book = book;
    this.spoken = spoken;
    this.remote = () => { try { return remote() || null; } catch { return null; } };
    this.here = { id: 'this-pc', kind: 'here', name: 'This PC', local: true, cal: { writable: true } };
    this.next = FROM;
  }

  own(from, to) {
    return between(this.book.items(), from, to).map((e) => this.number(this.here, e));
  }

  async list(from, to, options = {}) {
    const wanted = options.account ?? request.getStore()?.calendar, remote = this.remote();
    if (wanted && !HERE.test(wanted)) {
      if (!remote) throw new Trouble('That calendar is not connected. Your events on this PC are there without it.', 'gone');
      return remote.list(from, to, options);
    }
    const own = this.own(from, to);
    if (!remote || wanted) return { events: own, failed: [], old: Infinity };
    let got;
    try {
      got = await remote.list(from, to, options);
    } catch (e) {
      if (!own.length || !(e instanceof Trouble)) throw e;
      got = { events: [], failed: [e.message], old: Infinity }; // what is on this PC is told all the same
    }
    const same = (e) => `${e.start} ${String(e.title || '').trim().toLowerCase()}`, there = new Set(got.events.map(same));
    const events = [...got.events, ...own.filter((e) => !there.has(same(e)))].sort((a, b) => a.start - b.start || !!b.allDay - !!a.allDay || a.end - b.end);
    return { ...got, failed: got.failed || [], events };
  }

  get(n) {
    if (this.all.has(n)) return this.all.get(n);
    if (n >= FROM || !this.remote()) throw new Trouble(`There is no event number ${n}. List the calendar first.`, 'gone');
    return this.remote().get(n);
  }

  /** Where a new event goes: a connected calendar that takes one, else this PC. A calendar that was named is that one. */
  target(e, name = request.getStore()?.calendar) {
    const remote = this.remote();
    if (name && HERE.test(name)) return this.here;
    if (name || remote?.accounts?.().some((a) => a.cal?.writable)) {
      if (!remote) throw new Trouble('That calendar is not connected. I can keep it on this PC.', 'gone');
      return remote.target(e, name);
    }
    return this.here;
  }

  changeable(e) {
    if (!e.account?.local) return this.remote()?.changeable(e);
    if (!this.book.items().some((x) => x.id === e.id)) throw new Trouble('That event is no longer in your calendar.', 'gone');
    return e.account;
  }

  async add(e, account = this.target(e)) {
    refuseSecret(e.title, e.notes, e.note, e.text, e.place, e.where);
    if (!account.local) return this.remote().add(e, account);
    if (e.guests?.length) throw new Trouble('Inviting somebody needs a connected calendar. On this PC I can only keep it for you.', 'refused');
    return this.saved(this.book.save({ ...patched({ title: e.title }, e), ...(e.repeat && { repeat: e.repeat, every: e.every || 1, ...(e.until && { until: e.until }) }) }), e.start);
  }

  async change(old, e) {
    if (!old.account?.local) return this.remote().change(old, e);
    this.changeable(old);
    if (e.guests?.length) throw new Trouble('Inviting somebody needs a connected calendar.', 'refused');
    // One date of a series becomes an event of its own, and the others stay as they are.
    if (old.series) {
      const { id, every, but, until, ...base } = this.book.items().find((x) => x.id === old.id);
      return this.saved(this.book.part(this.book.items().find((x) => x.id === id), old.series, patched({ ...base, day: old.series, repeat: 'once', until: '' }, e)), e.start ?? old.start);
    }
    return this.saved(this.book.save(patched(this.book.items().find((x) => x.id === old.id), e)), e.start ?? old.start);
  }

  async remove(old) {
    if (!old.account?.local) return this.remote().remove(old);
    this.changeable(old);
    if (old.series) this.book.part(this.book.items().find((x) => x.id === old.id), old.series, null);
    else this.book.drop(old.id);
    this.all.delete(old.n);
  }

  saved(item, start) {
    if (!item) throw new Trouble('That event is in your calendar already.', 'twice');
    const e = between([item], +dayOf(start), +dayOf(start, 1))[0];
    return e && this.number(this.here, e);
  }
}

module.exports = { Whole, between, patched, range };
