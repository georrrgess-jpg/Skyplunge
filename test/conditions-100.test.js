'use strict';
// "Check if it's raining. If it is, change my run to the gym, if not leave it, and wake me at six either way": the condition stays with
// its deed and waits for the answer, "either way" waits for nothing, and the sky Bob looks up himself.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { bob, until } = require('./crew-rig');
const { wishes } = require('../src/main/crew/wishes');
const { question } = require('../src/main/crew/conditions');
const { weatherQuestion } = require('../src/main/quick');

const known = (p) => /^(?:set an? (?:timer|alarm)|wake me|remind me|play|add .* to my|(?:change|move) my)\b/i.test(p) || !!weatherQuestion(p);
const short = (said) => wishes(said, { known }).parts.map((p) => `${p.kind}${p.local ? '*' : ''}${p.after.length ? `<${p.after}` : ''} ${p.text}`);

test('a condition stays with its deed, and all that hangs on one answer is one thing', () => {
  const is = {
    'Check if it’s raining tomorrow morning. If it is, change my run to the gym, if not leave it, and wake me at six either way.': ['now Check if it\'s raining tomorrow morning', 'hands*<1 If it is, change my run to the gym. If not leave it', 'now Wake me at six'],
    'See if it’ll snow on Friday, and if it does, remind me to put the winter tyres on': ['now See if it\'ll snow on Friday', 'hands*<1 If it does, remind me to put the winter tyres on'],
    'Check whether the museum is open on Monday. If not, find another one near there': ['web Check whether the museum is open on Monday', 'web<1 If not, find another one near there'],
    'Look up when the shop closes. If it’s after eight, remind me at seven to go, and in any case add milk to my shopping list': ['web Look up when the shop closes', 'hands*<1 If it\'s after eight, remind me at seven to go', 'now Add milk to my shopping list'],
    'Check if the train to Graz is on time, if it’s late wake me at seven, otherwise wake me at six': ['web Check if the train to Graz is on time', 'hands*<1 If it\'s late wake me at seven. Otherwise wake me at six'],
    'Either way, set an alarm for seven and find a taxi number in Graz': ['now Set an alarm for seven', 'web Find a taxi number in Graz'],
    'Write a letter to the bank. If it is too long, shorten it': ['think Write a letter to the bank. If it is too long, shorten it'],
  };
  for (const [said, want] of Object.entries(is)) assert.deepEqual(short(said), want, said);
});

test('“check if it’s raining” is the question that Bob can answer himself', () => {
  assert.deepEqual(weatherQuestion('Check if it’s raining tomorrow morning'), { place: '', when: 'tomorrow', about: 'rain', part: 'morning' });
  assert.equal(question('see whether it’ll snow on Friday'), 'Will it snow on Friday?');
  assert.equal(weatherQuestion('check if it is open'), null);
});

test('the sky is asked at once, and the deed hears the answer; what is wanted either way is done by then', async (t) => {
  const b = await bob(t, { ends: 'all' }), did = [];
  b.talk.weather = { answer: async () => ({ text: 'Yes, rain from seven to ten.', answer: 'Yes, rain from seven to ten.', card: null }), prepare() {} };
  b.talk.skills.push({ order: 1, brief: true, match: (text) => (/^wake me at six$/i.test(text) ? { care: 'certain', run: async () => (did.push('alarm'), { answer: 'I’ll wake you at 6.' }) } : /^change my run/i.test(text) ? { care: 'certain', run: async () => (did.push('run'), { answer: 'Done.' }) } : null) });
  const lined = [], { lineUp } = b.talk.jobs;
  b.talk.jobs.lineUp = (text, o) => { const j = lineUp.call(b.talk.jobs, text, o); lined.push(j); return j; };
  b.talk.submit('Check if it’s raining tomorrow morning. If it is, change my run to the gym, if not leave it, and wake me at six either way.');
  await until(() => lined[0]?.note && did.length);
  assert.deepEqual(did, ['alarm']);
  assert.match(lined[0].text, /^If it is, change my run to the gym/);
  assert.match(lined[0].note, /rain from seven to ten/);
});
