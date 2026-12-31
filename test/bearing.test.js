'use strict';
// What he was told matters to a wish though no word of it falls: a bad back for an office chair, no licence for a weekend away.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { Memory } = require('../src/main/memory/store');
const { weighty, ALL } = require('../src/main/memory/bearing');
const { everyone, sleep } = require('./all-parts');

const memory = (t, facts) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bearing-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const m = new Memory({ file: path.join(dir, 'memory.json') });
  facts.forEach((f) => m.add(f));
  return m;
};
const FACTS = ['I am vegetarian', 'I have a bad back', 'I don’t drive', 'My biology exam is on January 14', 'Priya is my boss', 'Priya likes short mails with bullet points', 'My wife is called Elena', 'Elena loves orchids', 'I’m colour-blind', 'I drink tea, not coffee', 'I have a Pixel 9'];

test('a wish to plan, to choose or to buy has all of it, a deed on the PC none', (t) => {
  const m = memory(t, FACTS), of = (s) => m.along(s).facts.map((f) => f.text);
  for (const [wish, fact] of [
    ['which office chair should I buy', 'I have a bad back'], ['plan a menu for eight guests', 'I am vegetarian'], ['plan a weekend in Cape Breton', 'I don’t drive'], ['make me a study plan for the next two weeks', 'My biology exam is on January 14'], ['order flowers for my wife', 'Elena loves orchids'],
    ['pick a paint colour for the hallway', 'I’m colour-blind'], ['where to stay in Lisbon', 'I don’t drive'], ['tell my boss the numbers are ready', 'Priya likes short mails with bullet points'], ['how do I turn off notifications on my phone', 'I have a Pixel 9'], ['make a chart with red and green bars', 'I’m colour-blind'],
  ]) assert.ok(of(wish).includes(fact), `${wish}: ${of(wish)}`);
  for (const mere of ['close the window', 'make the title bigger', 'scroll down', 'rename this folder to March', 'copy the second paragraph', 'summarize this page', 'order the rows by date', 'find and replace colour with color', 'translate this into French', 'write a poem about the sea', 'what is the capital of Portugal', 'get rid of that line', 'pick the third one']) {
    assert.equal(weighty(mere), false, mere);
    assert.equal(m.along(mere).whole, false, mere);
  }
  assert.match(m.words(m.along('plan a menu for eight guests').facts, m.along('plan a menu for eight guests')), /leave the rest unsaid/);
  assert.doesNotMatch(m.words(m.along('close the window').facts), /unsaid/);
});

test('a website’s helper gets only what the job is about', (t) => {
  const m = memory(t, FACTS);
  assert.deepEqual(m.along('order flowers for my wife', { narrow: true }).facts.map((f) => f.text).sort(), m.choose('order flowers for my wife').map((f) => f.text).sort());
  assert.deepEqual(m.along('find an office chair', { narrow: true }).facts, []);
});

test('what is private goes to the kitchen and nowhere else', (t) => {
  const m = memory(t, ['My son Leo is allergic to peanuts', 'I take blood pressure pills', 'I live in Halifax']), of = (s) => m.along(s).facts.map((f) => f.text);
  assert.ok(of('put together a menu for the party').some((f) => /peanuts/.test(f)));
  for (const s of ['which laptop should I buy', 'plan a weekend in Montreal', 'write my cover letter']) assert.deepEqual(of(s), ['I live in Halifax'], s);
});

test('with very much in it, it stays short, and what matters most comes first', (t) => {
  const m = memory(t, []);
  for (let i = 0; i < 80; i++) m.items.push({ id: 100 + i, text: `The meeting room number ${i} has a table with ${i} chairs`, at: i, by: 'you' });
  m.items.unshift({ id: 1, text: 'I am vegetarian', at: 0, by: 'you' }, { id: 2, text: 'I don’t drive', at: 0, by: 'you' });
  const got = m.along('plan a weekend for us');
  assert.ok(m.words(got.facts).length < ALL + 60);
  assert.deepEqual(got.facts.slice(0, 2).map((f) => f.id).sort(), [1, 2]);
});

test('once in a conversation, in both lanes, and for those who work beside him', async (t) => {
  const b = await everyone(t, { real: true });
  const { memory: m } = b.ctx.parts.memory;
  m.add('I have a bad back');
  assert.match(b.talk.chat.lore('which office chair should I buy'), /bad back/);
  assert.match(b.talk.jobs.givenTo({ text: 'compare five office chairs', kind: 'think', after: [] }), /bad back/);
  assert.equal(b.talk.jobs.givenTo({ text: 'find an office chair', kind: 'web', after: [] }), '');
  assert.equal(b.talk.jobs.givenTo({ text: 'sum up the file', kind: 'think', after: [] }), '');
  m.wanted = () => false;
  assert.doesNotMatch(b.talk.jobs.givenTo({ text: 'compare five office chairs', kind: 'think', after: [] }), /bad back/);
  await sleep(10);
});
