'use strict';
// What the second examination of Bob 10 found with sentences that nobody had listed: wishes that hang together by half a clause
// ("and, when that's done, …", "and another one for forty"), and what is said of work that runs or is over.
require('./own-home');
const test = require('node:test'), assert = require('node:assert/strict');
const { midway } = require('./midway-rig');
const { day, sleep } = require('./helpful-rig');
const { unfold, inFull } = require('../src/main/crew/unfold');
const { cut, wishes } = require('../src/main/crew/wishes');

const BEES = ['craft:slides', 'Make slides about bees', 'Slides about bees'], ROME = ['think', 'Write an essay about ancient Rome', 'Essay about ancient Rome'], RATES = ['think', 'Do a long research about mortgage rates', 'Mortgage rates'];
const RESTING = { answers: [{ aside: true, reply: 'A short answer.' }] };

test('half a clause between two wishes is no part of either', () => {
  const parts = (t) => cut(t).map((p) => `${p.next ? 'then ' : ''}${p.text}`);
  assert.deepEqual(parts('Make a poster for the school fair and, when that’s done, print it'), ['Make a poster for the school fair', 'then print it']);
  assert.deepEqual(parts('Write a letter to Tom. Once it is ready, print it'), ['Write a letter to Tom', 'then print it']);
  assert.deepEqual(parts('Research e-readers, write a guide from that, and while you do that, add milk to my list'), ['Research e-readers', 'write a guide from that', 'add milk to my list']);
  assert.deepEqual(parts('Write a poem for Nora and make a card with it, oh and how long is it until Easter?'), ['Write a poem for Nora', 'make a card with it', 'how long is it until Easter']);
  assert.equal(inFull('Set a timer for twelve minutes for the eggs and another one for forty for the bread'), 'Set a timer for twelve minutes for the eggs, and set a timer for forty minutes for the bread');
  assert.equal(inFull('Set a timer for ten minutes and another for half an hour'), 'Set a timer for ten minutes, and set a timer for half an hour');
  assert.match(unfold('Make a poster for a garage sale, text Saturday 10 to 4'), /garage sale with the text Saturday 10 to 4$/);
  for (const t of ['type "a and, when that is done, b" here', 'Make a poster, text Sam that I am late', 'Tell me when it’s done', 'Set a timer for ten minutes']) assert.equal(inFull(t).replace(/'/g, '’'), t.replace(/'/g, '’'), t);
});

test('"the best e-readers" speak for themselves, and "the best one" does not', () => {
  assert.equal(wishes('Research the best e-readers and write me a short buying guide from that').sure, true);
  assert.equal(wishes('Find the best one and write me a guide about it').sure, false);
});

test('small things in one breath are all done, and none in the place of another', async (t) => {
  const b = await day(t, RESTING);
  // In three days and not tomorrow, which after midnight he rightly asks about.
  const then = new Date(Date.now() + 3 * 864e5).toLocaleDateString('en-US', { weekday: 'long' });
  assert.match((await b.tell(`wake me at 6:30 on ${then}`)).said.join(), /^Alarm set for .*6:30 AM/);
  const two = await b.tell('Set a timer for twelve minutes for the eggs and another one for forty for the bread.');
  assert.match(two.said.join(' '), /12 minutes.*40 minutes/);
  await b.tell('add buy stamps to my to-do list');
  assert.match((await b.tell("delete 'buy stamps' from my list")).said.join(), /^Deleted “Buy stamps”/);
  const both = await b.tell('Convert 5 miles to kilometres and tell me what day the 24th of April is.');
  assert.match(both.said.join(' '), /8\.05.*April 24(?:, \d{4})? is a \w+day/);
  await b.tell('add eggs and bread to my shopping list');
  assert.match((await b.tell('and skip the milk')).said.join(), /^Milk isn’t on your shopping list/);
  assert.match((await b.tell('and skip the bread')).said.join(), /^Took Bread off/);
  assert.equal(b.asked.length, 0, 'none of it costs anything');
});

test('"and by the way, …?" behind two wishes is answered, and goes into none of them', async (t) => {
  const b = await day(t, RESTING), r = await b.tell('Make me eight slides about volcanoes for school, set a timer for twenty-five minutes, and by the way, is Etna still active?');
  assert.match(r.said.join(' '), /25 minutes, starting now/);
  assert.match(b.asked.map((a) => a.last).join('\n'), /Is Etna still active/);
  assert.ok(!b.asked.some((a) => /Asked for: [^\n]*Etna/.test(a.all)), 'whoever makes the slides hears nothing of it');
});

test('dinner is a meal when something waits until after it', async (t) => {
  const b = await day(t, RESTING);
  for (const s of ['Pause the research until after dinner.', 'stop the music after dinner']) assert.equal(b.talk.heardAs(s).text, s);
  assert.match(b.talk.heardAs('set a dinner for ten minutes').text, /timer/);
});

test('each change goes to its own job, and a pause may have an end and a reason', async (t) => {
  const b = await midway(t, [BEES, ROME]);
  assert.deepEqual((await b.say('Make the bees one ten slides, and the essay in simpler words.')).did, ['change Slides about bees: Make the bees one ten slides', 'change Essay about ancient Rome: Make the essay in simpler words']);
  for (const s of ['Pause the research until after dinner, my daughter is calling', 'hold on with the research until I am back', 'Hold that.']) {
    const one = await midway(t, [RATES]);
    assert.deepEqual((await one.say(s)).did, ['pause Mortgage rates'], s);
  }
});

test('"remind me when it’s done" is no job of its own', async (t) => {
  const b = await midway(t, [RATES]), r = await b.say('Remind me when it’s done.');
  assert.equal(r.said, 'I’ll tell you as soon as “Mortgage rates” is there.');
  assert.deepEqual(r.left, ['Mortgage rates']);
});

test('what has been sent cannot be held back, and he says so', async (t) => {
  const b = await midway(t, [RATES]), { jobs } = b.talk;
  await jobs.aside('Write a mail to the caretaker and send it', { title: 'Mail to the caretaker', kind: 'web', work: async () => 'The mail to the caretaker has been sent.' }).over;
  await sleep(1500);
  const r = await b.say('No wait, don’t send it!');
  assert.match(r.said, /^It’s too late for that: “Mail to the caretaker” has gone already/);
  assert.deepEqual(r.did, []);
  assert.deepEqual(r.left, ['Mortgage rates']);
});

test('nothing is closed or sent after a job that the clock has cut short', async (t) => {
  for (const line of ['That was taking too long, so I stopped.', 'That took too long, so this is only what I had by then.']) {
    const b = await midway(t, []), { jobs } = b.talk;
    let go;
    const save = jobs.aside('Save the workbook', { title: 'Save the workbook', kind: 'pc', work: () => new Promise((r) => (go = r)) });
    const close = jobs.lineUp('Close Excel', { after: [save] });
    close.local = true;
    await sleep(50);
    go(line);
    await save.over;
    await sleep(200);
    assert.equal(close.ended, 'failed', line);
  }
});
