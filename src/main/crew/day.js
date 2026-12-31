'use strict';
// The user's day as this PC knows it: Bob's own calendar, the connected ones, what is on the list. One place for all that
// think along: the remark about a clash, and the few words of the day that a model gets when a question is about it.
const { intervals } = require('../calendar/planner');
const { clock, dayName, dayOf } = require('../connect/days');

const SLOW = 6000; // a calendar that is slower than this is no help any more
const FRESH = 4 * 60e3;
const cut = (s, n) => (String(s).length > n ? `${String(s).slice(0, n - 1).trim()}…` : String(s));

class Day {
  /** @param parts of Bob, each of which may be missing */
  constructor(parts, { now = Date.now } = {}) {
    Object.assign(this, { parts, now, seen: null, asking: null });
  }

  /** Bob's own events, at once. */
  own(from, to) {
    try {
      const items = this.parts.calendar?.items?.() || [], by = new Map(items.map((x) => [x.id, x]));
      return intervals(items, { from, to }).map(({ id, start, end }) => ({ title: by.get(id).title, start, end, allDay: !by.get(id).time, busy: true, place: by.get(id).place }));
    } catch {
      return [];
    }
  }

  /** All events between the two, his own first where both have the same. A calendar that cannot be read is left out. */
  async events(from, to, { wait = SLOW } = {}) {
    const own = this.own(from, to), { connections } = this.parts;
    if (!connections?.has?.('calendar') || !connections.calendars) return own;
    let timer;
    const got = await Promise.race([Promise.resolve(connections.calendars.list(from, to)).catch(() => null), new Promise((r) => { timer = setTimeout(r, wait, null); timer.unref?.(); })]);
    clearTimeout(timer);
    const seen = new Set(own.map((e) => `${e.start} ${e.title.toLowerCase()}`));
    return [...own, ...(got?.events || []).filter((e) => !seen.has(`${e.start} ${String(e.title).toLowerCase()}`))].sort((a, b) => a.start - b.start);
  }

  /** What is on the list with a time, open and to come: { title, at }. */
  due() {
    const waits = (id) => !!this.parts.tasks?.inside?.list?.get?.(id)?.awaits; // his own look into the mail is nothing they have to do
    return (this.parts.tasks?.list?.() || []).filter((t) => t.next > this.now() && !t.done && !t.timer && t.on !== false && !waits(t.id)).map((t) => ({ id: t.id, title: t.title, at: t.next }));
  }

  /**
   * The next days in a few words, for a model that is asked about them: at most `most` letters, or '' when there is nothing.
   * @param wait so long for a calendar that has not been read lately; without it the answer comes without
   */
  async words({ most = 300, wait = 700, days = 2 } = {}) {
    const now = this.now(), from = now, to = dayOf(now, days + 1).getTime();
    if (!this.seen || now - this.seen.at > FRESH || this.seen.to < to) {
      const events = await this.events(from, to, { wait });
      this.seen = { at: now, to, events };
    }
    const rows = [
      ...this.seen.events.filter((e) => e.end > now && e.start < to).map((e) => ({ at: e.start, text: `${cut(String(e.title).replace(/[\[\]\n]+/g, ' '), 44)}${e.allDay ? '' : ` ${clock(e.start)}`}` })),
      ...this.due().filter((t) => t.at < to).map((t) => ({ at: t.at, text: `to do: ${cut(String(t.title).replace(/[\[\]\n]+/g, ' '), 44)} ${clock(t.at)}` })),
    ].sort((a, b) => a.at - b.at);
    let out = '', day = '';
    for (const r of rows) {
      const name = dayName(dayOf(Math.max(r.at, now)), now), piece = `${name === day ? ', ' : `${out ? '; ' : ''}${name}: `}${r.text}`;
      if (out.length + piece.length > most) break;
      out += piece;
      day = name;
    }
    return out;
  }

  forget() {
    this.seen = null;
  }
}

/** Questions whose answer hangs on what is on that day. */
const ABOUT_DAY = /\b(?:ready|get ready|prep(?:are)?|late|forget|forgot|forgotten|miss(?:ed)?|swamped|overwhelmed|busy|so much to do|plan (?:my|the|for)|where do i start|what (?:do i need|should i (?:do|pack|bring|wear|know|take))|before i (?:leave|go)|today|tonight|tomorrow|this (?:morning|afternoon|evening|week|weekend)|next week|next meeting|meeting|appointment|stand-?up|interview|flying|flight|trip|travel(?:ling|ing)?|exam|deadline|schedule|on time|free time|squeeze in|fit in|my (?:day|morning|afternoon|evening|week|weekend)|(?:on|by|until|before) (?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/i;
/** The world's day and not theirs: the news, a match, the weather. */
const ABOUT_WORLD = /\b(?:news|headlines?|weather|forecast|scores?|won|win(?:s|ning)?|match|playing|stocks?|prices?|bitcoin|exchange rate|president|elections?|released?|movie|film|episode|holiday is it|time is it|date is it|day is it)\b/i;
const THEIRS = /\b(?:i|i'm|i've|i'd|i'll|me|my|we|we're|us|our)\b/i;
const aboutDay = (text) => { const t = String(text).replace(/[‘’]/g, "'"); return ABOUT_DAY.test(t) && THEIRS.test(t) && !ABOUT_WORLD.test(t); };

module.exports = { Day, aboutDay };
