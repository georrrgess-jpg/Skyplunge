'use strict';
require('./own-home');
const { test } = require('node:test');
const { Worker } = require('node:worker_threads');
const assert = require('node:assert/strict');
const { pc, until } = require('./write-rig');
const proof = require('../src/main/parts/proof');

test('trying a paragraph before enabling proofreading never leaves a second dictionary running', async t => {
  const r = pc(t, { values: { proof: false } }), workers = [];
  r.ctx.proof = {
    deps: { manual: true },
    make() {
      const worker = new Worker(require.resolve('../src/main/proof/worker'));
      workers.push(worker);
      return worker;
    },
  };
  t.after(() => Promise.all(workers.map(w => w.terminate())));
  const api = proof(r.ctx);
  const call = r.visit('proof'), input = { text: 'I will recieve it tomorrow.' };
  for (let round = 1; round <= 3; round++) {
    const preview = await call('tryOut', input);
    assert.equal(preview[0].kind, 'spelling');
    await call('turn', { on: true });
    assert.ok(api.inside.reader);
    assert.deepEqual(await call('tryOut', input), preview);
    assert.equal(workers.length, round, 'one worker for the page and live checks');
    await call('turn', { on: false });
    await until(() => workers.every(w => w.threadId === -1), 'the dictionary workers to exit');
  }
});

test('an in-flight preview and live proofreading share ownership until switched off', async t => {
  const r = pc(t, { values: { proof: false } }), workers = [];
  r.ctx.proof = { deps: { manual: true }, make() {
    const worker = new Worker(require.resolve('../src/main/proof/worker'));
    workers.push(worker);
    return worker;
  } };
  t.after(() => Promise.all(workers.map(w => w.terminate())));
  proof(r.ctx);
  const call = r.visit('proof'), input = { text: 'Please send the the file.' };
  const before = call('tryOut', input);
  await call('turn', { on: true });
  const after = call('tryOut', input);
  assert.deepEqual(await after, await before);
  assert.equal(workers.length, 1);
  await call('turn', { on: false });
  await until(() => workers[0].threadId === -1, 'the shared worker to exit');
});
