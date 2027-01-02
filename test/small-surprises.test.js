'use strict';
// What a careful person adds in half a sentence: a month without a 31st, an hour that the clocks leave out, the seconds of an egg, the hole in a day.
require('./own-home');
const test = require('node:test'), assert = require('node:assert/strict');
const { catchIn } = require('../src/main/tasks/when');
const pack = require('../src/main/packs/rewind');
const { day } = require('./helpful-rig');
process.env.TZ = 'Europe/Berlin'; // after the rig, which has a zone of its own

test('a month without that day, and an hour that is left out', () => {
  assert.match(catchIn({ type: 'month', n: 1, dom: 31, times: [1020] }), /In shorter months that is the last day/);
  for (const dom of [1, 28, -1]) assert.equal(catchIn({ type: 'month', n: 1, dom, times: [1020] }), '');
  assert.match(catchIn({ type: 'once', day: '2027-03-28', times: [150] }), /no 2:30 AM/);
  for (const [d, t] of [['2027-03-28', 200], ['2027-03-27', 150], ['2027-10-31', 150]]) assert.equal(catchIn({ type: 'once', day: d, times: [t] }), '', d);
  assert.equal(catchIn({ type: 'timer', ms: 1 }), '');
});

test('said with the reminder that is just being made', async (t) => {
  const b = await day(t, { bare: true });
  assert.match((await b.tell('On the thirty-first of every month at five pm I want a reminder to hand in my hours.')).said.join(' '), /31st of every month at 5 PM[^.]*\. In shorter months it’s on the last day\.$/);
  assert.doesNotMatch((await b.tell('remind me on the 5th of every month at 5 pm to pay the rent')).said.join(' '), /shorter/);
  await b.tell('set an egg timer for 3 minutes and 40 seconds');
  await b.tell('set a pasta timer for 7 minutes');
  assert.match((await b.tell('how long for the eggs still')).said.join(' '), /3 minutes and \d+ seconds? left/);
});

test('what they worked on comes with its hours, and the hole in the day is named', async () => {
  const at = (h, m = 0) => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, h, m).getTime(); };
  const all = [
    { id: 'a', kind: 'file', app: 'Excel', title: 'Quarter figures', spans: [[at(8, 55), at(10, 20)], [at(16, 20), at(17, 5)]] },
    { id: 'b', kind: 'window', app: 'Outlook', title: 'Inbox', spans: [[at(10, 25), at(13, 10)]] },
    { id: 'c', kind: 'file', app: 'Word', title: 'Offer', spans: [[at(13, 10), at(15)]] },
  ];
  const before = pack.rewind, notes = [];
  pack.rewind = { on: () => true, prove: async () => {}, store: { now: Date.now, within: () => all, eachDay: () => [all] } };
  try { await pack.ops.rewind.run({}, { question: 'yesterday' }, { batch: { notes }, signal: null }); } finally { pack.rewind = before; }
  const said = notes.join('\n');
  assert.match(said, /Quarter figures \| Excel \| .* \| 8:55 AM to 10:20 AM, 4:20 PM to 5:05 PM: 2 h 10 min/);
  assert.match(said, /Nothing is known of 3:00 PM to 4:20 PM: .*never fill it in/);
  assert.ok(!/10:20 AM to 10:25/.test(said));
});
