'use strict';
// A day told in a few words, questions that a look at the calendar or the mail answers,
// and small changes to the calendar, by a fixed clock: Tuesday, December 22, 2026, 7:30.
process.env.TZ = 'America/Toronto';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Skill } = require('../src/main/connect/skill');
const { Calendars } = require('../src/main/connect/calendar');
const { Mail } = require('../src/main/connect/mail');
const { brief, clashes, hops } = require('../src/main/connect/brief');
const needs = require('../src/main/connect/needs');
const pick = (o, ...keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));

const NOW = new Date(2026, 11, 22, 7, 30).getTime();
const at = (day, h, m = 0) => new Date(2026, 11, 22 + day, h, m).getTime();
let uid = 0;
const event = (title, day, h, m, mins, more = {}) => ({ uid: String(++uid), title, start: at(day, h, m), end: at(day, h, m) + mins * 60e3, day: '', lastDay: '', allDay: false, busy: true, place: '', text: '', others: [], ...more });
const EVENTS = () => [
  event('Standup', 0, 9, 0, 15), event('Budget review', 0, 10, 0, 60, { place: 'Room 4' }), event('Call with Dana', 0, 10, 30, 30, { others: ['dana.fox@example.com'], text: 'Numbers for Q1' }),
  event('Dentist', 0, 15, 0, 45, { place: '12 King Street, Toronto' }), event('Client visit', 0, 16, 0, 60, { place: 'Acme, 400 Bay Street' }),
  event('Standup', 1, 9, 0, 15), event('One on one with Priya', 1, 14, 0, 30), event('Gym', 1, 18, 0, 60), event('Project kickoff', 2, 11, 0, 90), event('Lunch with Sam', 9, 12, 0, 60),
];
const ME = 'me@example.org';
const mail = (id, name, address, subject, hours, text, more = {}) => ({ id, ref: { id }, from: { name, address }, to: [{ name: '', address: ME }], cc: [], reply: [], subject, date: NOW - hours * 3600e3, unread: false, text, ...more });
const mine = (id, to, subject, hours, text) => ({ ...mail(id, 'Me', ME, subject, hours, text), to: [{ name: '', address: to }], sent: true });
const MAILS = () => [
  mail('a', 'Dana Fox', 'dana@example.com', 'Budget for Q1', 1, 'Hi, can you send me the final numbers by Thursday? Thanks, Dana', { unread: true }),
  mail('b', 'Weekly Deals', 'newsletter@shop.example', '50% off everything', 2, 'Can you believe it? Click here.', { unread: true }),
  mail('c', 'Sam Ortiz', 'sam@example.com', 'Lunch', 5, 'See you at noon!'),
  mail('d', 'Priya Rao', 'priya@example.com', 'Contract draft', 26, 'Attached is the draft. Are you okay with clause 4?'),
  mail('e', 'Billing', 'no-reply@bank.example', 'Your statement', 30, 'Please log in.', { unread: true }),
  mail('f', 'Ben Lee', 'ben@example.com', 'Car', 50, 'Could you lend me the car?'),
  mine('g', 'ben@example.com', 'Re: Car', 40, 'Sure, take it.'),
  mine('h', 'olga@example.com', 'Keys', 70, 'Do you still have my keys?'),
  mine('i', 'sam@example.com', 'Lunch', 90, 'Are you free for lunch this week?'),
].sort((x, y) => y.date - x.date);

function world(t, { events = EVENTS(), mails = MAILS(), about = {}, calendar = true, box = true } = {}) {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const done = [];
  const cal = {
    writable: true, events: async (from, to) => events.filter((e) => e.start < to && e.end > from),
    add: async (e) => done.push(['add', e]), change: async (old, e) => (done.push(['change', old.title, e]), Object.assign(events.find((x) => x.uid === old.uid), e)), remove: async (e) => done.push(['remove', e.title]),
  };
  const store = {
    list: async (q, count) => mails.filter((m) => !!m.sent === (q.folder === 'sent') && (!q.unread || m.unread) && (!q.since || m.date >= q.since) && (!q.from || `${m.from.name} ${m.from.address}`.toLowerCase().includes(q.from.toLowerCase())) && (!q.to || m.to.some((p) => p.address.includes(q.to.toLowerCase()))) && (!q.subject || m.subject.toLowerCase().includes(q.subject)) && (!q.words || `${m.subject} ${m.text}`.toLowerCase().includes(q.words.toLowerCase()))).slice(0, count).map(({ text, ...m }) => m),
    read: async (ref) => ({ text: mails.find((m) => m.id === ref.id).text, files: [], references: '' }),
  };
  const s = new Skill({
    calendars: new Calendars({ accounts: () => [{ id: 'c', name: 'Work', cal }] }), mail: new Mail({ accounts: () => [{ id: 'm', name: 'Mail', address: ME, box: store }] }),
    hasMail: () => box, hasCalendar: () => calendar, openPage() {}, about: async () => about,
  });
  const say = async (text) => {
    const m = s.match(text, {});
    return m ? (await m.run())?.answer?.replace(/\u202f/g, ' ') ?? null : null;
  };
  return { s, say, done, events };
}

