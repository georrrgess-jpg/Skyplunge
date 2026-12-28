'use strict';
// The notes Bob adds to a wish before the image model reads it: each has its name, they are few, and none of them says
// something else than the user did.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { commission } = require('../src/main/art/direct');

const notes = (wish) => Object.fromEntries([...commission(wish).prompt.matchAll(/^(Framing|Light|Palette|Hand|Style): (.*)$/gm)].map((m) => [m[1], m[2]]));

test('subject, setting, light, framing and style each have a line of their own, and their words stand above them', () => {
  const { prompt } = commission('a watercolour of a fox in an autumn forest');
  const order = ['fox', 'own words', 'Style:', 'Framing:', 'Light:', 'Palette:', 'Hand:'].map((w) => prompt.indexOf(w)).filter((i) => i >= 0);
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.ok(prompt.length < 1800, `${prompt.length}`);
  assert.match(notes('a fox in the snow').Light, /winter sun/);
  assert.match(notes('a fox in the snow').Framing, /eye level/);
});

test('where one stands, what light there is and which colours: what they said themselves is not said again otherwise', () => {
  for (const wish of ['a castle from above', "a bird's eye view of a village", 'a close-up of a cat', 'an isometric kitchen', 'a full body picture of a knight']) assert.match(notes(wish).Framing, /^exactly the point of view that they name/, wish);
  for (const wish of ['a portrait of a woman by candlelight', 'a backlit horse', 'a sunny street', 'a neon sign for a bar', 'a car in studio lighting', 'a teapot in soft light']) assert.equal(notes(wish).Light, undefined, wish);
  for (const wish of ['a black and white picture of a lighthouse', 'a monochrome portrait']) { assert.match(notes(wish).Light, /no colour at all/, wish); assert.equal(notes(wish).Palette, undefined, wish); }
  for (const wish of ['a pink city', 'a teal ocean', 'a sunny street in Paris', 'a brown bear in a forest']) assert.equal(notes(wish).Palette, undefined, wish);
});

test('a word that only sounds like an hour or a season brings no weather into the picture', () => {
  assert.doesNotMatch(notes('a golden retriever in a garden').Light, /raking|violet/);
  assert.match(notes('a golden retriever in a garden').Framing, /the figure is the clear focus/);
  assert.doesNotMatch(notes('a dark chocolate cake').Light, /night/);
  assert.doesNotMatch(notes('a bowl of ice cream').Light, /snow/);
  assert.doesNotMatch(notes('a rainbow over a valley').Light, /wet|grey/);
  assert.doesNotMatch(notes('a woman in an evening gown').Light, /raking/);
  assert.doesNotMatch(notes('a cat asleep on a chair').Framing, /eyes/);
  assert.match(notes('a dark forest').Light, /night/);
  assert.match(notes('a stormy sea').Light, /wet reflections/);
});
