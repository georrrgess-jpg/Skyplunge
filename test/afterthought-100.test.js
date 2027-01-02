'use strict';
// What comes to their mind while something is made, or right after (src/main/crew/afterthought.js): it goes to the one who makes
// it, on this PC, and what is a wish of its own does not.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { afterthought } = require('../src/main/crew/afterthought');

const FLYER = { kind: 'craft:poster', text: 'Make a flyer for the flea market on Saturday', title: 'Flyer for the flea market' }, PAGE = { kind: 'craft:program', text: 'Build a web page for the choir', title: 'Choir page' };
const act = (said, items = [FLYER]) => { const r = afterthought(said, items); return r ? `${r.act}${r.items.length < items.length ? ` ${r.items[0].title}` : ''}` : ''; };

test('a change of the thing that is made goes to it, in the words they use', () => {
  for (const said of ['Oh, and use our template, it’s on the desktop', 'And leave the prices out, we don’t know them yet', 'It should be A3', 'Also mention the parking', 'They must not be too bright', 'And without the clip art please', 'The title should be red', 'Put the sponsor at the bottom',
    'Make the letters bigger', 'Don’t forget the address', 'No emojis', 'And keep it on one page']) assert.equal(act(said), 'sure', said);
  assert.equal(afterthought('Oh, and use our template, it’s on the desktop', [FLYER]).text, 'use our template, it\'s on the desktop');
});

test('of several the one that they name, and a question with its name in front is a change', () => {
  assert.equal(act('The flea market flyer, can the tables be six euros instead?', [FLYER, PAGE]), 'sure Flyer for the flea market');
  assert.equal(act('The choir page you made for me, I want the dates on top', [FLYER, PAGE]), 'sure Choir page');
  assert.equal(act('It should be A3', [FLYER, PAGE]), 'sure', 'of both, so that he asks which');
});

test('a few words without a deed are asked about, and nobody guesses', () => {
  for (const said of ['Doors at eight', 'The title in red please', 'Tables six euros each']) assert.equal(act(said), 'perhaps', said);
});

test('a wish of its own, a word to him and a place elsewhere stay what they are', () => {
  for (const said of ['Call mum at six', 'And what about Tom?', 'Thanks, looks good', 'Open the calculator', 'And add milk to my shopping list', 'Write a letter to the bank', 'I am tired', 'Should I take an umbrella?', 'Find a hotel in Rome', 'Put the meeting in my calendar', 'Send it to Anna', 'Turn the volume down', 'You are great', 'And remind me at six',
    'Is it good?', 'Hello']) assert.equal(act(said), '', said);
  assert.equal(afterthought('It should be A3', []), null);
});

test('in the session: into the one who makes it, without a look at the screen, and after it is done as a new version', async (t) => {
  const { world } = require('./made-world'), w = await world(t, {});
  try {
    await w.tell('Make a flyer for the flea market on Saturday in Graz');
    await w.over();
    const made = w.made.length, before = w.asked.filter((a) => !a.aside).length;
    await w.tell('And leave the prices out');
    await w.over();
    assert.equal(w.made.length, made + 1);
    assert.equal(w.asked.filter((a) => !a.aside).length, before, 'nobody at the screen was asked');
    assert.ok(w.asked.some((a) => a.aside && /leave the prices out/i.test(JSON.stringify(a.body.input))));
  } finally { await w.end(); }
});