test('the brief tells what clashes and what is tight before what is merely there', async (t) => {
  const w = world(t, { about: { tasks: [{ title: 'Buy milk' }, { title: 'Call Sam', at: at(0, 17) }], late: [{ title: 'Pay rent' }], weather: 'It’s 2 degrees and snowing.' } });
  assert.equal(await w.say('give me my morning brief'), 'One clash: Budget review and Call with Dana overlap from 10:30 AM to 11 AM. Five things today, first Standup at 9 AM; the last ends at 5 PM. You have only 15 minutes to get from Dentist to Client visit at Acme. Still open: Pay rent. To do: Buy milk and Call Sam at 5 PM. Two people wait for an answer: Dana Fox and Priya Rao. It’s 2 degrees and snowing.');
  assert.equal(await w.say('and tomorrow?'), 'Three things tomorrow, first Standup at 9 AM; the last ends at 7 PM. Still open: Pay rent. To do tomorrow: Buy milk and Call Sam at 5 PM. It’s 2 degrees and snowing. Your best quiet stretch is 9:15 AM to 2 PM.');
  for (const text of ['catch me up', 'run me through my day', 'what matters today', 'what should I focus on today', "what's on my plate today", 'brief me on tomorrow']) assert.ok(await w.say(text), text);
});

test('a short day is told shortly, and what starts soon comes first', () => {
  const o = { now: at(0, 14, 40), day: at(0, 0), greet: true };
  assert.equal(brief({ ...o, events: EVENTS().slice(0, 5) }).answer, 'Good afternoon. Dentist starts in 20 minutes, at 12 King Street. After that: Client visit at 4 PM, Acme. You have only 15 minutes to get from Dentist to Client visit at Acme.');
  assert.equal(brief({ ...o, events: [] }).answer, 'Good afternoon. Nothing on your calendar today.');
  assert.equal(brief({ ...o, now: at(0, 7), events: null, tasks: [{ title: 'Buy milk' }] }).answer, 'Good morning. To do: Buy milk.');
  assert.match(brief({ ...o, now: at(0, 4, 20), events: null, tasks: [{ title: 'Buy milk' }] }).answer, /^Good morning\./, 'who starts the day at four gets no good evening');
  assert.equal(brief({ ...o, events: null }), null, 'nothing is known, so nothing is said');
  const run = [event('A', 0, 9, 0, 60), event('B', 0, 10, 0, 60), event('C', 0, 11, 5, 55)];
  assert.match(brief({ ...o, now: at(0, 7), events: run }).answer, /No break from 9 AM to 12 PM\./);
});

test('two places need a way between them, two rooms do not', () => {
  const two = (a, b, gap) => hops([event('A', 0, 9, 0, 60, { place: a }), event('B', 0, 10, gap, 60, { place: b })]).length;
  assert.deepEqual([two('12 King Street', 'Acme', 15), two('Room 4', 'Room 5', 0), two('Zoom', 'https://meet.example/x', 0), two('Acme', 'Acme', 5), two('12 King Street', 'Acme', 45), two('', 'Room 5', 5), two('Room 4', 'Acme', 10)], [1, 0, 0, 0, 0, 0, 1]);
  assert.equal(clashes([event('A', 0, 9, 0, 60), event('B', 0, 10, 0, 60)]).length, 0, 'one after the other is no clash');
  assert.equal(clashes([event('A', 0, 9, 0, 60), event('B', 0, 9, 0, 60, { busy: false })]).length, 0);
});

