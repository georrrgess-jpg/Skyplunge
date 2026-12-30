'use strict';
// How a request of the making tools is laid out for the cache: first what never changes, then the chapters, then the wish.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { laid } = require('../src/main/craft/ask');

const said = (text) => ({ type: 'input_text', text }), long = (n) => 'a rule that matters '.repeat(n);
const input = [{ role: 'developer', content: [said(long(400))] }, { role: 'user', content: [said(`Asked for: ${long(80)}`)] }];
const marked = (m) => m.content.map((b) => !!b.prompt_cache_breakpoint);

test('brief, chapters and wish are kept apart, so that the next wish of this kind pays only for itself', () => {
  const out = laid(input, { more: [long(40), long(40)] });
  assert.deepEqual(marked(out[0]), [true]);
  assert.deepEqual(marked(out[1]), [false, true, true]);
  assert.match(out[1].content[2].text, /^Asked for/);
  assert.deepEqual(marked(laid(input, {})[1]), [true]);
});

test('nothing is kept that nobody will read again, and what was given is not changed', () => {
  assert.deepEqual(marked(laid(input, { more: [long(80)], on: false })[1]), [false, false]);
  assert.deepEqual(marked(laid(input, { more: ['short'] })[1]), [false, true], 'a mark for so little saves nothing');
  assert.deepEqual(laid(input, { more: [long(80)], marks: false }).flatMap(marked), [false, false, false]);
  assert.deepEqual(input.flatMap(marked), [false, false]);
});
