'use strict';
// What was asked for before he went to rest is not charged to the session after it.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { ask } = require('../src/main/daily/common');
const { Voice } = require('../src/main/voice');

test('an answer for a page that arrives after he was woken again counts for the session it was asked in', async () => {
  const booked = [], thrift = { session: 1, pick: () => ({ model: 'm', effort: 'low', tier: 'default' }), cost: () => 0.02 };
  const agent = { spent: 0, limit: 1, thrift, socket: { once: async () => {
    thrift.session = 2; // he went to rest and was woken while OpenAI was thinking
    return { id: 'r', usage: {}, output: [{ type: 'message', content: [{ type: 'output_text', text: '{"ok":true}' }] }] };
  } } };
  const talk = { addCost: (usd, here, by, kind, session) => booked.push([usd, session]) };
  await ask({ agent, talk, settings: { key: () => 'k' } }, 'x', {}, new AbortController().signal);
  assert.deepEqual(booked, [[0.02, 1]]);
});

test('the bill of a spoken sentence says in which session it was spoken', () => {
  const v = new Voice({ getKey: () => 'k', mode: () => 'natural' }), bills = [], line = { id: 1, session: 4 };
  v.on('cost', (usd, session) => bills.push([usd > 0, session]));
  v.replies.set('a', line);
  v.onEvent({ type: 'response.done', response: { id: 'a', status: 'completed', usage: { output_tokens: 10 } } });
  v.onEvent({ type: 'response.done', response: { id: 'b', status: 'completed', usage: { output_tokens: 10 } } });
  assert.deepEqual(bills, [[true, 4], [true, undefined]]);
  assert.ok(v instanceof EventEmitter);
});
