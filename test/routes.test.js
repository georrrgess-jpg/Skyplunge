'use strict';
// Does every sentence reach the right part? All of ./corpus/parts.js, each said to a new Bob with every part of him,
// with scripted replies: who takes it, that nobody takes it twice, and that only the risky ones ask first.
// routes-2 to routes-4 take the other sentences, so that they can run beside this one.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ask, reaches, RISKY } = require('./routes');

reaches(0);

test('what is risky asks first', async (t) => {
  for (const line of RISKY) assert.ok((await ask(t, line)).asks, line);
});

test('no two of his skills stand at the same place in the line, so that who hears a sentence first never hangs on the names of files', async (t) => {
  const b = await require('./all-parts').everyone(t), at = new Map();
  for (const { order, part } of b.talk.skills) {
    assert.ok(Number.isFinite(order), `${part} has no place`);
    assert.ok(!at.has(order), `${part} and ${at.get(order)} are both at ${order}`);
    at.set(order, part);
  }
  assert.ok(at.size > 100);
});
