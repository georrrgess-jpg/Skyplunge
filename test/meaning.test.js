'use strict';
// What a wish is made of, and that all of it is done: its parts and limits, who may take it, the line for the model, what
// was left out at "done", and which window "the other one" is.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { wish } = require('../src/main/sense/wish');
const { unheard, torn } = require('../src/main/sense/covers');
const { outlineOf } = require('../src/main/sense/outline');
const { ticked } = require('../src/main/sense/ticked');
const { pointsTo, spelled, lineOf, costs } = require('../src/main/sense/refs');
const { everyone } = require('./all-parts');

const parts = (t) => wish(t).parts.map((p) => p.text), did = (...lines) => ({ text: () => lines.join('\n') });
const open = (...titles) => titles.map((title, i) => ({ id: i + 1, title, exe: title.split(' - ').at(-1), front: !i }));

test('every part of a wish is told apart, and one deed stays one', () => {
  assert.deepEqual(parts('open the report, fix the typos and send it to Ann'), ['open the report', 'fix the typos', 'send it to Ann']);
  for (const one of ['open Spotify', 'write a mail to Tom and Ann', 'put salt and pepper on the shopping list', 'find out what time the shop opens']) assert.equal(parts(one).length, 1, one);
});

test('limits stay with what they are about, and what is taken back is gone', () => {
  const w = wish('write to Ann about the lease but don’t send it yet');
  assert.equal(w.parts.length, 1);
  assert.match([...w.keep, ...w.parts.flatMap((p) => p.not)].join(' '), /send/);
  assert.deepEqual(parts('close the Ableton window, no not that one, the other'), ['close the other Ableton window']);
  assert.deepEqual(parts('double the chorus, take the second verse out, no wait, keep the second verse, take the bridge out'), ['double the chorus', 'take the bridge out']);
  assert.deepEqual(parts('set a timer for twenty minutes, no, make that twenty five'), ['set a timer for twenty five minutes']);
  assert.deepEqual(parts('look for a flat for four people, a week, or make that ten days'), ['look for a flat for four people, ten days']);
  assert.deepEqual(parts('swap figure two and three, wait, two and four I mean, and fix the captions'), ['swap figure two and four', 'fix the captions']);
  assert.ok(!parts('open Word and Excel, no, forget Excel').join(' ').includes('Excel'));
});

test('what is to be done is known by its place, also without a verb that is on a list', () => {
  assert.deepEqual(parts('nudge the bass, frost the glass and then smooch it'), ['nudge the bass', 'frost the glass', 'smooch it']);
  assert.deepEqual(parts('lights off downstairs, heating to eighteen, and lock the front door').length, 3);
  assert.deepEqual(wish('check if it rains tonight and if so remind me at eight').parts.at(-1).when, ['if so']);
  assert.equal(outlineOf('make the title blue, or no, red, and mail the red one to Tom').text.includes('Taken back'), true);
});

test('a skill that reads only half of a sentence does not get it', () => {
  const timer = (t) => /^set a timer for \d+ minutes/.test(t);
  assert.deepEqual(unheard('set a timer for 5 minutes', timer), []);
  assert.deepEqual(unheard('set a timer for 5 minutes and open the recipe', timer), ['open the recipe']);
  assert.equal(torn('open Word'), false);
});

test('the line for the model: none for a short wish, and short for a long one', () => {
  const none = outlineOf('open the report');
  assert.ok(!none?.text);
  const o = outlineOf('open the report, fix the typos and send it to Ann, but keep the headings');
  for (const w of ['open the report', 'fix the typos', 'send it to Ann', 'keep the headings']) assert.ok(o.text.includes(w), w);
  assert.ok(o.text.length / 4 < 150);
});

test('a part that left no trace is noticed before he says done, and a broken limit too', () => {
  const said = 'open the budget, add a row for travel and mail it to Tom';
  assert.deepEqual(ticked(said, did('open budget.xlsx', 'type Travel'), 'Done.').missing.map((p) => p.text || p), ['mail it to Tom']);
  assert.deepEqual(ticked(said, did('open budget.xlsx', 'type Travel', 'mail tom@example.com budget'), 'Done.').missing, []);
  assert.equal(ticked('write to Ann that I am late but don’t send it', did('type I am late', 'click Send'), 'Done.').broken.length, 1);
  assert.equal(ticked('write to Ann that I am late but don’t send it', did('type I am late'), 'Done.').broken.length, 0);
});

