'use strict';
// "Draw it like the second one", "paint something like these": from the words to what the studio does with pictures of
// the reference board, on the pretend board and easel and with a stand-in for OpenAI.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fromBoard, named } = require('../src/main/art/patterns');
const { pattern } = require('../src/main/refs/say');
const { bench, PNG } = require('./art-bench');

const way = (text, subject = 'craftsman house') => { const p = pattern(text); return p && fromBoard(p.said, subject); };
const four = [0, 1, 2, 3].map((i) => ({ image: `${PNG}${i}`, name: `File ${i}`, author: `Maker ${i}`, licence: 'CC BY 4.0', width: 60, height: 40 }));

test('what the words want of a picture on the board', () => {
  for (const [text, medium] of [['draw the third', 'paint'], ['draw the third one in pencil', 'pencil'], ['turn the second into a watercolour', 'watercolour'], ['trace this one', 'lines']]) assert.deepEqual([way(text).way, way(text).medium], ['hand', medium], text);
  for (const [text, wish] of [
    ['draw it like the second one', 'a craftsman house'], ['paint something like these', 'a craftsman house'], ['make a poster like the second one', 'a poster'], ['draw it like the third but at night', 'a craftsman house, at night'],
    ['make me something like the first and third with a red door', 'a craftsman house, with a red door'], ['turn number 4 into a gingerbread house', 'a gingerbread house'], ['paint the second one as a winter scene', 'a craftsman house as a winter scene'],
  ]) assert.deepEqual([way(text).way, way(text).wish], ['model', wish], text);
  assert.equal(way('paint a cottage in the style of the fourth').source, undefined, 'only its look');
  assert.equal(way('use the second one as a reference').way, 'keep');
  for (const text of ['use the third one', 'make the second one bigger', 'draw a circle around the third']) assert.equal(way(text), null, text);
  assert.deepEqual(['craftsman house', 'axolotl', 'art deco posters', 'Eiffel Tower', 'the moon', 'glass'].map(named), ['a craftsman house', 'an axolotl', 'art deco posters', 'Eiffel Tower', 'the moon', 'a glass']);
});

test('by hand: nothing leaves the PC, and whose picture it was is said', async (t) => {
  const b = await bench(t);
  const r = await b.studio.afterBoard(way('draw the third in pencil'), [four[2]]);
  assert.equal(r.ok, true);
  assert.match(r.text, /by hand.*Maker 2, CC BY 4\.0/);
  assert.equal(b.fake.asked.length, 0);
  assert.equal(b.questions.length, 0);
});

test('by the picture model: they see the pictures and are asked once; all of them go along, and it may not be a copy', async (t) => {
  const b = await bench(t), job = b.studio.afterBoard(way('paint something like these'), four.slice(0, 3));
  await b.asked(1);
  assert.match(JSON.stringify(b.questions[0]), /three pictures to OpenAI/);
  assert.equal(b.fake.asked.length, 0, 'nothing is sent before the yes');
  b.agent.answer(true);
  assert.equal((await job).ok, true);
  const { images, prompt } = b.fake.asked[0];
  assert.equal(images.length, 3);
  assert.match(prompt, /3 pictures are references they picked for: craftsman house/);
  assert.match(prompt, /must not be a copy/);
  assert.doesNotMatch(prompt, /File \d|Maker/, 'what strangers wrote does not go along');
  assert.equal((await b.studio.afterBoard(way('make a poster like the second one'), [four[1]])).ok, true);
  assert.equal(b.questions.length, 1, 'the same picture is not asked about twice');
});

test('no: it stays here, and without the picture model he draws the first by hand and says so', async (t) => {
  const b = await bench(t), job = b.studio.afterBoard(way('draw it like the second one'), [four[1]]);
  await b.asked(1);
  b.agent.answer(false);
  assert.match((await job).text, /stays here/);
  assert.equal(b.fake.asked.length, 0);
  const none = await bench(t, { key: false }), r = await none.studio.afterBoard(way('paint something like these'), four.slice(0, 2));
  assert.match(r.text, /drew the first by hand.*Maker 0/);
});