const ASKED = {
  'do I have any conflicts today': 'Yes, Budget review and Call with Dana overlap from 10:30 AM to 11 AM. Tell me which one to move.',
  'am I double booked tomorrow': 'No, nothing overlaps tomorrow.',
  'what time is my first meeting tomorrow': 'Tomorrow starts with Standup at 9 AM.',
  'when am I done today': 'Today you’re done at 5 PM, after Client visit.',
  'when is my dentist appointment': 'Today at 3 PM, at 12 King Street: Dentist.',
  'when am I meeting Sam': 'Thursday, December 31 at 12 PM: Lunch with Sam.',
  "when's my next meeting with Priya": 'Tomorrow at 2 PM: One on one with Priya.',
  'where is my dentist appointment': 'Dentist is at 12 King Street, today at 3 PM.',
  'how long is the project kickoff': 'An hour and a half, 11 AM to 12:30 PM: Project kickoff.',
  'who is in my call with Dana': 'Call with Dana, today at 10:30 AM: Dana Fox.',
  "what's the call with Dana about": 'Call with Dana, today at 10:30 AM: Numbers for Q1',
  'how long until my next meeting': 'An hour and a half, then Standup at 9 AM.',
  "what's after the budget review": 'Dentist at 3 PM, at 12 King Street, four hours later.',
  'is my afternoon free': 'This afternoon, between 12 PM and 6 PM, you’re free from 12 PM to 3 PM and from 5 PM.',
  'am I free tomorrow between 1 and 2': 'Yes, you’re free tomorrow from 1 PM to 2 PM.',
  'am I free tomorrow from 2 to 4': 'Not the whole time. Tomorrow you have One on one with Priya from 2 PM to 2:30 PM.',
  'which day is the quietest this week': 'Friday, with nothing on it.',
  'how busy is my week': 'Fairly busy: nine things this week, six hours and 15 minutes in all. Today is the fullest.',
  'how many meetings do I have this week': 'Nine things this week: five today, three tomorrow and one on Thursday.', 'do I have anything after 5 tomorrow': 'Gym at 6 PM, tomorrow after 5 PM.', 'what do I have before noon': 'Standup at 9 AM, Budget review at 10 AM and Call with Dana at 10:30 AM, today before 12 PM.',
  'how many meetings do I have tomorrow': 'Three things tomorrow, first Standup at 9 AM.', 'do I have anything after 8 tonight': 'No, nothing today after 8 PM.', 'what does my Friday look like': 'Nothing on your calendar on Friday.',
  'who am I meeting tomorrow': 'Tomorrow: 9 AM Standup, 2 PM One on one with Priya and 6 PM Gym.',
  'is my calendar clear on Friday': 'Friday you’re free all the time between 9 AM and 6 PM.', 'what time does the client visit end': 'Client visit ends at 5 PM.', 'when will the standup be over': 'Standup ends at 9:15 AM.',
  'do I have time for a coffee before my next meeting': 'Yes: there is an hour and a half until Standup at 9 AM.', 'do I have time for a workout before the dentist': 'Yes: there are six hours and 15 minutes free until Dentist at 3 PM.',
  'is there time for a two hour lunch before my next meeting': 'Not really: only an hour and a half until Standup at 9 AM.',
  'is there a gap between my meetings today': 'Today, between 9 AM and 6 PM, you’re free from 9:15 AM to 10 AM, from 11 AM to 3 PM and from 5 PM.', 'am I free for dinner tomorrow': 'Not the whole time. Tomorrow you have Gym from 6 PM to 7 PM.', 'am I free for lunch on Friday': 'Yes, you’re free Friday from 12 PM to 1 PM.',
  'is tomorrow busy': 'Fairly busy: three things tomorrow, an hour and 45 minutes in all.', 'do I have back to back meetings today': 'No, there is a break after each one today.', "what's coming up this afternoon": 'This afternoon: 3 PM Dentist, at 12 King Street and 4 PM Client visit, at Acme.',
  "what's the address of the dentist": 'Dentist is at 12 King Street, today at 3 PM.', "what's the address of the White House": null,
  'what do I have at 3': 'Dentist, 3 PM to 3:45 PM, at 12 King Street.', 'who am I meeting at 10:30': 'Budget review, 10 AM to 11 AM, in Room 4. Call with Dana, 10:30 AM to 11 AM, with Dana Fox.', 'do I have anything at 1 tomorrow': 'Nothing tomorrow at 1 PM.', "what's at the top": null, "what's at 100 Main Street": null,
  'what is on the 31st': 'Thursday, December 31: 12 PM Lunch with Sam.', 'is the dentist on my calendar': 'Yes, today at 3 PM, at 12 King Street.', 'is dinner on my calendar': 'No, I see nothing like that on your calendar in the next two months.', 'do I have the gym today': 'No, not today: Gym is tomorrow at 6 PM.', "when is Priya's one on one": 'Tomorrow at 2 PM: One on one with Priya.',
  'anything on my calendar tomorrow morning': 'Tomorrow morning: 9 AM Standup.', "what's the best time to plant tomatoes": null, 'do I have a dog today': null,
  'am I free tomorrow after 2': 'Not the whole time. Tomorrow you have One on one with Priya from 2 PM to 2:30 PM and Gym from 6 PM to 7 PM.', 'am I free before 9 tomorrow': 'Yes, you’re free tomorrow from 8 AM to 9 AM.', 'is there a conflict on Friday': 'No, nothing overlaps on Friday.', 'is there a conflict in this file': null,
  'when is the Super Bowl': null, 'when is the next bus': null, 'where is my phone': null, 'when is my flight': null, 'how long is the Nile': null, 'who is in the band': null,
};
test(`${Object.keys(ASKED).length} questions about the calendar, answered or left alone`, async (t) => {
  const w = world(t);
  for (const [text, want] of Object.entries(ASKED)) await t.test(text, async () => assert.equal(await w.say(text), want));
});

