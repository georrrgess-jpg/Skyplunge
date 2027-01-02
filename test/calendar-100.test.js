'use strict';
// One calendar for all of Bob: what he keeps on this PC and what is connected are asked together, answers name the event,
// and a short sentence after it is about that event.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { command, entry } = require('../src/main/calendar/voice');
const { Whole } = require('../src/main/calendar/whole');
const { Calendars } = require('../src/main/connect/calendar');
const { event } = require('../src/main/calendar/events');
const calendarPack = require('../src/main/packs/calendar');
const { everyone } = require('./all-parts');

const HOUR = 3600e3, at = (s) => +new Date(s);

test('what somebody has or puts on a day is an event; what they only say about a day is not', () => {
  const now = at('2026-12-30T10:00');
  const read = (s) => { const r = command(s, { now }); const e = r?.words && entry(r.words, now, 'blue'); return e && [e.title, e.day, e.time, e.minutes]; };
  assert.deepEqual(read('I have a haircut Saturday at ten'), ['Haircut', '2027-01-02', '10:00', 60]);
  assert.deepEqual(read('Put dinner with Tom on Friday at 7'), ['Dinner with Tom', '2027-01-01', '19:00', 60]);
  assert.deepEqual(read('Block an hour tomorrow at 3 for deep work'), ['Deep work', '2026-12-31', '15:00', 60]);
  assert.deepEqual(read('We have a parent teacher meeting on Monday at 5:30'), ['Parent teacher meeting', '2027-01-04', '17:30', 60]);
  for (const s of ['I have a headache today', 'I had a meeting yesterday at 3', 'I have to call the dentist tomorrow', 'I have an exam on Monday and I am scared', 'put the lights on at 7',
    'put milk on the shopping list', 'put this on the second page', 'block an hour for deep work', 'I have a question about the meeting tomorrow at 3', 'keep the window open', 'put some music on at 7',
    'I have a dream', 'put the report in Documents'])
    assert.equal(command(s, { now }), undefined, s);
});

test('only straight after an event are “at 3” and “cancel it” about it', () => {
  const kind = (s, recent) => command(s, { recent, now: at('2026-12-30T10:00') })?.kind;
  for (const [s, k] of [['move it to 6', 'move'], ['at 3', 'move'], ['3 pm', 'move'], ['make it an hour', 'resize'], ['make it half past four', 'move'], ['push it back 30 minutes', 'later'], ['half an hour earlier', 'earlier'],
    ['cancel it', 'cancel'], ['remind me an hour before', 'alert'], ['call it Barber', 'rename'], ['make it weekly', 'repeat'], ['undo that', 'undo'], ['actually, move it to Friday', 'move']]) {
    assert.equal(kind(s, true), k, s);
    assert.equal(kind(s, false), undefined, s + ' without an event');
  }
  for (const s of ['move it to Documents', 'move it to the left', 'make it bigger', 'at the top', 'call it a day then stop', 'delete it from the folder', 'five more minutes', 'make it blue and big', 'move it up'])
    assert.ok(![ 'move', 'resize', 'cancel', 'later'].includes(kind(s, true)), s);
});

function calendars() {
  const start = at('2027-03-02T11:00'), theirs = [{ uid: 'a', title: 'Standup', start, end: start + HOUR / 2, busy: true, others: [], allDay: false }], did = [];
  const cal = { writable: true, events: async (from, to) => theirs.filter((e) => e.start < to && e.end > from), add: async (e) => (did.push(['add', e.title]), { ...e, uid: 'n' }), change: async (old) => (did.push(['change', old.title]), old), remove: async (old) => did.push(['remove', old.title]) };
  const remote = new Calendars({ accounts: () => [{ id: 'g', name: 'Google', address: 'me@example.com', cal }] });
  let items = [{ ...event({ title: 'Haircut', day: '2027-03-02', time: '16:00' }), id: 'h' }, { ...event({ title: 'Yoga', day: '2027-03-01', time: '18:00', repeat: 'daily' }), id: 'y' }];
  const book = { items: () => items, save(x) { const saved = { ...event(x), id: x.id || 'new' }; items = [...items.filter((i) => i.id !== saved.id), saved]; return saved; }, drop(id) { items = items.filter((i) => i.id !== id); },
    part(item, day, alone) { const made = alone && { ...event(alone), id: 'alone' }; items = [...items.filter((i) => i.id !== item.id), { ...item, but: [day] }, ...(made ? [made] : [])]; return made || item; } };
  return { did, remote, book, whole: (linked) => new Whole({ book, remote: () => (linked ? remote : null), now: () => at('2027-03-02T09:00') }) };
}

