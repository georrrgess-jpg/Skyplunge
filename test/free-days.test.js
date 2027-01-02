'use strict';
// "When am I free?": a birthday takes no day, an evening after work is free time, and a birthday he was told of belongs to the day.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { blocks } = require('../src/main/calendar/fills');
const { respond } = require('../src/main/calendar/requests');
const { command } = require('../src/main/calendar/voice');
const { birthday, within, line } = require('../src/main/memory/birthdays');
const { dayName } = require('../src/main/connect/days');

const NOW = +new Date(2026, 2, 11, 10), item = (title, day, time = '', minutes = 60, repeat = 'none') => ({ id: title, title, day, time, minutes, repeat, color: 'blue', place: '', notes: '', remind: null });
const PREFS = { start: 9, end: 17, minutes: 60, mode: 'week', first: 1 };
function ask(text, items, more = {}) {
  const request = command(text, NOW);
  assert.ok(request, text);
  return respond(request, { current: { items, prefs: PREFS, color: 'blue' }, first: 1, recent: null, now: NOW, open() {}, save: (x) => x, cancel() {}, remember() {}, more }).answer;
}

test('birthdays, holidays and due days take no time, being away does', () => {
  for (const t of ['Anna’s birthday', 'Mum turns 60', 'Bank holiday', 'Rent due', 'Christmas Day', 'Bins', 'Easter Monday']) assert.ok(!blocks({ title: t, time: '' }), t);
  for (const t of ['Conference', 'Trip to Rome', 'Holidays in Spain', 'Moving house']) assert.ok(blocks({ title: t, time: '' }), t);
  assert.ok(blocks({ title: 'Anna’s birthday dinner', time: '19:00' }));
});

test('free on a birthday, free in the evening, and not free on a day that is taken', () => {
  assert.match(ask('Am I free on Friday?', [item('Anna’s birthday', '2026-03-13')]), /^You’re free on Friday from 9 AM to 5 PM\. Anna’s birthday is that day\.$/);
  assert.match(ask('Am I free on Friday at 3?', [item('Anna’s birthday', '2026-03-13')]), /^Yes/);
  assert.match(ask('Am I free tomorrow?', [item('Workshop', '2026-03-12', '09:00', 480)]), /free in the evening, from 6 PM/);
  assert.match(ask('Am I free on Friday?', [item('Conference', '2026-03-13')]), /^No, on Friday you have Conference all day\.$/);
});

test('a week is answered day by day, with its evenings and its weekend', () => {
  const said = ask('When am I free this week?', [item('Dentist', '2026-03-11', '15:00'), item('Workshop', '2026-03-12', '09:00', 480), item('Bank holiday', '2026-03-13')]);
  assert.match(said, /all day Friday/);
  assert.match(said, /today from 10(?::\d\d)? AM to 3 PM/);
  assert.match(said, /evening tomorrow/);
  assert.match(said, /Bank holiday is on Friday/);
});

test('“anything on tomorrow?” is the same question as the long one', () => {
  for (const t of ['Anything on tomorrow?', 'Is there anything on tomorrow?', 'Have I got anything planned on Friday?', 'Got anything on tomorrow?', 'Anything happening this weekend?', 'what’s happening on Saturday']) assert.equal(command(t, NOW)?.kind, 'list', t);
  for (const t of ['is anything on fire', 'anything on Netflix', 'got anything on your mind', 'is there something on my shoe']) assert.notEqual(command(t, NOW)?.kind, 'list', t);
});

test('a birthday he was told of is part of the answer about that day, once', () => {
  assert.deepEqual(birthday('Mum’s birthday is 12 June'), { who: 'Mum', month: 5, day: 12 });
  assert.deepEqual(birthday('My sister Ines was born on March 13, 1990'), { who: 'your sister Ines', month: 2, day: 13 });
  for (const t of ['Anna likes birthday cake on June 12', 'My birthday is next week', 'The meeting is on June 12']) assert.equal(birthday(t), null, t);
  const facts = [{ text: 'My sister Ines was born on March 13, 1990' }], from = +new Date(2026, 2, 13), to = +new Date(2026, 2, 14);
  const born = (a, b, about) => line(within(facts, a, b), { now: NOW, dayName: (ms) => dayName(ms, NOW), ...about });
  assert.match(ask('What’s on Friday?', [], { born }), /Nothing in your calendar on Friday\. It’s your sister Ines’s birthday\. For a reminder say “remind me Friday at 10 AM to call my sister Ines”/);
  assert.equal(born(from, to, { events: ['Ines birthday'] }), '', 'the calendar has it already');
});
