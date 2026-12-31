'use strict';
// “Clean up the old versions of my beat”: one question that names the versions and the room, and nothing goes without a yes.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');

test('cleaning up asks once, with the versions and megabytes, and a no changes nothing', async () => {
  let skill, yes = false; const asked = [], swept = [];
  const talk = { daily: {}, use: () => {}, skills: [] }, voice = require('../src/main/parts/producer');
  const ctx = { talk: Object.assign(talk, { add: (s) => (skill = s), register: (s) => (skill = s) }), app: { getPath: () => '/nowhere' }, shell: {}, agent: { consent: async (q) => (asked.push(q), { yes }) }, parts: { craft: { list: () => [{ id: 'a', tool: 'music', title: 'Night Drive', at: Date.now(), files: [], folder: '/nowhere' }], spare: () => ({ spare: [{ version: 1, files: ['x'], size: 40 << 20 }, { version: 2, files: ['y'], size: 43 << 20 }], kept: [3] }), sweep: (id, v) => (swept.push(v), v) } } };
  voice(ctx); skill = talk.daily.producer || skill;
  const say = async () => (await skill.match('clean up the old versions of my beat').run()).answer;
  assert.equal(await say(), 'Then everything stays.'); assert.deepEqual(swept, []);
  assert.match(asked[0], /versions 1 and 2 of “Night Drive”\? That frees 83 MB/);
  yes = true;
  assert.equal(await say(), 'Done. Versions 1 and 2 of “Night Drive” can be made again: say “bring back version 2”. I’m leaving version 3, as another program may be using it.');
  assert.deepEqual(swept, [[1, 2]]);
});
