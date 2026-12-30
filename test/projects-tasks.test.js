'use strict';
// Ten everyday tasks in somebody's own code, from the sentence to the finished thing: real git, real node, answers of the
// model that are written down. ./projects/bench.js counts what they take.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { TASKS } = require('./projects/tasks');
const { perform } = require('./projects/desk');

for (const task of TASKS) {
  test(task.name, async (t) => {
    const r = await perform(t, task);
    assert.ok(r.letters < 26000, `${r.letters} letters went to the model`);
    assert.ok(r.turns <= task.before.turns);
  });
}
