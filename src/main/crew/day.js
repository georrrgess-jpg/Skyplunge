'use strict';
// The user's day as this PC knows it: Bob's own calendar, the connected ones, what is on the list. One place for all that
// think along: the remark about a clash, and the few words of the day that a model gets when a question is about it.
const { clock, dayName, dayOf } = require('../connect/days');

const SLOW = 6000; // a calendar that is slower than this is no help any more
const FRESH = 4 * 60e3;
const cut = (s, n) => (String(s).length > n ? `${String(s).slice(0, n - 1).trim()}…` : String(s));

class Day {
  /** @param parts of Bob, each of which may be missing */
  constructor(parts, { now = Date.now } = {}) {
    Object.assign(this, { parts, now, seen: null, asking: null });
  }

  /** All events between the two, his own and the connected ones, see calendar/whole.js. What is too slow is left out: then it is his own alone. */
  async events(from, to, { wait = SLOW } = {}) {
    const { calendar } = this.parts, own = () => { try { return calendar?.between?.(from, to) || []; } catch { return []; } };
    // Without the page "Calendar" there are still the connected ones.
    const linked = this.parts.connections?.has?.('calendar') && this.parts.connections.calendars;
    const all = calendar?.events ? () => calendar.events(from, to) : linked ? () => linked.list(from, to, { interactive: false }).then((r) => r.events) : null;
    if (!all) return own();
    let timer;
    const got = await Promise.race([Promise.resolve().then(all).catch(() => null), new Promise((r) => { timer = setTimeout(r, wait, null); timer.unref?.(); })]);
    clearTimeout(timer);
    return (got || own()).toSorted((a, b) => a.start - b.start);
  }

  /** What is on the list with a time, open and to come: { title, at }. */
  due() {
    const waits = (id) => !!this.parts.tasks?.inside?.list?.get?.(id)?.awaits; // his own look into the mail is nothing they have to do
    return (this.parts.tasks?.list?.() || []).filter((t) => t.next > this.now() && !t.done && !t.timer && t.on !== false && !waits(t.id)).map((t) => ({ id: t.id, title: t.title, at: t.next }));
  }

