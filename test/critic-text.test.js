'use strict';
// What the PC finds in a text and in a sheet by itself: that costs nothing, so it has to be right, and it must not nag about
// a text that is good.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const text = require('../src/main/critic/measures/text');
const critic = require('../src/main/critic');
const { example } = require('../src/main/doctor/example');
const { BOX, DULL, LETTER } = require('./critic-cases');

const of = (request, source, more) => text.measure({ request, source, ...more }), has = (list, re, grave) => list.some((f) => re.test(`${f.at}: ${f.what}`) && (grave === undefined || f.grave === grave));

test('a good text gets no findings that matter', () => {
  for (const [wish, words] of [['write an essay on phones at school', BOX], ['write a letter to my landlord about the broken heating', LETTER], ['write a story about a phone', BOX]]) {
    const found = of(wish, words);
    assert.deepEqual(found.filter((f) => f.grave), [], wish);
    assert.ok(found.length <= 1, `${wish}: ${JSON.stringify(found)}`);
  }
});

test('a dull one gets what an editor would mark', () => {
  const found = of('write an essay on social media and teenagers', DULL);
  assert.ok(has(found, /stock phrases/, true));
  assert.ok(has(found, /Studies show.*without saying who/));
  assert.ok(has(found, /words of padding|do not say who does it/));
  assert.ok(critic.measure({ kind: 'text', request: 'an essay', made: { words: DULL }, source: DULL }).score < critic.measure({ kind: 'text', request: 'an essay', made: { words: BOX }, source: BOX }).score - 2);
});

test('the length is that which was asked for', () => {
  const n = text.wordsOf(BOX).length;
  assert.ok(n > 280 && n < 330, String(n));
  for (const wish of ['write a 300-word essay', 'an essay of about 310 words', 'under 400 words, please: an essay', 'an essay of between 250 and 350 words', 'write at least 200 words', 'an essay', 'write a one-page essay']) assert.ok(!has(of(wish, BOX), /the length/), wish);
  assert.ok(has(of('write a 500-word essay', BOX), /the length: \d+ words, and “500-word”/, true));
  assert.ok(has(of('write an essay, no more than 200 words', BOX), /the length/, true));
  assert.ok(has(of('write a three page essay', BOX), /the length/, true));
  assert.ok(has(of('a five-paragraph essay on phones', BOX.split('\n\n').slice(0, 3).join('\n\n')), /3 paragraphs, and 5/));
  assert.equal(text.lengthOf('summarize the 20 page report that I sent'), null, 'the length of what is given is not that of what is wanted');
});

test('figures that can not both be right', () => {
  assert.ok(has(of('a report', 'Sales rose from 40 to 50 units, an increase of 20 percent.'), /is 25 percent, not 20/, true));
  for (const s of ['The price fell from $80 to $60, a drop of 20 percent.', 'It went up from 40 to 50 (a 20% increase).', 'Visitors fell by 30%, from 200 to 150.']) assert.ok(has(of('a report', s), /percent, not/, true), s);
  for (const s of ['The price fell from $80 to $60, a drop of 25 percent.', 'The share rose from 20% to 30%, an increase of 10 percent.', 'It fell by a quarter, from 200 to 150.', 'We drove from 8 to 10, and 40 percent of us slept.']) assert.ok(!has(of('a report', s), /percent, not/), s);
  assert.ok(!has(of('a report', 'Sales rose from 40 to 50 units, an increase of 25 percent.'), /percent, not/));
  assert.ok(has(of('a report', 'We sold 12 lamps, 15 desks and 9 chairs, a total of 41 pieces.'), /come to 36, not 41/, true));
  assert.ok(!has(of('a report', 'We sold 12 lamps, 15 desks and 9 chairs, a total of 36 pieces.'), /come to/));
  assert.ok(has(of('a report', 'The mill was built in 1887. It ground flour for a century. The mill was built in 1889 by two brothers.'), /further up it says 1887/, true));
  assert.ok(has(of('a report', 'The money is split like this: 50% for rent, 30% for food and 40% for the rest.'), /120 percent/, true));
  assert.ok(has(of('an essay', 'There are three reasons for this. First, it is cheap. Second, it is quick.'), /2 follow/));
  assert.ok(!has(of('an essay', 'There are three reasons for this. First, it is cheap. Second, it is quick. Finally, it is fun.'), /follow/));
});

