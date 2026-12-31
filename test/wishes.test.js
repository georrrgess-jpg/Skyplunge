'use strict';
// Several wishes in one breath, see src/main/talk/wishes.js: what takes words of theirs along (a reminder, a note, a search, a
// list, dictated text) does not swallow the wish after it, and no word of one wish is cut off as if it were another.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { someone, sleep } = require('./a-turn');
const { wishes, kindOf, sortOf, theirWords, holds } = require('../src/main/talk/wishes');

const known = (p) => p, cut = (s) => wishes(s, { known })?.parts || [s];

test('what stands before the second wish keeps its own words', () => {
  assert.deepEqual(cut('remind me tomorrow to call the bank and set a timer for 10 minutes'), ['remind me tomorrow to call the bank', 'set a timer for 10 minutes']);
  assert.deepEqual(cut('remind me at 4 to pay the invoice, oh and turn the volume down'), ['remind me at 4 to pay the invoice', 'turn the volume down']);
  assert.deepEqual(cut('take a note: the code word is banana. Then open Excel.'), ['take a note: the code word is banana', 'open Excel']);
  assert.deepEqual(cut('remember that my shoe size is 43, and what time is it'), ['remember that my shoe size is 43', 'what time is it']);
  assert.deepEqual(cut('mute the sound, pause the music and add tea to my shopping list'), ['mute the sound', 'pause the music', 'add tea to my shopping list']);
});

test('and what may belong to it stays with it', () => {
  for (const one of [
    'remind me to call Mum and close the garage', 'remind me tonight to take the bins out, feed the cat and close the windows', 'remind me at 6 to go to the shop and buy milk and eggs',
    'remind me to ask Tom what time the party is and where it is', 'google how to open a jar and keep it fresh', 'google how to turn off the computer and restart it',
    'type open the door and close the window', 'type set a timer and go to bed', 'every morning at 8 open Spotify and turn the volume up', 'in 10 minutes mute the sound and pause the music',
    'when the timer is done, play some music and open Word', 'send Dana a message saying open the door and then close it',
    'write to Ann “buy milk, and set a timer for 5 minutes”',
  ]) assert.deepEqual(cut(one), [one]);
});

test('where both can be meant nothing is cut, and he knows what to ask', () => {
  assert.deepEqual(wishes('remind me at 5 to stretch and open Excel', { known }), { whole: 'remind me at 5 to stretch and open Excel', ask: 'open Excel' });
});

test('“scratch that, …” takes back what came before, and is no wish of its own', () => {
  assert.equal(wishes('scratch that, open notepad', { known }), null);
  assert.deepEqual(cut('undo that and open Word'), ['undo that', 'open Word']);
});

test('a piece that nobody here understands goes nowhere on its own', () => {
  const some = (p) => (/^(?:mute|set)/.test(p) ? p : '');
  assert.equal(wishes('mute the sound and find me a better chair', { known: some }), null);
  assert.equal(kindOf('note down that the key is under the mat'), 'note');
  assert.equal(sortOf('put rice on my shopping list'), 'clock');
  assert.equal(holds('type set a timer and go to bed', ['type set a timer', 'go to bed']), false);
  assert.equal(holds('set a timer for 5 minutes and go to YouTube', ['set a timer for 5 minutes', 'go to YouTube']), true);
});

test('only their very words are said to him directly', () => {
  assert.ok(theirWords('show my tasks', 'okay so um show my tasks please'));
  assert.ok(!theirWords('show my notes', 'show my tasks'));
  assert.ok(!theirWords('', 'show my tasks'));
});

// Through the whole of him: [what is said, what must have come of it, what must not].
const BOTH = [
  ['set a timer for 15 minutes and add honey to my shopping list', [/"type":"timer"/, /honey/i], /minutes and add/],
  ['set an alarm for 7 and add coffee to my shopping list', [/"alarm":true|alarm/i, /coffee/i], /7 and add/i],
  ['remind me at 6 to water the plants, then go to YouTube', [/youtube\.com/, /water the plants/i], /plants, then/],
  ['remind me at 5 to stretch and add honey to my shopping list', [/honey/i, /stretch/i], /stretch and add/i],
  ['remind me on Friday to buy flowers. And open Excel please', [/launch Excel/, /buy flowers/i], /flowers\W+and open/i],
  ['remember that Tom likes tea, and set a timer for 5 minutes', [/"type":"timer"/, /likes tea/], /tea,? and set/],
  ['google vegan pancakes, oh and what’s 12 times 14', [/168/, /vegan/], /pancakes\W*(?:%2C)?(?:%20| )oh/],
  ['google the weather in Oslo and then pause the music', [/playpause/], /Oslo(?: |%20)and/i],
  ['make a note to call Jim and open Word', [/launch Word/, /call Jim/i], /jim and open/i],
  ['type see you soon and press enter', [/type see you soon/i, /enter/], /soon and press/i],
  ['play some jazz and set a timer for 20 minutes', [/"type":"timer"/, /jazz/], /jazz(?: |%20)and/],
  ['remind me to call Mum and close the garage', [/call Mum and close the garage/i], /garage closed/],
  ['google how to open a jar and keep it fresh', [/jar(?: |%20)and(?: |%20)keep/], /launch/],
];
for (const [say, must, never] of BOTH) test(`“${say}”`, async (t) => {
  const x = await someone(t), r = await x.turn(say);
  const all = [r.log.join(' ; '), x.tasks(), x.kept(), JSON.stringify([x.lists(), x.notes()]), r.said].join(' ; ');
  assert.equal(r.where, 'here', JSON.stringify(r));
  for (const m of must) assert.match(all, m);
  assert.doesNotMatch(all, never);
});

