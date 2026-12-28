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
