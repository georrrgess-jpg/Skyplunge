'use strict';
// Real command dispatch and simulated Windows UI Automation. No desktop input.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { desk, el, KINDS: { EDIT, BUTTON } } = require('./aim-rig');

function focus(b, title, exe) {
  Object.assign(b.input.windows[0], { title, exe });
  b.input.title = title;
  b.input.windowAt = () => 1;
}

for (const [words, title, exe, name] of [
  ['Open Run', 'Run', 'explorer', 'Open:'],
  ['Open the Run dialog', 'Run', 'explorer.exe', 'Open:'],
  ['Open Windows Search', 'Search', 'SearchHost', 'Type here to search'],
  ['Search Windows', 'Start', 'StartMenuExperienceHost.exe', 'Search'],
]) {
  test(words + ' reuses the field and leaves its value private and untouched', async (t) => {
    const box = el(EDIT, name, 250, 70, { focused: true, runtime: [5, 88], value: 'a private existing entry' });
    const b = await desk(t, [box], { approval: 'always' });
    focus(b, title, exe);
    const reads = [], earlier = b.uia.focused.bind(b.uia);
    b.uia.focused = (opts) => { reads.push(opts); return earlier(opts); };
    await b.talk.submit(words, { direct: 'typed' });
    assert.equal(reads.length, 1);
    assert.equal(reads[0].identity, true);
    assert.ok(!reads[0].value);
    assert.deepEqual([b.log, b.questions, b.requests], [[], [], []]);
    assert.equal(box.value, 'a private existing entry');
    assert.match(b.captions.at(-1), /is open/);
    assert.doesNotMatch(JSON.stringify([b.captions, b.agent.history]), /private existing entry/);
  });
}

for (const change of ['unfocused', 'password', 'overlaid', 'identity', 'provider offline']) {
  test('an occupied launcher is never toggled if focus is uncertain ' + change, async (t) => {
    const box = el(EDIT, 'Open:', 250, 70, { focused: change !== 'unfocused', runtime: [5, 88], password: change === 'password' });
    const b = await desk(t, [box]);
    focus(b, 'Run', 'explorer');
    if (change === 'overlaid') b.things.push(el(BUTTON, 'Cover', 250, 70));
    if (change === 'identity') b.uia.lookAt = async () => ({ mine: true, runtime: 'changed' });
    if (change === 'provider offline') b.uia.focused = async () => { throw new Error('unavailable'); };
    const messages = [];
    b.talk.on('local-caption', (c) => messages.push(c.text));
    const outcome = await b.talk.submit('Open Run');
    assert.equal(outcome?.retryBlocked, true);
    assert.equal(outcome.ok, false);
    assert.equal(messages.length, 1);
    assert.deepEqual([b.log, b.requests], [[], []]);
  });
}

test('if Search comes to the front during approval, Bob leaves it open without sending a toggle', async (t) => {
  const b = await desk(t, [el(EDIT, 'Search', 250, 70, { focused: true })], { approval: 'always' });
  b.talk.on('approval', (q) => {
    if (!q) return;
    focus(b, 'Search', 'SearchHost');
    setImmediate(() => b.agent.answer(true));
  });
  await b.talk.submit('Open Windows Search');
  assert.equal(b.questions.length, 1);
  assert.deepEqual([b.log, b.requests], [[], []]);
  assert.match(b.captions.at(-1), /Search is open/);
});

test('a lookalike Run in a browser is not the launcher, and a refusal is final', async (t) => {
  const b = await desk(t, [el(EDIT, 'Open:', 250, 70, { focused: true })], { approval: 'always' });
  focus(b, 'Run', 'chrome');
  b.talk.on('approval', (q) => q && setImmediate(() => b.agent.answer(false)));
  const result = await b.talk.submit('Open Run');
  assert.equal(result?.retryBlocked, true);
  assert.equal(b.questions.length, 1);
  assert.deepEqual([b.log, b.requests], [[], []]);
});
