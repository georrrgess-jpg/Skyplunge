'use strict';
// Advice is asked of a friend: it goes to the quick lane, and what is about the PC goes to those who can see it.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { isQuestion } = require('../src/main/quick');
const { advises, weighs } = require('../src/main/sense/advice');
const { read } = require('../src/main/video/phrases');

test('a wish for advice needs no screen, though it says “my” and “it”', () => {
  for (const t of [
    'how do I ask my boss for a raise', 'should I take the job in Calgary or stay here', 'I can’t sleep lately, any advice', 'explain why my rent went up when inflation went down', 'my son hates vegetables, what can I do',
    'my basil plant keeps dying, why', 'I need ideas for my dad’s seventieth birthday', 'what’s a polite way to turn down my neighbour’s invitation', 'I had a fight with my brother, how do I fix it', 'how much should I tip my hairdresser',
    'is it worth learning to code at forty', 'which phone would you get for my mum', 'do you think I should tell my landlord about the mould', 'my toddler won’t stay in bed, ideas', 'what would you do in my place', 'how do I read my electricity bill', 'what should I do this weekend with my parents', 'should I open a savings account for my daughter', 'Bob, my neighbour plays the drums at night, what can I do?',
  ]) assert.ok(isQuestion(t), t);
});

test('what is about the PC, or points at something, goes to those who can see it', () => {
  for (const t of [
    'what does this error mean', 'should I accept this', 'my page won’t load, what can I do', 'my mouse is stuck, what can I do', 'how do I turn off notifications', 'how do I fix it', 'what do I do with them', 'how do I add page numbers to my essay', 'should I update my drivers',
    'why is my screen flickering', 'my wifi keeps dropping, any ideas', 'why does my excel formula give an error', 'help me finish my report', 'can you order me a pizza', 'which of these is better', 'what would you do with this file', 'how do I get rid of that', 'is my meeting at three', 'should I click here',
  ]) assert.ok(!advises(t) && !isQuestion(t), t);
  for (const t of ['open Chrome', 'send Dana my address', 'remind me to ask my boss for a raise', 'book me a table', 'write a letter to my landlord', 'turn off the lights']) assert.ok(!advises(t), t);
});

test('a choice wants a reason, a fact does not', () => {
  for (const t of ['should I rent or buy in a city like Denver', 'which one should I buy, the Kindle Paperwhite or the Kobo Clara', 'I’m flying to Lisbon on Friday, help me get ready', 'how do I ask my boss for a raise', 'where do I start, I’m swamped']) assert.ok(weighs(t), t);
  for (const t of ['how tall is the Eiffel Tower', 'what is the capital of France', 'who won the game last night', 'when did the war end', 'translate good morning into Spanish', 'why is the sky blue', 'how long should I boil eggs']) assert.ok(!weighs(t), t);
});

test('an interview that is still to come is no recording', () => {
  assert.equal(read('what questions should I ask at my interview tomorrow'), null);
  assert.equal(read('what does he say in this interview')?.act, 'ask');
  assert.equal(read('what does she say in my lecture')?.act, 'ask');
});
