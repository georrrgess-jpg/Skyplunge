'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { rig } = require('./rig');
const { world } = require('./corpus/world');
const { planEarly } = require('../src/main/local');

const openers = [
  ['run', 'win+r', ['Open Run.', 'Open the Run menu.', 'Can you open the Run dialog?',
    'Open the Windows Run dialog box.', 'Please bring up the Run box.']],
  ['search', 'win+s', ['Search Windows.', 'Open Windows Search.', 'Show me the Windows Search box.',
    'Could you bring up Windows Search?']],
];

test('bare launcher requests from a normal window only open the requested field', async (t) => {
  const r = rig(t);
  r.input.windows = world();
  await r.talk.start({ voice: false });
  const grab = t.mock.method(r.screen, 'grab'), vet = t.mock.method(r.agent, 'vet');
  for (const [launcher, combo, phrases] of openers) {
    for (const s of phrases) {
      const { complete, steps } = r.talk.understand(s);
      assert.equal(complete, true, s);
      assert.deepEqual(steps.map((k) => [k.kind, k.combo, k.launcher, k.solo]), [['key', combo, launcher, true]], s);
      const before = r.log.length;
      await r.talk.submit(s);
      assert.deepEqual(r.log.slice(before), [`key ${combo}`], s);
      assert.deepEqual(vet.mock.calls.at(-1).arguments[0], { op: 'key', combos: [combo.split('+')] }, s);
    }
  }
  assert.deepEqual([r.pasted, r.requests, r.asides, grab.mock.callCount()], [[], [], [], 0]);
});

test('spoken launcher names reach the same shortcut with all skills enabled', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected network request'); });
  const { everyone } = require('./all-parts');
  const b = await everyone(t, { bare: true, fetch });
  b.input.windows = world();
  const grab = t.mock.method(b.screen, 'grab');
  for (const [, combo, phrases] of openers) {
    for (const s of phrases) {
      const before = b.log.length;
      assert.equal((await b.route(s)).who, 'here', s);
      assert.deepEqual(b.log.slice(before), [`key ${combo}`], s);
    }
  }
  assert.deepEqual([fetch.mock.callCount(), grab.mock.callCount()], [0, 0]);
});

test('a reusable launcher never turns a second clause into submit, paste or another keystroke', async (t) => {
  const r = rig(t);
  r.input.windows = world();
  await r.talk.start({ voice: false });
  const errors = [];
  for (const s of [
    'Open Run and press Enter', 'Open the Run menu, then hit Return',
    'Bring up the Run dialog and paste', 'Open Run then press the space key',
    'Open Windows Search and press Enter', 'Search Windows and then press enter',
    'Open Run and type calc', 'Open Run and launch the last command',
    'Open the Run dialog when I ask', 'Open Run if it is safe',
    'Open Run with the previous command', 'Open Windows Search for my tax returns',
    'Open Run. Press Enter.', 'Open Run and press Enter twice', 'Open Run, then paste and press Enter',
  ]) {
    const read = r.talk.reading(s);
    const got = (read.parts || [read.text]).flatMap((p) => r.talk.understand(p).steps);
    if (got.some((p) => p.launcher)) errors.push([s, read, got.map((p) => p.combo)]);
    assert.deepEqual(planEarly(s, r.talk.env).filter((p) => p.launcher), [], s);
    assert.deepEqual(r.talk.understand(s).steps.filter((p) => p.launcher), [], s);
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(r.log, []);
});

test('declining an always-ask launcher approval leaves the keyboard untouched', { timeout: 5000 }, async (t) => {
  const r = rig(t, { approval: 'always' });
  r.input.windows = world();
  await r.talk.start({ voice: false });
  for (const [, , [s]] of openers) {
    const question = once(r.talk, 'approval'), done = r.talk.submit(s);
    await question;
    assert.deepEqual(r.log, []);
    r.agent.answer(false);
    assert.equal((await done)?.ok, false, s);
    assert.deepEqual(r.log, []);
  }
  assert.deepEqual([r.requests, r.asides], [[], []]);
});
