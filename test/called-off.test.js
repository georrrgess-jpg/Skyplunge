'use strict';
// What was planned is off: the event, its reminders and what was to be bought for it go together, after one question, and all comes back.
const test = require('node:test'), assert = require('node:assert/strict');
const { day } = require('./helpful-rig');
const { calledOff, eventOf, isFor } = require('../src/main/sense/belongs');

test('which sentences say that something planned is off', () => {
  for (const [s, name, told] of [
    ['Oh no. The kids have a fever, both of them. The party is off.', 'party', true], ['Cancel the garden party.', 'garden party', false], ['The barbecue has been cancelled', 'barbecue', true],
    ['We’ve called off the picnic.', 'picnic', true], ['Sadly the concert on Friday was cancelled', 'concert', true], ['We’re not having the workshop after all. The workshop isn’t happening', null, true],
    ['the camping trip is not happening', 'camping trip', true], ['call off the book club', 'book club', false], ['There won’t be a picnic', 'picnic', true], ['Bob, our house warming is off', 'house warming', true],
  ]) { const r = calledOff(s); if (name) assert.equal(r?.name, name, s), assert.equal(r.told, told, s); }
  for (const s of ['Is the party off?', 'The party is on Saturday', 'take the day off', 'How do I cancel the party politely?', 'the party was great', 'write that the party is off and send it to Dana, then tell me', 'turn the lights off']) assert.equal(calledOff(s), null, s);
});

test('only what is for it goes along', () => {
  const party = { id: '1', title: 'Garden party' }, all = [party, { id: '2', title: 'Water the lawn' }];
  for (const s of ['collect the drinks for the party', 'party: sausages', 'buy balloons for the garden party', 'the party hats', 'party balloons']) assert.ok(isFor(s, party, all), s);
  for (const s of ['water the garden', 'water the neighbour’s plants', 'vote for the third-party app', 'milk', 'garden gloves', 'call the landlord']) assert.ok(!isFor(s, party, all), s);
  assert.ok(!isFor('buy a tie for the party', party, [...all, { id: '3', title: 'Office party' }])); // whose?
  const talk = { id: '4', title: 'Meeting with Dana' };
  assert.ok(!isFor('print the slides for the meeting', talk, [talk]));
  assert.equal(eventOf('party', [party, { id: '3', title: 'Office party' }]), null);
  assert.equal(eventOf('garden party', [party, { id: '3', title: 'Office party' }]).id, '1');
  assert.equal(eventOf('heating', all), null);
});

const iso = (n) => { const d = new Date(Date.now() + n * 86400e3); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
async function planned(t) {
  const b = await day(t, { bare: true }), { calendar, widgets } = b.ctx.parts;
  calendar.add({ title: 'Garden party', day: iso(3), time: '15:00', minutes: 60, repeat: 'once', alert: null, color: 'blue', place: '', note: '' });
  b.list.add({ title: 'Collect the drinks for the party', when: { type: 'at', at: Date.now() + 2 * 86400e3 } });
  b.list.add({ title: 'Water the plants', when: { type: 'at', at: Date.now() + 2 * 86400e3 } });
  const w = widgets.inside.store.add({ kind: 'list', title: 'Shopping', data: { items: ['milk', 'party: sausages', 'party: charcoal'].map((text, i) => ({ id: `i${i}`, text, done: false })) } });
  const now = () => ({ events: calendar.items().map((x) => x.title), tasks: b.list.open().map((x) => x.title).filter((x) => x !== 'Milk').sort(), things: widgets.inside.store.get(w.id).data.items.map((i) => i.text).sort() });
  return { b, now };
}
const ALL = { events: ['Garden party'], tasks: ['Collect the drinks for the party', 'Water the plants'], things: ['milk', 'party: charcoal', 'party: sausages'] };

test('one question for all of it; no leaves all, yes takes all, and "undo that" brings it back', async (t) => {
  const { b, now } = await planned(t), asked = [];
  assert.deepEqual(now(), ALL);
  let yes = false;
  b.agent.askApproval = async (q) => (asked.push(q), { yes });
  await b.tell('The kids have a fever. The party is off.');
  assert.equal(asked.length, 1);
  assert.match(asked[0], /^Delete Garden party, .* at 3 PM, from your calendar, and what belongs to it: the reminder “Collect the drinks for the party” and 2 things \(sausages and charcoal\) from the list Shopping\?$/);
  assert.deepEqual(now(), ALL);
  yes = true;
  const r = await b.tell('Cancel the garden party.');
  assert.equal(r.asked.length, 0);
  assert.match(r.said.join(' '), /out of your calendar, and so are the reminder and what was on your list for it/);
  assert.deepEqual(now(), { events: [], tasks: ['Water the plants'], things: ['milk'] });
  const u = await b.tell('undo that');
  if (b.agent.offered) await b.tell('yes');
  assert.deepEqual(now(), ALL, u.said.join(' '));
});

test('one day of a series is not the whole of it', async (t) => {
  const b = await day(t, { bare: true });
  b.ctx.parts.calendar.add({ title: 'Swimming', day: iso(2), time: '17:00', minutes: 60, repeat: 'weekly', alert: null, color: 'blue', place: '', note: '' });
  b.agent.askApproval = async () => assert.fail('nothing is to be deleted');
  await b.tell('Swimming is cancelled.');
  assert.equal(b.ctx.parts.calendar.items().length, 1);
});