test('finds a time that is not over lunch, one for each day, and puts it in', async (t) => {
  const w = world(t);
  assert.equal(await w.say('find me an hour tomorrow'), 'Tomorrow at 9:30 AM, at 11 AM or at 3 PM, for an hour. Say “book the first” and it’s in.');
  assert.equal(await w.say('find time for a 90 minute workshop with Priya this week'), 'Today at 1 PM, tomorrow at 9:30 AM or Thursday at 9 AM, for an hour and a half. That is by your calendar; I can’t see Priya’s. Say “book the first” and it’s in.');
  assert.match(await w.say('book the second'), /^Workshop with Priya is on your calendar for tomorrow, 9:30 AM to 11 AM\. I have not invited Priya\.$/);
  assert.deepEqual([w.done[0][0], w.done[0][1].start], ['add', at(1, 9, 30)]);
  assert.equal(await w.say('do I have time for lunch today'), 'Today at 11:30 AM or at 1 PM, for an hour. Say “book the first” and it’s in.');
  assert.match(await w.say('find 7 hours tomorrow'), /^There is no gap of seven hours tomorrow\./);
});

test('moving asks only when something else is there or somebody has to be told', async (t) => {
  const w = world(t);
  assert.equal(await w.say('move the gym to 7'), 'Gym is now tomorrow at 7 PM. Say “undo” to put it back.');
  assert.equal(await w.say('undo'), 'Gym is back tomorrow at 6 PM.');
  assert.equal(await w.say('push my 3 o\'clock back an hour'), 'Move Dentist to today at 4 PM? That overlaps with Client visit at 4 PM.');
  assert.equal(w.done.length, 2);
  assert.equal(await w.say('no'), 'Okay, I’ll leave it.');
  assert.equal(await w.say('yes'), null, 'a later yes is not for this');
  assert.equal(await w.say('move the call with Dana to 2'), 'Move Call with Dana to today at 2 PM? Dana Fox will be told.');
  assert.equal(await w.say('yes'), 'Call with Dana is now today at 2 PM. They have been told.');
  assert.equal(w.done.at(-1)[2].start, at(0, 14));
  assert.equal(await w.say('push the kickoff back a week'), 'Move Project kickoff to Thursday, December 31 at 11 AM? That overlaps with Lunch with Sam at 12 PM.');
  assert.equal(await w.say('move the budget review to yesterday at 9'), null);
});

test('deleting always asks, and whatever else is said means no', async (t) => {
  const w = world(t);
  assert.equal(await w.say('cancel the gym tomorrow'), 'Delete Gym, tomorrow, 6 PM to 7 PM?');
  await w.say("what's on today");
  await w.say('yes');
  assert.deepEqual(w.done, []);
  assert.equal(await w.say('cancel my call with Dana'), 'Delete Call with Dana, today, 10:30 AM to 11 AM, and let Dana Fox know?');
  assert.equal(await w.say('go ahead'), 'Call with Dana is off your calendar.');
  assert.deepEqual(w.done, [['remove', 'Call with Dana']]);
  assert.equal(await w.say('cancel my subscription'), null);
  assert.equal(await w.say('delete the meeting notes'), null);
  assert.equal(await w.say('put my name on slide 4'), null);
  assert.match(await w.say('put a haircut on Saturday at 11'), /^Haircut is on your calendar for Saturday, 11 AM to 12 PM/);
});

