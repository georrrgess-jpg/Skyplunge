'use strict';
// What a good assistant says about a day: what clashes and what is tight before what is
// merely there, then what is due, who waits for an answer, and the weather. Short.
const { clock, dayName } = require('./days');
const { cut } = require('./mail');

const MIN = 60e3;
const SOON = 45 * MIN, TIGHT = 30 * MIN, LONG = 90 * MIN;
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const HERE = /^(?:(?:the )?(?:big |small |main )?(?:room|rm|conference|meeting|board ?room|floor|desk|office|kitchen|lobby|cafeteria)\b|zoom|(?:microsoft )?teams|google|meet|webex|online|phone|virtual|remote|call|home|tbd|https?:)/i;

const count = (n) => NUMBERS[n] || String(n);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const and = (list) => (list.length < 2 ? list[0] || '' : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);
const title = (s) => cut(String(s || '').replace(/\s+/g, ' ').trim() || 'something without a title', 60);
const place = (e) => (e.place && !/^https?:/i.test(e.place.trim()) ? cut(e.place.split(/[\n,;(]/)[0].trim(), 40) : '');
/** "in Room 4", "at Acme" */
const where = (e) => (/^(?:the )?\w* ?(?:room|office|kitchen|lobby|cafeteria|board ?room)\b/i.test(place(e)) ? `in ${place(e)}` : /^(?:zoom|teams|microsoft|google|meet|webex|online|phone|virtual|remote|call|tbd)\b/i.test(place(e)) ? `on ${place(e)}` : place(e) ? `at ${place(e)}` : '');
const span = (ms) => {
  const m = Math.max(1, Math.round(ms / MIN)), h = Math.floor(m / 60), r = m % 60;
  return [h && `${h === 1 ? 'an' : count(h)} hour${h > 1 ? 's' : ''}`, r && (h && r === 30 ? 'a half' : `${r} minute${r > 1 ? 's' : ''}`)].filter(Boolean).join(' and ').replace(/^an hour and a half$/, 'an hour and a half');
};

/** What takes their time, by the clock. */
const timed = (events) => events.filter((e) => !e.allDay && e.busy !== false && e.end > e.start).sort((a, b) => a.start - b.start || a.end - b.end);

/** Two at once. @returns [{ a, b, from, to }] */
function clashes(events) {
  const list = timed(events), out = [];
  list.forEach((a, i) => list.slice(i + 1).forEach((b) => b.start < a.end && out.push({ a, b, from: b.start, to: Math.min(a.end, b.end) })));
  return out;
}

/** Too little time to get from one place to the next. @returns [{ a, b, gap }] */
function hops(events) {
  const list = timed(events), out = [];
  for (let i = 1; i < list.length; i++) {
    const [a, b] = [list[i - 1], list[i]], [from, to] = [place(a), place(b)], gap = b.start - a.end;
    const away = (p) => p && !HERE.test(p);
    if (gap < 0 || gap > TIGHT || !to || from.toLowerCase() === to.toLowerCase() || !(away(to) || away(from)) || (!away(to) && !from)) continue;
    out.push({ a, b, gap });
  }
  return out;
}

/** The longest run of meetings with no more than five minutes in between. @returns { from, to, n } or null */
function noBreak(events) {
  let best = null, run = null;
  for (const e of timed(events)) {
    run = run && e.start - run.to <= 5 * MIN ? { from: run.from, to: Math.max(run.to, e.end), n: run.n + 1 } : { from: e.start, to: e.end, n: 1 };
    if (run.n > 2 && run.to - run.from >= 2 * 60 * MIN && (!best || run.to - run.from > best.to - best.from)) best = run;
  }
  return best;
}

/** The longest free stretch between what is on, in the hours of a working day. */
function quiet(events, day, now) {
  const at = (h) => new Date(new Date(day).setHours(h, 0, 0, 0)).getTime(), end = at(18);
  let from = Math.max(at(9), Math.ceil(now / (15 * MIN)) * 15 * MIN), best = null;
  const take = (to) => to - from >= LONG && (!best || to - from > best.to - best.from) && (best = { from, to });
  for (const e of timed(events)) {
    if (e.end <= from || e.start >= end) continue;
    take(e.start);
    from = Math.max(from, e.end);
  }
  take(end);
  return best;
}

const both = ({ a, b, from, to }) => `${title(a.title)} and ${title(b.title)} overlap ${from === a.start && from === b.start ? `at ${clock(from)}` : `from ${clock(from)} to ${clock(to)}`}`;
const hop = ({ a, b, gap }) => `${gap < MIN ? `${title(b.title)} at ${place(b)} starts the minute ${title(a.title)} ends` : `You have only ${span(gap)} to get from ${title(a.title)} to ${title(b.title)}${HERE.test(place(b)) ? '' : ` at ${place(b)}`}`}`;

/**
 * @param o { now, day: midnight of the day it is about, greet, events: [] or null without a calendar, tasks: [{ title, at }], late: [{ title }],
 *            mail: [{ who, subject }] that wait for an answer, or null, weather: '', more: '' , failed: '' }
 * @returns { answer } or null when there is nothing to say anything about
 */
function brief({ now, day, greet = true, events = null, tasks = [], late = [], mail = null, weather = '', more = '', failed = '' }) {
  const today = dayName(day, now) === 'today', name = dayName(day, now), h = new Date(now).getHours();
  const left = events && events.filter((e) => e.end > now), list = left && timed(left), whole = (left || []).filter((e) => e.allDay);
  const out = [];
  // --- what cannot wait
  const next = list?.find((e) => e.start > now), soon = today && next && next.start - now <= SOON ? next : null, on = today && list?.find((e) => e.start <= now);
  if (soon) out.push(`${title(soon.title)} starts in ${span(soon.start - now)}${place(soon) ? `, ${where(soon)}` : ''}.`);
  const hits = list ? clashes(list) : [];
  if (hits.length) out.push(`${hits.length > 1 ? `${cap(count(hits.length))} things clash${today ? '' : ` ${name}`}: ` : `One clash${today ? '' : ` ${name}`}: `}${hits.slice(0, 2).map(both).join('; ')}.`);
  // --- the shape of the day
  if (list) {
    const rest = soon ? list.filter((e) => e !== soon) : list, when = today ? (h >= 12 || on ? 'still to come today' : 'today') : name;
    const say = (e) => `${title(e.title)} at ${clock(e.start)}${place(e) ? `, ${place(e)}` : ''}`;
    if (on && !soon) out.push(`${title(on.title)} is on until ${clock(on.end)}.`);
    const ahead = rest.filter((e) => e !== on);
    if (!ahead.length) (soon || on ? out.push('After that, nothing more today.') : out.push(whole.length ? `Nothing with a time on your calendar ${name}.` : `${today && h >= 12 && events.length ? 'Nothing more on' : 'Nothing on'} your calendar ${name}.`));
    else if (ahead.length < 3) out.push(`${soon || on ? 'After that' : cap(when)}: ${and(ahead.map(say))}.`);
    else out.push(`${cap(count(ahead.length))} ${soon || on ? 'more after that' : `things ${when}`}, first ${say(ahead[0])}; the last ends at ${clock(Math.max(...ahead.map((e) => e.end)))}.`);
    if (whole.length) out.push(`All day: ${and(whole.slice(0, 2).map((e) => title(e.title)))}.`);
    const tight = hops(list);
    if (tight.length) out.push(`${tight.slice(0, 2).map(hop).join('. ')}.`);
    const run = noBreak(list);
    if (run) out.push(`No break from ${clock(run.from)} to ${clock(run.to)}.`);
  }
  // --- what they have to do
  if (late.length) out.push(`Still open: ${and(late.slice(0, 3).map((t) => title(t.title)))}${late.length > 3 ? ` and ${count(late.length - 3)} more` : ''}.`);
  if (tasks.length) out.push(`${today ? 'To do' : `To do ${name}`}: ${tasks.length > 4 ? `${tasks.slice(0, 3).map((t) => title(t.title)).join(', ')} and ${count(tasks.length - 3)} more` : and(tasks.map((t) => `${title(t.title)}${t.at ? ` at ${clock(t.at)}` : ''}`))}.`);
  if (mail?.length) out.push(mail.length === 1 ? `${mail[0].who} is waiting for an answer about “${title(mail[0].subject)}”.` : `${cap(count(mail.length))} people wait for an answer: ${and([...new Set(mail.slice(0, 3).map((m) => m.who))])}${mail.length > 3 ? ' and more' : ''}.`);
  if (weather) out.push(weather);
  if (more) out.push(more);
  if (list?.length > 2 && out.length < 6) {
    const best = quiet(list, day, now);
    if (best) out.push(`Your best quiet stretch is ${clock(best.from)} to ${clock(best.to)}.`);
  }
  if (failed) out.push(failed);
  if (!out.length) return null;
  const hello = !greet ? '' : h < 3 || h >= 18 ? 'Good evening.' : h < 12 ? 'Good morning.' : 'Good afternoon.';
  return { answer: [hello, ...out].filter(Boolean).join(' ') };
}

module.exports = { brief, clashes, hops, noBreak, quiet, both, timed, place, where, span, title, count, HERE };
