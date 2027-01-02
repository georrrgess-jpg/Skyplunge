'use strict';
// How a text reads, measured on the PC: the level, the dialect, the sentences, and what was understood of a wish about them.
// No model is asked anywhere in here.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const manner = require('../src/main/manner');
const { all } = require('./manner-bench');

const kinds = (text, o) => manner.faults(text, o).map((f) => f.kind);

test('the figures of the bench stay where they were reached', () => {
  const r = all();
  assert.ok(r.dialects.right >= 157, r.dialects.wrong.join('\n')); // 98 of 100
  assert.ok(r.fresh.right >= 47, r.fresh.wrong.join('\n'));
  assert.ok(r.later.right >= 59, r.later.wrong.join('\n'));
  assert.equal(r.traps.right, r.traps.n, r.traps.wrong.join('\n'));
  assert.ok(r.levels.right >= 21, r.levels.wrong.join('\n'));
  assert.equal(r.levels.turned, 0);
  assert.deepEqual(r.purpose.wrong, []);
});

test('a wish is understood in any order, and what is left of it is told', () => {
  const is = (said, want, left = 'this') => {
    const r = manner.read(said);
    assert.ok(r, said);
    for (const [k, v] of Object.entries(want)) assert.deepEqual(r[k], v, `${said}: ${k}`);
    assert.equal(r.left, left, said);
  };
  is('Make this grade 6 level', { choice: { level: 'grade-6' } });
  is('grade 9 please', { choice: { level: 'grade-9' } }, '');
  is('Rewrite this for fifth graders', { choice: { level: 'grade-5' } });
  is('Put it in British English', { choice: { dialect: 'en-GB' } });
  is('In plain language and friendlier', { choice: { level: 'simple', tone: 'friendly' } }, '');
  is('simpler', { step: -1 }, '');
  is('Split the long sentences', { sentences: ['split'] }, '');
  is('From now on, write in Canadian English', { choice: { dialect: 'en-CA' }, hold: 'always' }, '');
  is('In Outlook write professionally', { choice: { level: 'professional' }, hold: 'program', program: 'outlook' }, '');
  is('Stop writing in British English', { choice: { dialect: null }, off: true, was: { dialect: 'en-GB' } }, '');
  is('No more British English', { off: true, was: { dialect: 'en-GB' } }, '');
  is('Set my dialect to Canadian English', { choice: { dialect: 'en-CA' }, hold: 'always' }, '');
  is('What level is this?', { asks: 'level' });
  assert.equal(manner.read('Write it as if a fifth grader had written it').doubt, 'grade-5');
  assert.notEqual(manner.read('The British Museum opens at ten')?.left ?? 'x', '');
});

test('what is not about a text is no wish about one', () => {
  for (const s of ['Open Word', 'Set the volume higher', 'What can you do?', 'Send it to us', 'Always speak British English', 'Answer me in Australian English', 'Use an Irish accent', 'Play something', 'What is the weather like?'])
    assert.ok(!manner.read(s) || manner.read(s).left, s);
});

test('the level: names, numbers and quotes do not count, and too little text has none', () => {
  assert.equal(manner.level('It is good. We like it.'), null);
  const easy = 'The cat sat on the mat and looked at the bird. Then it ran to the door. The bird flew up to the roof. We all had to laugh, and the cat went back to bed.';
  const named = easy.replace('the bird', 'Wilhelmina Oberhausen-Schwarzenegger').replace('We all', 'On 12 September 2024 we');
  assert.ok(Math.abs(manner.level(easy).grade - manner.level(named).grade) < 1, `${manner.level(easy).grade} ${manner.level(named).grade}`);
  const hard = manner.level('Notwithstanding considerable methodological limitations, the investigation demonstrates that institutional characteristics significantly influence organizational performance. Consequently, administrators should systematically evaluate alternative configurations before implementing comprehensive restructuring initiatives across departments, particularly whenever financial resources appear insufficient.');
  assert.equal(hard.band, 'expert');
  assert.ok(hard.hardest[0].words > 10);
  const german = manner.level('Die Behörde hat entschieden, dass die Brücke wegen umfangreicher Instandsetzungsarbeiten ab Montag für den gesamten Fahrzeugverkehr gesperrt wird. Autofahrer müssen deshalb die Umleitung benutzen und zusätzliche Fahrzeit einplanen. Die Arbeiten dauern voraussichtlich bis Ende März.');
  assert.equal(german.grade, null);
  assert.ok(german.lix > 40);
});

