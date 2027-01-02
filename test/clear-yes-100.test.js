'use strict';
// A yes that counts, questions that say what it is for, and a "done" that the PC can speak against by itself: money takes a calm
// yes, "Approve all?" names how many, a save that went away without a word is looked at once, and a program's own question is told.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { whole, sleep } = require('./whole');
const calm = require('../src/main/calm-yes');

test('a yes called out again and again does not buy anything: he names the sum and asks once more', async (t) => {
  const { agent, talk } = await whole(t), answers = [], captions = [];
  talk.on('caption', (c) => c.text && captions.push(c));
  await talk.start({ voice: false });
  const ask = (q) => { const o = { q }; agent.askApproval(q).then((a) => { o.yes = a.yes; }); return answers.push(o), o; };
  const say = async (text) => { await sleep(30); await talk.submit(text, { spoken: true, during: agent.approval }); await sleep(5); };
  const buy = ask('Click “Buy now”? It is 49.90.');
  await say('Yes yes yes, do it!');
  assert.equal(buy.yes, undefined, 'the question stands');
  assert.equal(captions.at(-1).text, 'That is 49.90. Shall I buy it? Say yes, buy it.');
  assert.doesNotMatch(captions.at(-1).voice, /\byes\b/i, 'no yes of his own for the microphone');
  await say('YES!!');
  assert.equal(buy.yes, undefined);
  await say('Yes, buy it.');
  assert.equal(buy.yes, true);
  for (const plain of ['yes', 'Yes!', 'go ahead', 'yes, please']) { const o = ask('Order the pizza for €18.50?'); await say(plain); assert.equal(o.yes, true, plain); }
  const click = ask('Click “Buy now”? It is 49.90.');
  agent.answer(true, '', agent.approval.id);
  await sleep(5);
  assert.equal(click.yes, true, 'a click is a click');
  const other = ask('Delete the draft?');
  await say('yes yes yes, do it!');
  assert.equal(other.yes, true, 'where no money goes out nothing is different');
});

test('which questions are about money, and which yes is a calm one', () => {
  for (const q of ['Click “Place order”?', 'Click “Confirm”? It is $1,249.00.', 'Shall I book the table and pay the deposit?', 'Press “Jetzt kaufen”?', 'Buy the headphones for 49.90?']) assert.ok(calm.paying(q), q);
  for (const q of ['Click “Cancel order”?', 'Delete “Book club notes.docx”?', 'Reply to Dana about the book?', 'Click “Send”?', 'Put the files in order?', 'Close Word? The changes would be lost.']) assert.ok(!calm.paying(q), q);
  for (const s of ['yes yes yes', 'YES', 'do it do it do it!', 'yes!!', 'Yes! Do it!', 'please please yes']) assert.ok(calm.excited(s), s);
  for (const s of ['yes', 'Yes!', 'ok', 'OK', 'Yes! Buy it!', 'yes, please do it', 'go ahead', 'yes, go for it']) assert.ok(!calm.excited(s), s);
  assert.match(calm.onceMore('Click “Buy now”? It is $1,249.00, and not 999 as we had it.').text, /^That is \$1,249\.00\./);
  assert.match(calm.onceMore('Click “Place order”?').text, /^That costs money\. Shall I really order it\?/);
});

const { every, putIn } = require('../src/main/steps/goes-out');
const { scene, button, field, box, close } = require('./steady-scene');
const row = (name, y) => ({ type: 50007, name, x: 400, y, w: 500, h: 30 }), one = (name, y) => ({ type: 50000, name, x: 1000, y, w: 80, h: 24 });

test('“Approve all” says for how many and for how much, as far as the window tells', () => {
  const items = [one('Approve all', 20), ...[['Taxi 23.40', 100], ['Hotel 212.00', 150], ['Train 64.00', 200]].flatMap(([n, y]) => [row(n, y), one('Approve', y)])];
  assert.equal(every('Approve all', { items }), 'That is 3 at once, 299.40 together.');
  assert.equal(every('Approve all', { items, notes: [{ name: '12 claims' }] }), 'That is 12 at once.', 'some of them are out of view, so the sum is not known');
  assert.match(every('Approve all', { items, clauses: ['approve whatever has a receipt'] }), /You said: “approve whatever has a receipt”/);
  assert.equal(every('Delete all', { items: [row('Draft A', 10), row('Draft B', 60)] }), 'That is 2 at once.');
  for (const name of ['Send', 'Approve', 'Accept all cookies', 'Call Alison']) assert.equal(every(name, { items }), '', name);
});

test('what goes out with “Send” is named, and first of all what they never told him', () => {
  const said = 'Write to the headphone people, my SoundLeaf Mini, the right side is silent since yesterday.\nMy name is Sam Example';
  const put = [{ name: 'Product', text: 'SoundLeaf Mini' }, { name: 'Name', text: 'Sam Example' }, { name: 'Serial number', text: 'unknown' }];
  assert.equal(putIn('Send', put, said), 'For “Serial number” I put “unknown”, which you did not tell me. Also filled in: Product “SoundLeaf Mini”, Name “Sam Example”.');
  assert.equal(putIn('Submit', put.slice(0, 1), said), 'Filled in: Product “SoundLeaf Mini”.');
  assert.doesNotMatch(putIn('Book now', [{ name: 'Date', text: '03/01/2027' }, { name: 'Seats', text: '8' }], 'a table tomorrow for eight'), /did not tell/, 'a day and a number are said in other words');
  assert.doesNotMatch(putIn('Send', [{ name: 'Card number', text: '4111 1111' }], ''), /4111/, 'nothing secret is said aloud');
  assert.equal(putIn('Next', put, said), '');
});

test('the questions of the whole Bob say what a yes is for', async () => {
  const form = { ask: 'report the broken lamp in the hall to the house office', start: 'f', state: {}, screens: {
    f: () => ({ title: 'Report a fault - House', exe: 'housedesk', id: 9, text: 'Report a fault', items: [field('What is broken'), field('Flat number'), button('Send', (d) => { d.s.sent = { ...d.values }; d.go('ok'); })] }), ok: () => ({ title: 'Thank you - House', exe: 'housedesk', id: 9, text: 'We have your report', items: [] }),
  } };
  const r = await scene(form, ['set What is broken: lamp in the hall\nset Flat number: Z9\npress Send\ndone It is sent.', 'done It is sent.']);
  assert.match(r.asked[0], /^Click “Send”\? For “Flat number” I put “Z9”, which you did not tell me\. Also filled in: What is broken “lamp in the hall”\.$/);
});