test('new events go in, with a word when something is there already', async (t) => {
  const w = world(t);
  assert.equal(await w.say('put lunch with Ben on my calendar tomorrow at noon'), 'Lunch with Ben is on your calendar for tomorrow, 12 PM to 1 PM. I have not invited Ben.');
  assert.deepEqual(pick(w.done[0][1], 'title', 'start', 'end', 'allDay'), { title: 'Lunch with Ben', start: at(1, 12), end: at(1, 13), allDay: false });
  assert.equal(await w.say('schedule a call with Olga on Thursday from 2 to 3'), 'Call with Olga is on your calendar for Thursday, 2 PM to 3 PM. I have not invited Olga.');
  assert.equal(await w.say('add dentist to my calendar today at 3'), 'Today at 3 PM you already have Dentist. Add Dentist anyway?');
  assert.equal(await w.say('yes'), 'Dentist is on your calendar for today, 3 PM to 4 PM.');
  assert.equal(await w.say('block off Thursday afternoon'), 'Thursday at 12 PM you already have Project kickoff. Add Blocked time anyway?');
  assert.equal(await w.say('book a table for two at seven'), null);
  assert.equal(await w.say('add a sentence that says the meeting is at five'), null);
  assert.equal(await w.say('give me 5 minutes'), null);
  assert.equal(await w.say('do I have time to cook'), null);
});

test('who waits for an answer: people who ask something and got none', async (t) => {
  const w = world(t), { waiting } = await needs.waiting(w.s.mail);
  assert.deepEqual(waiting.map((x) => [x.mail.from.name, x.wants, x.due]), [['Dana Fox', 'can you send me the final numbers by Thursday?', 'Thursday'], ['Priya Rao', 'Are you okay with clause 4?', '']]);
  assert.equal(await w.say('what mail needs an answer'), '2 mails wait for your answer. Dana Fox, today: “can you send me the final numbers by Thursday?” Priya Rao, yesterday: “Are you okay with clause 4?” Tell me what to answer and I’ll write it.');
  assert.equal(await w.say('read the second one'), 'Priya Rao, yesterday at 5:30 AM, about “Contract draft”. Attached is the draft. Are you okay with clause 4?');
  assert.equal(await w.say('who am I waiting on'), 'You’re waiting for olga@example.com, since Saturday, December 19, about “Keys”.');
  assert.equal(await w.say('who have I not replied to'), await w.say('do I have any important emails'));
});

test('when something was the last time, and who is asked for the first or the last meeting', async (t) => {
  const w = world(t, { events: [...EVENTS(), event('Dentist check-up', -70, 9, 0, 30), event('Dentist check-up', -100, 9, 0, 30)] });
  assert.equal(await w.say('when was my last dentist appointment'), 'Tuesday, October 13 at 9 AM: Dentist check-up.', 'the later of the two');
  assert.equal(await w.say('when did I last see the vet'), 'I see nothing like that in the last half year.');
  assert.equal(await w.say('when was the last ice age'), null);
});

test('mail by people comes before newsletters, and questions about it are answered', async (t) => {
  const w = world(t);
  assert.equal(await w.say('any new mail'), '3 new mails. One is from a person: Dana Fox about “Budget for Q1”. The other 2 are newsletters or notices, from Weekly Deals and Billing.');
  assert.equal(await w.say('read it'), null, 'there are three');
  assert.equal(await w.say('how many unread emails do I have'), '3 unread, 1 of them from a person: Dana Fox.');
  assert.equal(await w.say('has Sam replied'), 'Yes, today at 2:30 AM: “Lunch”. Say “read it” to hear it.');
  assert.equal(await w.say('has Ben replied'), 'Not since you wrote on Sunday, December 20 about “Re: Car”. The last mail from Ben Lee was on Sunday, December 20.');
  assert.equal(await w.say('find the mail from Priya about the contract'), 'One mail from Priya about “contract”. Priya Rao, yesterday at 5:30 AM: “Contract draft”. Say “read it” to hear it.');
  assert.equal(await w.say('what did Dana want'), 'Dana Fox, today at 6:30 AM, about “Budget for Q1”. Hi, can you send me the final numbers by Thursday? Thanks, Dana');
  assert.equal(await w.say('what did Einstein say'), null, 'he never wrote');
  assert.match(await w.say('what was that email about the contract'), /^Priya Rao, yesterday at 5:30 AM, about “Contract draft”\. Attached is the draft/);
  assert.match(await w.say('is there anything urgent in my inbox'), /^2 mails wait for your answer/);
});

