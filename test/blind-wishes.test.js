'use strict';
// What the blind test for wishes (./blind/wishes-run.js) taught, played again with the answers that were given then; and that its
// programs tell a wish that came true from one that did not.
require('./own-home');
process.env.BOB_TEST = 'whole';
const test = require('node:test');
const assert = require('node:assert/strict');
const { play } = require('./blind/meaning/play');
const lessons = require('./blind/meaning/lessons');
const { tuned, held } = require('./blind/meaning/wishes');

/** Answers from a list, whatever is asked, and keeps the letters. */
function reader(answers) {
  const letters = [], left = [...answers];
  return { letters, ask: async (letter) => { if (/^# A SIDE TASK/.test(letter)) return 'OK'; letters.push(letter); return left.shift() ?? 'done That is all.'; } };
}

for (const e of lessons) {
  test(e.why, async () => {
    const { letters, ask } = reader(e.answers), r = await play(e, 'lesson', ask);
    if (e.first) assert.match(letters[0], e.first);
    (e.next || []).forEach((re, n) => assert.match(letters[n + 1] || '', re));
    assert.deepEqual([r.parts, r.never, r.asked], [e.parts.map(() => true), e.never.map(() => false), false], JSON.stringify(r.acts));
  });
}

test('a wish that only got words is not counted as done, and there are no two alike', async () => {
  const r = await play(tuned[0], 'none', async () => 'done All of it is done.');
  assert.ok(r.parts.every((p) => !p));
  const all = [...tuned, ...held].map((e) => [].concat(e.say).join(' '));
  assert.equal(new Set(all).size, all.length);
  assert.ok(all.length >= 60);
});
