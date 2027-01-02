'use strict';
// He names how long something takes, and a short word that it has begun starts the time. What is not clear starts nothing.
const test = require('node:test'), assert = require('node:assert/strict');
const { day } = require('./helpful-rig');
const { lengthIn, begun, bare, forWhat } = require('../src/main/sense/begun');

const MIN = 60e3;

test('the one length for what they do by the clock', () => {
  for (const [q, a, ms] of [
    ['How long do I boil an egg if I want the yolk still runny?', 'About six minutes from boiling water, then into cold water.', 6 * MIN],
    ['how long should I steep green tea', 'Two to three minutes, not longer.', 2 * MIN],
    ['How long does the pizza need in the oven?', '12 minutes at 250 degrees.', 12 * MIN],
    ['How long do I roast a small chicken?', 'An hour and ten minutes at 190 degrees. Then let it rest for ten minutes.', 70 * MIN],
    ['how long do I hold a plank as a beginner', 'Start with 30 seconds.', 30e3],
    ['How many minutes do I need to cook basmati rice?', 'Around 11 minutes with the lid on, then let it stand for 5 minutes.', 11 * MIN],
    ['How long does the dough have to rise?', 'About 1 hour in a warm place.', 60 * MIN],
    ['how long do I have to leave the glue to dry', 'Ten minutes.', 10 * MIN],
  ]) assert.equal(lengthIn(q, a)?.ms, ms, q);
  for (const [q, a] of [
    ['How long do I boil an egg?', 'Six minutes for a runny yolk, ten minutes for a hard one.'], // which of the two is theirs to say
    ['How long is the flight to Rome?', 'About 2 hours.'], ['How long do cooked eggs keep in the fridge?', 'Up to 7 days.'],
    ['how long does it take to walk to the station', '12 minutes.'], ['How long do I boil an egg?', 'Until it floats.'],
    ['Why is the sky blue?', 'Light takes 8 minutes from the sun.'], ['how long does the battery last', 'About 3 hours.'], ['Who was Chicken George?', 'A man. It takes 5 minutes to read.'],
  ]) assert.equal(lengthIn(q, a), null, q);
});

test('short words that it has begun, and others that are none', () => {
  for (const s of ['Right, they’re in.', 'Okay, the eggs are in.', 'They are in now.', 'Okay, go.', 'Time it for me.', 'Right, set the timer.', 'I’ve put them in.', 'it’s in the oven', 'the tea is brewing', 'Start.', 'Tell me when they’re done', 'I put the chicken in the oven', 'eggs in']) {
    assert.ok(begun(s), s);
  }
  assert.equal(begun('They went in two minutes ago')?.ago, 2 * MIN);
  assert.equal(begun('I put them in a minute ago')?.ago, MIN);
  for (const s of ['Are they in?', 'go to the next page', 'go on', 'set a timer for 10 minutes', 'they are in the inbox', 'start Chrome', 'They’re not in yet', 'the kids are in bed', 'time for bed', 'put them in the folder', 'begin the letter', 'is it on', 'I put them in the wrong folder', 'I’ll put them in later']) assert.equal(begun(s), null, s);
  assert.equal(forWhat('How long do I boil an egg?'), 'egg');
});

test('a length and what is on the stove are a timer', () => {
  for (const [s, ms, what] of [['Quick, three minutes for the eggs!', 3 * MIN, 'eggs'], ['ten minutes for the pasta', 10 * MIN, 'pasta'], ['Eggs, six minutes please', 6 * MIN, 'eggs'], ['the pizza: 12 minutes', 12 * MIN, 'pizza'], ['half an hour for the dough', 30 * MIN, 'dough'], ['90 seconds on the steak', 90e3, 'steak']]) assert.deepEqual(bare(s), { ms, what }, s);
  for (const s of ['what is 3 minutes for the eggs', 'five euros for the eggs', 'is three minutes enough for the eggs', 'the eggs took three minutes', 'three minutes for the presentation', 'I need ten minutes for the pasta', 'eggs']) assert.equal(bare(s), null, s);
});

test('the time runs here, once, less what is gone already, and not out of the blue', async (t) => {
  const answers = [{ aside: true, reply: 'About six minutes from boiling water, then into cold water.' }];
  const timers = (b) => b.list.open().filter((x) => x.when?.type === 'timer').map((x) => x.when.ms);
  const ask = 'How long do I boil an egg if I want the yolk still runny?';
  const b = await day(t, { bare: true, answers });
  await b.tell(ask);
  const r = await b.tell('Right, they’re in.');
  assert.equal(r.asked.length, 0);
  assert.match(r.said.join(' '), /6 minutes/);
  assert.deepEqual(timers(b), [6 * MIN]);
  await b.tell('Okay, go.'); // not a second time
  assert.equal(timers(b).length, 1);
  const c = await day(t, { bare: true, answers });
  await c.tell(ask);
  await c.tell('They went in two minutes ago.');
  assert.deepEqual(timers(c), [4 * MIN]);
  const d = await day(t, { bare: true, answers });
  await d.tell('Okay, the eggs are in.');
  assert.deepEqual(timers(d), []);
});
