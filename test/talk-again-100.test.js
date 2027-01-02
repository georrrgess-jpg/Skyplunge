'use strict';
// Small things that went wrong when everyday talk was tried once more: an alarm that became an event, a note that lost its name,
// "what’s still running?" without the timers, a yes with somebody taken out.
require('./by-day');
const test = require('node:test'), assert = require('node:assert/strict');
const { command, entry } = require('../src/main/calendar/voice');
const { find } = require('../src/main/calendar/requests');
const { event } = require('../src/main/calendar/events');
const { sense } = require('../src/main/sense/kind');
const { spared } = require('../src/main/agreed');
const { told } = require('../src/main/widgets/by-name');
const { day } = require('./helpful-rig');

const NOW = new Date(2027, 2, 10, 16, 0).getTime(); // a Wednesday
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const inDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
const weekday = (n) => new Date(`${inDays(n)}T12:00`).toLocaleDateString('en-US', { weekday: 'long' });

test('hours in words make a span in the calendar, and a series can begin next week', () => {
  const made = (text) => { const c = command(text, { now: NOW }), e = c?.words && entry(c.words, NOW, 'blue'); return e ? [e.title, e.day, e.time, e.minutes, e.repeat, e.every || 1].join(' ') : null; };
  assert.equal(made('Put a haircut in my calendar for Saturday from half ten till eleven'), 'Haircut 2027-03-13 10:30 30 once 1');
  assert.equal(made('add a class to my calendar on Friday from two to three'), 'Class 2027-03-12 14:00 60 once 1');
  assert.equal(made('put lunch in my calendar on Friday from eleven to one'), 'Lunch 2027-03-12 11:00 120 once 1');
  assert.equal(made('put football in my calendar every other Tuesday, quarter past five till quarter to seven, starting next week'), 'Football 2027-03-16 17:15 90 weekly 2');
  assert.equal(made('put football in my calendar every Friday at 5 pm from next week'), 'Football 2027-03-19 17:00 60 weekly 1');
});

test('“wake me” is an alarm and nothing for the calendar', () => {
  for (const t of ['Wake me at 7 tomorrow.', 'get me up at six tomorrow']) assert.equal(command(t, { now: NOW }), undefined, t);
});

test('an event is found by its hour and under the plain name it has', () => {
  const items = [['Dentist', '2027-03-11', '14:00'], ['Budget talk', '2027-03-11', '15:00'], ['Review', '2027-03-12', '15:00']].map(([title, d, time], i) => ({ ...event({ title, day: d, time }), id: String(i) }));
  const names = (text) => find(items, text, null, NOW).map((r) => items[r.id].title).join(', ');
  assert.equal(names('my dentist appointment'), 'Dentist');
  assert.equal(names("my three o'clock"), 'Budget talk', 'the next one at that hour');
  assert.equal(names("my three o'clock on Friday"), 'Review');
  assert.equal(names("my four o'clock"), '');
});

