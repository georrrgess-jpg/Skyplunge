'use strict';
// The user's calendars put together, wherever they are kept: what is on, when there is time, and changes
// where the calendar allows them.
const { Trouble, request, safeUrl } = require('./net');
const { choose, one, readable, request: selection } = require('./selection');
const history = require('./calendar-undo');
const { parse, events } = require('./ical');
const { DAY, dayOf, dayKey, dayName, clock, stamp, isDay, daysBetween } = require('./days');
const { isAddress } = require('./mime');
const { cut } = require('./mail');

const FRESH_MS = 2 * 60e3; // a calendar file is not fetched again within this time
const OLD_MS = 12 * 3600e3; // and one that cannot be reached is still good for a while
const WORKDAY = [9 * 60, 18 * 60];
const MINUTE = 60e3;

/** A calendar known by its private address. It can be read, never changed. */
class IcalCalendar {
  constructor({ fetch, url, title, now = Date.now }) {
    Object.assign(this, { fetch, url, title, now, writable: false });
  }

  async load() {
    if (this.held && this.now() - this.held.at < FRESH_MS) return this.held.calendar;
    this.busy ||= this.get().finally(() => (this.busy = null));
    try {
      return await this.busy;
    } catch (e) {
      if (!this.held || !['offline', 'slow'].includes(e.code) || this.now() - this.held.at > OLD_MS) throw e;
      this.old = this.held.at;
      return this.held.calendar;
    }
  }

  async get() {
    const { held } = this;
    const r = await request(this.fetch, this.url, { who: this.title, headers: { Accept: 'text/calendar, */*;q=0.1', ...(held?.tag ? { 'If-None-Match': held.tag } : {}) } });
    this.old = null;
    if (r.status === 304 && held) return (held.at = this.now()), held.calendar;
    if ([401, 403, 404, 410].includes(r.status)) throw new Trouble(`${this.title} no longer knows this address. Copy the current one and connect it again.`, 'auth');
    if (!r.ok) throw new Trouble(`${this.title} has a problem of its own right now. Try again later.`, 'offline');
    const calendar = held?.text === r.text ? held.calendar : parse(r.text);
    if (!calendar) throw new Trouble('That address does not lead to a calendar. Make sure to copy the one that ends in .ics or says iCal.', 'odd');
    this.held = { at: this.now(), tag: r.headers.get('etag'), text: r.text, calendar };
    return calendar;
  }

  async events(from, to) {
    return events(await this.load(), from, to);
  }
}

/** The address as it was pasted, made ready: webcal: is https: under another name. */
const icalUrl = (s, options) => safeUrl(String(s).trim().replace(/^webcals?:/i, 'https:'), options).href;

class Calendars {
  /** @param accounts() [{ id, name, address, cal }]  @param told(account, error or null) */
  constructor({ accounts, told = () => {}, now = Date.now, undo, vault }) {
    Object.assign(this, { accounts, told, now, undo, vault, all: new Map(), numbers: new Map(), next: 1 });
  }

  /** @returns { events, failed: [sentences], old: when it was read, if it could not be read just now } */
  async list(from, to, { account = selection.getStore()?.calendar, interactive = !!selection.getStore(), separate = false } = {}) {
    const found = choose(this.accounts(), account, 'calendar');
    const { ready: accounts, skipped } = readable(found, 'calendar', interactive);
    const got = await Promise.allSettled(accounts.map((a) => a.cal.events(from, to)));
    got.forEach((r, i) => this.told(accounts[i], r.status === 'rejected' ? r.reason : null));
    const failed = got.map((r, i) => r.status === 'rejected' && `${accounts[i].name}: ${r.reason.message}`).filter(Boolean);
    if (failed.length === accounts.length) throw got[0].reason;
    const seen = new Set(), out = [];
    got.forEach((r, i) => (r.value || []).forEach((e) => {
      // A shared appointment can be editable from one account and read-only from another.
      const key = `${separate ? accounts[i].id : ''} ${e.uid} ${e.start}`;
      if (e.declined || seen.has(key)) return;
      seen.add(key);
      out.push(this.number(accounts[i], e));
    }));
    out.sort((a, b) => a.start - b.start || b.allDay - a.allDay || a.end - b.end);
    return { events: out, failed: failed.concat(skipped), old: Math.min(...accounts.map((a) => a.cal.old || Infinity)) };
  }

  number(account, e) {
    const key = e.ref?.id ? `${account.id} ${JSON.stringify([e.ref.calendar, e.ref.id])}` : `${account.id} ${e.uid} ${e.start}`;
    let n = this.numbers.get(key);
    if (!n) this.numbers.set(key, (n = this.next++));
    const item = { ...e, n, account };
    this.all.set(n, item);
    return item;
  }

