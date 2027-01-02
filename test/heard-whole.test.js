'use strict';
// What people say around a wish belongs to it: for whom it is, what is to stand on it, when it fits. Each of these sentences was
// once cut in two, taken for something else or answered with a pleasantry. And what sounds like one thing and is another: an
// alarm that became an appointment, a worry that was sent to the screen.
require('./own-home');
const test = require('node:test'), assert = require('node:assert/strict');
const { wish } = require('../src/main/sense/wish');
const { reasoned } = require('../src/main/talk/reason');
const { wishes } = require('../src/main/talk/wishes');
const { wishes: apart } = require('../src/main/crew/wishes');
const { designed } = require('../src/main/craft/wish');
const { newPicture } = require('../src/main/art/wish');
const { isQuestion } = require('../src/main/quick');
const { serious } = require('../src/main/sense/care');
const { judged } = require('../src/main/sense/told');
const { command } = require('../src/main/calendar/voice');
const { told } = require('../src/main/widgets/by-name');
const { day } = require('./helpful-rig');
process.env.TZ = 'Europe/Berlin'; // after the rig, which has a zone of its own

const HANDOUT = 'a one-page handout for my scouts, they’re ten or eleven, on what to do when somebody burns their hand. To print.';

test('how old they are is no second thought about the pages', () => {
  assert.equal(wish(HANDOUT).turned, false);
  assert.equal(wish('order size thirty eight, they run small, thirty nine').turned, true, 'that one is');
});

test('his name in front of a wish is no wish of its own', () => {
  const known = (p) => (/^(?:bob|a poster for the fair|open word|mute the sound)$/i.test(p) ? p : '');
  assert.equal(wishes('Bob, a poster for the fair', { known }), null);
  assert.deepEqual(wishes('Bob, open Word and mute the sound', { known })?.parts.map((p) => p.toLowerCase()), ['open word', 'mute the sound']);
});

test('“off it goes” is the order and not the reason for a pleasantry', () => {
  for (const t of ['Good, off it goes to them.', 'Fine, it can go out now', 'Great, that can be sent']) assert.equal(reasoned(t), null, t);
  assert.equal(reasoned('turn it down, the kids are asleep').order, 'turn it down');
  assert.equal(reasoned('put two hours in my calendar tomorrow, whenever I have time'), null, 'when is no why');
});

test('a maker gets all of it, whatever is said around the thing', async (t) => {
  const b = await day(t, { bare: true });
  for (const said of [`Bob, ${HANDOUT}`, 'Design me a business card. Name’s Rae Okafor, joiner, phone is 555 0142.']) {
    const read = b.talk.reading(said);
    assert.ok(!read.parts, `${said} is one wish`);
    for (const word of said.startsWith('Bob') ? ['eleven', 'burns', 'print'] : ['Okafor', '0142']) assert.ok(read.text.includes(word), `${word} is still in it`);
  }
  assert.equal(b.talk.reading('can you please make a poster for the fair').parts, undefined);
});

test('what hangs on a lamp post is no painting', () => {
  const cat = 'our cat is gone since last night, I need a poster quick, there’s pictures of her, Pepper, in my pictures';
  assert.ok(designed(cat));
  assert.equal(newPicture('I need a poster quick, there’s pictures of her, Pepper, in my pictures'), null);
  assert.ok(newPicture('make a poster of a fox in the snow'), 'a picture only is still painted');
});

test('a thing that is to be made, with a question about its name', () => {
  assert.equal(isQuestion('I want small picture that is moving, for the chat with my colleagues. A cup of coffee. How you call this, a jif?'), false);
  assert.equal(isQuestion('I need a card for my mum. What do I write in it?'), true);
});

test('a worry needs no screen, and some need a warning first', () => {
  for (const t of ['We’ve got a baby and she screams every evening from six to nine. What are we doing wrong?', 'Talk me out of buying a motorbike.']) assert.equal(isQuestion(t), true, t);
  assert.equal(serious('I think I swallowed a piece of glass. What now?'), 'danger');
  assert.equal(serious('he swallowed his pride and apologised'), '');
  assert.equal(judged('Is there a spelling mistake in there? If not, away with it.'), 'pc');
  assert.equal(judged('How long does green tea have to steep? And then tell me when.'), 'pc', 'a timer comes of it');
  assert.deepEqual(apart('How long does green tea have to steep? And then tell me when.').parts, []);
});

test('the calendar: an alarm is none of it, a birthday comes back, and what is said first is written down', () => {
  const now = new Date(2026, 2, 11, 10).getTime(), words = (t) => command(t, { now })?.words;
  for (const t of ['Wake me at seven every day except Saturday.', 'wake me at 7 every weekday']) assert.equal(command(t, { now }), undefined, t);
  for (const t of ['Add Anna’s birthday, she was born on the 3rd of May 1990.', 'Anna was born on the 3rd of May 1990, add her birthday.', 'Put Anna’s birthday in the calendar, 3 May 1990']) assert.equal(words(t), 'Anna\'s birthday on 3 May every year', t);
  assert.equal(words('Parents’ evening, Thursday the twelfth, seven pm. Write it down.'), 'Parents\' evening on Thursday the 12th at 7 pm');
  assert.equal(words('The meeting on Friday at 3 was good, note that'), undefined);
  assert.equal(words('Put two hours for the tax return in my calendar tomorrow, whenever I have time.'), undefined);
});

test('said and done: the alarm, the gap in the day, the end of it, and a list by what stands on it', async (t) => {
  const b = await day(t, { bare: true }), next = new Date(Date.now() + 864e5), iso = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
  b.parts.calendar.add({ title: 'Workshop', day: iso, time: '09:00', minutes: 120 });
  assert.match((await b.tell('Wake me at seven every day except Saturday.')).said.join(' '), /^Alarm set for every day except Saturday at 7 AM/);
  const rent = (await b.tell('Every month on the 31st, remind me to transfer the rent.')).said.join(' ');
  assert.equal(rent.match(/shorter months/g)?.length, 1, rent);
  assert.match((await b.tell('Block two hours tomorrow for the tax return, whenever it fits.')).said.join(' '), /^The tax return is on your calendar for tomorrow, \d.* to \d/);
  assert.match((await b.tell('What’s the earliest I can leave tomorrow?')).said.join(' '), /^Tomorrow you’re done at .*, after The tax return\.$/i);
  assert.match((await b.tell('How full is tomorrow?')).said.join(' '), /two things|one thing/i);
  const list = [{ kind: 'list', title: 'Shopping', data: { items: [{ text: 'milk' }, { text: 'bread' }, { text: 'eggs' }] } }];
  assert.match(told('Cross milk and eggs off and put oat milk on instead.', list), /"Shopping".*"eggs"/);
  assert.equal(told('turn off the light and put on some music', list), '');
});