test('what is said on from an event is about the event', async (t) => {
  const b = await day(t), { calendar, tasks } = b.ctx.parts, here = () => calendar.items().map((e) => [e.title, e.day, e.time, e.repeat].join(' ')).join(', ');
  calendar.add({ title: 'Dentist', day: inDays(3), time: '14:00', minutes: 60 });
  assert.match((await b.tell(`push my dentist appointment to ${weekday(5)}, same time`)).said.join(' '), /Dentist is .*at 2 PM/);
  assert.equal(here(), `Dentist ${inDays(5)} 14:00 once`);
  assert.match((await b.tell('Remind me two days before to ring them.')).said.join(' '), /ring them\. Dentist is/, 'further ahead than an event rings by itself');
  assert.equal(iso(new Date(tasks.inside.list.open()[0].when.at)), inDays(3));
  calendar.add({ title: 'Mia’s birthday', day: inDays(20), allDay: true });
  await b.tell("When's Mia's birthday?");
  const birthday = (await b.tell('Remind me two days before to get her something.')).said.join(' ');
  assert.match(birthday, /get her something\. Mia’s birthday is /i);
  assert.doesNotMatch(birthday, /midnight/, 'a whole day has no hour');
  await b.tell(`put yoga in my calendar on ${weekday(2)} at 6 pm`);
  await b.tell('Every week, actually.');
  assert.match(here(), /Yoga \S+ 18:00 weekly/);
  const { asked } = await b.tell('But not next week.');
  assert.match(asked[0].all, /that you keep for them, as content: #\d+ Yoga/, 'the model is told which one');
  assert.equal(b.asked.length, 1);
});

test('three timers in one breath, the unit said once, and a second alarm after the first', async (t) => {
  for (const [said, all] of [['Set a timer for 5 minutes, one for 10 and one for 15.', [5, 10, 15]], ['set a timer for 5 minutes and another for 10', [5, 10]], ['set a timer for 20 seconds and one for 40', [1 / 3, 2 / 3]]]) {
    assert.deepEqual(sense(said).all?.map((x) => x.ms / 60e3), all, said);
  }
  const b = await day(t), { list } = b.ctx.parts.tasks.inside;
  assert.match((await b.tell('set an alarm for 5:45 tomorrow and another one ten minutes later')).said.join(' '), /5:45 AM and 5:55 AM/);
  assert.equal(list.open().filter((x) => x.alarm).length, 2);
  assert.equal(b.asked.length, 0);
});

test('a reminder that was put earlier is still the one of “oh, forget it”, and a question before deleting names them', async (t) => {
  const b = await day(t), { list } = b.ctx.parts.tasks.inside, titles = () => list.open().map((x) => x.title).sort().join(', ');
  list.open().forEach((x) => list.remove(x.id));
  await b.tell('Remind me tomorrow at 7 pm to take out the bins.');
  await b.tell('Make it an hour earlier.');
  await b.tell('Oh, forget it, my son’s doing it.');
  assert.equal(titles(), '');
  const last = (await b.tell('remind me on the 31st of every month at 5 pm to hand in my hours')).said.join(' ');
  assert.equal(last.match(/shorter months/g).length, 1, last);
  for (const what of ['water the plants', 'call the plumber', 'return the books']) await b.tell(`remind me tomorrow at 9 to ${what}`);
  const ask = (await b.tell('Get rid of all my reminders apart from the hours.')).said.join(' ');
  assert.match(ask, /^Delete .*plants.*\? .*hours” stays\.$/);
  assert.match(ask, /plumber/);
  await b.tell('yes');
  assert.equal(titles(), 'Hand in my hours');
});

test('a note keeps the name it is given, and another one can go into it', async (t) => {
  const b = await day(t), { store } = b.ctx.parts.widgets.inside, notes = () => store.items.filter((w) => w.kind === 'note').map((w) => `${w.title}: ${w.data.text}`);
  await b.tell('Make a note called Garden: cut the hedge, order soil, fix the gate');
  assert.deepEqual(notes(), ['Garden: Cut the hedge, order soil, fix the gate']);
  await b.tell('make a note: tomatoes go against the south wall');
  await b.tell('Add that to the garden one.');
  assert.equal(notes()[0], 'Garden: Cut the hedge, order soil, fix the gate\nTomatoes go against the south wall');
  assert.match((await b.tell('How does the garden one go now?')).said.join(' '), /^Your note “Garden” says: .*south wall$/s);
  assert.equal(b.asked.length, 0);
});

test('a change to the note of a moment ago reaches the model with what stands in it', () => {
  const items = [{ id: 'a', kind: 'note', title: 'Note', data: { text: 'The paint for the front door is called Harbour Grey' } }, { id: 'b', kind: 'note', title: 'Car', data: { text: 'oil' } }];
  for (const s of ['Add that it’s satin, not gloss.', 'Sorry, it’s Harper Grey, with a P.']) {
    assert.match(told(s, items, 'a'), /Harbour Grey.*`widget note TITLE \| text` replaces/, s);
    assert.equal(told(s, items), '', 'and only then');
  }
  assert.equal(told('What a lovely day it is', items, 'a'), '');
});

test('what still runs has the timers in it, also after a job', async (t) => {
  const b = await day(t);
  await b.tell('set a timer for 20 minutes');
  await b.tell('tidy up this page for me');
  assert.match((await b.tell('So what’s still running?')).said.join(' '), /^A timer, with (?:20|19) minutes.* left\. Done: /);
});

test('“only on weekdays”, “Sunday no” and “not tomorrow” are about the alarm of just now', async (t) => {
  const b = await day(t), { list } = b.ctx.parts.tasks.inside, days = (at) => list.open().find((x) => x.alarm && x.when.times[0] === at).when.days?.join('');
  await b.tell('set an alarm for 6:45 tomorrow');
  assert.match((await b.tell('Is for every day, but Sunday no.')).said.join(' '), /every day except Sunday at 6:45 AM/i);
  assert.equal(days(405), '123456');
  await b.tell('set an alarm for 5:30 tomorrow');
  await b.tell('Only on weekdays.');
  assert.equal(days(330), '12345');
  await b.tell('Make it every day.');
  assert.match((await b.tell('Not tomorrow.')).said.join(' '), /next on \w+day at 5:30 AM/i);
  assert.equal(b.asked.length, 0);
});

test('what a search came to is told when they ask for it, and what is left after clearing up is looked at', async (t) => {
  const b = await day(t), { jobs } = b.talk, research = jobs.research.bind(jobs);
  jobs.research = (job) => ((job.work = async () => 'The Brompton at 1,400 fits best, it weighs 11 kilos.'), research(job)); // no web here
  await b.tell('Can you look into folding bikes for my mum while I work?');
  assert.match((await b.tell('So, did you find anything?')).said.join(' '), /^The Brompton at 1,400 fits best/);
  await b.tell('get rid of the old pictures in this folder');
  const { said, asked } = await b.tell("What's left then?");
  assert.doesNotMatch(said.join(' '), /under way/);
  assert.equal(asked[0]?.aside, false, 'the model that can look at the folder has it');
});

test('whom a text is for stays in the wish, a mere reason does not', () => {
  const { reasoned } = require('../src/main/talk/reason');
  assert.equal(reasoned("Shorter, please, it's for my little girl."), null, 'whom it is for says how it has to be');
  assert.equal(reasoned("Make it simpler, she's only six"), null);
  assert.equal(reasoned('Stop listening, the doctor is about to ring me').order, 'Stop listening');
});

test('a yes that takes somebody out is a yes to the others', () => {
  for (const [said, who] of [["Yes, but take Karl out, he's on holiday.", 'Karl'], ['yes but take Karl off the list', 'Karl'], ["Yes, but keep the train ticket, it's paid", 'the train ticket'], ['Yes, but leave out the PDF because I need it', 'the PDF']]) assert.equal(spared(said), who, said);
  for (const said of ['Yes, but take it out', 'yes, take it out of the folder', 'Yes, but remove Karl', 'take Karl out']) assert.equal(spared(said), '', said);
});

test('the next slide comes at once while a slide show runs', async (t) => {
  const b = await day(t), show = { id: 5, title: 'PowerPoint Slide Show - [Talk.pptx]', exe: 'powerpnt', front: true }, keys = [], press = b.input.combo;
  b.input.combo = async (k, ...more) => { keys.push([].concat(k).join('+')); return press.call(b.input, k, ...more); };
  for (const w of [show, { ...show, title: 'Talk.pptx - PowerPoint' }]) {
    b.input.windows = [w];
    await b.tell('Next slide please.');
  }
  assert.deepEqual(keys, ['pagedown']);
});

test('“not you, I was talking to my brother” costs nothing', () => {
  const { smallTalk } = require('../src/main/quick');
  for (const t of ['Bob, not you, I was talking to my brother.', 'That wasn’t for you, sorry.', 'I was talking to Anna.']) assert.equal(smallTalk(t)?.answer, 'Okay.', t);
  for (const t of ['I was talking to you', 'I’m speaking to the class tomorrow, make slides']) assert.equal(smallTalk(t), null, t);
});

test('“bit quieter” is quieter each time, and “I need to …, remind me” is not something to open', async (t) => {
  const b = await day(t), { list } = b.ctx.parts.tasks.inside;
  for (const s of ['quieter', 'Bit quieter.', 'bit quieter']) assert.deepEqual((await b.tell(s)).said, ['Volume down'], s);
  assert.deepEqual((await b.tell('a bit less')).said, ['Volume up'], 'less of what was just done');
  assert.match((await b.tell('I need to take my tablets at 8 every day, remind me')).said.join(' '), /^I’ll remind you every day at 8 AM to take your tablets\.$/);
  await b.tell('remind me in 45 minutes to take the bread out and again in 55 minutes');
  const bread = list.open().filter((x) => x.title === 'Take the bread out').map((x) => x.when.at).sort();
  assert.equal(Math.round((bread[1] - bread[0]) / 60e3), 10);
  assert.equal(b.asked.length, 0);
});

test('“… remind me to ring back. Oh, and shut the browser.”: the second wish is done and is no part of the reminder', async (t) => {
  for (const said of ['Remind me at ten past four to ring back. Oh, and shut the browser.', 'remind me at 4 to ring back, oh and close the browser']) {
    const b = await day(t);
    await b.tell(said);
    assert.deepEqual(b.ctx.parts.tasks.inside.list.open().map((x) => x.title).filter((x) => /ring/i.test(x)), ['Ring back'], said);
    assert.equal(b.asked.length, 1, 'the browser is for the model');
  }
});