  get(n) {
    const e = this.all.get(n);
    if (!e) throw new Trouble(`There is no event number ${n}. List the calendar first.`, 'gone');
    return e;
  }

  /** @returns { days: [{ day, gaps: [{ start, end }], allDay: [events] }], failed, hours } */
  async free(from, to, { least = 30, hours = WORKDAY, ...options } = {}) {
    const { events: list, failed, old } = await this.list(from, to, options), days = [];
    for (let d = dayOf(from); d < to; d = dayOf(d, 1)) {
      const at = (m) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, m).getTime();
      const quarter = Math.ceil(this.now() / (15 * MINUTE)) * 15 * MINUTE;
      let start = Math.max(at(hours[0]), quarter);
      const end = at(hours[1]), gaps = [];
      for (const e of list.filter((x) => x.busy && !x.allDay && x.end > start && x.start < end)) {
        if (e.start - start >= least * MINUTE) gaps.push({ start, end: e.start });
        start = Math.max(start, e.end);
      }
      if (end - start >= least * MINUTE) gaps.push({ start, end });
      days.push({ day: d.getTime(), over: quarter >= end, gaps, open: gaps.length === 1 && gaps[0].start === Math.max(at(hours[0]), quarter) && gaps[0].end === end, allDay: list.filter((e) => e.allDay && e.start <= d.getTime() && e.end > d.getTime()) });
    }
    return { days, failed, old, hours };
  }

  /** The calendar that takes a new event, or a way to add it by hand. */
  target(e, name = selection.getStore()?.calendar) {
    const all = choose(this.accounts(), name, 'calendar'), writable = all.filter((x) => x.cal.writable);
    if (writable.length) return one(writable, 'calendar');
    throw new Trouble(`The connected calendar can only be read. Open this page, where it is filled in already, and save it there: ${formUrl(all[0], e)}`, 'readonly');
  }

  changeable(e) {
    if (!e.account.cal.writable || e.fixed) throw new Trouble(`“${cut(e.title, 60)}” is in a calendar that can only be read here. Do it on the calendar’s own page.`, 'readonly');
    this.current(e.account);
    return e.account;
  }

  current(account) {
    if (!this.accounts().some((a) => a.id === account.id && a.cal === account.cal && a.address === account.address))
      throw new Trouble('That calendar was disconnected. Please choose a connected account.', 'gone');
  }

  async run(account, fn) {
    this.current(account);
    try {
      const got = await fn(account.cal);
      this.told(account, null);
      return got;
    } catch (e) {
      this.told(account, e);
      throw e;
    }
  }

  forget(account, ref) {
    for (const [n, item] of this.all) {
      if (item.account.id === account.id && item.ref?.id === ref.id && item.ref.calendar === ref.calendar) this.all.delete(n);
    }
  }

  undoStep(step, agree) {
    return history.way(this, step, agree, range);
  }

  add(e, account = this.target(e)) {
    return this.run(account, async (cal) => {
      if (this.undo?.()) this.vault?.checkEncryption?.();
      const result = await cal.add(e);
      if (!cal.saved) return result;
      const saved = cal.saved(result);
      history.remember(this, account, 'add', saved);
      return this.number(account, saved);
    });
  }

  change(old, e) {
    return this.edit(old, e);
  }

  remove(old) {
    return this.edit(old, null);
  }

  edit(old, patch) {
    const account = this.changeable(old);
    return this.run(account, async (cal) => {
      if (!cal.inspect) return patch ? cal.change(old, patch) : cal.remove(old);
      if (this.undo?.()) this.vault?.checkEncryption?.();
      const before = history.check(old, await cal.inspect(old.ref));
      const back = history.inverse(before, patch);
      if (patch) {
        const saved = cal.saved(await cal.change(before, patch), before.ref.calendar);
        history.remember(this, account, 'change', saved, back);
        this.forget(account, before.ref);
        return this.number(account, saved);
      }
      await cal.remove(before);
      history.remember(this, account, 'delete', before, back);
      this.forget(account, before.ref);
    });
  }

  /** What else is on at that time. */
  async clashes({ start, end, allDay }, but = null) {
    if (allDay) return [];
    const { events: list } = await this.list(start, end, { interactive: false }).catch(() => ({ events: [] }));
    return list.filter((e) => e.busy && !e.allDay && e.n !== but && e.start < end && e.end > start);
  }
}