test('an exchange is put together from both sides, and the user’s own way of writing is found', async (t) => {
  const w = world(t), [m] = (await w.s.mail.list({ from: 'ben' })).mails;
  const all = await needs.thread(w.s.mail, m.n);
  assert.deepEqual(all.map((x) => x.text), ['Could you lend me the car?', 'Sure, take it.']);
  assert.deepEqual(await needs.tone(w.s.mail, 'olga@example.com'), ['Do you still have my keys?', 'Are you free for lunch this week?']);
});

test('a meeting is made shorter or longer, put in the first free hour, or into a part of a day, and asks before it gets in the way', async (t) => {
  const w = world(t);
  assert.equal(await w.say('make the budget review 30 minutes shorter'), 'Budget review is now 10 AM to 10:30 AM, 30 minutes. Say “undo” to put it back.');
  assert.equal(await w.say('undo'), 'Budget review is back to 10 AM to 11 AM.');
  assert.equal(await w.say('make the client visit two hours'), 'Client visit is now 4 PM to 6 PM, two hours. Say “undo” to put it back.');
  assert.equal(await w.say('extend the dentist appointment by half an hour'), 'Make Dentist 3 PM to 4:15 PM today? That runs into Client visit at 4 PM.');
  assert.equal(await w.say('no'), 'Okay, I’ll leave it.');
  assert.equal(await w.say('extend the video by 30 seconds'), null);
  assert.equal(await w.say('schedule a call with Ben for the first free slot tomorrow'), 'Tomorrow at 9:30 AM is free, for 30 minutes. Shall I put Call with Ben there?');
  assert.equal(w.done.filter((d) => d[0] === 'add').length, 0, 'nothing before the yes');
  assert.match(await w.say('yes'), /^Call with Ben is on your calendar for tomorrow, 9:30 AM to 10 AM/);
  assert.equal(await w.say('move the gym to Thursday morning'), 'Thursday at 9 AM is free. Move Gym there?');
  assert.match(await w.say('yes'), /^Gym is now on Thursday at 9 AM/);
  assert.equal(await w.say('book two hours for deep work on Friday morning'), 'Friday at 9 AM is free, for two hours. Shall I put Deep work there?');
  assert.equal(await w.say('no'), 'Okay, I’ll leave it.');
  assert.equal(await w.say('move my first meeting tomorrow to 10'), 'Standup is now tomorrow at 10 AM. Say “undo” to put it back.');
  assert.match(await w.say("I can't make the gym on Thursday"), /^Delete Gym, Thursday/);
  assert.equal(await w.say('no'), 'Okay, I’ll leave it.');
  assert.match(await w.say("what's the best time for a call on Friday"), /^Friday at .* for 30 minutes\. Say “book the first”/);
  assert.match(await w.say("add lunch with Priya on Friday at 12:30 at Nando's"), /^Lunch with Priya is on your calendar for Friday, 12:30 PM to 1:30 PM/);
  assert.equal(w.done.at(-1)[1].place, "Nando's");
  assert.match(await w.say('put the parents evening on the calendar for the 14th of January at 6'), /^Parents evening is on your calendar for Thursday, January 14, 6 PM/);
  assert.match(await w.say('schedule a 45 minute call with Olga on Monday at 10'), /^Call with Olga is on your calendar for Monday, 10 AM to 10:45 AM/);
  assert.match(await w.say('move the client visit to Monday at the same time'), /^Client visit is now on Monday at 4 PM/);
  assert.match(await w.say('move the client visit to the 28th'), /^Client visit is now .* at 4 PM/);
  assert.equal(new Date(w.done.at(-1)[1]?.start ?? w.done.at(-1)[2]?.start).getDate(), 28);
  assert.match(await w.say("cancel my 3 o'clock"), /^Delete Dentist, today, 3 PM/);
  assert.equal(await w.say('no'), 'Okay, I’ll leave it.');
  assert.match(await w.say('schedule a call with Dana for tomorrow at 11 for half an hour'), /^Call with Dana is on your calendar for tomorrow, 11 AM to 11:30 AM/);
  assert.match(await w.say('schedule a meeting for Friday at 3 with Sam'), /^Meeting with Sam is on your calendar for Friday, 3 PM to 4 PM/);
  assert.match(await w.say('book coffee for next Tuesday at 10'), /^Coffee is on your calendar for Tuesday, December 29, 10 AM to 11 AM/);
  assert.equal(await w.say('book a flight to Rome for Friday at 9'), null);
  assert.equal(await w.say('schedule a call with Olga tomorrow after 3'), null, 'when exactly is not for a rule to say');
  assert.match(await w.say("add dinner at Luigi's on Friday at 7"), /^Dinner is on your calendar for Friday, 7 PM to 8 PM/);
});

