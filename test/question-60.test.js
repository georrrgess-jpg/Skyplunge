'use strict';
// Failure and context boundaries between chat and desktop automation.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig } = require('./rig');

async function ready(t) {
  const r = rig(t);
  await r.talk.start({ voice: false });
  t.after(() => r.talk.end());
  const send = t.mock.method(r.agent, 'send', () => {});
  const grab = t.mock.method(r.screen, 'grab');
  return { ...r, send, grab };
}

const error = (code, extra) => Object.assign(new Error('temporary problem'), { code, ...extra });

for (const [code, after, count] of [
  ['busy', 0, 2], ['rate', 0, 2], ['rate', 12_000, 1], ['timeout', 0, 1],
  ['permission', 0, 1], ['network', 0, 1], ['region', 0, 1], ['incomplete', 0, 2],
]) {
  test('a general question cannot escalate to desktop use after ' + code + ' with delay ' + after, async (t) => {
    const b = await ready(t);
    b.chats.push(error(code, { after }), error(code, { after }), error(code));
    const result = await b.talk.answer('Why is the sky blue?');
    assert.equal(result?.ok, false);
    assert.equal(b.asides.length, count);
    assert.equal(b.send.mock.callCount(), 0);
    assert.equal(b.grab.mock.callCount(), 0);
    assert.equal(b.talk.busy, 0);
    assert.equal(b.talk.state, 'error');
  });
}

test('silent responses cannot escalate to a screenshot, explicit screen intent can', async (t) => {
  const b = await ready(t);
  b.chats.push('  ', '  ', 'SCREEN');
  const failed = await b.talk.answer('Why do leaves turn red?');
  assert.equal(failed?.ok, false);
  assert.equal(b.send.mock.callCount(), 0);
  assert.equal(b.grab.mock.callCount(), 0);
  await b.talk.answer('Which one is the right one?');
  assert.equal(b.send.mock.callCount(), 1);
  assert.equal(b.send.mock.calls[0].arguments[0], 'Which one is the right one?');
});

test('Stop cuts short the retry allowance and leaves the next request alone', async (t) => {
  const b = await ready(t);
  b.chats.push(error('rate', { after: 1300 }), 'The next reply.');
  const first = b.talk.answer('Why do leaves turn red?');
  await new Promise((r) => setImmediate(r));
  assert.equal(b.asides.length, 1);
  b.talk.stopEverything();
  const result = await first;
  assert.equal(result?.ok, false);
  assert.equal(b.asides.length, 1);
  assert.equal(b.send.mock.callCount(), 0);
  await b.talk.answer('What did you just say?');
  assert.equal(b.captions.at(-1), 'The next reply.');
});

test('Session Saver and the daily limit cannot degrade to uncapped searches on a legacy connection', async (t) => {
  const b = await ready(t);
  const chat = b.talk.chat;
  b.agent.settings.sessionSaver = true;
  b.chats.push(Object.assign(new Error('Unknown max_tool_calls'), { code: 'invalid_request_error', param: 'max_tool_calls' }));
  const query = 'What is the latest news on the strike?';
  assert.equal((await b.talk.answer(query)).ok, false);
  assert.match(b.captions.at(-1), /You chose the cheapest way/);
  assert.equal(b.asides.length, 1);
  assert.equal(b.asides[0].max_tool_calls, 1);
  assert.equal(chat.unlimited, true);
  b.agent.settings.sessionSaver = false;
  b.agent.settings.sparing = true;
  await assert.rejects(b.talk.jobs.think({ text: query, after: [], sources: [] }, new AbortController().signal), { code: 'search_limit' });
  assert.equal(b.asides.length, 1);
  b.agent.settings.sparing = false;
  b.chats.push('A normal fallback.');
  await b.talk.answer(query);
  assert.equal(b.asides.length, 2);
  assert.equal(b.asides[1].max_tool_calls, undefined);
  assert.equal(b.captions.at(-1), 'A normal fallback.');
});

test('after context rotation only one copy of recent answers survives and task notes stay intact', async (t) => {
  const { talk, agent } = await ready(t);
  const input = () => JSON.stringify(agent.buildInput([], { w: 800, h: 600 }, '', { kind: 'none', items: [] }));
  agent.previousId = 'server-held-context';
  agent.note('Important correction. Keep the draft open.');
  for (let i = 0; i < 10; i++) talk.told('Question number ' + i, 'Reply number ' + i + ' ' + 'long explanation '.repeat(35));
  const continued = input();
  assert.match(continued, /Important correction/);
  assert.equal((continued.match(/Reply number/g) || []).length, 5);
  assert.doesNotMatch(continued, /Question number 4/);
  assert.match(continued, /Question number 9/);
  assert.ok(continued.length < 3200, 'completed replies must be bounded');
  agent.forget();
  const rotated = input();
  assert.match(rotated, /Important correction/);
  assert.match(rotated, /Earlier in this session/);
  assert.equal((rotated.match(/Reply number/g) || []).length, 5);
  assert.equal((rotated.match(/Question number 9/g) || []).length, 1);
  assert.equal(agent.intervening.length, 0);
  assert.ok(agent.sideNotes.some((s) => s.includes('Important correction')));
  agent.resetSession();
  assert.doesNotMatch(input(), /Reply number|Important correction/);
});