test('claims, gaps and sources', () => {
  assert.ok(has(of('an essay', 'Experts agree that this is bad for children.'), /without saying who/));
  assert.ok(!has(of('an essay', 'A 2019 study by the University of Leeds shows that this is bad for children.'), /without saying who/));
  assert.ok(!has(of('an essay', 'Studies show that this is bad (Miller, 2019).'), /without saying who/));
  assert.ok(has(of('a letter', 'Dear [Name],\n\nthank you for [insert date].\n\nKind regards,\n[Your name]\n[Address]\n[Phone]'), /5 gaps/));
  assert.ok(!has(of('an essay', 'It says so in the report [1] and on [the page](https://example.com).'), /gap/));
  assert.ok(has(of('an essay with sources', BOX), /sources were asked for/, true));
});

test('repeated words, openings and sentences of one length', () => {
  assert.ok(has(of('an essay', 'We walked home. We were tired. We saw a fox. It looked at us.'), /3 sentences in a row begin with “We”/));
  const important = 'It is an important day with an important meeting. The important guests know the important rules. Nothing is as important as an important plan. ';
  assert.ok(has(of('an essay', important), /“important”: stands there 6 times/));
  assert.ok(!has(of('an essay on important inventions', important), /stands there/), 'what it is about may come back');
  assert.ok(has(of('an essay', 'The small red fox went home over the hill today. The old brown dog ran down along the road again. My good friend Tim sat there under a tree. Our new neighbor called out from behind the fence. One tall man stood here by the open gate. Two young girls came by with a big basket. Some white geese flew up over the dark lake. That last bus drove off into the cold night.'), /the rhythm/));
});

test('for whom it is written, and by whom', () => {
  const hard = 'The implementation of comprehensive environmental regulations necessitates extraordinary administrative coordination between governmental institutions. '.repeat(1) + 'Considerable organizational responsibilities consequently accumulate, particularly regarding interdepartmental communication and documentation. '.repeat(1) + 'Municipal representatives simultaneously encounter unprecedented infrastructural complications, notwithstanding substantial financial contributions from international organizations. '.repeat(1) + 'Appropriate prioritization of environmental considerations therefore constitutes a fundamental prerequisite for sustainable development, and continuous evaluation of all administrative procedures remains indispensable for every participating organization within the municipality and its surrounding agricultural territories.';
  assert.ok(has(of('explain the rules in simple words for my 10-year-old', `${hard} ${hard}`), /reads like grade \d+, and it is for/, true));
  const like = text.manner("I don't think so. It's a mess, and we've got no time. I'd rather go home now. She can't come. They won't mind if we're late, and it doesn't matter. That's how it is here. ".repeat(4));
  assert.ok(has(of('write my essay', BOX.replace(/n’t/g, ' not'), { voice: { ...like, short: 9 } }), /the tone/), 'they write “don’t”, this does not');
  assert.ok(!has(of('write my essay', BOX, { voice: text.manner(BOX) }), /the tone/));
  assert.match(text.described(like), /“don’t” and “it’s”/);
});

test('other languages are only looked at from outside', () => {
  const german = 'Sehr geehrte Frau Hartmann,\n\nseit zwei Wochen ist die Heizung kaputt, und niemand kommt. Es ist wichtig, dass bald etwas geschieht, denn es ist sehr kalt.\n\nMit freundlichen Grüßen\n[Name]';
  const found = of('schreibe einen Brief an meine Vermieterin', german);
  assert.ok(found.every((f) => /gap|length|form|beginning|end/.test(`${f.at} ${f.what}`)), JSON.stringify(found));
  assert.doesNotThrow(() => of('', '') && of('x', '   ') && of('x', '# ') && of('x', '| a | b |\n|---|---|\n| 1 | 2 |'));
});

test('a sheet is looked at by the doctor', () => {
  const { findings, score } = critic.measure({ kind: 'sheet', request: 'a plan for the quarter', made: { bytes: example().data } });
  assert.ok(findings.some((f) => /sum that stops too early/.test(f.what) && f.grave && f.fix));
  assert.ok(score < 5);
  assert.ok(critic.measure({ kind: 'sheet', made: { bytes: Buffer.from('no sheet') } }).findings[0].grave);
  assert.deepEqual(critic.measure({ kind: 'sheet', made: { files: [] } }).findings, []);
});

test('a measure that breaks finds nothing, and one that takes its time is waited for', async () => {
  critic.MEASURES.set('broken', { measure: () => { throw new Error('no'); } });
  critic.MEASURES.set('slow', { measure: async () => [{ what: 'too loud', grave: true }] });
  try {
    assert.deepEqual(critic.measure({ kind: 'broken' }), { findings: [], score: 10 });
    assert.equal((await critic.measure({ kind: 'slow' })).score, 7.5);
  } finally { critic.MEASURES.delete('broken'); critic.MEASURES.delete('slow'); }
});
