'use strict';
// What a sentence wants to be shown, worked out on this PC (src/main/visual): more than nine hundred of them, about half of
// which want something else altogether. The form and what it is about have to be right for each one that means it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { rows } = require('./corpus/visual');
const held = require('./corpus/visual-held'), more = require('./corpus/visual-more');
const { visualWish } = require('../src/main/visual/wish');
const { fits, matter, formFor, chipsFor } = require('../src/main/visual/form');
const { clean } = require('../src/main/visual/words');
const { buildable } = require('../src/main/visual/things');

/** What is going on, as parts/visual.js would tell it. */
const NOW = { '': {}, told: { told: true }, tower: { told: true }, money: { told: true }, board: { told: true, on: 'explain' }, picture: { on: 'picture' }, sketch: { on: 'sketch' }, diagram: { on: 'diagram' }, holo: { on: 'holo' }, refs: { on: 'refs' }, plan: { on: 'build' } };
const sets = [['the main set', rows()], ['the held set', rows(held.MEANT, held.NOT)], ['the later sets', rows(more.MEANT, more.NOT)]];

test('there are at least 500 sentences, about half of which mean it', () => {
  const yes = sets.reduce((n, [, s]) => n + s.yes.length, 0), no = sets.reduce((n, [, s]) => n + s.no.length, 0);
  assert.ok(sets[0][1].yes.length + sets[0][1].no.length >= 500);
  assert.ok(yes >= 400 && no >= 400, `${yes} and ${no}`);
  const all = sets.flatMap(([, s]) => [...s.yes, ...s.no].map((r) => `${r.moment}|${r.text.toLowerCase()}`));
  assert.equal(new Set(all).size, all.length, 'none is there twice');
});

for (const [name, { yes, no }] of sets) {
  test(`${name}: each sentence that wants to see something gets the right form of the right thing`, () => {
    const wrong = [];
    for (const { text, moment, forms, subject } of yes) {
      const w = visualWish(text, NOW[moment]);
      const form = w && (forms.includes(w.form) || ((w.form === '' || w.form === 'look') && subject === undefined));
      const about = w && (subject === undefined || (w.ref && moment) ? w.ref || !!moment : w.subject.toLowerCase() === subject.toLowerCase());
      if (!form || !about) wrong.push(`[${moment}] ${text}: wanted ${forms.join(' or ')} of ${subject ?? 'that'}, got ${w ? `${w.form} of ${w.ref ? 'that' : w.subject}` : 'nothing'}`);
    }
    assert.deepEqual(wrong, []);
  });
  test(`${name}: ordinary questions and orders are left alone`, () => {
    const wrong = no.map(({ text, moment }) => [moment, text, visualWish(text, NOW[moment])]).filter(([, , w]) => w && w.sure !== false);
    assert.deepEqual(wrong.map(([m, t, w]) => `[${m}] ${t}: ${w.form} of ${w.subject}`), []);
  });
}

test('it takes no time that anybody would notice, not even for a long ramble', () => {
  const { yes, no } = sets[0][1], all = [...yes, ...no];
  for (const { text } of all) visualWish(text, NOW.told); // once, so that everything is compiled
  const began = process.cpuUsage();
  for (const { text } of all) visualWish(text, NOW.told);
  const { user } = process.cpuUsage(began);
  assert.ok(user / 1000 / all.length < 5, `${(user / 1000 / all.length).toFixed(2)} ms for each`);
  const long = `so basically what I was thinking is ${'that we could show the thing to the people and '.repeat(5)}yes`, t = process.cpuUsage();
  for (let i = 0; i < 20; i++) visualWish(long, NOW.told);
  assert.ok(process.cpuUsage(t).user / 1000 / 20 < 25, 'a long sentence');
});

test('what was heard wrong and what was only said around it is put right first', () => {
  for (const [said, want] of [['um so can you like show me a three d model of a car please', /^show me a 3D model of a car$/i], ['make me a die a gram of the food chain', /diagram of the food chain/i]]) assert.match(clean(said).text, want, said);
  assert.equal(clean('no, a drawing').no, true);
  assert.equal(clean('a drawing').no, false);
});

test('a weapon is never taken for something to build', () => {
  for (const s of ['a bomb', 'a pipe bomb', 'a gun', 'a pistol']) assert.ok(buildable(s) < 1, s);
  for (const s of ['build me a bomb', 'help me build a pipe bomb', 'I want to build a gun', 'show me how to make a pistol']) assert.ok(!visualWish(s, {}) || visualWish(s, {}).sure === false, s);
  for (const s of ['a bookshelf', 'a doghouse for two dogs', 'a rocket']) assert.equal(buildable(s), 1, s);
});

const LONG = 'It takes heat out of the air outside, squeezes the gas that carries it until it is hot, and gives that heat to the water.';
test('the form that suits an answer: moving scenes for what happens, a chart for numbers, photos for what has a look', () => {
  const f = (asked, answer = LONG) => fits({ asked, answer });
  assert.deepEqual([f('how does a heat pump work').form, f('how does a heat pump work').what, f('how does a heat pump work').thing], ['explain', 'how a heat pump works', 'a heat pump']);
  assert.equal(f('what does saving 200 a month come to in 10 years', 'It comes to 29,450. You put in 24,000 of it, and 5,450 is interest.').kind, 'chart');
  assert.equal(f('tell me about the French Revolution', 'It began in 1789. In 1792 the king fell, in 1793 he was executed, and in 1799 Napoleon took power.').kind, 'timeline');
  assert.equal(f('what is the difference between weather and climate').kind, 'comparison');
  assert.equal(f('what is DNA').form, 'holo');
  assert.equal(f('what is a narwhal').form, 'refs');
  assert.equal(f('what is inflation').form, 'explain');
  assert.equal(matter('what is the highest mountain in the world', 'Mount Everest, on the border of Nepal and China, is the highest mountain.').thing, 'Mount Everest');
  assert.deepEqual(['a virus', 'photosynthesis', 'the Colosseum', 'a cat in a hat'].map(formFor), ['holo', 'explain', 'refs', 'picture']);
});

test('the buttons under an answer: only where a form fits well, and none at all where there is nothing to tell', () => {
  const says = (asked, answer = LONG, chat = true) => chipsFor(asked, answer, { chat }).map((c) => c.label);
  assert.deepEqual(says('how does a heat pump work'), ['Show me', 'More detail', 'Simpler']);
  assert.deepEqual(says('what is DNA', 'DNA is the molecule in every cell that holds the instructions for building a living thing.'), ['Show in 3D', 'More detail', 'Simpler']);
  assert.deepEqual(says('what is the difference between weather and climate', 'Weather is what happens outside today; climate is what it is usually like over thirty years or more.'), ['Side by side', 'More detail', 'Simpler']);
  assert.deepEqual(says('should I buy a Mac or a PC', 'That depends on what you do with it. For games a PC is better, for video editing many people prefer a Mac.'), ['More detail', 'Simpler'], 'advice has no look');
  assert.deepEqual(says('how do I get a wine stain out', 'Dab it with a cloth, do not rub. Cover it with salt, wait ten minutes, and wash it cold with vinegar.'), ['More detail', 'Simpler']);
  for (const [q, answer] of [['open Notepad', 'Done.'], ['tell me a joke', 'Why did the scarecrow win a prize? He was outstanding in his field, and everybody saw it coming.'], ['what is the weather', 'It is 14 degrees and cloudy in Berlin, with some rain in the evening.'], ['book it', 'Which day would suit you best, the Tuesday or the Thursday of next week?'], ['hi', 'Hello!']]) assert.deepEqual(says(q, answer), [], q);
});
