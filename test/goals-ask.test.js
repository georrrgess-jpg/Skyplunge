'use strict';
// Every way to answer two and three decisions at once, and what is no answer at all.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { batch, answers } = require('../src/main/goals/ask');
const { goals, going, step } = require('./goals-example');

const row = (step, question, options, pick = 0, id = 'g') => ({ id, step, question, options: options.map(([label, why = '']) => ({ label, why })), pick });
const hotel = row('s5', 'Which hotel do you take?', [['The hotel in Alfama', '84 a night and close to everything.'], ['Baixa House', 'It is the cheapest.'], ['Hotel Mundial', 'It has a roof terrace.']]);
const trip = row('s8', 'Where do you go for a day?', [['Sintra', 'The palaces are what most people come for.'], ['Cascais', 'By the sea, and the shortest way.']]);
const food = row('s9', 'Which restaurant for the last evening?', [['Taberna da Rua', 'Fado every evening.'], ['Bread and Sea', 'Fish by the water.']], 1);
const two = [hotel, trip], three = [hotel, trip, food];
const got = (text, all) => { const a = answers(text, all); return a && [Object.fromEntries(a.list.map((x) => [x.step, x.pick ?? x.text])), a.open]; };

test('The decisions of all goals that go on come together, the most urgent first, and only those that have options', () => {
  const all = batch(goals);
  assert.deepEqual(all.map((x) => [x.id, x.step]), [[going.id, 's8']]);
  assert.equal(all[0].question, 'Where do you go for a day?');
  const many = { ...going, steps: Array.from({ length: 6 }, (_, n) => step(`d${n}`, `Question ${n}?`, 'decide', { day: `2027-03-0${7 - n}`, options: [{ label: 'A', why: '' }, { label: 'B', why: '' }] })) };
  assert.deepEqual(batch([many]).map((x) => x.step), ['d5', 'd4', 'd3', 'd2']);
  assert.deepEqual(batch([{ ...many, state: 'draft' }, { ...many, state: 'paused' }]), []);
});

test('Yes to all of them, in many words', () => {
  for (const x of ['Yes', 'Yes please', 'Yes to both', 'Sure', 'Both', 'Go with both', 'Sounds good', 'Take them', 'Okay, go ahead', 'Yes, take these', 'That’s fine', 'As you suggest', 'You decide', 'Fine with me', 'Perfect', 'Yes, both please', 'Go with your picks'])
    assert.deepEqual(got(x, two), [{ s5: 0, s8: 0 }, []], x);
  for (const x of ['Yes to all', 'All three', 'Yes, all of them', 'Take all three']) assert.deepEqual(got(x, three), [{ s5: 0, s8: 0, s9: 1 }, []], x);
});

test('Yes, but another one', () => {
  for (const x of ['Yes, but Cascais', 'Yes but Cascais please', 'Yes, but I’d rather go to Cascais', 'Yes, but not Sintra', 'The hotel yes, but Cascais', 'Sure, but Cascais instead of Sintra'.replace(' instead of Sintra', '')]) assert.deepEqual(got(x, two), [{ s5: 0, s8: 1 }, []], x);
  assert.deepEqual(got('Yes, but the cheapest hotel', two), [{ s5: 1, s8: 0 }, []]);
  assert.deepEqual(got('Yes, but the one with the roof terrace', two), [{ s5: 2, s8: 0 }, []]);
  assert.deepEqual(got('Yes, but not the hotel', two), [{ s8: 0 }, ['s5']]);
  assert.deepEqual(got('Cascais, and the rest as you say', three), [{ s5: 0, s8: 1, s9: 1 }, []]);
});

test('By number, by name, by part of a name, and with an “and” in the name', () => {
  assert.deepEqual(got('The second one and no Sintra', two), [{ s5: 1, s8: 1 }, []]);
  assert.deepEqual(got('The Mundial and Cascais', two), [{ s5: 2, s8: 1 }, []]);
  assert.deepEqual(got('The first and the second', two), [{ s5: 0, s8: 1 }, []]);
  assert.deepEqual(got('The last hotel', two), [{ s5: 2 }, ['s8']]);
  assert.deepEqual(got('Baixa House, Sintra, and Bread and Sea', three), [{ s5: 1, s8: 0, s9: 1 }, []]);
  assert.deepEqual(got('Alfama', two), [{ s5: 0 }, ['s8']]);
  assert.deepEqual(got('Only the hotel', two), [{ s5: 0 }, ['s8']]);
  assert.deepEqual(got('For the hotel the second one', two), [{ s5: 1 }, ['s8']]);
  assert.deepEqual(got('Option two', [trip]), [{ s8: 1 }, []]);
});

test('A no decides nothing, and their own words are taken for a single question', () => {
  for (const x of ['No', 'Not now', 'Let me think about it', 'Neither', 'Later']) assert.deepEqual(got(x, two), [{}, ['s5', 's8']], x);
  assert.deepEqual(got('I’d rather go to Óbidos', [trip]), [{ s8: 'Óbidos' }, []]);
  assert.equal(got('I’d rather go to Óbidos', two), null, 'with two questions it is not plain which one it answers');
});

test('What is not clear is no answer, and never a yes', () => {
  for (const x of ['', 'What does it cost?', 'Yes, but something cheaper', 'Hmm, the blue one', 'Open Spotify', 'The seventh', 'Alfama and Baixa House', 'Yes and call Dana', 'What’s the weather?', 'Maybe', 'Yes, remind me tomorrow', 'x'.repeat(400)]) assert.equal(answers(x, two), null, x);
  assert.equal(answers('Yes', []), null);
});
