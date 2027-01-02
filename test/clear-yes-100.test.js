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
