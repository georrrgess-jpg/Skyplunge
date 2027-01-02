'use strict';
// Keep local dates as wall times. The same task rules drive the calendar grid
// and reminder clock, including short months and daylight saving changes.
const { nextAfter, dayKey, MINUTE } = require('../tasks/when');

const colors = ['blue', 'teal', 'green', 'gold', 'orange', 'rose', 'purple'];
const repeats = ['once', 'daily', 'weekdays', 'weekly', 'monthly', 'yearly'];
const alerts = [null, 0, 5, 10, 15, 30, 60, 1440];
const modes = ['month', 'week', 'day', 'agenda'];
const defaults = Object.freeze({ mode: 'month', first: -1, clock: 'auto', density: 'roomy', start: 9, end: 17, minutes: 60, linked: true, tasks: false });
// linked and tasks: what else is shown among the events. Those who chose before there was such a choice get the usual one.
function preferences({ mode, first, clock, density, start, end, minutes, linked = defaults.linked, tasks = defaults.tasks } = defaults) {
  if (!modes.includes(mode) || ![-1, 0, 1].includes(first) || !['auto', '12', '24'].includes(clock) ||
      !['roomy', 'compact'].includes(density) || ![15, 30, 45, 60, 90, 120].includes(minutes) ||
      typeof linked !== 'boolean' || typeof tasks !== 'boolean')
    throw Error('Check your display and event preferences.');
  if (![start, end].every(Number.isInteger) || start < 0 || end > 24 || start >= end)
    throw Error('Choose an end time later than the start.');
  return { mode, first, clock, density, start, end, minutes, linked, tasks };
}
const date = (day) => new Date(day + 'T00:00:00');
const validDay = (day) => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) &&
  day >= '1001-01-01' && day <= '9998-12-31' && dayKey(date(day)) === day;
const at = (d) => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');

function text(value, max) {
  if (typeof value !== 'string' || value.length > max) throw Error('Check the length of the event details.');
  return value.trim();
}
function event({ title, day, time = '', minutes = 60, color = 'blue', repeat = 'once', until = '', alert = null, place = '', notes = '', every = 1, but = [] } = {}) {
  title = text(title, 180);
  if (!title) throw Error('Give this event a name.');
  if (!validDay(day)) throw Error('Choose a valid date.');
  if (time !== '' && (typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
    at(new Date(day + 'T' + time)) !== time)) throw Error('Choose a time that exists on that day.');
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) throw Error('Choose a duration of 1 to 1,440 minutes.');
  if (!colors.includes(color) || !repeats.includes(repeat) || !alerts.includes(alert)) throw Error('Check the event options.');
  if (repeat === 'weekdays' && [0, 6].includes(date(day).getDay())) throw Error('Choose a weekday to start this series.');
  if (until !== '' && (!validDay(until) || until < day || repeat === 'once')) throw Error('Choose a final date on or after the first event.');
  // "Every other Monday" is every second week from the first one on, and `but` are the dates a series leaves out.
  if (!Number.isInteger(every) || every < 1 || every > 60 || (every > 1 && ['once', 'weekdays'].includes(repeat))) throw Error('Check how often this repeats.');
  if (!Array.isArray(but) || but.length > 400 || !but.every(validDay)) throw Error('Check the dates that are left out.');
  const out = repeat === 'once' ? [] : [...new Set(but)].sort();
  return { title, day, time, minutes: time ? minutes : 1440, color, repeat, until, alert, place: text(place, 240), notes: text(notes, 4000), ...(every > 1 && { every }), ...(out.length && { but: out }) };
}

function schedule(item) {
  const { day, time, repeat, until } = item, d = date(day);
  const [hour, minute] = (time || '00:00').split(':').map(Number);
  const times = [hour * 60 + minute];
  const base = { times, n: item.every || 1, anchor: day, ...(until && { until: +new Date(until + 'T23:59:59') }) };
  switch (repeat) {
    case 'daily': return { ...base, type: 'day' };
    case 'weekdays': return { ...base, type: 'week', days: [1, 2, 3, 4, 5] };
    case 'weekly': return { ...base, type: 'week', days: [d.getDay()] };
    case 'monthly': return { ...base, type: 'month', dom: d.getDate() };
    case 'yearly': return { ...base, type: 'year', month: d.getMonth(), dom: d.getDate() };
    default: return { type: 'once', times, day };
  }
}

/** When it is on next after that moment, without the dates that were taken out of the series. */
function following(item, from, rule = schedule(item)) {
  let start = nextAfter(rule, from);
  for (let n = 0; start !== null && item.but?.includes(dayKey(new Date(start))); n++) start = n > 800 ? null : nextAfter(rule, start);
  return start;
}

function range(day, mode = 'month', first = 0) {
  if (!validDay(day)) throw Error('Choose a valid date.');
  if (!modes.includes(mode) || ![0, 1].includes(first)) throw Error('Choose a calendar view.');
  const start = date(day);
  if (mode === 'month') start.setDate(1);
  if (mode === 'month' || mode === 'week') start.setDate(start.getDate() - (start.getDay() + 7 - first) % 7);
  const month = date(day), last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const weeks = Math.ceil((Math.round((last - start) / 86400e3) + 1) / 7);
  const count = mode === 'day' ? 1 : mode === 'week' ? 7 : mode === 'agenda' ? 30 : weeks * 7;
  const end = new Date(start);
  end.setDate(end.getDate() + count);
  return { from: +start, to: +end, count };
}

function occurrences(items, { from, to }) {
  const result = [];
  for (const item of items) {
    const floor = Math.max(from, +date(item.day));
    if (floor >= to) continue;
    const rule = schedule(item);
    for (let start = following(item, floor - 1, rule); start !== null && start < to; start = following(item, start, rule)) {
      result.push({ id: item.id, start });
    }
  }
  return result;
}

// Only generic notifications leave the protected page. All-day reminders
// use 9 AM local, so a reminder for a birthday needn't ring at midnight.
function reminder(item, from) {
  if (item.alert === null) return null;
  const offset = item.alert * MINUTE;
  const rule = schedule(item.time ? item : { ...item, time: '09:00' });
  const start = following(item, Math.max(from + offset, +date(item.day) - 1), rule);
  return start === null ? null : start - offset;
}

module.exports = { event, colors, repeats, alerts, range, occurrences, reminder, validDay, date, at, modes, preferences, defaults, schedule, following };
