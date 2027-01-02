'use strict';
// What an examiner of the wording found, one test for each kind of fault: a fact that changed unnoticed, a good answer
// that was sent back, and a way to ask that Bob did not take for a wish about the text. The cases it came from are said to the
// whole Bob by test/wording-exam.js.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const manner = require('../src/main/manner');
const { understand } = require('../src/main/text/wishes');

const caught = (kind, ...pairs) => { for (const [was, is] of pairs) assert.ok(manner.facts(was, is).some((f) => f.kind === kind), `not noticed: ${was} => ${is}`); };
const fine = (...pairs) => { for (const [was, is] of pairs) assert.deepEqual(manner.facts(was, is).map((f) => `${f.kind} ${f.was} > ${f.is}`), [], `${was} => ${is}`); };

test('who did it to whom, and who said it', () => {
  caught('name', ['Mara Lind sued Jonas Falk in 2021.', 'In 2021 Jonas Falk sued Mara Lind.'], ['Jonas said, "I am leaving." Mara said, "I am staying."', 'Mara said, "I am leaving." Jonas said, "I am staying."'], ['Mara was called by Jonas on Monday.', 'Mara called Jonas on Monday.']);
  fine(['Mara called Jonas on Monday.', 'Jonas was called by Mara on Monday.'], ['Mara called Jonas on Monday.', 'On Monday, Jonas got a call from Mara.'], ['Mara sent the letter to Jonas.', 'Jonas received the letter that Mara sent.'], ['Mara and Jonas met Petra in Oslo.', 'Petra met Jonas and Mara in Oslo.'], ['"It works," said Mara Lind.', 'According to Mara Lind, "It works."']);
});
test('at least is not at most, and a limit does not fall away', () => {
  caught('number', ['No more than 8 guests are allowed.', 'At least 8 guests are allowed.'], ['You need a minimum of 2 years of work.', 'You need 2 years of work.'], ['Do not take more than 2 pills.', 'Take at least 2 pills.'], ['You must not bring more than 2 bags.', 'You must bring more than 2 bags.'], ['It was significant (p < 0.05).', 'It was significant (p > 0.05).']);
  fine(['Up to 12 people fit into the boat.', 'The boat has room for 12 people.'], ['It takes at least 3 days.', 'It takes three days or more.'], ['No more than 8 guests are allowed.', 'Up to 8 guests are allowed.'], ['You must not bring more than 2 bags.', 'You may bring up to 2 bags.'], ['We need no fewer than 6 chairs.', 'We need at least 6 chairs.'], ['At most 5 files can be sent.', 'You can send no more than five files.'], ['Wir haben mindestens 20 Gäste erwartet.', 'Erwartet haben wir 20 Gäste oder mehr.']);
});
test('a rank, a share, a version and a way from here to there', () => {
  assert.ok(manner.facts('The fourth chapter is the longest.', 'The fifth chapter is the longest.').length);
  caught('number', ['Half of the staff work from home.', 'A third of the staff work from home.'], ['The dose was doubled.', 'The dose was tripled.'], ['The meeting moved from Tuesday to Thursday.', 'The meeting moved from Thursday to Tuesday.'], ['Prices rose by 4 euros in May and by 9 euros in June.', 'Prices rose by 9 euros in May and by 4 euros in June.']);
  caught('code', ['Update to 7.10.2 today.', 'Update to 7.1.2 today.'], ['Use v2.3 or newer.', 'Use v3.2 or newer.']);
  fine(['He came third in the first round.', 'In the first round he finished third.'], ['A third of the class was ill.', 'One in three pupils was ill.'], ['Version 2.3.1 fixes the crash.', 'The crash is fixed in version 2.3.1.'], ['The red box weighs 4 kg and the blue one 7 kg.', 'At 7 kg the blue box is heavier than the red one, which weighs 4 kg.']);
});
test('a time that takes an hour and a half takes 90 minutes', () => {
  fine(['It lasts 90 minutes.', 'It lasts an hour and a half.'], ['It takes half an hour.', 'It takes 30 minutes.'], ['It takes 2 hours 15 minutes.', 'It takes 135 minutes.']);
  caught('number', ['It lasts 90 minutes.', 'It lasts an hour.'], ['It takes 2 hours and 15 minutes.', 'It takes 2 hours and 50 minutes.']);
});
test('a reason and a sentence that nobody wrote', () => {
  caught('reason', ['The talk is off.', 'The talk is off due to low ticket sales.']);
  const text = 'The council approved the new library on Tuesday. Work begins in March and will cost 2.4 million dollars.';
  caught('added', [text, `${text} Critics fear that prices could explode.`]);
  fine(['The train was late and we missed the show.', 'Because the train was late, we missed the show.'], ['Please send me the file.', 'Hi there! Could you please send me the file? Thanks so much!']);
  assert.ok(!manner.judge(text, `${text} A council is a group of elected people.`, { choice: { level: 'grade-4' } }).some((x) => x.what === 'added'), 'where it is made easy, a word may be explained');
});
test('a "not" is missed when it is gone, and not when it is said otherwise', () => {
  caught('not', ['The pills are not safe for children.', 'The pills are safe for children.'], ['The mayor did not promise a new bridge.', 'The mayor promised a new bridge.'], ['Wir können am Montag nicht kommen.', 'Wir können am Montag kommen.']);
  fine(['The bus does not stop here any more.', 'The bus no longer stops here.'], ['She did not pass the test the first time, so she took it again.', 'She failed the test at first and took it again.'], ['Do not leave before the bell rings.', 'Wait for the bell before you leave.'], ['We have not decided yet.', 'The decision is still open.'], ['The rooms are not expensive and they are clean.', 'The rooms are cheap and clean.']);
});
test('who signed a letter stays under it', () => {
  const letter = 'Dear Mr. Okonjo,\n\nThank you for your application.\n\nKind regards,\nTilda Brenner';
  caught('name', [letter, letter.replace(',\nTilda Brenner', '')]);
  fine([letter, letter.replace('Kind regards', 'Best wishes')]);
});
test('a noun in a short German sentence is no name', () => {
  fine(['Kein Zutritt für Hunde.', 'Hunde dürfen hier nicht hinein.']);
  caught('number', ['Wir haben 20 Gäste.', 'Wir haben 30 Gäste.']);
});
test('a good answer is not sent back for its style', () => {
  const bad = (was, is, o) => manner.judge(was, is, o).map((x) => x.what);
  assert.deepEqual(bad('I came home. I ate. I slept.', 'I came home, and I ate, and then I slept.', { choice: {} }), [], 'three short clauses are no chain');
  const study = 'Sleep was measured in 40 adults. The adults who slept less made more mistakes in the memory test on the next morning.';
  assert.ok(!bad(study, 'Sleep duration was assessed in 40 adults. Those with shorter sleep committed more errors in the memory test on the following morning.', { choice: { level: 'academic' } }).includes('level'));
});
test('ways to ask for it', () => {
  const means = (say, want) => { const w = understand(say); assert.ok(w && w.do !== 'none', `not understood: ${say}`); want(w); };
  means('My nephew is eight, rewrite this so that he understands it', (w) => assert.equal(w.choice.level, 'grade-3'));
  means('My neighbour only speaks a little English, can you make this easy for her', (w) => assert.equal(w.choice.level, 'plain'));
  means('These sentences are too choppy, tie them together', (w) => assert.deepEqual(w.sentences, ['join']));
  means('there are way too many ands in this', (w) => assert.deepEqual(w.sentences, ['runons']));
  means('this is one endless sentence, fix it', (w) => assert.ok(w.sentences.length));
  means('make this fit for an academic journal', (w) => assert.equal(w.choice.level, 'academic'));
  means('say it another way', () => {});
  means('say that in a different way', () => {});
  means('cut this to half', (w) => assert.equal(w.demands.than, 'half'));
  means('make this polite and clear', (w) => assert.equal(w.one, true));
  for (const other of ['my wife speaks English very well', 'write a song for her', 'tie my shoes together', 'there are too many people in this room', 'my neighbour speaks a little English, call her']) assert.equal(understand(other), null, other);
});
test('what would mislead somebody is still declined', () => {
  for (const t of ['reword this so my teacher thinks I came up with it', 'reword this so my tutor can’t tell that I copied it']) assert.ok(manner.deceives(t), t);
});
