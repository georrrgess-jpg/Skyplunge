'use strict';
// A new text held against the old one and against what was wished: what is wrong is found and named for the model, what the
// PC can put right is put right, and only what was measured is told. Scripted texts stand in for the answers of a model.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const manner = require('../src/main/manner');
const pairs = require('./corpus/manner-facts.json'), { texts } = require('./corpus/manner-change.json');

const whats = (was, is, o) => [...new Set(manner.judge(was, is, o).map((b) => b.what))];
const HARD = 'The municipal administration has determined that, owing to the extraordinarily low temperatures anticipated for the forthcoming week, the public swimming facility on Harbor Street will remain inaccessible to visitors until Monday, January 12. Individuals who have previously purchased admission tickets may obtain reimbursement at the principal entrance, provided that they present the original receipt.';
const EASY = 'The town will keep the pool on Harbor Street closed until Monday, January 12. It will be very cold next week. Did you already buy a ticket? You can get your money back at the main door. Please bring your receipt.';

test('a wrong fact is found, and the same fact in other words is none', () => {
  const missed = [...pairs.bad, ...pairs.laterBad].filter(([a, b]) => !manner.facts(a, b).length), wrong = [...pairs.good, ...pairs.laterGood].filter(([a, b]) => manner.facts(a, b).length);
  assert.deepEqual(missed, []);
  assert.deepEqual(wrong, []);
  const [f] = manner.facts('The meeting is at 3 pm on Friday.', 'On Friday we meet at 4 pm.');
  assert.deepEqual([f.kind, f.at, f.in], ['time', 21, 18]);
  assert.deepEqual(manner.facts('We have 3 dogs. They bark.', 'We have dogs.', { less: true }), []);
  assert.equal(manner.facts('We have 3 dogs. They bark.', 'We have 4 dogs.', { less: true }).length, 1, 'shorter never means changed');
});

test('the level that was wished is held against the one that is there', () => {
  assert.deepEqual(whats(HARD, EASY, { choice: { level: 'grade-6' } }), []);
  const [bad] = manner.judge(HARD, HARD, { choice: { level: 'grade-6' } });
  assert.equal(bad.what, 'level');
  assert.match(bad.say, /^It reads at grade \d+(?:\.\d)?; grade 6 is wanted\. Hardest: “/);
  assert.deepEqual(whats(EASY, EASY, { choice: { level: 'simple' } }), [], 'easier than wanted is never mended');
  assert.ok(whats(HARD, HARD, { step: -1 }).includes('level'));
  assert.ok(!whats(HARD, EASY, { step: -1 }).includes('level'));
  assert.ok(whats(HARD, `${HARD} We can't do a lot of stuff here.`, { choice: { level: 'academic' }, free: true }).includes('level'), 'too loose for a paper');
});

test('dialect, length and paragraphs', () => {
  assert.match(manner.judge('The color is gray.', 'The colour is gray.', { choice: { dialect: 'en-GB' } })[0].say, /Not British English: “gray”/);
  assert.deepEqual(whats('The color is gray.', 'The colour is grey.', { choice: { dialect: 'en-GB' } }), []);
  assert.ok(whats(HARD, HARD, { choice: { length: 'shorter' } }).includes('length'));
  assert.ok(!whats(HARD, EASY, { choice: { length: 'shorter' } }).includes('length'));
  const two = `${EASY}\n\nThe hall stays open. You can play there from nine to six.`;
  assert.deepEqual(whats(two, two.replace('\n\n', ' ')), ['paragraphs']);
  assert.deepEqual(whats('Kannst du bitte morgen kommen?', 'Can you please come tomorrow?'), []);
});

test('how much was changed: twelve examples written by hand lie on the right side', () => {
  for (const t of texts) for (const how of ['lightly', 'clearly', 'wholly']) assert.ok(!whats(t.was, t[how], { choice: { change: how } }).includes('change'), `${how}: ${t[how].slice(0, 40)}`);
  for (const t of texts) {
    assert.ok(whats(t.was, t.wholly, { choice: { change: 'lightly' } }).includes('change'));
    assert.ok(whats(t.was, t.lightly, { choice: { change: 'clearly' } }).includes('change'));
    assert.ok(whats(t.was, t.lightly, { choice: { change: 'wholly' } }).includes('change'));
  }
});

test('sentences count when they were the wish, or when the new text is clearly worse', () => {
  const chain = 'I went to the shop and I bought bread and then I met a friend and we talked for an hour.';
  assert.deepEqual(whats(chain, chain), []);
  assert.ok(whats(chain, chain, { sentences: ['split'] }).includes('sentences'));
  assert.deepEqual(whats(chain, 'I went to the shop and bought bread. Then I met a friend. We talked for an hour.', { sentences: 'split' }), []);
  const worse = 'I like the house, it is big. It is important to note that the garden is big, it is green. We can pay, it is cheap.';
  assert.ok(whats('The house is big and I like it. The garden is big and green. It is cheap, so we can pay.', worse).includes('sentences'));
});

