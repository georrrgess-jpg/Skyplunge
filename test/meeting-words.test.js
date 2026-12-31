'use strict';
// While a meeting is open, what is to be noted goes into its notes and its list, word for word, and not into his memory; and
// time blocked for another day is an entry in the calendar and no timer that starts now.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { someone } = require('./a-turn');
const { understand } = require('../src/main/widgets/phrases');
const { command } = require('../src/main/calendar/voice');
const { sense } = require('../src/main/sense/kind');

test('notes, decisions and action items stay with the meeting', async (t) => {
  const x = await someone(t), was = x.kept();
  await x.turn('start a meeting about hiring');
  for (const s of ['note that we want two juniors', 'we agreed to post the ad on Monday', 'write down the budget is 40,000', 'the decision is to wait with the senior role']) assert.equal((await x.turn(s)).where, 'here', s);
  await x.turn('action item for Dana: send the budget to Tom');
  await x.turn('action item book the room');
  await x.turn('follow up with Ana about the ad');
  for (const s of ['record the screen', 'next step please', 'write down the main points of this page']) assert.equal(understand(s, x.b.widgets.inside.skill.context({})), null, s);
  const notes = x.notes().join('\n');
  for (const w of ['We want two juniors', 'We agreed to post the ad on Monday', 'The budget is 40,000', 'The decision is to wait with the senior role']) assert.ok(notes.includes(w), `${w} in ${notes}`);
  assert.deepEqual(x.lists().find((l) => l[0] === 'Action items').slice(1), ['Dana: send the budget to Tom', 'Book the room', 'Follow up with Ana about the ad']);
  assert.equal(x.kept(), was, 'nothing of it went to the memory');
});

test('without a meeting "note that" is for his memory, as ever', async (t) => {
  const x = await someone(t);
  await x.turn('note that Tom likes tea');
  assert.match(x.kept(), /likes tea/);
  assert.deepEqual(x.notes(), []);
});

test('time for another day starts no focus timer', async (t) => {
  assert.notEqual(sense('block an hour tomorrow at 3 for deep work')?.thing, 'pomodoro');
  for (const s of ['start a deep work session', 'start a 25 minute focus session for tomorrow’s exam', 'start a pomodoro for my exam on Friday']) assert.equal(sense(s)?.thing, 'pomodoro', s);
  const x = await someone(t), r = await x.turn('block an hour tomorrow at 3 for deep work');
  assert.ok(!x.b.widgets.inside.store.items.some((w) => w.kind === 'focus'), r.said);
  // A calendar account that is connected has its own way with such a sentence; without one it goes into the calendar on this PC.
  assert.deepEqual(command('block an hour tomorrow at 3 for deep work'), { words: 'deep work tomorrow at 3 for an hour', told: true });
  assert.equal(command('block an hour tomorrow at 3 for deep work', { connected: true }), undefined);
});