test('who wrote: the people by name, and the rest in a word', async (t) => {
  const w = world(t);
  assert.equal(await w.say('who emailed me today'), 'Dana Fox, “Budget for Q1”; Sam Ortiz, “Lunch”. 1 more is no personal mail. Say “read the first one” to hear it.');
  assert.match(await w.say('read the first one'), /^Dana Fox/);
  assert.equal(await w.say('who wrote to me yesterday'), 'Priya Rao, “Contract draft”. 1 more is no personal mail. Say “read the first one” to hear it.');
  assert.match(await w.say('did Sam answer about lunch'), /^Sam Ortiz, today .* about “Lunch”\. See you at noon!/);
  assert.match(await w.say('search my inbox for the contract'), /^One mail about “contract”/);
  assert.match(await w.say('how many mails did I get today'), /^Three today, two from people: Dana Fox and Sam Ortiz\.$/);
  assert.match(await w.say('summarize my inbox'), /^3 unread, 1 of them from a person: Dana Fox\. 2 mails wait for your answer\./);
  assert.match(await w.say('does anyone need something from me'), /^2 mails wait for your answer/);
  t.mock.timers.reset();
  assert.equal(await world(t, { mails: [] }).say('who emailed me today'), 'Nobody today.');
});

test('“has Dana answered” is about the chat when one is in front, and “she” is whose mail was just told', async (t) => {
  const w = world(t);
  assert.equal(await w.say('what does she want'), null, 'nobody was spoken of');
  assert.equal(await w.say('did he write back'), null);
  assert.match(await w.say('any mail from Dana'), /Budget for Q1/);
  assert.match(await w.say('what does she want'), /^Dana Fox, .*Budget for Q1/);
  assert.match(await w.say('did Dana write back'), /Budget for Q1/);
  assert.equal(await w.say('did Oscar write back'), null, 'there is no mail to or from him, so it was not about mail');
  assert.match(await w.say('did Oscar email me back'), /^No, I found no mail from Oscar\.$/);
  w.s.chatting = () => true;
  for (const text of ['has Dana answered yet', 'did Dana write back', 'what did Dana say', 'what does she want']) assert.equal(await w.say(text), null, text);
  assert.match(await w.say('did Dana email me back'), /Budget for Q1/);
});

test('two events in one sentence, a day that is over and hours that go backwards are never put in as one', async (t) => {
  const w = world(t);
  for (const text of ['add lunch with Sam tomorrow at 12 and dinner with Dana at 7', 'add a meeting yesterday at 5', 'add a meeting last Friday at 5', 'book a meeting with Sam from 3 to 2']) assert.equal(await w.say(text), null, text);
  assert.deepEqual(w.done, []);
  assert.match(await w.say('book a meeting with Sam tomorrow from 11 to 1'), /11 AM to 1 PM/);
});

test('a second wish in the sentence is no part of what is searched for', async (t) => {
  const w = world(t);
  for (const text of ['find the email about the contract and save the attachment', 'search my inbox for the contract and forward it to Sam', 'show me the mail from Dana and reply that it is fine']) assert.equal(await w.say(text), null, text);
  assert.match(await w.say('find the email about the contract'), /Contract draft/);
  assert.equal(await w.say('any mail from Dana or Sam'), null, 'nobody is called “Dana or Sam”');
  assert.equal(await w.say("what's the plan for tomorrow"), await w.say("what's on tomorrow"));
  assert.equal(await w.say("what's the plan for the new kitchen"), null);
});

