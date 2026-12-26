'use strict';
// Which sentences are for the hand in Paint, and what is said to it while it draws.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { forPaint, whileDrawing } = require('../src/main/art/paint-said');

const wish = (text, o) => forPaint(text, o)?.wish, source = (text, o) => forPaint(text, o)?.ref?.source;

test('a picture of his own, in Paint', () => {
  for (const text of ['draw a cat in paint', 'draw a cat in MS Paint', 'Open Paint and draw a cat', 'in paint, draw a cat', 'use Paint to draw a cat', 'draw a cat with my mouse', 'can you draw a cat in paint using the mouse?', 'draw in paint a cat', 'Bob, draw a cat in Microsoft Paint please']) assert.match(wish(text) || '', /\bcat\b/, text);
  assert.ok(!/paint/i.test(wish('open paint and draw a castle on a hill')), 'Paint is the place, not the subject');
});

test('their picture, in Paint', () => {
  assert.equal(source('copy this photo in paint')?.kind !== undefined, true);
  assert.equal(source('replicate the picture on the left in paint')?.side, 'left');
  assert.equal(source('draw the photo on the right side of my screen in Paint')?.side, 'right');
  assert.ok(source('open paint and copy this'));
  assert.ok(source('replicate this picture in paint as closely as possible'));
  assert.equal(forPaint('copy this photo in paint, take your time').best, true);
});

test('with Paint in front, "draw a cat" means there; else it does not', () => {
  assert.match(wish('draw a cat', { front: true }), /cat/);
  assert.equal(forPaint('draw a cat'), null);
  assert.equal(forPaint('draw a cat on the board', { front: true }), null);
  assert.equal(forPaint('copy this', { front: true }), null, 'that is the clipboard');
  assert.ok(forPaint('copy this', { front: true, given: true }));
});

test('what is not for him', () => {
  for (const text of ['what is Paint?', 'open paint', 'close paint', 'how do I crop a picture in Paint?', 'paint', 'I spilled paint on the carpet', 'save the picture in paint', 'delete the cat in paint']) assert.equal(forPaint(text), null, text);
});

test('while he draws', () => {
  const said = { wait: ['wait', 'hold on', 'give me the mouse for a second', 'pause'], on: ['go on', 'carry on drawing', 'you can have the mouse back', 'continue'], faster: ['faster', 'draw a bit faster'], slower: ['slower'], enough: ['that’s enough', 'leave it like that', 'good enough'], detail: ['more detail', 'add a bit more detail please'], left: ['how long will it take?', 'how much longer?', 'are you nearly done?'] };
  for (const [how, list] of Object.entries(said)) for (const text of list) assert.equal(whileDrawing(text), how, text);
  for (const text of ['stop', 'what is the weather', 'draw a dog', 'wait for me at the station']) assert.equal(whileDrawing(text), '', text);
});

test('as people really ask for it: how good it should be, the mouse first, and a name in small letters', () => {
  for (const [said, wish] of [['umm draw a dragon in paint make it look really good', 'draw a dragon'], ['use my mouse to draw a car in microsoft paint', 'draw a car'], ['draw goku in paint', 'draw goku'], ['sketch a wolf in ms paint and make it super detailed', 'sketch a wolf']]) assert.equal(forPaint(said)?.wish.toLowerCase(), wish, said);
  assert.equal(forPaint('replicate this image in paint as close as you can')?.ref?.way, 'hand');
  for (const s of [ 'use my mouse to open the file', 'draw goku']) assert.equal(forPaint(s), null, s);
});