test('one list of both, free time that knows both, and each change goes where its event is', async () => {
  const c = calendars(), w = c.whole(true), from = at('2027-03-02T00:00'), to = from + 24 * HOUR;
  const { events } = await w.list(from, to);
  assert.deepEqual(events.map((e) => e.title), ['Standup', 'Haircut', 'Yoga']);
  const { days } = await w.free(from, to);
  assert.deepEqual(days[0].gaps.map((g) => new Date(g.start).getHours()), [9, 11, 17], 'the haircut is no free time');
  assert.equal((await w.clashes({ start: at('2027-03-02T16:30'), end: at('2027-03-02T17:30') }))[0].title, 'Haircut');
  const [standup, haircut, yoga] = events.map((e) => w.get(e.n));
  await w.change(haircut, { allDay: false, start: at('2027-03-02T17:00'), end: at('2027-03-02T18:00') });
  assert.equal(c.book.items().find((x) => x.id === 'h').time, '17:00');
  await w.change(standup, { title: 'Daily' });
  assert.deepEqual(c.did, [['change', 'Standup']], 'nothing of this PC went to the connected one');
  await w.change(yoga, { allDay: false, start: at('2027-03-02T20:00'), end: at('2027-03-02T21:00') });
  const [series, alone] = [false, true].map((once) => c.book.items().filter((x) => x.title === 'Yoga' && (x.repeat === 'once') === once));
  assert.deepEqual([series.length, series[0].but, alone.length, alone[0].time], [1, ['2027-03-02'], 1, '20:00'], 'one evening of a series is moved, and the others stay');
  assert.equal(w.target({}).name, 'Google', 'a new one goes where they keep theirs, and that asks first');
  assert.equal(w.target({}, 'this pc').local, true);
  await assert.rejects(w.add({ title: 'Call', start: from, end: from + HOUR, guests: ['a@example.com'] }, w.here), /connected calendar/);
});

test('without a connected calendar the one on this PC does it all, and one that fails hides nothing', async () => {
  const c = calendars(), w = c.whole(false), from = at('2027-03-02T00:00'), to = from + 24 * HOUR;
  assert.deepEqual((await w.list(from, to)).events.map((e) => e.title), ['Haircut', 'Yoga']);
  const saved = await w.add({ title: 'Vet', start: at('2027-03-02T10:00'), end: at('2027-03-02T10:30') });
  assert.equal(saved.title, 'Vet');
  assert.deepEqual([saved.start, saved.end], [at('2027-03-02T10:00'), at('2027-03-02T10:30')]);
  await assert.rejects(async () => w.list(from, to, { account: 'google' }), /not connected/);
  c.remote.accounts()[0].cal.events = async () => { throw new (require('../src/main/connect/net').Trouble)('Google does not answer.', 'offline'); };
  const got = await c.whole(true).list(from, to);
  assert.deepEqual([got.events.length, got.failed], [3, ['Google does not answer.']]);
});

test('a day with events of this PC, from the first sentence to the last', async (t) => {
  const b = await everyone(t, { pages: new Map(), real: true }), told = async (s) => { b.say(s); await b.answered(); return b.captions.at(-1); };
  assert.match(await told('I have a haircut tomorrow at 4 pm'), /^Added Haircut to your calendar(?: on this PC)?, tomorrow at 4 PM\.$/);
  assert.match(await told('what’s on tomorrow'), /4 PM Haircut/);
  assert.match(await told('am I free tomorrow at 4'), /^No, .*Haircut/);
  assert.match(await told('move it to 6'), /^Haircut is tomorrow at 6 PM now\.$/);
  assert.match(await told('remind me an hour before'), /tomorrow at 5 PM/);
  assert.equal(b.parts.calendar.items()[0].alert, 60);
  assert.match(await told('schedule a call tomorrow at 6:30 pm'), /overlaps with Haircut/);
  assert.match(await told('undo that'), /^Took Call out/);
  assert.match(await told('how many days until my haircut'), /^One day(?:, then Haircut|\. Haircut is) tomorrow at 6 PM\.$/);
  const six = new Date(); // in the evening it is hours, and before that a day
  six.setHours(42, 0, 0, 0);
  assert.match(await told('how long until my haircut'), six - Date.now() < 20 * HOUR ? /^\d+ hours(?: and .+?)?, then Haircut tomorrow at 6 PM\.$/ : /^One day, then Haircut tomorrow at 6 PM\.$/);
  assert.equal(b.parts.calendar.list().length, 1);
  await told('schedule a haircut tomorrow at 2 pm');
  await told('set a timer for five minutes');
  assert.doesNotMatch(await told('make it 10 minutes'), /Haircut/, 'by then it is the timer');
  assert.equal(b.requests.length, 0, 'and nothing of it went to the model');
});

