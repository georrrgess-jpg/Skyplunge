'use strict';
// Who a sentence is for, where the examination of Bob 10 found him wrong: an order that ends in "the whole team" was held for a word
// to the team, a story about a man called Bob for a wish, "Hi Mum" on the telephone for a second half, and a song for commands.
require('./own-home');
const test = require('node:test'), assert = require('node:assert/strict');
const { judge, byName, calledOther } = require('../src/main/addressed');

const NEAR = { bob: 'awake', quiet: 8000, his: 'It’s 20 degrees and sunny.', theirs: 'what is the weather' }, FAR = { bob: 'awake', quiet: 600e3 };

test('whoever something is for is not the one who is spoken to', () => {
  for (const t of ['Good. And now mail the Q3 report to the whole team.', 'remind me to call dad', 'play something for the kids', 'send this to everyone', 'book dinner with the guys', 'write a speech for the sales team', 'show me pictures of my son', 'invite grandma', 'draw me a baby', 'what should I give my dad']) assert.equal(calledOther(t), '', t);
  for (const t of ['come here mum', 'Dinner is ready kids!', 'Mum, open the door', 'what’s for dinner, honey', 'thanks mum', 'turn it up man', 'Hi team, let’s start']) assert.ok(calledOther(t), t);
});

test('a story about a man called Bob is none of his business, and a question without a comma is', () => {
  for (const t of ['So Bob came round yesterday, and Bob says he wants to delete all the photos, can you believe that?', 'Bob is coming at six', 'Bob has a new car', 'Bob called me', 'yesterday Bob told me to close the folder']) {
    assert.equal(byName(t), 'about', t);
    assert.notEqual(judge(t, FAR).act, 'do', t);
  }
  for (const t of ['Bob is it raining', 'Bob could you open Word', 'Bob will it rain', 'hey Bob make it bigger', 'Bob has anyone called', 'Bob call me a taxi']) assert.equal(byName(t), 'to', t);
  for (const t of ['I told him, close the folder and leave it alone.', 'She said, turn it off right now']) assert.equal(judge(t, NEAR).act, 'leave', t);
  for (const t of ['I said open Word', 'I told you to stop', 'My boss asked me to book a flight, find one for Friday']) assert.equal(judge(t, NEAR).act, 'do', t);
});

test('a greeting to somebody else ends the talk with him, without a remark', () => {
  for (const t of ['Hi Mum.', 'Hi Mum. Yeah. No, no, I’ll get the potatoes on the way, don’t worry. Six o’clock, yeah.', 'Hello Lisa, how are you?', 'Bye Tom!']) for (const scene of [NEAR, FAR]) assert.equal(judge(t, scene).act, 'leave', t);
  for (const t of ['Hey there, set a timer for ten minutes', 'Good morning everyone, open the mail']) assert.equal(judge(t, NEAR).act, 'do', t);
  assert.equal(judge('Hi Mum.', { ...NEAR, bob: 'asked', question: 'What shall the card say?' }).act !== 'leave', true, 'he has asked for it');
});

test('what is sung into a recording is no order', () => {
  const rec = { ...FAR, records: true };
  for (const t of ['Stop the music, turn the lights down low, play it one more time', 'oh, Bobby, don’t let go', 'call me maybe', 'turn it up']) assert.equal(judge(t, rec).act, 'leave', t);
  for (const t of ['Hey Bob, turn it up', 'Bob, stop the recording', 'stop the recording']) assert.equal(judge(t, rec).act, 'do', t);
  assert.equal(judge('turn it up', { ...rec, quiet: 5000 }).act, 'do', 'just after he was spoken to');
});
