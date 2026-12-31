'use strict';
// What a goal learns of the calendars: when they are busy, and on which day the thing is. Never what stands there.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { busy, occasion, moved } = require('../src/main/goals/busy');
const { NOW } = require('./goals-example');

const at = (month, day, hour = 0, minute = 0) => +new Date(2027, month - 1, day, hour, minute), HOUR = 3600e3;
const own = (id, title, day, more = {}) => ({ id, title, day, time: '', minutes: 60, repeat: 'none', until: '', ...more });
const far = (title, start, end, more = {}) => ({ title, start, end, allDay: false, busy: true, uid: title + start, ...more });
function ctx({ items = [], events = null, failed = [], hang = false, broken = false, goals = [] } = {}) {
  return { parts: { calendar: { items: () => { if (broken) throw new Error('locked'); return items; }, hours: () => ({ start: 8, end: 16 }) },
    ...(goals.length && { goals: { inside: { store: { goals } } } }),
    ...(events && { connections: { has: (k) => k === 'calendar', calendars: { list: async (from, to, how) => { assert.equal(how.interactive, false, 'nobody is sent to sign in'); if (hang) await new Promise(() => {}); if (events instanceof Error) throw events; return { events, failed }; } } } }) } };
}
const range = { from: NOW, to: '2027-04-01' };

test('times of both calendars, their hours, and no title', async () => {
  const r = await busy(ctx({ items: [own('a', 'SECRET dentist', '2027-02-19', { time: '14:00' }), own('b', 'SECRET birthday', '2027-02-20', { repeat: 'yearly' }), own('c', 'SECRET day off', '2027-02-22')],
    events: [far('SECRET team', at(2, 19, 9), at(2, 19, 10)), far('SECRET declined', at(2, 19, 11), at(2, 19, 12), { declined: true }), far('SECRET free', at(2, 21, 11), at(2, 21, 12), { busy: false }), far('SECRET past', at(2, 1), at(2, 2))] }), range);
  assert.deepEqual(r.rows, [{ start: at(2, 19, 9), end: at(2, 19, 10) }, { start: at(2, 19, 14), end: at(2, 19, 15) }, { start: at(2, 22), end: at(2, 23) }]);
  assert.deepEqual([r.partial, r.hours], [false, { start: 8, end: 16 }]);
  assert.ok(!/SECRET/.test(JSON.stringify(r)));
});

test('a calendar that does not answer, fails or breaks is said to be missing, and is waited for a moment only', async () => {
  const from = Date.now();
  assert.equal((await busy(ctx({ events: [], hang: true }), range, { wait: 40 })).partial, true);
  assert.ok(Date.now() - from < 2000);
  assert.equal((await busy(ctx({ events: new Error('signed out') }), range)).partial, true);
  assert.equal((await busy(ctx({ events: [], failed: ['Work'] }), range)).partial, true);
  assert.equal((await busy(ctx({ broken: true }), range)).partial, true);
  const none = await busy({ parts: {} }, range);
  assert.deepEqual([none.rows, none.partial, none.hours], [[], false, { start: 9, end: 17 }]);
  assert.deepEqual((await busy(ctx(), { from: NOW, to: NOW - 1 })).rows, []);
});

test('at most 120 days, and what Bob has put there for a goal makes no day full', async () => {
  const r = await busy(ctx({ items: [own('daily', 'Walk', '2027-01-01', { time: '08:00', repeat: 'daily' }), own('mine', 'Pack (Trip)', '2027-03-07', { time: '10:00' })], goals: [{ steps: [{ event: 'mine' }, { event: '' }] }] }), { from: NOW, to: '2029-01-01' });
  assert.ok(r.rows.length <= 121 && r.rows.length > 110, String(r.rows.length));
  assert.ok(!r.rows.some((x) => x.start === at(3, 7, 10)));
});

test('the day of the thing itself, by whole words, and only when there is one', async () => {
  const c = ctx({ items: [own('hotel', 'Hotel Lisbon', '2027-03-10'), own('x', 'Lisbon', '2026-03-01')], events: [far('Flight to Lisbon', at(3, 9, 7, 40), at(3, 9, 10)), far('Call the Lisboners', at(3, 1), at(3, 1, 1)), far('Trip meeting', at(2, 25, 9), at(2, 25, 10))] });
  const got = await occasion(c, ['lisbon', 'trip'], range);
  assert.deepEqual([got.day, got.last], ['2027-03-09', '2027-03-10'], 'the flight and the hotel are one');
  assert.ok(got.event && !/lisbon|flight/i.test(got.event));
  assert.equal(await occasion(ctx({ events: [far('Lisbon', at(3, 9), at(3, 10)), far('Lisbon', at(3, 25), at(3, 26))] }), ['lisbon'], range), null, 'two are none');
  assert.equal(await occasion(c, ['porto'], range), null);
  assert.equal(await occasion(c, [], range), null);
  assert.equal(await occasion(c, ['a', ''], range), null);
  assert.equal((await occasion(ctx({ items: [own('p', 'Mum’s 60th at Café Zoë', '2027-03-06')] }), ['zoe'], range)).day, '2027-03-06', 'accents and case do not matter');
  const long = await occasion(ctx({ events: [far('Lisbon', at(3, 9), at(3, 15), { allDay: true })] }), ['Lisbon'], range);
  assert.deepEqual([long.day, long.last], ['2027-03-09', '2027-03-14']);
});

test('the event has moved: only that one, never a guess', async () => {
  const flight = (day) => far('Flight to Lisbon', at(3, day, 7), at(3, day, 10), { uid: 'f1' }), found = await occasion(ctx({ events: [flight(9)] }), ['lisbon'], range), goal = { due: { day: found.day, event: found.event } };
  const opt = { now: NOW };
  assert.equal(await moved(ctx({ events: [flight(9)] }), goal, opt), null);
  assert.deepEqual(await moved(ctx({ events: [flight(12)] }), goal, opt), { day: '2027-03-12' });
  assert.deepEqual(await moved(ctx({ events: [flight(4)] }), goal, opt), { day: '2027-03-04' });
  assert.equal(await moved(ctx({ events: [] }), goal, opt), null, 'gone is not moved');
  assert.equal(await moved(ctx({ events: [flight(12)], failed: ['x'] }), goal, opt), null);
  assert.equal(await moved(ctx({ events: [flight(12)] }), { due: { day: '2027-03-09', event: '' } }, opt), null);
  assert.equal(await moved(ctx({ events: [flight(12)] }), { due: null }, opt), null);
});
