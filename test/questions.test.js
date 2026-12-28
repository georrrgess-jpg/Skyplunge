'use strict';
// Several questions in one breath, and short ones that lean on an earlier one, told apart by their words alone.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { apart, mixed, follows, topic } = require('../src/main/talk/questions');
const { pictured, read } = require('../src/main/talk/drawn');

test('several questions in one breath are taken apart, each to stand by itself', () => {
  for (const [text, want] of [
    ['What’s the capital of Peru, how far is it from here, and will it rain tomorrow?', ['What\'s the capital of Peru?', 'How far is it from here?', 'Will it rain tomorrow?']],
    ['Who wrote Hamlet and when was it first performed?', ['Who wrote Hamlet?', 'When was it first performed?']],
    ['How tall is the Eiffel Tower? And how old is it?', ['How tall is the Eiffel Tower?', 'How old is it?']],
    ['Bob, what time is it in Tokyo and is it raining there?', ['What time is it in Tokyo?', 'Is it raining there?']],
    ['What’s 15 percent of 80, what’s 20 percent of 90 and what’s 7 times 8?', ['What\'s 15 percent of 80?', 'What\'s 20 percent of 90?', 'What\'s 7 times 8?']],
    ['When does the store close, and do I need an umbrella today?', ['When does the store close?', 'Do I need an umbrella today?']],
    ['Is it open on Sundays? How much are the tickets? Can I bring a dog?', ['Is it open on Sundays?', 'How much are the tickets?', 'Can I bring a dog?']],
  ]) assert.deepEqual(apart(text), want, text);
});

test('and what is one question stays one', () => {
  for (const text of [
    'What’s the difference between cats and dogs?', 'Do you know who called and what they wanted?', 'Who won the game and by how much?', 'What’s the capital of Peru?', 'How do I boil an egg and peel it?',
    'What did he say, and why it matters is in the letter.', 'Can you tell me what the title is and where it stands?', 'What do they mean by “who is it, and what does he want”?', 'Which is bigger, France or Spain?',
    'Write to Ana and ask her when she is coming.', 'Is it true that he was born in Rome, lived in Paris and died in London?', 'Add a line that says what we do, and where we are.', 'What should I wear if it rains and I have to walk?',
    'Find out who wrote it and put the name in the title.', 'Okay, looks good.', 'No, what I meant was the blue one, and make it larger.',
  ]) assert.deepEqual(apart(text), [], text);
});

test('a question and a wish in one breath go their own ways', () => {
  assert.deepEqual(mixed('What’s the capital of Peru? And make the title bold.'), ["What's the capital of Peru?", 'And make the title bold.']);
  assert.deepEqual(mixed('Make the title bold. What time is it in Tokyo?'), ['Make the title bold.', 'What time is it in Tokyo?']);
  for (const text of ['Is that the March one? No, wait, take April.', 'What’s that? I didn’t ask for it.', 'Make the title bold. And the date as well.', 'Can you make it shorter? It’s too long.']) assert.deepEqual(mixed(text), [], text);
});

const ask = (id, text, answer = '', more = {}) => ({ id, ask: text, title: text, text: answer, state: answer ? 'done' : 'thinking', ended: answer ? 1000 : 0, group: null, said: true, ...more });
const PERU = ask('a1', 'What’s the capital of Peru?', 'Lima.'), WALL = ask('a2', 'When did the Berlin Wall fall?', 'In 1989.'), HEAT = ask('a3', 'What’s 20 degrees Fahrenheit in Celsius?', 'About minus 7.');

test('a short question finds the one that it leans on', () => {
  const list = [HEAT, WALL, PERU], find = (text, all = list, how = {}) => { const f = follows(text, all, { job: 'write a letter to Ana with the March dates', now: 2000, ...how }); return f && [f.kind, f.thread?.id].filter(Boolean).join(' '); };
  for (const [text, want] of [
    ['And in Kelvin?', 'follow a3'], ['Why?', 'follow a3'], ['Are you sure?', 'follow a3'], ['Tell me more.', 'follow a3'], ['The second one: more detail', 'follow a2'], ['More detail on the first one', 'follow a1'],
    ['What was that about Peru?', 'again a1'], ['What did you say about the Berlin Wall?', 'again a2'], ['What was the capital of Peru again?', 'again a1'], ['Say the first one again.', 'again a1'],
    ['What did I ask you?', 'asked'], ['Read them to me.', 'all'], ['Forget the question about Peru.', 'drop a1'],
  ]) assert.equal(find(text), want, text);
  for (const text of ['What about the March dates?', 'Make it shorter.', 'And the date?', 'What about the letter?', 'What’s that?', 'Is it saved?', 'Are you done with it?', 'Put Lima in the letter.', 'What’s the capital of Chile?', 'Why is the title blue?', 'What does this error mean?', 'What’s that button for?']) assert.equal(find(text), null, text);
  assert.equal(find('Why?', list, { fresh: false }), null, 'they have told the job something since, so it is about that');
  assert.equal(find('And in Kelvin?', list, { now: 1000 + 5 * 60e3 }), null, 'too long ago');
  assert.equal(find('What was that about Peru?', list, { now: 1000 + 5 * 60e3 }), 'again a1', 'but it can still be asked for by name');
});

test('“the second one” is the second of the last breath', () => {
  const list = [ask('a6', 'Will it rain?', 'No.', { group: 'g1' }), ask('a5', 'How far is it?', 'Far.', { group: 'g1' }), ask('a4', 'What’s the capital of Peru?', 'Lima.', { group: 'g1' }), WALL];
  assert.equal(follows('The second one: more detail', list, { now: 2000 }).thread.id, 'a5');
});

test('what an answer is about, in a word or two', () => {
  for (const [text, want] of [['What’s the capital of Peru?', 'Peru'], ['When did the Berlin Wall fall?', 'the Berlin Wall'], ['Who wrote Hamlet?', 'Hamlet'], ['Why?', '']]) assert.equal(topic(text), want, text);
});

test('what wants a picture, and what belongs to the job or the screen', () => {
  for (const text of ['Show me how a volcano works.', 'Draw me a diagram of the water cycle.', 'Draw a flowchart of making tea.', 'Can you draw a timeline of the Roman Empire?', 'Explain photosynthesis with a simple picture.', 'While you’re at it, sketch a family tree of the Habsburgs.']) assert.ok(pictured(text), text);
  for (const text of ['Show me how to add a column.', 'Draw a circle around the save button.', 'Make a chart of this table.', 'Put a diagram of the water cycle into the letter.', 'Show me the second email.', 'What’s the capital of Peru?', 'Make me a table with my hours.', 'Add a timeline under the title.', 'Draw a fox in the snow.']) assert.ok(!pictured(text), text);
  assert.ok(!pictured('Draw a timeline of the project.', 'write a report on the project'), 'it shares a word with the job');
  assert.deepEqual(read('Water rises, cools and falls again.\ndiagram cycle The water cycle\n| Sea\n| Clouds\n| Rain'), { said: 'Water rises, cools and falls again.', head: 'cycle The water cycle', lines: ['Sea', 'Clouds', 'Rain'] });
  assert.deepEqual(read('I can’t draw that.'), { said: 'I can’t draw that.', head: '', lines: [] });
});
