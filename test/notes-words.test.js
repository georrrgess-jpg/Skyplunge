'use strict';
// A note, a fact and a line on a list hold what was said, word for word, however it was begun.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { someone } = require('./a-turn');

const OPENINGS = ['note: ', 'sticky note: ', 'make a note: ', 'take a note: ', 'new note: ', 'add a note: ', 'quick note: ', 'make a sticky note: ', 'put up a sticky note: ', 'write a sticky note: ', 'sticky note saying ', 'make a sticky note that says ', 'make a sticky note saying ', 'put a sticky note on my screen that says ', 'write down: ', 'jot down: ', 'write down ', 'jot down ', 'new note '];
// Words that mean something to him elsewhere: a colour, a size, a joining word, a time, an order.
const TEXTS = ['buy milk', 'tomorrow bring cake', 'format the drive before friday', 'the door code is 4471', 'large blue vase for Anna', 'red wine and white bread', 'for the plumber, ask about the leak', 'call Tom about the big order', 'top shelf, left side', 'with love from Ben'];
const plain = (s) => String(s).toLowerCase().replace(/[.!]+$/, '').trim();

test('a note holds every word of theirs', async (t) => {
  const x = await someone(t), { store } = x.b.widgets.inside, wrong = [];
  for (const o of OPENINGS) for (const s of TEXTS) {
    if (/(?:down|note) $/.test(o) && /^(?:for|with)\b/.test(s)) continue; // "write down for the plumber" may go on otherwise
    const before = new Set(store.items.map((w) => w.id));
    const r = await x.turn(o + s), made = store.items.filter((w) => !before.has(w.id));
    if (made.length !== 1 || plain(made[0].data.text) !== s.toLowerCase()) wrong.push(`${o}${s} -> ${made.map((w) => w.data.text).join(' / ') || r.where}`);
    store.remove(...store.items.map((w) => w.id));
  }
  assert.deepEqual(wrong, []);
});

test('a note that is there gets other words, and can be taken back', async (t) => {
  const x = await someone(t);
  await x.turn('sticky note: plumber at 2');
  await x.turn('change the note to plumber at 4, bring the key');
  assert.deepEqual(x.notes(), ['Plumber at 4, bring the key']);
  await x.turn('undo that');
  assert.deepEqual(x.notes(), ['Plumber at 2']);
  await x.turn('change the note to blue');
  assert.deepEqual(x.notes(), ['Plumber at 2'], 'its look, and not its words');
});