test('a reminder that may hold a second wish is kept whole, and yes does the second', async (t) => {
  const x = await someone(t), r = await x.turn('remind me at 5 to stretch and open Excel');
  assert.match(x.tasks(), /stretch and open Excel/i);
  assert.match(r.said, /Should I open Excel now as well\?/);
  assert.deepEqual(r.log, []);
  assert.deepEqual((await x.turn('yes please')).log, ['launch Excel']);
});

test('and with a no it stays shut', async (t) => {
  const x = await someone(t);
  await x.turn('remind me at 5 to stretch and open Excel');
  const r = await x.turn('no');
  assert.deepEqual(r.log, []);
  assert.equal(r.where === 'model', false);
});

test('what he does only when he is asked directly he also does as one of two wishes', async (t) => {
  for (const say of ['mute the sound and show my tasks', 'mute the sound and what is on my shopping list', 'okay so um open your settings please']) {
    const x = await someone(t);
    await x.turn('add butter to my shopping list');
    const r = await x.turn(say);
    assert.equal(r.where, 'here', say);
    assert.doesNotMatch(r.said, /ask me directly/i, say);
  }
});

test('and a schedule, a page or a lesson that says two things has not said them directly', async (t) => {
  const x = await someone(t), seen = [];
  x.b.talk.use({ brief: true, order: 1, match: (text, { direct } = {}) => (/^flip the sign$/.test(text) ? { run: () => (seen.push(direct ?? null), { answer: 'Flipped.' }) } : null) });
  await x.turn('mute the sound and flip the sign');
  await x.b.talk.submit('mute the sound and flip the sign', { by: 'schedule', direct: 'spoken' });
  await sleep(20);
  assert.equal(seen[0], 'spoken');
  assert.ok(seen.slice(1).every((d) => d === null), JSON.stringify(seen));
});

test('a question about the world and a wish: the wish at once, and the question has its own lane', async (t) => {
  const x = await someone(t), r = await x.turn('what’s the capital of Peru, and set a timer for 3 minutes');
  assert.match(r.said, /3 minutes/);
  assert.deepEqual(r.handed, ['what\'s the capital of Peru']);
  for (const s of ['what is the shortcut to mute the sound and open Word', 'who wrote Dune and turn it down', 'what’s the best way to stretch and set a timer for 5 minutes', 'what happens if I open Word and mute the sound']) assert.equal(wishes(s, { known: (p) => (/^(?:open|mute|set|turn)\b/i.test(p) ? p : '') }), null, s);
});

test('two alarms and a program are three things', async (t) => {
  const x = await someone(t), r = await x.turn('set an alarm for 6:45 and one for 7 and open Spotify');
  assert.equal(r.where, 'here');
  assert.match(r.said, /6:45.AM.*7.AM.*Spotify/);
});

test('a page of his own stands beside another wish', async (t) => {
  const x = await someone(t), r = await x.turn('put sunscreen on the packing list and open my calendar');
  assert.equal(r.where, 'here');
  assert.deepEqual(x.lists(), [['Packing list', 'Sunscreen']]);
  assert.match(r.said, /packing list.*Calendar/i);
});

test('the name of a timer ends where a question begins, and a question asked for somebody stays with its reminder', async (t) => {
  const x = await someone(t), r = await x.turn('start a 20 minute timer for the laundry and what’s the capital of Norway');
  assert.deepEqual(r.handed, ['what\'s the capital of Norway']);
  assert.match(x.tasks(), /Laundry timer/);
  await x.turn('remind me to look up who wrote Dracula and what’s the capital of Norway');
  await x.turn('remind me to tell Dana the answer, what’s the capital of Peru');
  assert.match(x.tasks(), /look up who wrote Dracula and what.s the capital of Norway/i);
  assert.match(x.tasks(), /the answer, what.s the capital of Peru/i);
});

test('what hangs on the first wish, or on a tab, is not taken out of the sentence', async (t) => {
  const x = await someone(t), r = await x.turn('plan my revision, four subjects, Sundays off, and put it all in my calendar once I’ve said it’s okay');
  assert.match(r.handed.join(' '), /calendar once I.ve said it.s okay/);
  assert.equal(x.b.talk.inBrief('go to the calendar'), '', 'that may be a tab');
  assert.equal(x.b.talk.inBrief('open my calendar'), 'open my calendar');
});