test('the lines for the model come with a sentence about the calendar, and with no other', () => {
  const link = require('../src/main/packs/connections');
  link.link = { has: () => false, whole: { book: {} } };
  assert.ok(calendarPack.when.test('find a good evening for a dinner in my calendar and put it in'));
  assert.match(calendarPack.section, /You keep their calendar on this PC/);
  for (const s of ['make the title bold', 'open my downloads', 'what is the capital of France']) assert.ok(!calendarPack.when.test(s), s);
});

test('how people speak of what is on, without a word like appointment', () => {
  const { command } = require('../src/main/calendar/voice'), known = (n) => /^(?:the )?(?:yoga|optician)$/i.test(n);
  for (const [s, want] of [
    ['I’m seeing the optician on Tuesday at 10', { words: 'optician on Tuesday at 10', told: true }], ['I’m meeting Dana on Friday at 3', { words: 'Meeting with Dana on Friday at 3', told: true }],
    ['when am I seeing the optician', { kind: 'lookup', name: 'the optician' }], ['make yoga 90 minutes long', { kind: 'resize', name: 'yoga', value: '90 minutes' }],
    ['what’s my friday like', { kind: 'list', when: 'friday' }], ['how many days until yoga', { kind: 'until', name: 'yoga', unit: 'days' }],
  ]) assert.deepEqual(command(s, { known }), want, s);
  for (const s of ['I’m seeing double', 'I am seeing an error at 10', 'I’m meeting the board tomorrow', 'make the timer 10 minutes', 'how long until the timer', 'what’s my essay like', 'when am I going to sleep']) assert.equal(command(s, { known }), undefined, s);
});

test('the calendar stands in the one order of undo, and what is told of an event can be asked on', async (t) => {
  const b = await everyone(t, { pages: new Map(), real: true }), told = async (s) => { b.say(s); await b.answered(); return b.captions.at(-1); };
  await told('add milk to my shopping list');
  await told('I have a haircut tomorrow at 4 pm');
  assert.match(await told('how long is that'), /^1 hour|^One hour|^An hour/i);
  await told('move it to 6');
  assert.match(await told('undo that'), /^Haircut is as it was: tomorrow at 4 PM/);
  assert.match(await told('and the one before'), /^Took Haircut out of your calendar again/);
  assert.match(await told('and the one before'), /milk/i, 'only then the list');
  await told('I have a haircut tomorrow at 4 pm');
  await told('add eggs to my shopping list');
  assert.match(await told('undo that'), /eggs/i, 'the newest of all, and not the newest in the calendar');
  assert.equal(b.parts.calendar.items().length, 1);
});

test('“the 12th”, “not Friday, Monday” and “what’s next?” are understood as they are said', async (t) => {
  const b = await everyone(t, { pages: new Map(), real: true }), told = async (s) => { b.say(s); await b.answered(); return b.captions.at(-1); }, [day] = [() => b.parts.calendar.items()[0].day];
  const soon = new Date(new Date().getFullYear(), new Date().getMonth() + 2, 3), month = soon.toLocaleDateString('en-US', { month: 'long' }), start = `${soon.getFullYear()}-${String(soon.getMonth() + 1).padStart(2, '0')}`;
  await told(`add dentist to my calendar on ${month} 3 at 3 pm`);
  assert.equal(day(), `${start}-03`);
  for (const [say, is] of [['move it to the 12th', '12'], ['not the 12th, the 14th', '14'], ['actually, not the 14th, the day after', '15'], ['make it the 20th', '20'], ['the 18th instead of the 20th', '18']]) {
    assert.match(await told(say), /^Dentist is .* at 3 PM now\.$/, say);
    assert.equal(day(), `${start}-${is}`, say);
  }
  assert.match(await told('undo that'), /^Dentist is as it was/);
  assert.match(await told('actually, not the 20th'), /^To when, then\? Dentist is still /);
  assert.equal(day(), `${start}-20`);
  assert.match(await told('what’s next?'), /^Nothing in your calendar today|^Today/);
  assert.equal(b.requests.length, 0);
});