/** The provider's own page for a new event, with everything filled in. */
function formUrl(account, e) {
  const google = !/outlook/i.test(account?.provider || '');
  const plain = (ms) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, ''), day = (key, more = 0) => dayKey(dayOf(key, more)).replace(/-/g, '');
  const url = new URL(google ? 'https://calendar.google.com/calendar/render' : 'https://outlook.live.com/calendar/0/deeplink/compose');
  const fields = google
    ? { action: 'TEMPLATE', text: e.title, dates: e.allDay ? `${day(e.day)}/${day(e.lastDay, 1)}` : `${plain(e.start)}/${plain(e.end)}`, location: e.place, details: e.text, add: e.guests?.join(',') }
    : { path: '/calendar/action/compose', rru: 'addevent', subject: e.title, startdt: e.allDay ? e.day : new Date(e.start).toISOString(), enddt: e.allDay ? dayKey(dayOf(e.lastDay, 1)) : new Date(e.end).toISOString(), allday: e.allDay ? 'true' : '', location: e.place, body: e.text, to: e.guests?.join(',') };
  for (const [k, v] of Object.entries(fields)) if (v) url.searchParams.set(k, v);
  return url.href;
}

// ------------------------------------------------------------- the model's side ---
/** "2026-12-24 15:00 for 45", "2026-12-24 15:00-16:30", "2026-12-24", "2026-12-24 to 2026-12-26" */
function readWhen(text, lasts = 60) {
  const t = text.trim().replace(/(\d)T(\d)/, '$1 $2');
  const wrong = () => new Trouble(`"${cut(t, 40)}" is not a time I know. Write 2026-12-24 15:00 for 45, or 2026-12-24 for the whole day, or 2026-12-24 to 2026-12-26`);
  let m = /^(\d{4}-\d{2}-\d{2})(?: (?:to|until) (\d{4}-\d{2}-\d{2}))?$/.exec(t);
  if (m) {
    const last = m[2] || m[1];
    if (!isDay(m[1]) || !isDay(last) || last < m[1]) throw wrong();
    return { allDay: true, day: m[1], lastDay: last, start: dayOf(m[1]).getTime(), end: dayOf(last, 1).getTime() };
  }
  m = /^(\d{4}-\d{2}-\d{2}) (\d{1,2}):(\d{2})(?:\s*(?:-|–|to|until)\s*(\d{1,2}):(\d{2})| for (\d{1,4})(?: ?min\w*)?)?$/.exec(t);
  if (!m || !isDay(m[1]) || m[2] > 23 || m[3] > 59 || m[4] > 23 || m[5] > 59 || m[6] === '0') throw wrong();
  const d = dayOf(m[1]), at = (h, min, more = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + more, Number(h), Number(min)).getTime();
  const start = at(m[2], m[3]);
  let end = start + Number(m[6] || lasts) * MINUTE;
  if (m[4]) end = at(m[4], m[5]) > start ? at(m[4], m[5]) : at(m[4], m[5], 1); // "22:00-01:00"
  return { allDay: false, start, end };
}

/** Addresses of guests, all of them real ones. */
function readGuests(text = '') {
  const all = text.split(/[,;\s]+/).filter(Boolean), bad = all.find((a) => !isAddress(a));
  if (bad) throw new Trouble(`"${cut(bad, 40)}" is not a mail address; guests need theirs`);
  return all;
}

const range = (e) => {
  if (e.allDay) return e.day === e.lastDay ? `${dayName(dayOf(e.day))}, all day` : `${dayName(dayOf(e.day))} to ${dayName(dayOf(e.lastDay))}`;
  const last = daysBetween(e.start, e.end) ? `${dayName(e.end)} ` : '';
  return `${dayName(e.start)}, ${clock(e.start)}${e.end > e.start ? ` to ${last}${clock(e.end)}` : ''}`;
};

function lines(list, several = false) {
  let day = '';
  return list.map((e) => {
    const d = dayKey(new Date(e.start)), head = d === day ? '' : `${dayName(e.start)} ${d}\n`;
    day = d;
    const time = e.allDay ? `all day${e.lastDay !== e.day ? ` until ${e.lastDay}` : ''}` : `${stamp(e.start).slice(11)}-${stamp(e.end).slice(11)}${daysBetween(e.start, e.end) ? ` (${dayKey(new Date(e.end))})` : ''}`;
    return `${head}${e.n} ${time} ${cut(e.title || '(no title)', 90)}${e.place ? ` @ ${cut(e.place.replace(/\s+/g, ' '), 60)}` : ''}${e.others?.length ? ` with ${e.others.length} other${e.others.length > 1 ? 's' : ''}` : ''}${e.recurring ? ' (repeats)' : ''}${e.unsure ? ' (repeats in a way I cannot work out)' : ''}${e.busy ? '' : ' (free)'}${several ? ' | ' + (e.account.address || e.account.name) : ''}`;
  }).join('\n');
}

module.exports = { IcalCalendar, Calendars, icalUrl, formUrl, readWhen, readGuests, range, lines, WORKDAY, DAY };
