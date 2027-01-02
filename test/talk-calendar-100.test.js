'use strict';
// The calendar by voice, as it was examined for Bob 10: dates in words, a date that is no such weekday, one date of a series, every
// other week, what "it" and "this" are after an event, corrections in a few words, and what is no calendar entry at all.
require('./own-home');
const test = require('node:test'), assert = require('node:assert/strict');
const { command, entry } = require('../src/main/calendar/voice');
const { event, occurrences, reminder } = require('../src/main/calendar/events');
const { figures, misfit } = require('../src/main/tasks/misfit');
const { theirWords } = require('../src/main/talk/wishes');
const { mend } = require('../src/main/heard');
const pack = require('../src/main/packs/calendar');
const { day } = require('./helpful-rig');

const NOW = new Date(2027, 2, 10, 16, 0).getTime(); // a Wednesday
const made = (text, more) => { const c = command(text, { now: NOW, ...more }), e = c?.words !== undefined && entry(c.words, NOW, 'blue'); return e ? [e.title, e.day, e.time, ...(e.place ? [e.place] : [])].join(' ') : c ? c.kind || 'page' : ''; };

test('a date in words is that date, and putting something in leaves no "in" behind', () => {
  for (const [text, want] of [['Put the dentist in for the sixteenth at ten', 'Dentist 2027-03-16 10:00'], ['put the plumber in for Friday at two', 'Plumber 2027-03-12 14:00'], ['put in a dentist appointment for the 16th', 'Dentist appointment 2027-03-16 '],
    ['add dentist on the twenty-first of April at 9', 'Dentist 2027-04-21 09:00'], ['schedule the second interview for the third at noon', 'Second interview 2027-04-03 12:00'], ['pencil in lunch with Sam on Friday at 1', 'Lunch with Sam 2027-03-12 13:00'],
    ['add check in on Friday at 3', 'Check in 2027-03-12 15:00'], ['dentist Wednesday at quarter past three', 'Dentist 2027-03-17 15:15'], ['calender tomorow', 'show']]) assert.equal(made(text), want, text);
  assert.equal(figures('the first class flight on the fourth'), 'the first class flight on the 4th');
});

test('a length behind a comma, "by phone" and a place go where they belong', () => {
  const at = (text) => entry(command(text, { now: NOW }).words, NOW, 'blue');
  assert.deepEqual([at('add lunch with Sam on Friday at 3, 45 minutes').minutes, at('add lunch with Sam on Friday at 3, 45 minutes').title], [45, 'Lunch with Sam']);
  assert.equal(at('add lunch tomorrow at one, an hour').minutes, 60);
  assert.deepEqual([at('add a call with Sam tomorrow at 3 by phone').place, at('add a call with Sam tomorrow at 3 by phone').title], ['By phone', 'Call with Sam']);
  assert.equal(at('add coffee with Lena on Friday at 4 at the station').place, 'the station');
});

test('what is made is no entry, and neither is what has no day', () => {
  for (const text of ["Make slides for Mr Keller's team meeting", 'make a poster for the spring concert on Friday', 'create a document about the meeting on Friday', 'make a checklist for the event tomorrow', 'set up a meeting with Dana']) assert.equal(made(text), '', text);
});

test('a weekday that is not that date is asked about', () => {
  for (const [text, no] of [['dinner Thursday the fourteenth at 7', false], ['lunch on Friday the 14th', false], ['the party is on Friday 20 March', false], ['dentist Wednesday the 17th', true], ['remind me on Friday the 12th', true], ['meet on Friday at 3', true]]) assert.equal(!misfit(text, NOW), no, text);
  const f = misfit('dinner Thursday the fourteenth at 7', NOW);
  assert.deepEqual([f.said.getDate(), f.near.getDate()], [14, 11]);
});

test('a series can leave out one date and run every other week', () => {
  const e = entry('yoga every other Monday at 6', NOW, 'blue'), days = (item) => occurrences([{ ...item, id: 'a' }], { from: NOW, to: NOW + 50 * 864e5 }).map((x) => new Date(x.start).getDate());
  assert.deepEqual([e.repeat, e.every], ['weekly', 2]);
  assert.deepEqual(days(e), [15, 29, 12, 26]);
  const but = entry('yoga every Monday at 6 except the 22nd', NOW, 'blue');
  assert.deepEqual(but.but, ['2027-03-22']);
  assert.deepEqual(days(but).slice(0, 3), [15, 29, 5]);
  const rings = event({ title: 'Yoga', day: '2027-03-15', time: '18:00', repeat: 'weekly', alert: 10, but: ['2027-03-15'] });
  assert.equal(new Date(reminder(rings, NOW)).getDate(), 22, 'nothing rings for a date that was left out');
  assert.equal('every' in event({ title: 'x', day: '2027-03-15' }), false, 'what was kept before looks as it did');
});