test('what the PC puts right: remarks, quotes, code, links, dialect, paragraphs', () => {
  const r = manner.restore('He said “the color is gray” at the World Trade Center. It was our favourite colour.', 'Sure! Here is a friendlier version:\n\nAt the World Trade Centre he said “the colour is grey”. It was our favorite color.\n\nLet me know if you would like another version.');
  assert.equal(r.text, 'At the World Trade Center he said “the color is gray”. It was our favourite colour.');
  assert.deepEqual(r.did, ['remarks', 'quotes', 'names', 'dialect']);
  assert.equal(manner.restore('Run `npm test` first.', 'First, run `npm tests`.').text, 'First, run `npm test`.');
  assert.equal(manner.restore('See https://example.com/a for it.', 'It is at https://example.com/b.').text.includes('example.com/a'), true);
  assert.equal(manner.restore('One here.\n\nTwo there.\n\nThree too.', 'One is here.\nTwo is there.\nThree as well.').text, 'One is here.\n\nTwo is there.\n\nThree as well.');
  assert.equal(manner.restore('We organize the colour.', 'We organize the color well.').text, 'We organize the colour well.', '-ize is right in Britain too');
  assert.equal(manner.restore('The color faded.', 'The color has faded.', { choice: { dialect: 'en-GB' } }).text, 'The colour has faded.');
  const own = 'Here is my plan:\n\nWe meet at nine.';
  assert.equal(manner.restore(own, own).text, own, 'what was theirs is no remark');
  assert.equal(manner.restore('Let me know if you can come.', 'Do let me know whether you can make it.').text, 'Do let me know whether you can make it.');
});

test('the lines for the model are short, and there are none when nothing was chosen', () => {
  assert.equal(manner.brief({}), '');
  assert.equal(manner.brief({}, { text: 'We went home.' }), '');
  assert.equal(manner.brief({}, { text: 'The colour faded.' }), 'It is in British spelling. Keep that.');
  const all = manner.brief({ level: 'grade-6', dialect: 'en-GB', tone: 'friendly' }, { text: 'He paid the check and said “it is late” to us.', sentences: ['short'] });
  assert.match(all, /^For readers of grade 6: .+\nIn British English: .+ Mind the sense of: check\.\nWarm and friendly\.\nShort sentences, one idea each\.\nQuotes, code and citations stay letter for letter\.$/);
  assert.ok(all.length <= 330, String(all.length));
  for (const l of manner.LEVELS) assert.ok(manner.brief({ level: l.key, dialect: 'en-GB' }).length <= 260, l.key);
  assert.doesNotMatch(manner.LEVELS.map((l) => manner.brief({ level: l.key })).join(' '), /student|detector|as if|human/i, 'a grade is for readers');
});

test('he tells what was measured, and nothing when nobody can tell', () => {
  assert.deepEqual(manner.tells({ level: 'grade-6' }, HARD, HARD), { said: 'This is as close as I got: about grade 20. Its sentences are still long.', met: false });
  assert.equal(manner.tells({ level: 'grade-6' }, HARD, EASY).met, true);
  const is = manner.swap('The color of the center is gray.', 'en-GB').text;
  assert.deepEqual(manner.tells({ dialect: 'en-GB' }, 'The color of the center is gray.', is), { said: 'It’s in British English now: 3 words changed.', met: true });
  assert.equal(manner.tells({ dialect: 'en-GB' }, 'The color is gray.', 'The colour is gray.').met, false);
  assert.deepEqual(manner.tells({ tone: 'friendly' }, HARD, EASY), { said: '', met: null });
  assert.deepEqual(manner.tells({ level: 'grade-6' }, 'Hello there.', 'Hi there.'), { said: '', met: null });
});

test('the model is told each thing once, and a text that is easy already is not sent back to be made easier still', () => {
  const list = manner.judge(HARD, HARD, { choice: { change: 'lightly' }, step: -1 }), said = list.map((b) => b.say).join(' ');
  assert.equal(said.split('Hardest:').length, 2, said);
  assert.match(said, /before at [\d.]+; about [\d.]+ is wanted/);
  const easy = 'The pool is shut. It is too cold. Come back on Monday. You can get your money back at the door. Bring your ticket with you. We will open at ten. The cafe is open all week, and you can sit there for free.';
  assert.deepEqual(manner.judge(easy, easy.replace('too cold', 'very cold'), { step: -1 }).filter((b) => b.what === 'level'), []);
  assert.match(manner.judge(easy, HARD, { step: -1 }).map((b) => b.say).join(' '), /no more than that is wanted/);
});
