'use strict';
// Several timers in one sentence, and a length they put right while they speak, see timerWords() in src/main/sense/kind.js.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { sense } = require('../src/main/sense/kind');
const { someone } = require('./a-turn');

const made = (s) => { const r = sense(s); return r?.make ? 'asks' : (r?.all || []).map((x) => [x.ms / 60e3, x.name].filter(Boolean).join(' ')); };

test('each length is a timer of its own, whichever of them the unit stands with', () => {
  for (const [s, all] of [
    ['set two timers, one for 5 and one for 10 minutes', ['5', '10']], ['two timers, the first for 5 and the second for 10 minutes', ['5', '10']], ['three timers: 3, 6 and 9 minutes', ['3', '6', '9']],
    ['set three timers, one for 5, one for 10 and one for 15 minutes', ['5', '10', '15']], ['a timer for the rice 12 minutes and one for the fish 20', ['12 Rice', '20 Fish']], ['set timers for 5 and 10 minutes', ['5', '10']],
  ]) assert.deepEqual(made(s), all, s);
});

test('a length that was put right is the only one, and gives the timer no name', () => {
  assert.deepEqual(made('set a timer for 20, no, 25 minutes'), ['25']);
  assert.deepEqual(made('a timer for 20, no wait, 25 minutes for the rice'), ['25 Rice']);
});

test('what was one timer stays one, and two that he heard only one length for are not started', () => {
  for (const [s, all] of [['set a timer for an hour and a half', ['90']], ['set a timer for 1 hour and 15 minutes', ['75']], ['make me a 25 minute study timer', ['25 Study']], ['start a timer for number 5 for 5 minutes', ['5 Number 5']]]) assert.deepEqual(made(s), all, s);
  assert.equal(made('set two timers for 5 minutes'), 'asks');
});

test('through the whole of him', async (t) => {
  const x = await someone(t), r = await x.turn('set two timers, one for 5 and one for 10 minutes'), on = (x.b.list.items || x.b.list.tasks).filter((i) => i.when?.type === 'timer');
  assert.equal(r.where, 'here');
  assert.equal(on.length, 2);
  assert.doesNotMatch(on.map((i) => i.title).join(' '), /5 and one/);
});