test('after an event a word of correction moves it, and "this file" is not the event', () => {
  const R = { recent: true, title: 'Lunch with Sam' }, kind = (text, more) => { const c = command(text, { now: NOW, ...R, ...more }); return c ? [c.kind, c.value].filter(Boolean).join(' ') : ''; };
  for (const [text, want] of [['actually sorry, Thursday', 'move Thursday'], ['no, Friday', 'move Friday'], ['Friday, sorry, Thursday', 'move Thursday'], ['no wait, at 2', 'move at 2'], ['no, next week', 'move a week later'], ['no, Tom', 'rename Lunch with Tom'],
    ['call it off', 'cancel'], ['call it Team lunch', 'rename Team lunch'], ['Thursday', 'follow']]) assert.equal(kind(text), want, text);
  for (const text of ['call it a day', 'rename this file to draft', 'rename this folder to taxes', 'call that number', 'name this layer background', 'what time is it']) assert.ok(!/rename|lookup/.test(kind(text)), `${text}: ${kind(text)}`);
  for (const text of ['delete this', 'remove that']) assert.equal(kind(text, { near: false }), '', text);
  assert.equal(kind('delete this'), 'cancel');
});

test('his own words put right are still his own words, and another sentence is not', () => {
  for (const [text, from] of [['make it Friday', 'no, on Friday'], ['calendar tomorrow', 'calender tomorow'], ['add a meeting with Dana at 3', 'also a meeting with Dana at 3']]) assert.ok(theirWords(text, from), text);
  for (const [text, from] of [['delete it', 'no, Friday'], ['send the mail', 'the mail'], ['cancel the dentist', 'the dentist'], ['make it', 'hello']]) assert.ok(!theirWords(text, from), text);
});

test('"and ..." is not heard as "add ...", and telling him a name is no question', () => {
  const knows = () => true;
  assert.ok(!/^add/i.test(mend('And the project review to Friday as well', { knows })?.text || ''));
  assert.ok(!/what/i.test(mend("Sorry, it's Harper Grey", { knows })?.text || ''));
});

test('the command for the model takes a series', () => {
  const e = pack.ops.calendar.parse('add 2027-03-15 18:00 for 45, every 2 weeks until 2027-06-01 | Yoga', (x) => x).event;
  assert.deepEqual([e.repeat, e.every, e.until, e.title], ['weekly', 2, '2027-06-01', 'Yoga']);
  assert.equal(pack.ops.calendar.parse('add 2027-03-15 18:00 | Yoga', (x) => x).event.repeat, undefined);
});

test('one date of a series is moved or left out, and comes back', async (t) => {
  const b = await day(t), { calendar } = b.ctx.parts, next = new Date(), iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  next.setDate(next.getDate() + ((8 - next.getDay()) % 7 || 7));
  calendar.add({ title: 'Yoga', day: iso(next), time: '18:00', minutes: 60, repeat: 'weekly' });
  const ask = await b.tell('cancel yoga');
  assert.match(ask.said.join(' '), /Only .*, or the whole series\?/);
  await b.tell('never mind');
  const moved = await b.tell('move yoga on Monday to 7 pm');
  assert.match(moved.said.join(' '), /The rest of the series stays/);
  const items = calendar.items();
  assert.deepEqual(items.find((x) => x.repeat === 'weekly').but, [iso(next)]);
  assert.equal(items.find((x) => x.repeat === 'once').time, '19:00');
  await b.tell('undo that');
  assert.equal(calendar.items().length, 1, 'the date is back in the series');
  assert.equal(calendar.items()[0].but, undefined);
});

test('the model hears what stands in the calendar under a name that was said', async (t) => {
  const b = await day(t), d = new Date();
  d.setDate(d.getDate() + 2);
  b.ctx.parts.calendar.add({ title: 'Physio', day: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, time: '16:00', minutes: 45 });
  const line = b.ctx.parts.calendar.entries('do I need anything for physio');
  assert.match(line, /#\d+ Physio, .* 16:00 to 16:45/);
  assert.equal(b.ctx.parts.calendar.entries('open the browser'), '');
  assert.ok(pack.when.test('do I need anything for physio'));
});

test('what was not said to him in these words goes to the model, and is never met with silence', async (t) => {
  const b = await day(t), { all } = b.ctx.parts.connections.vault;
  for (let i = all.length; i--;) if (all[i].id === 'c') all.splice(i, 1); // only the calendar on this PC
  const told = await b.tell('add a dentist appointment on Tuesday at 10', { how: { direct: null } });
  assert.equal(told.asked.length, 1), assert.equal(b.ctx.parts.calendar.items().length, 0);
  assert.doesNotMatch(told.said.join(' '), /directly/); // what the model says to it may come a moment later on a slow machine
});

test('several of one name are for the model, and one is found by its plural', () => {
  const { named } = require('../src/main/calendar/planner'), items = [{ id: 1, title: 'Standup' }, { id: 2, title: 'Chess' }], rows = [{ id: 1 }, { id: 2 }];
  assert.deepEqual(named(rows, items, 'the standups'), [{ id: 1 }]);
  assert.deepEqual(named(rows, items, 'chess'), [{ id: 2 }]);
  assert.deepEqual(named(rows, items, 'lessons'), []);
});