test('“the other one” has a name where only one can be meant', () => {
  const two = open('drums.als - Ableton Live', 'bass.als - Ableton Live', 'Inbox - Outlook');
  assert.deepEqual(pointsTo('close the other one', two), { words: 'the other one', to: 'bass.als', likely: ['bass.als'], sure: true });
  assert.equal(spelled('switch to the other window', two), 'switch to bass.als');
  assert.equal(pointsTo('on the other hand', two), null);
  assert.equal(pointsTo('close the other tabs', two), null);
  assert.equal(pointsTo('close that tab, no the other one', two), null);
  assert.equal(pointsTo('open the other Photoshop file', two), null);
});

test('he asks only where the wrong one could not be brought back', () => {
  const three = open('a - Word', 'b - Word', 'c - Word');
  assert.match(lineOf('delete the title in the other document', three), /ask which/);
  assert.match(lineOf('copy that into the other one', three), /likeliest.*no question/);
  assert.equal(costs('copy it, but don’t send it'), false);
  assert.ok(!/secret/.test(lineOf('use the other one', open('a - Word', 'secret - InPrivate - Microsoft Edge', 'b - Word'))));
});

test('through the whole app: half of a sentence is never done as if it were all', async (t) => {
  const b = await everyone(t);
  b.input.windows = open('drums.als - Ableton Live', 'bass.als - Ableton Live');
  assert.equal(b.talk.reading('switch to the other one').text, 'switch to bass.als');
  const took = (s) => b.talk.skillFor(s);
  assert.ok(took('set a timer for 5 minutes'));
  assert.ok(!took('set a timer for 5 minutes and tell me which of these flats is cheapest'));
});

test('what is no step of its own is none in the outline either', () => {
  const { wish } = require('../src/main/sense/wish'), steps = (s) => wish(s).parts.map((p) => p.text);
  assert.deepEqual(steps("uninstall what I haven't used in a year, ask me before each one, and grab that farming game"), ["uninstall what I haven't used in a year, ask me before each one", 'grab that farming game']);
  assert.equal(steps('football training goes in every Wednesday at five, bar the Easter weeks').length, 1);
  assert.equal(steps("my laptop's crawling again, see what's hogging it, and shut that down").length, 2);
  assert.match(outlineOf("save it, but don't print it, mail it to Ann, and then close Word").text, /1\. save it, but don't print it {2}2\. mail it to Ann {2}3\. close Word/);
  assert.match(outlineOf('rename the button to Join, actually call it Sign up, centre it, and save the page').text, /1\. rename the button to Join, or rather call it Sign up/);
  assert.match(outlineOf('turn the notifications off, I have the call with Tom now, and move that to three').text, /move that \(the call with Tom\) to three/);
});

test('somebody who takes nothing while it is only practice is held to the whole sentence all the same', () => {
  const { heard } = require('../src/main/sense/covers'), say = 'add a Redis to this file, start it, and write down how, because Tomasz asks me every week';
  const half = { match: (text, info = {}) => (!info.practice && /^add a\b/.test(text) ? { run() {} } : null) };
  assert.equal(heard(half, say, {}, half.match(say)), false);
  assert.equal(heard(half, 'add a Redis to this file', {}, half.match('add a Redis to this file')), true);
});

test('before “done” he looks once more only when a part has left no trace, not because “both” was said', () => {
  const { Goal } = require('../src/main/goal'), unseen = (say, did) => new Goal(say).unseen({ text: () => did });
  const gym = 'press New appointment\nset Appointment: Gym\nset Day: Thursday\nset Time: 18:00\npress Save appointment';
  assert.deepEqual(unseen('new appointment, gym, Thursday at six, and the same on Saturday but at ten', gym), ['the same on Saturday']);
  assert.deepEqual(unseen('new appointment, gym, Thursday at six, and the same on Saturday but at ten', `${gym}\npress New appointment\nset Day: Saturday`), []);
  for (const say of ['refresh both of the panels', 'refresh it four times over', 'close all of the tabs']) assert.deepEqual(unseen(say, 'key f5\nkey f6'), [], say);
  // An answer, or something said on the way, is for ./goal.js's own look at what is open.
  const answered = new Goal('book the gym on Monday and then the same for Lisa');
  assert.deepEqual(answered.unseen({ text: () => 'press Book\nset Class: gym\nset Day: Monday' }), ['the same for Lisa']);
  answered.hear('my work account', 'answer');
  assert.deepEqual(answered.unseen({ text: () => 'press Book\nset Class: gym\nset Day: Monday' }), []);
});
