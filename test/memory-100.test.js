'use strict';
// What he was told he finds again, in the words that people use for it, and he never says that he was not told when he was.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Memory } = require('../src/main/memory/store');
const { memorySkill, understand } = require('../src/main/memory/skill');

function him(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mem-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let n = 0;
  const memory = new Memory({ file: path.join(dir, 'memory.json') }), skill = memorySkill({ memory, on: () => true, open() {}, request: () => n });
  return { memory, say: async (s) => { n++; const got = skill.match(s, {}); return got ? (await got.run())?.answer || '' : null; } };
}

test('kept without “that”, and a name for whoever does something for them', () => {
  for (const [s, want] of [
    ['Remember the bins go out on Thursdays', 'the bins go out on Thursdays'], ['remember the good scissors are in the top drawer', 'the good scissors are in the top drawer'], ['remember Tom likes green tea', 'Tom likes green tea'],
    ['remember where I put the passport: in the desk', 'I put the passport in the desk'], ['remember where I parked, on level 3', 'I parked on level 3'], ['remember that I lent my drill to Omar', 'I lent my drill to Omar'],
  ]) assert.deepEqual(understand(s), { act: 'add', text: want }, s);
  for (const s of ['remember the milk', 'remember the meeting is at 3', 'remember the train leaves tomorrow at 8', 'remember where we met', 'remember to water the plants', 'remember the second paragraph is too long', 'remember when the war is over', 'remember who called'])
    assert.notEqual(understand(s)?.act, 'add', s);
});

test('found again in other words', async (t) => {
  const { say } = him(t);
  for (const s of ['remember that the car is parked on level 3', 'remember that the plumber is called Mr Hale', 'remember I lent my drill to Omar', 'remember the bins go out on Thursdays', 'remember the wifi name at the office is Falcon', 'my dentist is Dr Weiss', 'remember the car wash is on Main Street', 'remember Sam borrowed my charger'])
    assert.match(await say(s), /^Got it/, s);
  for (const [q, want] of [['where’s my car', /level 3/], ['where did I park', /level 3/], ['where is the car', /level 3/], ['what’s the plumber’s name', /Hale/], ['who has my drill', /Omar/], ['who has my charger', /Sam/], ['when do the bins go out', /Thursdays/], ['what’s the office wifi called', /Falcon/], ['who is my dentist', /Weiss/]])
    assert.match((await say(q)) || '', want, q);
  await say('remember I parked at the station');
  assert.match(await say('where’s my car'), /station/, 'the last place counts');
  for (const q of ['who has the best phone', 'who has the ball', 'what is the capital of Peru called', 'when is the next meeting', 'who is the president', 'what’s on the office calendar']) assert.equal(await say(q), null, q);
});

test('only when nothing is there does he say so, and secrets stay out in every new form', async (t) => {
  const { say, memory } = him(t);
  assert.match(await say('where did I park'), /haven’t told me where you parked/);
  await say('remember the wifi password at the office is falcon77');
  await say('remember the door code is 4471');
  assert.equal(memory.items.length, 0);
});

test('a new name takes the place of the old one only when they say that it is so now', async (t) => {
  const { say, memory } = him(t);
  await say('remember my sister is Anna');
  await say('my sister’s name is Beth now');
  assert.deepEqual(memory.items.map((f) => f.text), ['My sister’s name is Beth']);
  for (const s of ['my manager is out today', 'my boss is so nice', 'my doctor is in Boston', 'my coach is The Best']) await say(s);
  assert.equal(memory.items.length, 1, 'what is only told goes past');
});
