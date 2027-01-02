'use strict';
// A calendar day may have 23 or 25 hours. Split availability at local midnights
// and count actual minutes for timed events, including a start on the previous day.
const { MINUTE } = require('../tasks/when');
const { dayOf } = require('../connect/days');
const { date, occurrences, following } = require('./events');

const endOf = (item, start) => item.time ? start + item.minutes * MINUTE : +dayOf(start, 1);
function intervals(items, { from, to }) {
  const byId = new Map(items.map((item) => [item.id, item]));
  return occurrences(items, { from: Math.min(+dayOf(from), from - 1440 * MINUTE), to })
    .map(({ id, start }) => ({ id, start, end: endOf(byId.get(id), start) }))
    .filter((row) => row.end > from)
    .sort((a, b) => a.start - b.start || b.end - a.end);
}

// Without a date, a series contributes just its next occurrence to a lookup.
// An old one-time event with the same name must never win a move or deletion.
function upcoming(items, now, includeCurrent = true) {
  const rows = [];
  for (const item of items) {
    const floor = includeCurrent ? Math.min(+dayOf(now), now - 1440 * MINUTE) - 1 : now - 1;
    let start = following(item, Math.max(floor, +date(item.day) - 1));
    if (start !== null && endOf(item, start) <= now) start = following(item, start);
    if (start !== null) rows.push({ id: item.id, start, end: endOf(item, start) });
  }
  return rows.sort((a, b) => a.start - b.start);
}

function wall(day, minutes) {
  const d = dayOf(day);
  d.setHours(Math.floor(minutes / 60), minutes % 60);
  return +d;
}

// Merge overlapping blocks while traversing the already sorted intervals.
// A gap is half-open: back-to-back events need no extra minute between them.
function openings(rows, day, prefs, now, length = 1, window) {
  const start = wall(day, window?.from ?? prefs.start * 60), end = wall(day, window?.to ?? prefs.end * 60);
  const gaps = [];
  let cursor = Math.max(start, Math.ceil(now / MINUTE) * MINUTE);
  const push = (until) => {
    if (until - cursor >= length * MINUTE) gaps.push({ start: cursor, end: until });
  };
  for (const row of rows) {
    if (row.start >= end || cursor >= end) break;
    if (row.end <= cursor) continue;
    push(row.start);
    cursor = Math.max(cursor, row.end);
  }
  push(end);
  return { start, end, gaps };
}

function conflicts(rows) {
  let last;
  const overlap = new Set();
  for (const row of rows) {
    if (row.start < last?.end) {
      overlap.add(last);
      overlap.add(row);
    }
    if (!last || last.end < row.end) last = row;
  }
  return overlap;
}

const normal = (text) => text.toLowerCase().replace(/['’]s\b/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
function named(rows, items, name) {
  const titles = new Map(items.map((item) => [item.id, normal(item.title)]));
  const words = normal(name.replace(/^(?:(?:my|the|our|calendar|event called|event named) )+/i, ''));
  if (!words) return [];
  const exact = rows.filter(({ id }) => titles.get(id) === words);
  if (exact.length) return exact;
  // Match whole words only. A bare "event" or a partial spelling is not an ID.
  const need = words.split(' ').filter((word) => !['my', 'the', 'event', 'calendar'].includes(word));
  const hits = (all) => rows.filter(({ id }) => all.every((word) => titles.get(id).split(' ').includes(word)));
  const found = need.length ? hits(need) : [];
  // "The standups" are those that are called standup.
  return found.length || !/[^s]s$/.test(need.at(-1) || '') ? found : hits([...need.slice(0, -1), need.at(-1).slice(0, -1)]);
}

module.exports = { intervals, upcoming, openings, conflicts, named, wall };
