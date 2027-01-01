'use strict';
// What went wrong with times when Bob was examined: an hour that the model wrote, a second time that is only the reason, how
// long before something in the calendar, twice in one wish, and taking back what has just been called off.
require('./own-home');
const test = require('node:test'), assert = require('node:assert/strict');
const { understand } = require('../src/main/tasks/phrases');
const { TaskList } = require('../src/main/tasks/list');
const pack = require('../src/main/packs/tasks');
const { reasoned, reasonFirst } = require('../src/main/talk/reason');
const { day } = require('./helpful-rig');

const NOW = new Date(2027, 2, 10, 16, 0).getTime(); // a Wednesday
const list = new TaskList('/nowhere/tasks.json', { now: () => NOW });
list.save = () => {};
const ask = (text) => understand(text, { list, recent: [], toldOf: [], ringing: [], heard: [], soon: null, now: NOW, h24: false, monthFirst: true, calendar: true });
const hours = (text) => (ask(text)?.tasks || []).map((t) => (t.when?.times ? t.when.times.map((m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`).join('+') : t.when?.at ? `${new Date(t.when.at).getHours()}:${String(new Date(t.when.at).getMinutes()).padStart(2, '0')}` : ''));

test('the hour that stands with the alarm is when it rings, the other one is why', () => {
  for (const [text, want] of [
    ['set an alarm for 6 tomorrow, my train is at 6:10', '6:00'], ['alarm at 7, school starts at 8:15', '7:00'], ['set the alarm for 6, the train goes at 6:40', '6:00'],
    ['wake me at 5:30 tomorrow because the taxi comes at 6', '5:30'], ['set an alarm for six tomorrow morning, my flight leaves at 9:30', '6:00'],
    ['set an alarm for 6:45 and 7:15 tomorrow', '6:45,7:15'],
  ]) assert.equal(hours(text).join(','), want, text);
  const leave = ask('remind me at 5 tomorrow to leave, the train goes at 6');
  assert.deepEqual([leave.tasks[0].when.times, leave.tasks[0].title], [[1020], 'Leave, the train goes at 6']);
});

test('once more a while after that is a second reminder', () => {
  assert.deepEqual(hours('remind me at six to take the bread out, and again ten minutes after that in case I ignore the first one'), ['18:00', '18:10']);
  assert.deepEqual(hours('wake me at 7 and again ten minutes later'), ['7:00', '7:10']);
  assert.ok(ask('remind me at six to take the bread out, and again ten minutes after that').tasks.every((t) => t.title === 'Take the bread out'));
});

test('a length of time before something in the calendar is never what the reminder is about', () => {
  for (const [text, want] of [
    ['remind me a week before the car inspection', [{ days: 7 }]], ['remind me the day before the car inspection', [{ days: 1 }]], ['remind me two days before my exam to pack', [{ days: 2 }]],
    ['remind me the day before and two hours before the car inspection', [{ days: 1 }, { ms: 72e5 }]], ['remind me half an hour before my dentist appointment', [{ ms: 18e5 }]],
  ]) {
    const got = ask(text);
    assert.equal(got?.act, 'byEvent', text);
    assert.deepEqual(got.spans, want, text);
    assert.ok(!/week|day|hour/i.test(got.title || ''), got.title);
  }
});

test('the model writes a clock, and a whole day has twenty-four hours', () => {
  const when = (line) => pack.ops.task.parse(line, (x) => x).when, at = (w) => (w.at ? new Date(w.at).getHours() : Math.floor(w.times[0] / 60));
  assert.equal(at(when('tomorrow 6:30 | Wake up')), 6);
  assert.equal(at(when('tomorrow 18:30 | Dinner')), 18);
  assert.equal(at(when('every weekday at 6:10 | Get up')), 6);
  const from = when('every day at 07:00 but not tomorrow | Pills'), next = new Date();
  next.setDate(next.getDate() + 2);
  assert.equal(from.anchor.slice(-2), String(next.getDate()).padStart(2, '0'));
});

test('a reason is told from the wish, and a second wish is no reason', () => {
  for (const [text, order] of [['cancel the car research because we already bought one', 'cancel the car research'], ['drop the heat pump research, I know enough', 'drop the heat pump research'], ['pause the mortgage research, I have to take a call', 'pause the mortgage research']]) assert.equal(reasoned(text)?.order, order, text);
  for (const text of ['drop the photos, make them drawings', 'stop the music and open Word', 'cancel the call, what time is it?']) assert.equal(reasoned(text), null, text);
  assert.equal(reasonFirst('I have to take a call, pause the research')?.order, 'pause the research');
});

test('undo brings back what was called off, whatever words called it off', async (t) => {
  const b = await day(t);
  for (const [make, off] of [['set a timer for 5 minutes', 'cancel it'], ['remind me at 5 to call Peter', 'never mind'], ['add call Sam to my to-do list', 'forget it']]) {
    b.list.remove(...b.list.items.map((x) => x.id));
    await b.tell(make);
    assert.equal(b.list.items.length, 1, make);
    await b.tell(off);
    assert.equal(b.list.items.length, 0, off);
    const back = await b.tell('undo that');
    assert.equal(b.list.items.length, 1, back.said.join(' '));
    assert.match(back.said.join(' '), / is back\./);
    assert.doesNotMatch(back.said.join(' '), /gone/);
  }
});
