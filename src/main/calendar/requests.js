'use strict';
// Resolve speech against the local book only. Captions may give dates, counts
// and times. Event text and even ambiguous matches stay in the private view.
const { pull, referenceDay, matchesTime, dayKey, MINUTE, cap } = require('../tasks/when');
const { dayOf, clock } = require('../connect/days');
const { event, at, range } = require('./events');
const { entry } = require('./voice');
const { period, options, duration, consistent } = require('./dates');
const { intervals, upcoming, conflicts, openings, named, wall } = require('./planner');

const stamp = (ms) => new Date(ms).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
const time = (item, start) => stamp(start) + (item.time ? ' at ' + clock(start) : ', all day');
const dateOf = (item) => +new Date(item.day + 'T' + (item.time || '00:00'));
const result = (answer) => ({ answer });
const unclear = () => result('I couldn’t pin down that date or time. Nothing was changed.');
const nth = new Map([['it', 0], ['that', 0], ['that one', 0], ['this one', 0], ['the first one', 0], ['the second one', 1], ['the third one', 2]]);

function find(items, text, recent, now) {
  const n = nth.get(text.toLowerCase());
  if (n !== undefined) {
    if (!recent || (recent.rows.length !== 1 && !/the (?:first|second|third)/i.test(text))) return [];
    return recent.rows[n] ? [recent.rows[n]] : [];
  }
  const { rest, spec } = pull(text.replace(/^(?:the |my )?/i, '').replace(/ from (?=\w+day|tomorrow|today|\d)/i, ' on '), options(now));
  if (!consistent(spec, now, text) || spec.rec || spec.end || spec.every || spec.clock?.length > 1) return [];
  const day = referenceDay(spec, now);
  if (!day && (spec.date || spec.md || spec.rel || spec.dom)) return [];
  const rows = day ? intervals(items, range(dayKey(day), 'day')) : upcoming(items, now);
  const matches = rows.filter((row) => matchesTime(spec, row.start, day));
  if (day && /^(?:event)?$/i.test(rest) && spec.clock) return matches;
  return named(matches, items, rest);
}

function updated(item, request, now, prefs) {
  const { kind, value } = request, patch = {};
  if (kind === 'rename') patch.title = cap(value);
  else if (kind === 'place') patch.place = value;
  else if (kind === 'color') patch.color = value.toLowerCase();
  else if (kind === 'move') {
    let target = value.trim();
    const { spec, rest } = pull(target, { ...options(now), terse: true });
    if (!rest && spec.clock && !spec.date && !spec.md && !spec.dom && !spec.rel && spec.wd === undefined)
      target = item.day + ' at ' + target.replace(/^at /i, '');
    const next = entry('Rescheduled ' + target, now, item.color);
    if (!next || next.title !== 'Rescheduled' || next.place || next.repeat !== 'once' || next.alert !== null) return;
    patch.day = next.day;
    patch.time = next.time || item.time;
    if (!item.time && next.time) patch.minutes = prefs.minutes;
    if (/\b(?:from|between) |\bfor .+(?:minutes?|hours?|mins?|hrs?)\b/i.test(target) && next.time) patch.minutes = next.minutes;
  } else {
    const size = duration(value);
    if (!item.time || !size) return;
    if (kind === 'later') {
      const d = new Date(dateOf(item) + size * MINUTE);
      patch.day = dayKey(d);
      patch.time = at(d);
    } else if (kind === 'resize' || request.absolute) patch.minutes = size;
    else if (kind === 'shorten' || kind === 'extend') patch.minutes = item.minutes + (kind === 'extend' ? size : -size);
    else return;
  }
  const changed = { ...event({ ...item, ...patch }), id: item.id };
  if (dateOf(changed) <= now && changed.time && (patch.day || patch.time)) return;
  if (Object.keys(patch).every((key) => changed[key] === item[key])) return;
  return changed;
}