  /**
   * The next days in a few words, for a model that is asked about them: at most `most` letters, or '' when there is nothing.
   * @param days so many after today  @param ends with the time at which each is over, for a question about free time
   * @param wait so long for a calendar that has not been read lately; without it the answer comes without
   */
  async words({ days = 2, ends = days > 2, most = ends ? 700 : 300, wait = 700 } = {}) {
    const now = this.now(), from = now, to = dayOf(now, days + 1).getTime(), until = (e) => (ends && !e.allDay && e.end > e.start ? ` to ${clock(e.end)}` : '');
    if (!this.seen || now - this.seen.at > FRESH || this.seen.to < to) {
      const events = await this.events(from, to, { wait });
      this.seen = { at: now, to, events };
    }
    const rows = [
      ...this.seen.events.filter((e) => e.end > now && e.start < to).map((e) => ({ at: e.start, text: `${cut(String(e.title).replace(/[\[\]\n]+/g, ' '), 44)}${e.allDay ? '' : ` ${clock(e.start)}${until(e)}`}` })),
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
/** "Is there anything I have to do before five?" It hangs on their list, and "what do I have to do to get a visa" does not. */
const ABOUT_DOING = /\b(?:anything|something|what(?: else| all)?|how much|lots?|much)\b[^.?!]{0,30}\b(?:to do|to get done|to finish|coming up|due)\b(?= (?:before|by|until|till|after|at|still|left|later|first|next|now|for the rest)\b|[\s.?!]*$)/i;
/** The world's day and not theirs: the news, a match, the weather. */
const ABOUT_WORLD = /\b(?:news|headlines?|weather|forecast|scores?|won|win(?:s|ning)?|match|playing|stocks?|prices?|bitcoin|exchange rate|president|elections?|released?|movie|film|episode|holiday is it|time is it|date is it|day is it)\b/i;
/** Time itself is asked for, and it can only be theirs: "when would be good for a run". */
const SEEKS_TIME = /\bwhen (?:would|could|should|can|might|is|am)\b.*\b(?:good|best|free|time|room|fit|squeeze|possible|i|we)\b|\b(?:good|best|free|right|any) (?:time|day|evening|afternoon|morning|moment|slot)s? (?:for|to)\b|\b(?:fit|squeeze) (?:in|it|that|them)\b|\bhow (?:on earth )?(?:do|can|could) i fit\b/i;
/** In a moment they have to be somewhere. */
const ABOUT_TO = /\b(?:in|within) (?:\w+ ){1,2}(?:minutes?|mins?|hours?)\b.{0,20}\b(?:i'm|i am|i have|i've|we're|we are|my)\b|\b(?:i'm|i am|i have|i've got|we're|we are|i've) [^.?!]{0,60}\b(?:in (?:\w+ ){1,2}(?:minutes?|mins?|hours?)|at (?:\d{1,2}(?::\d\d)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|noon|half past \w+))\b/i;
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
/** The days that a question is about, at most a week and with the times at which things end when it is about free time. */
function spanOf(text, now = Date.now()) {
  const t = String(text).toLowerCase().replace(/[‘’]/g, "'"), today = new Date(now).getDay(), free = SEEKS_TIME.test(t) || /\bfree\b/.test(t);
  const to = (day) => (day - today + 7) % 7;
  const far = /\bnext week(?:end)?\b/.test(t) ? Math.min(13, (to(0) || 7) + 7) : /\b(?:this|the|all|whole) week\b|\bnext (?:few|couple of|seven|7) days\b|\bin the next days\b/.test(t) ? Math.max(6, to(0)) : /\bweekend\b/.test(t) ? to(0) : 0;
  const named = WEEKDAYS.filter((d) => new RegExp(`\\b${d}\\b`).test(t)).map((d) => to(WEEKDAYS.indexOf(d)));
  const days = Math.max(2, far, ...named, MOVES.test(t) && !named.length && !/\b(?:today|tonight|tomorrow)\b/.test(t) ? 7 : 0);
  return { days: free && days === 2 && !/\b(?:today|tonight|tomorrow)\b/.test(t) ? 6 : days, ends: free || days > 2 || /\bfit\b/.test(t) };
}
/** Something that stands there already is moved or called off: "move the Friday thing to Monday". */
const MOVES = /\b(?:move|shift|push|postpone|reschedule|bring forward|put off|cancel|call off|swap)\b[^.?!]{0,50}\b(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|tomorrow|today|tonight|next week|appointment|meeting|call|lesson|class|lunch|dinner|party|trip|booking)\b|\b(?:party|meeting|lesson|class|trip|dinner|wedding|match|game|appointment|date|show|concert|lunch|interview|course|visit)(?: (?:on|this|next) \w+)? (?:is|was|has been|got|gets) (?:off|cancelled|canceled|called off|postponed|moved)\b/i;
const THEIRS = /\b(?:i|i'm|i've|i'd|i'll|me|my|we|we're|us|our)\b/i;
/** “Sunday I’m doing this lasagne, nine guests”: what they are up to on a day of its own. */
const UP_TO = /\b(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b(?=.*\b(?:i'm|i am|we're|we are|i'll|we'll|i have to|we have to|guests|people coming|coming over|hosting)\b)|\b(?:i'm|i am|we're|we are|i'll|we'll|hosting)\b(?=.*\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b)/i;
const aboutDay = (text) => { const t = String(text).replace(/[‘’]/g, "'"); return !ABOUT_WORLD.test(t) && (SEEKS_TIME.test(t) || MOVES.test(t) || (THEIRS.test(t) && (ABOUT_DAY.test(t) || ABOUT_DOING.test(t) || ABOUT_TO.test(t) || UP_TO.test(t)))); };

/** Twenty past midnight, and they have not slept: "tomorrow" is then mostly the day that has just begun. A line for a model, or ''. */
function afterMidnight(text, now = new Date()) {
  if (now.getHours() > 3 || !/\b(?:tomorrow|tonight|today|the day after|this (?:morning|evening))\b/i.test(String(text))) return '';
  const day = (n) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  return `It is past midnight and they may not have slept: with “tomorrow” they most likely mean ${day(0)}, with “the day after” ${day(1)}. Go by that, and name weekday and date of what you set, so that a slip shows at once`;
}

/** The same for a sentence that is done here: nobody guesses which day they are woken. @param plans (text) → whether something is put down or moved without any of those words  @returns [{ to, text }, { to, text }] or null */
function twoDays(text, now = new Date(), plans = () => false) {
  const t = String(text).replace(/[‘’]/g, "'");
  if (now.getHours() > 3 || t.length > 110 || (t.match(/\btomorrow\b/gi) || []).length !== 1 || /\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|\bday after\b/i.test(t)) return null;
  if (/\b(?:notes?|memo|post-?it)\b/i.test(t) && !/\b(?:remind|wake|calendar)\b/i.test(t)) return null; // what goes into a note stays as they said it
  if (!/\b(?:remind(?:ers?)?|wake|alarms?|calendar|appointments?|schedule|book|put|add)\b/i.test(t) && !plans(t)) return null;
  const name = (n) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n).toLocaleDateString('en-US', { weekday: 'long' });
  const put = (day) => t.replace(/\btomorrow('s)?(?: (morning|afternoon|evening|night))?\b/i, (_, s, part) => day(part) + (s || ''));
  return [{ to: `today, ${name(0)},`, text: put((part) => (part === 'night' ? 'tonight' : part ? `this ${part}` : 'today')) }, { to: name(1), text: put((part) => `${name(1)}${part ? ` ${part}` : ''}`) }];
}

module.exports = { Day, aboutDay, spanOf, afterMidnight, twoDays };
