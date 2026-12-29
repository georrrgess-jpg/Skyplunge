'use strict';
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { getEventListeners } = require('node:events');
const { Recogniser } = require('../src/main/ocr/recogniser');

const count = signal => getEventListeners(signal, 'abort').length;
const rows = ['OK\t600\t500\t0\ten-US\t1', 'L', 'W\t1\t2\t3\t4\tHello'];
function fake(send) {
  const r = new Recogniser({ start: null });
  r.ready = async () => ({ first: 'en-US' });
  r.socket = { write: line => send(line, r) };
  return r;
}

test('one shared cancellation signal never retains completed images or removes other listeners', async () => {
  const r = fake((_, helper) => queueMicrotask(() => helper.hear(rows)));
  const ctl = new AbortController(), { signal } = ctl;
  let called = false;
  signal.addEventListener('abort', () => { called = true; });
  for (let i = 0; i < 24; i++) {
    const page = await r.read({ data: Buffer.alloc(65536, i), plain: true, signal });
    assert.equal(page.lines[0][0].text, 'Hello');
    assert.equal(count(signal), 1);
  }
  ctl.abort();
  assert.ok(called);
});

test('a failed read or startup also releases the cancellation listener', async () => {
  const { signal } = new AbortController();
  const broken = fake((_, helper) => queueMicrotask(() => helper.hear(['ERR\tlocked'])));
  await assert.rejects(broken.ask({ file: 'locked.pdf', signal }), { code: 'locked' });
  assert.equal(count(signal), 0);
  await assert.rejects(new Recogniser({ start: null }).ask({ file: 'missing', signal }), { code: 'none' });
  assert.equal(count(signal), 0);
});

test('cancelling queued and pending reads leaves the next response matched to its request', async () => {
  const sent = [], r = fake(line => sent.push(line));
  const ctl = new AbortController(), { signal } = ctl;
  const first = r.ask({ file: 'one', signal }), second = r.ask({ file: 'two', signal });
  await new Promise(setImmediate);
  assert.equal(sent.length, 1);
  ctl.abort();
  for (const p of [first, second, r.ask({ file: 'three', signal })]) await assert.rejects(p, { detail: 'stopped' });
  assert.equal(count(signal), 0);
  assert.equal(r.queue.length, 0);
  const last = r.ask({ file: 'four' });
  r.hear(['ERR\tfailed']);
  await new Promise(setImmediate);
  assert.equal(sent.length, 2);
  r.hear(rows);
  assert.equal((await last).lines[0][0].text, 'Hello');
});
