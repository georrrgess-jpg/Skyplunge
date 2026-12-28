'use strict';
// A quiz that is left open: sixty sentences of an ordinary day go to whoever they are for, whichever way he asks, and what is
// meant for the quiz still gets there.
const { everyone, sleep } = require('./all-parts');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { fresh } = require('../src/main/study/schedule');

const EVERYDAY = [
  // sums, measures and the like
  'convert 5 miles to kilometers', 'how many ounces are in a pound', '20 percent of 45', 'what’s 17 times 23', 'split 86 dollars by 4', '5 feet 11 in centimeters', '100 euros in dollars', 'roll a dice', 'flip a coin', 'pick a number between 1 and 10',
  // the day
  'what time is it', 'what time is it in Tokyo', 'what day is it', 'what’s the weather tomorrow', 'do I need an umbrella', 'set a timer for ten minutes', 'ten minute timer', 'how long until Christmas', 'wake me at seven', 'good night',
  // the list, the calendar and people
  'remind me to call Anna at five', 'add milk to my list', 'milk and eggs on the shopping list', 'what’s on my list', 'what do I have today', 'dentist on Friday at three', 'any new mail', 'text Mom I’m late', 'read my last email', 'who is Marie Curie',
  // the PC
  'open Chrome', 'volume up', 'turn it down', 'louder', 'mute', 'brightness 40 percent', 'take a screenshot', 'dark mode', 'lock the computer', 'close this window',
  'minimize everything', 'is the wifi on', 'how full is my disk', 'why is my PC so slow', 'empty the recycle bin', 'restart the computer', 'next song', 'play some jazz', 'pause the music', 'skip this song',
  // everything else
  'search for cheap flights to Rome', 'translate good morning into Spanish', 'summarize this page', 'make the text bigger', 'what’s in the news', 'undo that', 'scroll down', 'what did the Lakers do last night', 'note that the car is in row 12', 'thanks Bob',
];
const CARDS = [['What makes most of a cell’s energy?', 'Mitochondria'], ['When was the cell discovered?', '1665'], ['What does the nucleus hold?', 'DNA'], ['How many chromosomes has a human cell?', '46'], ['What copies DNA?', 'Polymerase']].map(([q, a]) => ({ q, a, topic: 'Cells', from: `${q} ${a}.`, hint: '' }));

/** All of Bob with a deck, a quiz that is open, and nobody who could be asked at OpenAI for nothing. */
async function bob(t) {
  const b = await everyone(t, { without: ['study'] }), { ctx, talk } = b, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-aside-')), pages = {};
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  Object.assign(ctx, { app: { getPath: () => dir }, home: { ...ctx.home, page: (n, h) => (pages[n] = h), tell() {}, open: (n) => b.opened.push(n) } });
  const study = (ctx.parts.study = require('../src/main/parts/study')(ctx));
  t.after(() => study.decks.close());
  study.decks.add({ name: 'Biology', cards: CARDS.map((c) => ({ ...c, ...fresh() })) });
  const say = async (text) => {
    const was = b.captions.length;
    await talk.submit(text, { spoken: true });
    await sleep(5);
    return b.captions.slice(was).join('\n');
  };
  return { ...b, study, page: pages.study, say };
}

test('sixty everyday sentences during a quiz: none is taken for an answer, however he asks', async (t) => {
  assert.equal(EVERYDAY.length, 60);
  const { study } = await bob(t), wrong = [];
  for (const way of ['type', 'choice', 'truefalse', 'gap', 'flip', 'learn']) {
    study.quiz.start(study.decks.decks, { way, all: true });
    for (const s of EVERYDAY) for (const spoken of [true, false]) if (study.skill.match(s, { spoken })) wrong.push(`${way}: ${s}`);
    study.quiz.flip();
    for (const s of EVERYDAY) if (study.skill.match(s, { spoken: true })) wrong.push(`${way}, turned: ${s}`);
  }
  assert.deepEqual([...new Set(wrong)], []);
});

test('the same in an exam, and beside a worksheet that is open', async (t) => {
  const b = await bob(t), { study, parts } = b, wrong = [];
  study.exam.start(study.decks.decks, { n: 5 });
  for (let i = 0; i < 5; i++) {
    study.exam.go(i);
    for (const s of EVERYDAY) if (study.skill.match(s, { spoken: true })) wrong.push(`exam, ${study.exam.item.way}: ${s}`);
  }
  study.exam.drop();
  const { sheets, coach, skill } = parts.sheets, sheet = sheets.add(require('../src/main/sheets/example'));
  coach.open(sheet);
  for (let i = 0; i < sheet.questions.length; i++) {
    coach.go(i);
    for (const s of EVERYDAY) if (skill.match(s, { spoken: true })) wrong.push(`worksheet, ${sheet.questions[i].type}: ${s}`);
  }
  assert.deepEqual([...new Set(wrong)], []);
});

test('what is meant for the quiz still gets there', async (t) => {
  const { study, say } = await bob(t), takes = (s) => !!study.skill.match(s, { spoken: true });
  study.quiz.start(study.decks.decks, { way: 'type', all: true });
  // Tries that are wrong, in the ways in which people try.
  for (const s of ['the ribosome', 'um, is it the nucleus?', 'I think it’s the golgi apparatus', 'in the cell wall', 'energy for the cell', 'because the plates move', 'when the sun is high', 'change of momentum', 'the volume of a gas', 'photosynthesis', 'hint', 'next', 'repeat that', 'I don’t know', 'explain it', 'stop the quiz']) assert.ok(takes(s), s);
  study.quiz.start(study.decks.decks, { way: 'choice', all: true });
  for (const s of ['B', 'the second one', 'is it C?', 'hint', 'I don’t know', 'the last one']) assert.ok(takes(s), s);
  assert.match(await say('convert 5 miles to kilometers'), /8\.05/);
  assert.equal(study.quiz.now.done, 0, 'and the quiz is where it was');
  study.quiz.start(study.decks.decks, { way: 'type', all: true });
  while (study.quiz.card.q !== CARDS[1].q) study.quiz.skip();
  for (const s of ['1665', 'sixteen sixty-five', '1666', 'nineteen forty-four']) assert.ok(takes(s), s);
});

test('it listens while its page is in front or for a minute, and then only to an answer that is right and to its name', async (t) => {
  const { study, page, say } = await bob(t), takes = (s) => !!study.skill.match(s, { spoken: true });
  study.quiz.start(study.decks.decks, { way: 'type', all: true });
  while (study.quiz.card.a !== 'Mitochondria') study.quiz.skip();
  page.seen(true);
  study.quiz.now.at = Date.now() - 5 * 60e3;
  assert.ok(takes('the ribosome'), 'the page is in front: it takes as long as it takes');
  page.seen(false);
  assert.ok(takes('the ribosome'), 'they have only just looked elsewhere');
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 2 * 60e3 });
  for (const s of ['the ribosome', 'next', 'why', 'something about plants', 'eggs', 'go on', 'the second one']) assert.ok(!takes(s), s);
  for (const s of ['the mitochondria', 'stop the quiz', 'back to the quiz', 'next question', 'give me a hint']) assert.ok(takes(s), s);
  assert.match(await say('back to the quiz'), /^What makes most of a cell/, 'and goes on where it was');
  assert.ok(takes('the ribosome'), 'now it is about the quiz again');
});
