'use strict';
// Somebody who stops in the middle of a sentence is not done, and somebody who is done gets an answer at once.
const test = require('node:test');
const assert = require('node:assert/strict');
const { isUnfinished, waitsFor } = require('../src/main/local');
const { hums } = require('../src/main/breath');
const { rig, sleep } = require('./rig');

const HALVES = `Remind me to call Mom when|Send an email to Anna saying|Search for the best|What is five plus|Set a timer for ten|Write to Anna and tell her that|Because|If|I need|I think|So basically|Which|How do I|How many|Make it|Is it|Show me|Find me|One more thing|Also|Actually
I was wondering if|My name is|Book a table at|Rename the file to|Remind me tomorrow at|Compare the iPhone and|Email my|Schedule a meeting with Tom at|What is the difference between|Create a table with|Add milk, eggs and|Open the file I|Look up the weather in|What's the capital of|Tell Sam I'll be there in
Close all the windows except|What happens if|Remind me every|I'm looking for|Make a list of|Send this to|Remind me to call the dentist before|How much is|I want to go from Boston to|Make sure that|Divide 90 by|Turn off the|Can you check whether|How long does it take to|Find the cheapest|Write a reply that says|Search the web for a|Open my email and|Then`.split(/[|\n]/);
const WHOLE = `Turn it on|Log in|Come in|What is this for|Play|Pause|Tell me why|I think so|Stand by|Look it up|Zoom in|Find me a flight|How are you|How old is he|Never mind|Send it to me|Close the window behind it|Tell me more|Tell me about it|Make it bigger|Set a timer for ten minutes|What is he talking about|That one|At five|Tomorrow|Tom|I need help|Move it over|Who is in|Fill it in|As if|Read on|Rephrase that|Shorten this|Copy me in on that|Make it so
Set the volume to ten|What can you do|I don't know where to go|That's what it's for|What are you waiting for|Something to look forward to|Where are you from|Do as I say|Wait for me|Go on, open YouTube then|Book a table for two|Get Word open|Open whatever I had open before|Give me another one|Tell me when you are finished|Turn the lights on|Who did you talk to|Send that to Tom`.split(/[|\n]/);

test('half a sentence is known by its end, and a whole one is never kept waiting', () => {
  const missed = HALVES.filter((t) => !isUnfinished(t)), kept = WHOLE.filter((t) => isUnfinished(t) || isUnfinished(`${t}.`));
  assert.deepEqual(missed, []);
  assert.deepEqual(kept, []);
  // Whoever writes it down puts a full stop behind everything.
  for (const t of ['Remind me to call Mom when.', 'Search for the best.', 'What is five plus.', 'I was wondering if.', 'Send an email to Anna saying.', 'Because.']) assert.ok(isUnfinished(t), t);
  assert.ok(waitsFor('Remind me to call Mom when') > waitsFor('Set a timer for ten'), 'the surer it is that more must come, the longer he waits');
  assert.equal(waitsFor('Search for the best?'), 0);
});

test('a number of two words, a correction and "my number is" are waited for as well', () => {
  const halves = ['What is seventy times', 'What is twenty five times', 'Set a timer for twenty five', 'Set a timer for forty-five', 'Remind me in forty five', 'Remind me in', 'What is eighteen over',
    'My zip code is', 'My phone number is', 'The code is', 'No, I meant', 'No I mean', 'How do you spell', 'Create a new', 'Open a different', 'What time is it in', 'Actually make it', 'How many days until', 'How far is it from here to', 'Tell John I', 'What is 5 x'];
  assert.deepEqual(halves.filter((t) => !isUnfinished(t) || !isUnfinished(`${t}.`)), []);
  const whole = ['How many times', 'Something new', 'Here it is', 'Tell me what my name is', 'Fill me in', 'Count me in', 'No thanks', 'That is what I meant', 'Set the volume to twenty five', 'Twenty five', 'What time is it', 'Do it three times',
    'Set a timer for twenty five minutes', 'Try something different', 'The first one', 'How do you do', 'My bad', 'How far is it', 'How long until Friday', 'Tell John I said hi', 'So do I', 'What is 5'];
  assert.deepEqual(whole.filter((t) => isUnfinished(t) || isUnfinished(`${t}.`)), []);
});

test('the other half may take its time: it is one request, not two', async (t) => {
  const b = rig(t, { replies: [{ text: 'done ok\n' }] });
  await b.talk.start();
  b.say('Search my mail for the best.');
  await sleep(1800); // he used to be off with half of it by now
  assert.equal(b.requests.length, 0);
  b.say('Offer from the printers.');
  await b.idle();
  assert.equal(b.requests.length, 1);
  assert.match(JSON.stringify(b.requests[0]), /Search my mail for the best Offer from the printers/i);
});

test('“um, let me think” is for nobody: no word, no cent, and what was begun is kept', async (t) => {
  for (const x of ['Um.', 'Hmm, let me think.', 'Let me see...', 'Hold on, let me check.', 'Uh, what was it?', 'Bob, um, where was I?']) assert.ok(hums(x), x);
  for (const x of ['Wait.', 'Hold on.', 'Okay.', 'So.', 'Mhm.', 'Let me see the file.', 'Let me think about lunch.']) assert.ok(!hums(x), x);
  assert.ok(!hums('Hold on, let me see', true), 'while he works that is about the work');
  const b = rig(t, { replies: [{ text: 'done ok\n' }] });
  await b.talk.start();
  b.say('Hmm, let me think.');
  await sleep(30);
  assert.equal(b.requests.length + b.asides.length + b.captions.length, 0);
  b.say('Send an email to Anna saying');
  b.say('Um, let me see.');
  await sleep(2700);
  assert.equal(b.requests.length, 0, 'he waits longer for somebody who thinks');
  b.say('I will be late.');
  await b.idle();
  assert.match(JSON.stringify(b.requests[0]), /Send an email to Anna saying I will be late/);
});
