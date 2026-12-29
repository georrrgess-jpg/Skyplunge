'use strict';
// Run the actual local command competition, with no desktop and no account.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { everyone } = require('./all-parts');

test('Here catches a direct explanation before general conversation and releases follow-ups when idle', async (t) => {
  const { route, parts, talk } = await everyone(t);
  assert.equal((await route('Explain this right here', { direct: 'spoken' })).who, 'here');
  assert.equal((await route('Explain this Excel formula', { direct: 'typed' })).who, 'here');
  assert.equal(parts.here.up, false);
  for (const text of ['next', 'why', 'save this', 'explain gravity']) assert.equal(talk.daily.here.match(text), null);
});
