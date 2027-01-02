'use strict';
// Notes and lists by what they are called, from the examination of Bob 10: what they say is read out here, more goes to the end
// of the right one, entries are counted as the card shows them, and whoever answers is told what stands there.
require('./own-home');
const test = require('node:test'), assert = require('node:assert/strict');
const { notesOf, reads, addsTo, places, stays, told } = require('../src/main/widgets/by-name');
const { day } = require('./helpful-rig');

const note = (id, title, text) => ({ id, kind: 'note', title, data: { text } });
const NOTES = [note('b', 'Boiler', 'pressure should be 1.4 bar, serviceman comes every November'), note('h', 'Holiday ideas', 'Lisbon, Crete'), note('w', 'Note', 'Wifi in the garden house is weak'), note('p', 'Pancakes', 'Grandma’s way, thin.')];

test('a note is found by its name, or by what it says', () => {
  for (const [t, id] of [['What was it again that I wrote down about the boiler?', 'b'], ['what did I note about the holiday', 'h'], ['read me my boiler note', 'b'], ['what does my pancake note say?', 'p'], ['do I have a note about the wifi?', 'w'], ['show me the note about the garden house', 'w'], ['what’s in my boiler note', 'b'], ['What did I write down about the serviceman?', 'b']]) assert.equal(reads(t.replace('’', "'"), NOTES)?.id, id, t);
  for (const t of ['what did I write to Karl?', 'what is a boiler', 'the boiler note', 'read me my mail', 'what did I write', 'do I have a note about the dentist?', 'what are notes on a piano']) assert.equal(reads(t, NOTES), null, t);
  assert.equal(notesOf('holiday', [...NOTES, note('x', 'Holiday pay', '')]).length, 2);
});

test('more for a note goes to that note and keeps what stood there', () => {
  for (const [t, id, text] of [['Add to my pancake note: 250 grams of flour, 3 eggs', 'p', '250 grams of flour, 3 eggs'], ['put Porto on my holiday ideas note', 'h', 'Porto'], ['write in the boiler note that Karl called', 'b', 'Karl called'], ['In my pancake note write: 4 minutes each side', 'p', '4 minutes each side']]) {
    const r = addsTo(t, NOTES);
    assert.deepEqual([r?.id, r?.text], [id, text], t);
  }
  for (const t of ['add a line to the boiler note', 'add this to my pancake note', 'write a note that Karl called', 'add milk to my shopping list', 'put a note on the fridge', 'add Kim to the dentist note']) assert.equal(addsTo(t, NOTES), null, t);
});

test('entries are counted in the order of the card', () => {
  for (const [t, want] of [['number three', [2]], ['the last one', [5]], ['the last two', [4, 5]], ['the second last one', [4]], ['the first three', [0, 1, 2]], ['item 2', [1]], ['the 4th', [3]], ['number nine', null], ['the cake', null], ['the last of the cake', null]]) assert.deepEqual(places(t, 6), want, t);
});

test('what was taken off by mistake goes back, and nothing else does', () => {
  const off = { names: ['Oat milk'] };
  for (const t of ['Oops, no, the milk has to stay on there.', 'no, leave the oat milk on it', 'put the milk back on the list', 'the milk should stay', 'wait, keep the milk on the list']) assert.deepEqual(stays(t, off), ['Oat milk'], t);
  for (const t of ['the butter has to stay on there', 'the milk is cold', 'leave it', 'stay', 'the meeting has to stay on Monday', 'put it back on the list']) assert.equal(stays(t, off), null, t);
});

test('whoever answers hears what stands in them, and only when it is spoken of', () => {
  assert.match(told('how many bars did I write for the boiler', NOTES), /note "Boiler": "pressure should be 1\.4 bar/);
  assert.match(told('when does the serviceman come?', NOTES), /1\.4 bar/);
  assert.match(told('what are my notes', NOTES), /"Holiday ideas".*"Wifi in the garden house/);
  assert.ok(!/Lisbon/.test(told('what are my notes', NOTES)));
  for (const t of ['open Word', 'what’s the weather', 'write to the serviceman of the other firm']) assert.equal(told(t, NOTES), '', t);
});

test('the whole way: read, add, cross off and put back, without the model', async (t) => {
  const b = await day(t), { store } = b.ctx.parts.widgets.inside, items = () => store.items.find((w) => w.kind === 'list').data.items.map((i) => `${i.text}${i.done ? '!' : ''}`);
  store.add({ kind: 'note', title: 'Boiler', data: { text: '1.4 bar' } });
  store.add({ kind: 'list', title: 'Saturday', data: { items: ['vacuum', 'return library books', 'repair bike', 'bake cake', 'buy stamps', 'phone Uncle Theo'] } });
  const say = async (s) => { const r = await b.tell(s); return r.said.join(' '); };
  assert.match(await say('What was it again that I wrote down about the boiler?'), /Boiler.*1\.4 bar/);
  await say('Add to my boiler note: Karl comes in May');
  assert.equal(store.items.find((w) => w.kind === 'note').data.text, '1.4 bar\nKarl comes in May');
  await say('On my Saturday list, cross off number three and the last one');
  assert.deepEqual(items(), ['vacuum', 'return library books', 'repair bike!', 'bake cake', 'buy stamps', 'phone Uncle Theo!']);
  await say('on the saturday list remove the cake');
  assert.ok(!items().includes('bake cake'));
  await say('Oops, no, the cake has to stay on there.');
  assert.ok(items().includes('bake cake'));
});
