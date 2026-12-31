'use strict';
// He notices what stands against a wish: the hour that is taken, the days they are away, the task that is due. With the
// real task list and the real calendar of his own, since a made-up list once hid that none of it worked.
const test = require('node:test');
const assert = require('node:assert/strict');
const { everyone, sleep } = require('./all-parts');
const { hourOf, timeOf, taken, dueSoon } = require('../src/main/crew/notices');

const NOW = new Date(2026, 11, 28, 14, 0).getTime(); // a Monday, 2 pm
const at = (day, h, m = 0) => new Date(2026, 11, 28 + day, h, m).getTime();

test('the hour of a wish, or none where it could be another', () => {
  for (const [s, want] of [
    ['book a table for two on Saturday at seven', at(5, 19)], ['set up a call with the bank for tomorrow at nine thirty', at(1, 9, 30)], ['arrange a meeting with Dana on Friday at half past nine', at(4, 9, 30)], ['schedule a haircut for Wednesday at four', at(2, 16)],
    ['book the vet visit for the 30th at 11:15', at(2, 11, 15)], ['set up a viewing on Friday, 5:30 pm', at(4, 17, 30)], ['reply to Dana that Friday at nine works for me', at(4, 9)], ['tell Sam I can come on Saturday at seven', at(5, 19)],
    ['book a table for 4 on Friday at 8', at(4, 20)], ['set up a meeting for January 14 at quarter to three', at(17, 14, 45)], ['get tickets for the 7:30 show tomorrow', at(1, 19, 30)], ['book a train on Friday at 14:20', at(4, 14, 20)], ['Bob, can you book me a massage on Sunday around four?', at(6, 16)],
    // a train at seven may be either, a deadline is no appointment, a street no hour, and a question no promise
    ['book a flight for Friday at seven', 0], ['reply to Dana that she gets it by Friday at nine', 0], ['meet the plumber at 5 Main Street on Friday', 0], ['tell Sam that Tuesday or Wednesday works', 0], ['what meeting do I have on Friday at nine', 0], ['cancel the meeting on Friday at two', 0], ['tell me what works on Friday at nine', 0], ['schedule a call today at noon', 0],
  ]) assert.equal(hourOf(s, NOW), want, s);
});

test('being away stands against a flight, a birthday against nothing', () => {
  const day = (d) => at(d, 0), trip = { title: 'Trip to Ottawa', start: day(4), end: day(7), allDay: true }, party = { title: 'Leo’s birthday', start: day(4), end: day(5), allDay: true };
  const flight = timeOf('find a flight to Montreal for Saturday', NOW);
  assert.match(taken([trip], flight, { now: NOW }), /your calendar says “Trip to Ottawa” from January 1 to January 3/);
  assert.equal(taken([party], timeOf('book a table for Friday at seven', NOW), { now: NOW }), '');
  assert.equal(taken([{ title: 'Standup', start: at(5, 9), end: at(5, 10), busy: true }], flight, { now: NOW }), '', 'nine to ten does not stand against a whole day');
  assert.match(taken([{ title: 'Choir', start: at(5, 18), end: at(5, 20), busy: true }], timeOf('order the groceries for Saturday evening', NOW), { now: NOW }), /“Choir” then, from 6 PM to 8 PM/);
  assert.match(taken([{ title: 'Choir', start: at(11, 18), end: at(11, 20), busy: true }], timeOf('book a table for next Friday at seven', NOW), { now: NOW }), /“Choir” on Friday, January 8,/, 'some take next Friday for this one, so he says which');
});

test('a task that is due is told by what it is about', () => {
  const list = [{ title: 'Book the vet', at: NOW + 3600e3 }, { title: 'Send the budget to Dana', at: NOW + 7200e3 }];
  assert.match(dueSoon('look up the number of the vet', list, NOW), /“Book the vet” is on your list for today at 3 PM/);
  assert.match(dueSoon('open the budget for Dana', list, NOW), /Send the budget/);
  for (const s of ['write to Dana about lunch', 'send the photos', 'book a room', 'open Netflix', 'remind me to call the vet tomorrow']) assert.equal(dueSoon(s, list, NOW), '', s);
});

/** Bob with an appointment in his own calendar and one in a connected one. */
async function world(t) {
  const b = await everyone(t, { real: true }), said = [], day = (d, h) => { const x = new Date(); x.setDate(x.getDate() + d); x.setHours(h, 0, 0, 0); return x; };
  b.input.userIdleFor = () => 5000;
  b.ctx.parts.connections.calendars.list = async (from, to) => ({ events: [{ n: 1, title: 'Physio', start: +day(1, 9), end: +day(1, 10), busy: true }].filter((e) => e.end > from && e.start < to), failed: [], old: NaN });
  b.talk.on('caption', (c) => c.text && c.kind !== 'stream' && said.push(c.text));
  return { ...b, said, until: async (re) => { for (let i = 0; i < 200 && !said.some((s) => re.test(s)); i++) await sleep(10); return said.join(' / '); } };
}

test('with the real list: due today, told once', async (t) => {
  const b = await world(t), x = new Date();
  b.list.add({ title: 'Report for Priya', when: { type: 'at', at: Math.min(Date.now() + 3600e3, x.setHours(23, 59, 0, 0) || Infinity) } });
  if (!b.ctx.parts.forward.day.due().length) return; // the last minute of a day
  await b.ctx.parts.forward.look('write the report for Priya');
  assert.match(await b.until(/on your list/), /By the way, “Report for Priya” is on your list for today/);
  const n = b.said.length;
  await b.ctx.parts.forward.look('write the report for Priya');
  await sleep(300);
  assert.equal(b.said.length, n);
});

test('a reminder that is set into an appointment', async (t) => {
  const b = await world(t);
  await b.talk.submit('remind me tomorrow at 9:15 AM to call mum', { spoken: true, direct: 'spoken' });
  assert.match(await b.until(/Physio/), /I’ll remind you tomorrow.*By the way, you have “Physio” then, from 9 AM to 10 AM/);
});

test('not when it is meant for then', async (t) => {
  const b = await world(t);
  await b.talk.submit('remind me tomorrow at 9:15 AM to ask the physio about my knee', { spoken: true, direct: 'spoken' });
  await sleep(600);
  assert.ok(!b.said.some((s) => /By the way/.test(s)), b.said.join(' / '));
});

test('his own calendar counts as well', async (t) => {
  const b = await world(t);
  await b.talk.submit('put the dentist on Tuesday at three in my calendar', { spoken: true, direct: 'spoken' });
  assert.equal(b.ctx.parts.calendar.items().length, 1);
  await b.ctx.parts.forward.look('tell Sam I can come on Tuesday at three');
  assert.match(await b.until(/By the way/), /you have “Dentist” then, from 3 PM to 4 PM/i);
});
