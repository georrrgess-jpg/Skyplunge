'use strict';
// "Show me everything you're doing" among all that listens, while he works and while he does not (src/main/parts/deck.js).
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { everyone } = require('./all-parts');

const OURS = ['show me everything you’re doing', 'Show me everything you are working on, please', 'open the deck', 'show me your threads', 'let me see all that you’re doing right now'];

test('while he works, the full view is opened by its own words, and the Workshop keeps its own', async (t) => {
  const b = await everyone(t, { busy: true });
  let opened = 0;
  b.ctx.parts.deck.open = () => opened++;
  for (const said of OURS) assert.equal((await b.route(said)).who, 'deck', said);
  for (const said of ['show me what you’re doing', 'open the workshop']) assert.match((await b.route(said)).who, /^(?:crew|self)$/, said);
});

test('while nothing goes on, a deck is their slides', async (t) => {
  const b = await everyone(t);
  assert.notEqual((await b.route('open the deck')).who, 'deck');
  assert.equal((await b.route('show me everything you’re doing')).who, 'deck');
  assert.match((await b.route('show me everything you’re doing')).said, /Nothing is going on/);
});