test('a meeting without an hour is no whole day: he names free hours, and the one that is said is booked', async (t) => {
  const w = world(t);
  assert.match(await w.say('schedule a meeting with Olga next week'), /^Monday at 9 AM, Tuesday, December 29 at 9 AM or Wednesday, December 30 at 9 AM, for an hour\. .*Say “book the first” and it’s in\.$/);
  assert.equal(w.done.length, 0);
  assert.match(await w.say('the second one'), /^Meeting with Olga is on your calendar for Tuesday, December 29, 9 AM to 10 AM/);
  assert.equal(await w.say('the second one'), null, 'once');
  assert.match(await w.say('put a trip with Olga on my calendar for Friday'), /Friday, all day/, 'what is meant for the calendar as a day stays one');
});

test('“where is it”, “move it to 5” and “how long is it” are about the event just told', async (t) => {
  const w = world(t);
  assert.equal(await w.say('where is it'), null);
  assert.equal(await w.say('move it to 5'), null);
  await w.say("when's the dentist");
  assert.equal(await w.say('and where is it'), 'Dentist is at 12 King Street, today at 3 PM.');
  assert.match(await w.say('move it to 5'), /^Dentist is now today at 5 PM/);
  assert.match(await w.say('move it to 6'), /^Dentist is now today at 6 PM/, 'the one that was moved, where it is now');
  assert.equal(await w.say('how long is it'), '45 minutes, 6 PM to 6:45 PM: Dentist.');
  assert.match(await w.say('undo'), /^Dentist is back today at 5 PM/);
  await w.say('when is my next meeting');
  assert.match(await w.say("what's after that"), /^Budget review at 10 AM/);
  assert.match(await w.say('make the dentist shorter by 15 minutes'), /30 minutes\./);
  assert.match(await w.say('am I free on Christmas'), /^Friday you’re free all the time/);
});

test('“anything from the school today?” is a question about mail, and is answered for that day', async (t) => {
  const w = world(t, { mails: [...MAILS(), mail('s', 'Hill School', 'office@hillschool.example', 'Trip on Friday', 3, 'Please sign the form.')].sort((x, y) => y.date - x.date) });
  assert.equal(await w.say('any mail from Dana today'), '1 mail: Dana Fox about “Budget for Q1”.', 'the day is no part of her name');
  assert.equal(await w.say('any new mail from Dana today'), '1 new mail: Dana Fox about “Budget for Q1”.');
  for (const text of ['Anything from the school today?', 'any mail from the school today', 'did I get anything from the school today', 'is there anything new from the school today']) assert.equal(await w.say(text), '1 mail: Hill School about “Trip on Friday”.', text);
  assert.match(await w.say('anything from the school?'), /^Yes, the last one .*“Trip on Friday”\.$/);
  assert.match(await w.say('anything from Dana'), /Budget for Q1/);
  assert.equal(await w.say('anything from Priya today'), 'No mail from Priya today.', 'hers came yesterday');
  assert.equal(await w.say('any mail from the nursery today'), 'No mail from the nursery today.');
  assert.equal(await w.say('anything from the nursery'), 'I found no mail from the nursery.');
  // Another day is no part of the name either, and the answer keeps to that day.
  const days = {
    'any mail from Dana yesterday': 'No mail from Dana yesterday.', 'any mail from Priya yesterday': '1 mail: Priya Rao about “Contract draft”.', 'any new mail from Priya yesterday': '1 mail: Priya Rao about “Contract draft”.',
    'any mail from Dana this morning': '1 mail: Dana Fox about “Budget for Q1”.', 'any mail from Priya this morning': 'No mail from Priya this morning.', 'any mail from Dana this week': '1 mail: Dana Fox about “Budget for Q1”.',
    'anything from the school this week': '1 mail: Hill School about “Trip on Friday”.', 'anything from the school yesterday': 'No mail from the school yesterday.', 'any new mail yesterday': null,
  };
  for (const [text, answer] of Object.entries(days)) assert.equal(await w.say(text), answer, text);
  for (const text of ['anything from my boss today', 'anything from the top of the list', 'anything from it', 'take anything from the school today']) assert.equal(await w.say(text), null, text);
  t.mock.timers.reset();
  assert.equal(await world(t, { box: false }).say('anything from the school today'), null, 'without mail it is not his to answer');
});