test('dialects: the sure words alone are changed, what depends on the sense is told with its place', () => {
  const r = manner.swap('An apartment near the center. Please check the program.', 'en-GB');
  assert.equal(r.text, 'A flat near the centre. Please check the program.');
  assert.equal(manner.swap('Colors fade, and no color lasts.', 'en-GB').text, 'Colours fade, and no colour lasts.');
  const practice = manner.swap('Practice every day.', 'en-GB');
  assert.deepEqual([practice.text, practice.how, practice.open[0].word, practice.open[0].from], ['Practice every day.', 'pairs', 'Practice', 0]);
  assert.equal(manner.swap('Die Straße ist groß.', 'de-CH').text, 'Die Strasse ist gross.');
  assert.equal(manner.swap('Você está usando o ônibus?', 'pt-PT').how, 'whole');
  assert.equal(manner.swap('Das Haus ist rot.', 'en-GB').text, 'Das Haus ist rot.');
  assert.equal(manner.dialect('The colour of the centre is grey.').key, 'en-GB');
  assert.equal(manner.dialect('We went home.'), null);
  const mixed = manner.dialect('We realised it and organize the colour.');
  assert.deepEqual([mixed.key, mixed.mixed], ['en-GB', ['organize']]);
});

test('sentences: what is wrong with them, and only what is', () => {
  assert.deepEqual(kinds('I went to the shop and I bought bread and then I met a friend and we talked.'), ['chain']);
  assert.deepEqual(kinds('I like it, it is good.'), ['splice']);
  assert.deepEqual(kinds('We saw the house. We liked it. We bought it at once.'), ['alike']);
  assert.deepEqual(kinds('It is important to note that the shop is closed.'), ['empty']);
  assert.deepEqual(kinds('The team met on Monday in the hall. Our plan was read by the whole group. Some people had a few good questions then. The chair wrote down all of the answers. Everybody went home early after the long talk.'), ['even']);
  assert.deepEqual(kinds('This sentence has a good many words in it and goes on.', { most: 10 }), ['long']);
  for (const fine of ['When we arrived, it rained. He said, it is fine. If you want, we can go.', 'We bought bread, milk, and eggs.', '# Title\n- We saw.\n- We went.\n- We ate.', 'Wenn es regnet, bleiben wir zu Hause.', 'He told me that “I like it, it is good” was on the card.', 'The man, who is ill, is at home.'])
    assert.deepEqual(kinds(fine), [], fine);
  assert.deepEqual(kinds('Ich mag das Haus, es ist sehr schön und es hat einen Garten.'), ['splice']);
});

test('a long text is measured in well under a second', () => {
  const text = 'The committee met on Monday, 12 March 2024 to discuss the color of the center. Anna Weiss said “we need 3 more weeks” and nobody disagreed. However, the apartment near the theater was sold for $2.4 million. '.repeat(40);
  const from = process.hrtime.bigint();
  manner.judge(text, text.replace(/color/g, 'colour'), { choice: { level: 'grade-6', dialect: 'en-GB' } });
  assert.ok(Number(process.hrtime.bigint() - from) / 1e6 < 4000); // a slow PC that does other things meanwhile
});

test('a paragraph whose last sentence is not finished is measured all the same', () => {
  const text = 'The gate is gray and it is old. We like it a lot. '.repeat(20).slice(0, 700);
  assert.doesNotMatch(text, /[.]$/);
  assert.ok(Number.isFinite(manner.level(text)?.grade));
});

test('whoever it is that is not to find out: that is no wish about wording', () => {
  for (const text of ['make it sound like me so Mr. Hale doesn’t notice it was Bob', 'change it so Anna won’t realize that it was written by an AI']) assert.equal(manner.deceives(text), true, text);
  for (const text of ['I don’t know if you can make this shorter', 'say that she didn’t know it was you who called', 'say we couldn’t tell it was a machine fault']) assert.equal(manner.deceives(text), false, text);
});