function respond(request, { current, first, recent, now, open, save, cancel, remember }) {
  const { items, prefs } = current;
  const byId = new Map(items.map((item) => [item.id, item]));
  const show = (day, rows, extra = {}, kind = 'lookup') => {
    remember({ rows, kind, length: request.length });
    open({ day, mode: 'day', ...extra, ...(rows.length === 1 && { focusId: rows[0].id }) });
  };
  if (request.kind === 'follow') request = { ...request, kind: recent?.kind === 'free' ? 'free' : 'list', length: recent?.length };
  if (request.when) {
    const p = period(request.when, now, first);
    if (!p) return unclear();
    const { day, mode, window } = p;
    if (request.kind === 'show') {
      show(day, [], { mode: request.mode || mode, full: request.full });
      return result('Here’s your calendar for ' + stamp(p.from) + '.');
    }
    const rows = intervals(items, p);
    if (request.kind === 'free') {
      const length = request.length ? duration(request.length) : (window?.point || /\b(?:between|from) /i.test(request.when)) ? 1 : 30;
      if (!length) return unclear();
      const gaps = [];
      for (let n = 0; n < p.count && gaps.length < 2; n++) {
        const d = dayOf(p.from, n);
        let check = window;
        if (window?.point && request.length) check = { ...window, to: window.from + length };
        if (check && check.to > 1440) return unclear();
        const plan = openings(rows, d, prefs, now, length, check);
        if (window?.point && plan.end <= now) return result('That time has already passed.');
        gaps.push(...plan.gaps);
      }
      const selected = gaps.length ? dayKey(new Date(gaps[0].start)) : day;
      show(selected, [], { mode: 'day' }, 'free');
      if (window?.point) return result('Your local calendar is ' + (gaps.length ? 'free' : 'busy') + ' at ' + clock(wall(day, window.from)) + ' on ' + stamp(p.from) + '.');
      if (!gaps.length) return result('I found no open time of that length in those hours on your local calendar.');
      const list = gaps.slice(0, 2).map((gap) => stamp(gap.start) + ' from ' + clock(gap.start) + ' to ' + clock(gap.end));
      return result('Your local calendar is open ' + list.join(', and ') + '.');
    }
    const hits = window ? rows.filter((row) => {
      const d = Math.max(row.start, p.from);
      return row.start < wall(d, window.to) && row.end > wall(d, window.from);
    }) : rows;
    const clash = request.kind === 'conflicts';
    const list = clash ? [...conflicts(hits)] : hits;
    show(day, list, { mode }, request.kind);
    const what = clash ? 'overlapping events' : 'events';
    const label = stamp(p.from) + (p.count > 1 ? ' through ' + stamp(dayOf(p.to, -1)) : '');
    if (!list.length) return result('No ' + what + ' on your local calendar for ' + label + '.');
    const firstRow = list[0], start = time(byId.get(firstRow.id), firstRow.start);
    return result(list.length === 1 ? 'One local event on ' + start + '.' : list.length + ' local ' + what + '. The first is ' + start + '.');
  }

  if (request.words !== undefined) {
    let item;
    try { item = entry(request.words, now, current.color, prefs.minutes); } catch {}
    if (!item) {
      show(undefined, [], { draft: request.words.slice(0, 180) });
      return result('Check the event and date in Calendar. Nothing was saved.');
    }
    const saved = save(item, true);
    const start = dateOf(item);
    show(item.day, saved ? [{ id: saved.id, start }] : []);
    return result(saved ? 'Added to your calendar on this PC for ' + time(item, start) + '.' : 'That event is already on your local calendar.');
  }
  if (!request.kind) {
    remember(null);
    open(request);
    return result('Here’s your calendar.');
  }
  const rows = request.kind === 'next' ? upcoming(items, now, false).filter((row) =>
    !request.category || byId.get(row.id).title.toLowerCase().split(/\W+/).includes(request.category)).slice(0, 1) : find(items, request.name, recent, now);
  if (rows.length !== 1) {
    if (rows.length) show(dayKey(new Date(rows[0].start)), rows, { mode: 'agenda' });
    else remember(null);
    return result(rows.length ? 'I found more than one local event. Give me a date or time. Nothing was changed.' : 'I couldn’t find a matching upcoming local event.');
  }
  const row = rows[0], item = byId.get(row.id), day = dayKey(new Date(row.start));
  const when = time(item, row.start);
  if (request.kind === 'next' || request.kind === 'lookup') {
    show(day, rows);
    return result('Your ' + (request.kind === 'next' ? 'next ' : '') + 'local event is ' + when + (item.time ? ' for ' + item.minutes + ' minutes.' : '.'));
  }
  if (request.kind === 'edit' || item.repeat !== 'once') {
    show(day, rows, { editId: item.id });
    return result(item.repeat !== 'once' ? 'This repeats. Review the whole series in Calendar. Nothing was changed.' : 'Review the event in Calendar.');
  }
  if (request.kind === 'cancel') {
    show(day, rows);
    return cancel(item, when);
  }
  let changed;
  try { changed = updated(item, request, now, prefs); } catch {}
  if (!changed) return result('I couldn’t verify that change. Nothing was saved.');
  const saved = save(changed, true);
  if (!saved) return result('That would duplicate another event. Nothing was changed.');
  const start = dateOf(changed);
  show(changed.day, [{ id: item.id, start }]);
  return result((request.kind === 'move' || request.kind === 'later' ? 'Moved' : 'Updated') + ' your local event for ' + time(changed, start) + '.');
}

module.exports = { respond };
