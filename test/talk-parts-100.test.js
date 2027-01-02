'use strict';
// Several wishes in one breath, half sentences and what "it" means, from the examination of Bob 10: no part may be lost, a bare
// number goes to what took one last, "call it a day" is no name, and "wait until I say go" is kept.
require('./own-home');
const test = require('node:test'), assert = require('node:assert/strict');
const { named } = require('../src/main/talk/call-it');
const { Collect } = require('../src/main/talk/collect');
const { mended, takenBack } = require('../src/main/talk/changed');
const { things } = require('../src/main/widgets/phrases');
const { day } = require('./helpful-rig');

const cards = (b) => b.ctx.parts.widgets.inside.store.items;
const said = (r) => r.said.join(' ');

test('"call it X" gives a name, a turn of speech does not', () => {
  for (const t of ['call it a day', 'call it a night', 'call it quits', 'call it even', 'call it done', 'call it again', 'call that number', 'name that song', 'rename this file to draft', 'rename this folder to taxes',
    'name this layer background', 'call this number', 'call it back', 'call it later', 'name this column total', 'call that guy']) assert.ok(!named(t)?.title || named(t).loose, t);
  for (const t of ['call that number', 'name that song', 'call this number', 'name this column total', 'call it a day', 'call it quits']) assert.equal(named(t), null, t);
  for (const t of ['call it off', 'Okay, call it off', 'call it off for now']) assert.ok(named(t)?.off, t);
  for (const [t, title] of [['call it Team lunch', 'Team lunch'], ['rename it to Draft', 'Draft'], ['name it Milo’s walk', "Milo's walk"], ['call that Budget', 'Budget'], ['rename the event to Lunch', 'Lunch'], ['call it Offsite', 'Offsite']]) assert.equal(named(t)?.title, title, t);
});

test('a wish taken back in the breath it was said in is not done', () => {
  for (const [t, stays] of [['Put Sunday on the poster. No wait. Saturday was right. Leave it.', 'Saturday'], ['Make the title red. Actually no, leave it as it is.', ''], ['add a blue border, no, blue was right, keep it', null],
    ['Turn off the wifi, no wait, forget it', ''], ['Delete the second slide. No, never mind.', ''], ['change the date to Friday, no, Thursday is fine', 'Thursday']]) if (stays !== null) assert.equal(takenBack(t)?.stays, stays, t);
  assert.equal(takenBack('set a timer for 5 minutes and open spotify, no, leave that one out').text, 'set a timer for 5 minutes');
  for (const t of ['make it green, actually no, blue', 'type: no, leave it', 'leave it', 'tell Tom no, forget it', 'open Word', 'write to Sam that it was right', 'set a timer for 5, no, 10 minutes']) assert.equal(takenBack(t), null, t);
  assert.deepEqual(mended('Put Sunday on the poster. No wait. Saturday was right. Leave it.'), []);
  assert.ok(mended('make it green, actually no, blue').includes('make it blue'));
});

test('what belongs together stays one thing on a list, the rest are as many as were said', () => {
  for (const [t, want] of [['milk, mac and cheese and dish soap', 'Milk|Mac and cheese|Dish soap'], ['salt and pepper, rice and fish and chips', 'Salt and pepper|Rice|Fish and chips'], ['bread and butter', 'Bread and butter'],
    ['butter and oat milk', 'Butter|Oat milk'], ['eggs, bread and milk', 'Eggs|Bread|Milk'], ['gin and tonic and ice', 'Gin and tonic|Ice'], ['peanut butter and jelly, bananas', 'Peanut butter and jelly|Bananas']]) assert.equal(things(t).join('|'), want, t);
});

test('he takes down what they ask for until they say go', () => {
  const asks = (t) => /\?$/.test(t), c = new Collect({ asks });
  assert.equal(c.hear('open paint'), null);
  for (const t of ['don’t do anything until I say go', 'wait until I say go', 'hold on till I say now', 'I’ll give you a few things, do them when I say go', 'don’t start yet until I tell you to']) {
    c.drop();
    if (/start yet/.test(t)) continue;
    assert.match(c.hear(t).answer, /until you say “(?:go|now)”/, t);
  }
  c.drop();
  c.hear('don’t do anything until I say go');
  assert.equal(c.hear('open paint').answer, 'Noted.');
  assert.equal(c.hear('turn the volume to 20').answer, 'Noted.');
  assert.equal(c.hear('and lock the PC').answer, 'Noted.');
  assert.equal(c.hear('No, leave that one out').answer, 'Left out: lock the PC.');
  assert.equal(c.hear('what time is it?'), null);
  assert.match(c.hear('what have you got?').answer, /1\. Open paint\. 2\. Turn the volume to 20\./);
  assert.deepEqual(c.hear('go').go, ['open paint', 'turn the volume to 20']);
  assert.equal(c.hear('go'), null);
  for (const t of ['wait until I get home', 'remind me to wait until I am done', 'tell me when I say go wrong', 'don’t wait until Friday']) assert.equal(c.hear(t), null, t);
});

test('a bare number goes to what took one last, and "no, the timer" moves it there', async (t) => {
  const b = await day(t);
  await b.tell('Timer, ten minutes.');
  await b.tell('Volume thirty.');
  await b.tell('Make it 20.');
  const timer = () => Math.round((b.list.items.find((x) => x.when?.type === 'timer').when.ends - b.list.now()) / 60e3);
  assert.ok(timer() <= 10, 'the timer is as it was');
  await b.tell('No, the timer!');
  assert.equal(b.list.items.filter((x) => x.when?.type === 'timer').length, 1, 'no second timer');
  assert.ok(timer() > 15, String(timer()));
});

test('what was taken off a list comes back by its name', async (t) => {
  const b = await day(t);
  await b.tell('add bread, rice and milk to the shopping list');
  await b.tell('take the rice off');
  await b.tell('Hm, put the rice back.');
  const items = () => cards(b).find((w) => w.kind === 'list').data.items.map((i) => i.text.toLowerCase());
  assert.deepEqual(items().sort(), ['bread', 'milk', 'rice']);
  await b.tell('and skip the milk');
  await b.tell('No, leave that one out');
  assert.ok(items().every((x) => !/leave|skip/.test(x)), items().join());
});

test('every running timer is told, and nothing else is said to be running', async (t) => {
  const b = await day(t);
  for (const s of ['set a timer for 5 minutes for the eggs', 'set a timer for 8 minutes for the pasta']) await b.tell(s);
  assert.match(said(await b.tell('how long is left?')), /^Two timers: .*eggs.*pasta/i);
  assert.match(said(await b.tell('what’s running?')), /eggs.*pasta/i);
});

test('known parts are done on the spot and only the unknown one goes to the model', async (t) => {
  const b = await day(t);
  const r = await b.tell('set a timer for five minutes, add milk to my shopping list and reformat the quarterly sheet the way Dana likes it');
  assert.equal(b.list.items.filter((x) => x.when?.type === 'timer').length, 1, said(r));
  assert.ok(cards(b).some((w) => w.kind === 'list' && w.data.items.some((i) => /milk/i.test(i.text))), said(r));
});

test('praise before a wish is nothing that a reading leaves out', () => {
  const { skips } = require('../src/main/talk/wishes'), all = () => true;
  for (const praise of ['I like the jingle', 'we really love it', 'that looks great']) assert.equal(skips(`${praise}. Now make a flyer with it`, 'Now make a flyer with it', all), false, praise);
  assert.equal(skips('volume to twenty, what time is it', 'what time is it', all), true);
});
