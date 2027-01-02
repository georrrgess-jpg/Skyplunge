'use strict';
// Resolve speech against the book of this PC. What he says names the event: “Haircut is in your calendar, tomorrow at
// 4 PM.” A time alone would tell nobody what he has understood.
const { pull, referenceDay, matchesTime, dayKey, MINUTE, cap } = require('../tasks/when');
const { blocks } = require('./fills');
const { dayOf, clock, dayName } = require('../connect/days');
const { event, at, range, date } = require('./events');
const { entry } = require('./voice');
const { period, options, duration, consistent } = require('./dates');
const { intervals, upcoming, conflicts, openings, named, wall } = require('./planner');

const cut = (s, n = 70) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
const nameOf = (item) => cut(item.title.replace(/\s+/g, ' '));
const and = (list) => (list.length < 2 ? list[0] || '' : list.slice(0, -1).join(', ') + ' and ' + list.at(-1));
const up = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const onDay = (label) => (/^(?:today|tomorrow|yesterday)$/.test(label) ? label : 'on ' + label);
const time = (item, start, now) => dayName(start, now) + (item.time ? ' at ' + clock(start) : ', all day');
const lasts = (n) => (n % 60 ? (n > 60 ? Math.floor(n / 60) + (n < 120 ? ' hour ' : ' hours ') + (n % 60) + ' minutes' : n + ' minutes') : n === 60 ? 'an hour' : n / 60 + ' hours');
const dateOf = (item) => +new Date(item.day + 'T' + (item.time || '00:00'));
const result = (answer) => ({ answer });
/** “Every week”, “every 2 weeks”. */
const often = ({ repeat, every = 1 }) => (every > 1 ? 'every ' + (every === 2 ? 'other ' : every + ' ') + { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' }[repeat] + (every === 2 ? '' : 's') : { daily: 'every day', weekdays: 'every weekday', weekly: 'every week', monthly: 'every month', yearly: 'every year' }[repeat]);
/** In words for the question which of a series is meant: “Yoga is every Monday”. */
const series = (item, start) => (item.repeat === 'weekly' && !(item.every > 1) ? 'every ' + new Date(start).toLocaleDateString('en-US', { weekday: 'long' }) : often(item));
const unclear = () => result('I couldn’t pin down that date or time. Nothing was changed.');
const nth = new Map([['it', 0], ['that event', 0], ['the event', 0], ['the appointment', 0], ['the meeting', 0], ['that', 0], ['that one', 0], ['this one', 0], ['the first one', 0], ['the second one', 1], ['the third one', 2], ['the last one', -1]]);

/** Whether the words name a day of their own: “yoga on Monday”. */
function dated(text, now) {
  const { spec } = pull(String(text).replace(/^(?:the |my )?/i, ''), options(now));
  return !!(spec.date || spec.md || spec.dom || spec.rel || spec.wd !== undefined);
}
/** “At the station”, and “by phone” as it is. */
const placing = (place) => (/^(?:by|online|in|at|on)\b/i.test(place) ? place : 'at ' + cut(place, 60));
function find(items, text, recent, now) {
  const n = nth.get(text.toLowerCase());
  if (n !== undefined) {
    if (!recent || (recent.rows.length !== 1 && !/the (?:first|second|third|last)/i.test(text))) return [];
    return recent.rows.at(n) ? [recent.rows.at(n)] : [];
  }
  const { rest, spec } = pull(text.replace(/^(?:the |my )?/i, '').replace(/^((?:this |next )?\w+day|today|tomorrow|tonight)['’]s (.+)$/i, '$2 on $1').replace(/ on (today|tomorrow|tonight|this|next)\b/i, ' $1').replace(/ from (?=\w+day|tomorrow|today|\d)/i, ' on '), options(now));
  if (!consistent(spec, now, text) || spec.rec || spec.end || spec.every || spec.clock?.length > 1) return [];
  const day = referenceDay(spec, now);
  if (!day && (spec.date || spec.md || spec.rel || spec.dom)) return [];
  const rows = day ? intervals(items, range(dayKey(day), 'day')) : upcoming(items, now);
  const matches = rows.filter((row) => matchesTime(spec, row.start, day));
  if (/^(?:event)?$/i.test(rest) && spec.clock) return day ? matches : matches.filter((row) => dayKey(new Date(row.start)) === dayKey(new Date(matches[0].start))); // “my three o'clock”: the next one at that hour
  const found = named(matches, items, rest);
  // “My dentist appointment” stands there as “Dentist”.
  const bare = rest.replace(/ (?:appointment|meeting|event|entry|date)s?$/i, '');
  return found.length || bare === rest ? found : named(matches, items, bare);
}

const minutesOf = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const clockOf = (n) => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
/** “The 12th” of something in March is in March, unless that is over; “the day after” counts from the day it is on. */
function monthOf(target, item, now) {
  const next = /^the (?:day after|next day)\b/i.exec(target), long = (d) => d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  const [y, mo, d] = item.day.split('-').map(Number);
  if (next) return long(new Date(y, mo - 1, d + 1)) + target.slice(next[0].length);
  const m = /^(?:the )?(\d{1,2})(?:st|nd|rd|th)(?= (?:at|from) |$)/i.exec(target), n = m && Number(m[1]);
  if (!m || n < 1 || n > 31) return target;
  const today = new Date(now).setHours(0, 0, 0, 0);
  for (let i = 0, from = new Date(Math.max(+new Date(y, mo - 1, 1), +new Date(new Date(now).getFullYear(), new Date(now).getMonth(), 1))); i < 12; i++) {
    const day = new Date(from.getFullYear(), from.getMonth() + i, n);
    if (day.getDate() === n && +day >= today) return long(day) + target.slice(m[0].length);
  }
  return target;
}
function updated(item, request, now, prefs) {
  const { kind, value } = request, patch = {};
  if (kind === 'rename') patch.title = cap(value);
  else if (kind === 'place') patch.place = value;
  else if (kind === 'color') patch.color = value.toLowerCase();
  else if (kind === 'alert') patch.alert = duration(value);
  else if (kind === 'repeat') patch.repeat = value;
  else if (kind === 'move') {
    // "To Saturday, same time": the hour it has is the hour it keeps.
    return movedTo(item, value.replace(/,? (?:and )?(?:(?:at |keep |with )?the |at )?same (?:time|hour)(?: as (?:before|now))?$/i, ''), now, prefs);
  } else {
    const size = duration(value);
    if (!item.time || !size) return;
    if (kind === 'later' || kind === 'earlier') {
      const d = new Date(dateOf(item) + (kind === 'later' ? size : -size) * MINUTE);
      patch.day = dayKey(d);
      patch.time = at(d);
    } else if (kind === 'resize' || request.absolute) patch.minutes = size;
    else if (kind === 'shorten' || kind === 'extend') patch.minutes = item.minutes + (kind === 'extend' ? size : -size);
    else return;
  }
  return settled(item, patch, now);
}
/** The event with those changes, or nothing when there is none or it would be over. */
function settled(item, patch, now) {
  const changed = { ...event({ ...item, ...patch }), id: item.id };
  if (dateOf(changed) <= now && changed.time && (patch.day || patch.time)) return;
  if (Object.keys(patch).every((key) => changed[key] === item[key])) return;
  return changed;
}
function movedTo(item, value, now, prefs) {
  const patch = {};
  if (/^(?:a week later|(?:to |on )?(?:the )?(?:next|following) week)$/i.test(value)) { const d = date(item.day); d.setDate(d.getDate() + 7); return { ...item, day: dayKey(d) }; }
  let target = monthOf(value.trim(), item, now);
  const { spec, rest } = pull(target, { ...options(now), terse: true });
  if (!rest && spec.clock && !spec.date && !spec.md && !spec.dom && !spec.rel && spec.wd === undefined) {
    // “Move it to 6” of something at three in the afternoon is six in the evening, and nothing is moved into the night.
    const [c] = spec.clock, bare = spec.clock.length === 1 && !c.sure && !c.half && !spec.part && c.h <= 12, hit = (c.h % 12) * 60 + c.m, was = item.time ? minutesOf(item.time) : null;
    const late = was === null ? hit < 420 || /\b(?:dinner|supper|party|drinks)\b/i.test(item.title) : (hit < 420 && was >= 420) || Math.abs(hit + 720 - was) < Math.abs(hit - was);
    const wanted = late || +new Date(item.day + 'T' + clockOf(hit)) <= now ? hit + 720 : hit;
    target = item.day + ' at ' + (bare ? clockOf(wanted) : target.replace(/^at /i, ''));
  }
  const next = entry('Rescheduled ' + target, now, item.color);
  if (!next || next.title !== 'Rescheduled' || next.place || next.repeat !== 'once' || next.alert !== null) return;
  patch.day = next.day;
  patch.time = next.time || item.time;
  if (!item.time && next.time) patch.minutes = prefs.minutes;
  if (/\b(?:from|between) |\bfor .+(?:minutes?|hours?|mins?|hrs?)\b/i.test(target) && next.time) patch.minutes = next.minutes;
  return settled(item, patch, now);
}

/** “Tomorrow: 4 PM Haircut and 7 PM Dinner.” Several days, each with its name; what is over today is left out. */
function told(rows, byId, now, days) {
  const by = new Map();
  for (const row of rows) by.set(dayKey(new Date(Math.max(row.start, days.from))), [...(by.get(dayKey(new Date(Math.max(row.start, days.from)))) || []), row]);
  const say = (row) => {
    const item = byId.get(row.id);
    if (!item.time) return nameOf(item) + ' all day';
    if (row.start < days.from) return nameOf(item) + ' from the day before, until ' + clock(row.end);
    return (row.start < now && row.end > now ? 'now ' + nameOf(item) + ', until ' + clock(row.end) : clock(row.start) + ' ' + nameOf(item) + (item.place ? ', at ' + cut(item.place, 40) : ''));
  };
  const some = [...by].slice(0, 5), more = rows.length - some.reduce((n, [, list]) => n + Math.min(4, list.length), 0);
  return some.map(([day, list]) => up(dayName(+dayOf(day), now)) + ': ' + and(list.slice(0, 4).map(say)) + '.').join(' ') + (more > 0 ? ' And ' + more + ' more.' : '');
}

const EVENING = { from: 18 * 60, to: 22 * 60 };
/** “You’re free all day Friday and Saturday, Wednesday from 1 PM to 3 PM, and in the evening on Thursday.” A full day at work still has an evening. */
function several(busy, p, prefs, now) {
  const whole = [], parts = [], evenings = [], none = [];
  let first = '';
  for (let n = 0; n < Math.min(p.count, 7); n++) {
    const d = dayOf(p.from, n), plan = openings(busy, d, prefs, now, 30), late = openings(busy, d, prefs, now, 60, EVENING).gaps, name = dayName(+d, now);
    if (late.length || plan.gaps.length) first ||= dayKey(d);
    else { if (wall(d, EVENING.to) > now) none.push(name); continue; }
    if (plan.gaps.length === 1 && plan.gaps[0].start <= plan.start && plan.gaps[0].end >= plan.end) whole.push(name);
    else if (plan.gaps.length) parts.push(name + ' ' + and(plan.gaps.slice(0, 3).map((g) => (g.end >= plan.end ? 'from ' + clock(g.start) : 'from ' + clock(g.start) + ' to ' + clock(g.end)))));
    else evenings.push(name);
  }
  const all = [whole.length && 'all day ' + and(whole), ...parts, evenings.length && 'in the evening ' + (/day$/.test(evenings[0]) && !/^(?:to|yester)/.test(evenings[0]) ? 'on ' : '') + and(evenings)].filter(Boolean);
  return { day: first, text: all.length ? 'You’re free ' + (all.length > 1 ? all.slice(0, -1).join('; ') + '; and ' + all.at(-1) : all[0]) + '.' + (none.length ? ' Not at all: ' + and(none) + '.' : '') : 'You have nothing free then.' };
}

/**
 * @param more { beside(start, end, id): what else is on then, connected calendars included, as names or a promise of them;
 *   reminders(from, to): what he will remind them of; undo(): takes the last change back; on: whether another calendar is connected }
 */
function respond(request, { current, first: monday, recent, now, open, save, cancel, remember, more = {} }) {
  const { items, prefs } = current;
  const byId = new Map(items.map((item) => [item.id, item]));
  const show = (day, rows, extra = {}, kind = 'lookup') => {
    remember({ rows, kind, when: request.on || request.when, length: request.length, slots: extra.slots, ...(rows.length > 1 && kind === 'which' && { choice: request }) });
    const { mode = 'day', slots, ...rest } = extra;
    open({ day, mode, ...rest, ...(rows.length === 1 && { focusId: rows[0].id }) });
  };
  if (request.kind === 'undo') return result(more.undo?.() || 'There is nothing of yours in the calendar to take back.');
  // “Book the first” of the times that were just read out: an appointment has a name, so he asks for that.
  if (request.kind === 'slot') {
    remember({ rows: [], kind: 'slot', slot: request.slot });
    return result(up(dayName(request.slot.start, now)) + ' at ' + clock(request.slot.start) + '. What is it for?');
  }
  if (request.kind === 'follow') request = { ...request, kind: recent?.kind === 'free' ? 'free' : 'list', length: recent?.length };
  if (request.when) {
    const p = period(request.when, now, monday);
    if (!p) return unclear();
    const { day, mode, window } = p, label = dayName(p.from, now);
    if (request.kind === 'show') {
      show(day, [], { mode: request.mode || mode, full: request.full });
      return result('Here’s your calendar for ' + label + '.');
    }
    const rows = intervals(items, p);
    if (request.kind === 'free') {
      const length = request.length ? duration(request.length) : (window?.point || /\b(?:between|from) /i.test(request.when)) ? 1 : 30;
      if (!length) return unclear();
      const gaps = [], busy = rows.filter((row) => blocks(byId.get(row.id))), marks = rows.filter((row) => !busy.includes(row)).slice(0, 2);
      const by = marks.map((row) => ' ' + nameOf(byId.get(row.id)).replace(/^./, (c) => c.toUpperCase()) + ' is ' + (p.count > 1 ? dayName(row.start, now).replace(/^(?=\w+day$)(?!to|yester)/, 'on ') : 'that day') + '.').join('');
      if (p.count > 1 && !window && !request.length) {
        const said = several(busy, p, prefs, now);
        show(said.day || day, [], { mode: 'day' }, 'free');
        return result(said.text + by);
      }
      for (let n = 0; n < p.count && gaps.length < 2; n++) {
        const d = dayOf(p.from, n);
        let check = window;
        if (window?.point && request.length) check = { ...window, to: window.from + length };
        if (check && check.to > 1440) return unclear();
        const plan = openings(busy, d, prefs, now, length, check);
        if (window?.point && plan.end <= now) return result('That time has already passed.');
        gaps.push(...plan.gaps);
      }
      const selected = gaps.length ? dayKey(new Date(gaps[0].start)) : day;
      show(selected, [], { mode: 'day', slots: gaps.slice(0, 2) }, 'free');
      if (window?.point) {
        const start = wall(day, window.from), hit = busy.find((row) => row.start <= start && row.end > start), at = label + ' at ' + clock(start);
        if (gaps.length) return result('Yes, you’re free ' + at + '.' + by);
        const item = hit && byId.get(hit.id);
        return result('No, ' + at + ' you have ' + (item ? nameOf(item) + (item.time ? ', until ' + clock(hit.end) : ' all day') : 'something else') + '.');
      }
      if (!gaps.length && p.count === 1 && !window) {
        // The hours for work are full, the day is not over.
        const late = openings(busy, p.from, prefs, now, length, EVENING).gaps[0];
        if (late) return result((prefs.end * 60 < EVENING.from ? up(onDay(label)) + ' you’re free in the evening, from ' : 'You’re free ' + onDay(label) + ' from ') + clock(late.start) + (late.end >= wall(p.from, EVENING.to) ? '' : ' to ' + clock(late.end)) + '.' + by);
      }
      const all = busy.length === 1 && !gaps.length && p.count === 1 ? byId.get(busy[0].id) : null;
      if (all && !all.time) return result('No, ' + onDay(label) + ' you have ' + nameOf(all) + ' all day.');
      if (!gaps.length) return result('You have no time of that length free ' + (p.count > 1 ? 'then' : onDay(label)) + ', in the hours that you keep for work.');
      const list = gaps.slice(0, 2).map((gap) => (p.count > 1 ? dayName(gap.start, now) + ' ' : '') + 'from ' + clock(gap.start) + (new Date(gap.end).getHours() * 60 + new Date(gap.end).getMinutes() ? ' to ' + clock(gap.end) : ' on'));
      return result('You’re free ' + (p.count > 1 ? '' : onDay(label) + ' ') + list.join(', and ') + '.' + by);
    }
    const hits = window ? rows.filter((row) => {
      const d = Math.max(row.start, p.from);
      return row.start < wall(d, window.to) && row.end > wall(d, window.from);
    }) : rows;
    const clash = request.kind === 'conflicts', name = p.count > 1 ? 'from ' + dayName(p.from, now) + ' to ' + dayName(+dayOf(p.to, -1), now) : onDay(label);
    const all = clash ? [...conflicts(hits)] : hits, list = clash || p.from > now || p.to <= now ? all : all.filter((row) => row.end > now);
    show(day, list, { mode }, request.kind);
    const due = !clash && p.count === 1 ? more.reminders?.(Math.max(p.from, now), p.to) || [] : [];
    const also = due.length ? ' I’ll also remind you: ' + and(due.length > 3 ? [due[0], due[1], (due.length - 2) + ' more'] : due) + '.' : '';
    const born = clash ? '' : more.born?.(p.from, p.to, { events: list.map((row) => byId.get(row.id)?.title || ''), one: p.count === 1 }) || '';
    if (!list.length) return result((all.length ? 'Nothing more ' + onDay(label) + '. ' + (all.length === 1 ? 'One thing is' : all.length + ' things are') + ' already over.' : clash ? 'Nothing overlaps ' + name + '.' : 'Nothing in your calendar ' + (more.on ? 'on this PC ' : '') + name + '.') + also + born);
    return result((clash ? 'These overlap. ' : '') + told(list, byId, now, p) + also + born);
  }

  if (request.words !== undefined) {
    let item;
    try { item = entry(request.words, now, current.color, prefs.minutes); } catch {}
    if (!item) {
      show(undefined, [], { draft: request.words.slice(0, 180) });
      return result('Check the event and date in Calendar. Nothing was saved.');
    }
    const name = nameOf(item);
    const put = () => {
      const saved = save(item, true), start = dateOf(item);
      show(item.day, saved ? [{ id: saved.id, start }] : [{ id: items.find((x) => x.day === item.day && x.time === item.time && x.title.toLowerCase() === item.title.toLowerCase())?.id, start }].filter((x) => x.id));
      if (!saved) return () => result(name + ' is already in your calendar, ' + time(item, start, now) + '.');
      const every = item.repeat !== 'once' && often(item), short = item.repeat === 'monthly' && Number(item.day.slice(8)) > 28;
      return (others = []) => ({ ...result('Added ' + name + ' to your calendar' + (more.on ? ' on this PC' : '') + ', ' + time(item, start, now) + (every ? ', and ' + every : '') + '.' + (item.but ? ' Not ' + and(item.but.slice(0, 3).map((d) => onDay(dayName(+dayOf(d), now)))) + '.' : '') + (short ? ' In shorter months it’s on the last day.' : '') + (item.place ? ' ' + up(placing(item.place)) + '.' : '') +
        (others.length ? ' That overlaps with ' + and(others.slice(0, 2)) + '.' : '') + (!item.time && /\b(?:appointment|meeting|call|interview|haircut|dentist|doctor|lesson|class|lunch|dinner)\b/i.test(item.title) ? ' What time is it?' : '')) });
    };
    const start = dateOf(item), beside = item.time && more.beside?.(start, start + item.minutes * MINUTE, null, item.title);
    if (!beside?.then) return put()(beside || []);
    return beside.then((others) => {
      if (others.same) return result(name + ' is already in your calendar, ' + time(item, start, now) + '.');
      return put()(others);
    });
  }
  if (!request.kind) {
    remember(null);
    open(request);
    return result('Here’s your calendar.');
  }
  const rows = request.kind === 'next' ? upcoming(items, now, false).filter((row) =>
    !request.category || byId.get(row.id).title.toLowerCase().split(/\W+/).includes(request.category)).slice(0, 1) : find(items, request.name, recent, now);
  if (rows.length !== 1) {
    if (!rows.length) { remember(null); return result(request.kind === 'next' ? 'Nothing is coming up in your calendar.' : 'I couldn’t find that in your calendar.'); }
    show(dayKey(new Date(rows[0].start)), rows, { mode: 'agenda' }, 'which');
    return result('Which one? There is more than one: ' + and(rows.slice(0, 3).map((row) => nameOf(byId.get(row.id)) + ' ' + time(byId.get(row.id), row.start, now))) + (rows.length > 3 ? ', and more' : '') + '. Nothing was changed.');
  }
  const row = rows[0], item = byId.get(row.id), day = dayKey(new Date(row.start)), name = nameOf(item);
  const when = time(item, row.start, now);
  if (request.kind === 'next' || request.kind === 'lookup') {
    show(day, rows);
    return result((request.kind === 'next' ? 'Next is ' + name + ', ' + when : name + ' is ' + when) + (item.time ? ', for ' + lasts(item.minutes) : '') + (item.place ? ', at ' + cut(item.place, 40) : '') + '.');
  }
  if (request.kind === 'until') {
    show(day, rows);
    const days = Math.round((+dayOf(row.start) - +dayOf(now)) / 864e5), left = Math.max(1, Math.round((row.start - now) / MINUTE)), some = (n, one) => n + ' ' + one + (n === 1 ? '' : 's');
    const far = days < 0 || (row.start <= now) ? 'It is on now. ' : !days ? (left < 90 ? some(left, 'minute') : some(Math.round(left / 60), 'hour')) + '. ' :
      days === 1 ? 'One day. ' : (request.unit === 'weeks' && days > 13 ? some(Math.floor(days / 7), 'week') + (days % 7 ? ' and ' + some(days % 7, 'day') : '') : days + ' days') + '. ';
    return result(far + name + ' is ' + when + '.');
  }
  if (request.kind === 'ahead') { show(day, rows); return more.ahead?.({ title: item.title, start: row.start, end: row.start + item.minutes * MINUTE }, request) || result('I couldn’t work out that change. ' + name + ' is still ' + when + '.'); }
  const many = item.repeat !== 'once' && !['alert', 'repeat', 'rename', 'place', 'color'].includes(request.kind);
  if (request.kind === 'edit') {
    show(day, rows, { editId: item.id });
    return result(item.repeat !== 'once' ? name + ' repeats. Here is the whole series, to change it.' : 'Here is ' + name + ', to change it.');
  }
  // One date of a series: it is left out there, and stands for itself where it was moved to.
  if (many && !request.all) {
    const one = request.one || dated(request.name, now) || (nth.has(request.name.toLowerCase()) && ['list', 'follow', 'next'].includes(recent?.kind));
    if (!one) {
      show(day, rows);
      const again = (how) => respond({ ...request, ...how }, { current, first: monday, recent: { rows, kind: 'lookup' }, now, open, save, cancel, remember, more });
      const q = name + ' is ' + series(item, row.start) + '. Only ' + dayName(row.start, now) + ', or the whole series?';
      if (more.ask) return more.ask({ question: q, options: [{ label: 'only ' + dayName(row.start, now), words: ['just this one', 'this one', 'that one', 'once', 'one', 'only this time', 'only once', 'only that one'], one: true }, { label: 'the whole series', words: ['all', 'all of them', 'every one', 'everything', 'the series', 'every time', 'series'], all: true }],
        then: ([o]) => again(o.one ? { one: true, name: 'it' } : { all: true, name: 'it' }), none: 'Okay, ' + name + ' stays as it is.' });
      return result(q + ' Nothing was changed.');
    }
    if (request.kind === 'cancel') return more.skip ? more.skip(item, day, name + ', ' + when) : result(name + ' repeats. Nothing was changed.');
    let alone;
    const { every, but, until, ...base } = item;
    try { alone = updated({ ...base, repeat: 'once', until: '', day }, request, now, prefs); } catch {}
    if (!alone || !more.part) return result('I couldn’t work out that change. ' + name + ' is still ' + when + '.');
    const saved = more.part(item, day, { ...alone, id: undefined });
    if (!saved) return result('That would be the same event twice. Nothing was changed.');
    const start = dateOf(saved);
    show(saved.day, [{ id: saved.id, start }]);
    return result(name + ' ' + (day === saved.day ? '' : onDay(dayName(row.start, now)) + ' ') + 'is ' + time(saved, start, now) + ' now' + (/resize|extend|shorten/.test(request.kind) ? ', for ' + lasts(saved.minutes) : '') + '. The rest of the series stays as it is.');
  }
  if (request.kind === 'cancel') {
    show(day, rows);
    return cancel(item, name + ', ' + when);
  }
  let changed;
  try { changed = updated(item, request, now, prefs); } catch {}
  if (!changed && request.kind === 'move' && /^not /i.test(request.value)) return result('To when, then? ' + name + ' is still ' + when + '.');
  // “Move it to Saturday”, and there it stands already: nothing was wrong with what they said.
  const there = !changed && request.kind === 'move' && period(String(request.value).replace(/^(?:on|to) /i, ''), now);
  if (there?.count === 1 && dayKey(new Date(there.from)) === day) return result(name + ' is ' + when + ' already.');
  if (!changed) return result('I couldn’t work out that change. ' + name + ' is still ' + when + '.');
  const saved = save(changed, true);
  if (!saved) return result('That would be the same event twice. Nothing was changed.');
  const start = dateOf(changed), now2 = nameOf(changed);
  show(changed.day, [{ id: item.id, start }]);
  const say = { rename: 'It’s called ' + now2 + ' now.', place: now2 + ' is at ' + cut(changed.place, 60) + ' now.', color: now2 + ' is ' + changed.color + ' now.',
    alert: 'I’ll remind you of ' + now2 + ' ' + (changed.alert ? lasts(changed.alert) + ' before' : 'when it begins') + (item.time ? ', ' + dayName(start - (changed.alert || 0) * MINUTE, now) + ' at ' + clock(start - (changed.alert || 0) * MINUTE) : '') + '.',
    repeat: now2 + ' is in your calendar ' + often(changed) + ' now.',
    resize: now2 + ' lasts ' + lasts(changed.minutes) + ' now, until ' + clock(start + changed.minutes * MINUTE) + '.' };
  say.extend = say.shorten = say.resize;
  if (say[request.kind]) return result(say[request.kind]);
  const answer = (others = []) => result(now2 + ' is ' + time(changed, start, now) + ' now.' + (others.length ? ' That overlaps with ' + and(others.slice(0, 2)) + '.' : ''));
  const beside = changed.time && more.beside?.(start, start + changed.minutes * MINUTE, item.id);
  return beside?.then ? beside.then(answer) : answer(beside || []);
}

module.exports = { respond, find };
