'use strict';
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Watch } = require('../src/main/pen/watch');

const start = 'At the town square the stalls';
const next = ' The next paragraph already belonged to the document.';
const beside = (text, after) => ({ text, after: after.slice(0, 40) });

test('a jump over an existing space cannot hide behind a later matching space', async () => {
  // The editor last showed part of the first line. It then drained a batch of
  // keys after the cursor moved one place right over the original separator.
  const now = { real: start.slice(0, -4) }, eye = new Watch({}, now);
  eye.seen(now.real, beside(now.real, next));
  const batch = ' open for breakfast at sunrise and ';
  now.real = start + batch;
  const at = beside(start + next[0] + batch, next.slice(1));
  assert.equal(at.text.slice(-24), now.real.slice(-24));
  assert.equal(eye.at(at, now.real), false, 'the extra space is in the unverified part of the line');
  assert.equal(await eye.elsewhere(at), batch, 'only the typed batch can be taken back');
});

test('the original separator can still look like the pending first space until the editor catches up', () => {
  const now = { real: start }, eye = new Watch({}, now);
  eye.seen(start, beside(start, next));
  now.real += ' ';
  assert.equal(eye.at(beside(start + next[0], next.slice(1)), now.real), 0, 'wait for the editor');
  assert.equal(eye.at(beside(now.real, next), now.real), true);
});
