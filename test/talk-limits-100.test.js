'use strict';
// "And no interest, he's my brother" became "make it interest", and "drag the club budget over" a wish for a budget, both in the
// examination of Bob 10: what must not be in it stays a "no", and a thing that is only named is none to be made.
require('./own-home');
const test = require('node:test'), assert = require('node:assert/strict');
const { limits, corrects } = require('../src/main/mended');
const { readings } = require('../src/main/plainer');
const { visualWish } = require('../src/main/visual/wish');
const { sense, lineFor } = require('../src/main/sense/kind');
const { beyond } = require('../src/main/packs/beyond');
const { day } = require('./helpful-rig');

const NOT = ['And no interest, obviously, he’s my brother.', 'No interest, he is my brother', 'And no onions, she hates them', 'And no drums, only piano', 'But no logo on the last page', 'No, nothing to eat or drink either. She’s got everything anyway.', 'no flowers please', 'And no photos of the kids', 'no photos of the kids', 'No sugar, please', 'Oh and no music, just the voice', 'and no text in it', 'No, no rice after all', 'no insects in it', 'And no atlas'];

test('what must not be in it is no correction, and keeps its "no"', () => {
  for (const t of NOT) {
    assert.ok(limits(t), t);
    assert.equal(corrects(t), '', t);
    assert.deepEqual(readings(t), [], t);
    assert.equal(visualWish(t), null, t);
  }
  for (const [t, to] of [['No, Tuesday', 'Tuesday'], ['no Tuesday', 'Tuesday'], ['no, three', 'three'], ['No, red', 'red'], ['no excel', 'excel'], ['No, Excel', 'Excel'], ['no wait, Friday', 'Friday'], ['No, it’s Anna', 'Anna'], ['no, no, the second one', 'no, the second one']]) {
    assert.ok(!limits(t), t);
    if (t !== 'no, no, the second one') assert.equal(corrects(t), to, t);
  }
  assert.deepEqual(readings('no, tomorrow'), ['make it tomorrow']);
  assert.deepEqual(readings('no, at 7'), ['make it at 7']);
});

test('a remark on an answer reaches the model in their own words', async (t) => {
  for (const s of ['No, nothing to eat or drink either.', 'No, she has that already.', 'No, she doesn’t like tea.']) {
    const b = await day(t, { bare: true, answers: [{ aside: true, reply: 'A nice tin of tea.' }] });
    await b.tell('What should I give my mother-in-law for her birthday?');
    const { asked } = await b.tell(s);
    assert.ok(asked.length && asked.at(-1).last.includes(s), `${s} => ${asked.at(-1)?.last.slice(-200)}`);
    assert.match(asked.at(-1).all, /What should I give my mother-in-law for her birthday/);
  }
});

test('a thing that is only named is not taken for one to be made', () => {
  const line = (t) => lineFor(sense(t), t);
  for (const t of ['there’s an invoice in that list, press the copy thing next to it', 'The formula in D2, pull that down for the whole list.', 'The picture on the right sits too low, line it up with the other two', 'Put the timetable tab right at the front', 'But no logo on the last page', 'the second chart is too wide, make it narrower', 'move my note to the left']) assert.equal(line(t), '', t);
  for (const t of ['make me a shopping list', 'I need a table of the planets', 'a chart of my spending', 'can I have a picture of a fox', 'write a note that says hi', 'make the shopping list', 'put up a timer']) assert.match(line(t), /^They want /, t);
  for (const t of ['Drag the club budget from the left window over to the right one', 'switch to the presentation', 'put the invoice in the other folder']) assert.equal(beyond(t), '', t);
  assert.match(beyond('make a budget for our holiday'), /somebody of the trade/);
});
