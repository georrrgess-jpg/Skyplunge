'use strict';
// Real Session -> Agent -> Thrift -> ResponsesSocket, with an unconnected,
// deliberately slow transport. No account, network, desktop or user ledger.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig } = require('./rig');
const { ResponsesSocket, responseCost } = require('../src/main/openai');
const { TERRA } = require('../src/main/thrift');
const { PACES } = require('../src/main/settings');
const { Voice } = require('../src/main/voice');
const installCoach = require('../src/main/parts/coach');

const response = { usage: { input_tokens: 2000, input_tokens_details: { cache_write_tokens: 2000 } } };
const price = responseCost(TERRA, response.usage, 'default');
const tick = () => new Promise((resolve) => setImmediate(resolve));

async function delayed(t, { automatic = true } = {}) {
  const { talk, agent } = rig(t), { thrift } = agent;
  const socket = new ResponsesSocket(() => assert.fail('no real credentials'));
  const sent = [], late = [], paid = [];
  socket.handlers = new Map();
  talk.socket = agent.socket = socket;
  agent.settings.pace = () => PACES.careful;
  const reply = (at, type = 'response.completed') => socket.handlers.get(sent[at].stream_id)?.({ type, response });
  const fake = {
    send(data) {
      const at = sent.push(JSON.parse(data)) - 1;
      if (automatic) queueMicrotask(() => reply(at));
    },
  };
  const hold = () => {
    let open;
    const gate = new Promise((resolve) => { open = () => resolve(fake); });
    socket.ready = () => gate;
    return open;
  };
  const open = hold();
  talk.on('late-paid', (receipt) => late.push(receipt));
  talk.on('paid', (receipt) => paid.push(receipt));
  await talk.start({ voice: false });
  t.after(() => {
    for (const finish of socket.handlers.values()) finish({ type: 'closed' });
  });
  return { agent, talk, thrift, late, paid, socket, sent, reply, open, hold };
}

test('the last check after a slow connection refuses outdated or disallowed speculation', async (t) => {
  const cases = {
    'session saver': ({ agent }) => { agent.settings.sessionSaver = true; },
    'daily slowdown': ({ agent }) => { agent.settings.sparing = true; },
    'saved Saver pace': ({ agent }) => { agent.settings.pace = () => PACES.saver; },
    'budget consumed': ({ agent }) => { agent.spent = agent.limit; },
    'transport budget check': ({ socket }) => { socket.checkBudget = () => { throw Object.assign(Error('over budget'), { code: 'budget' }); }; },
    'pending approval': ({ agent }) => { agent.approval = { resolve() {} }; },
    'dictation': ({ talk }) => { talk.scribe = { on: true }; },
    'muted': ({ talk }) => { talk.muted = true; },
    'spurious noise': ({ talk }) => talk.speechEnd(false),
    'a later request': ({ talk }) => { talk.request = (talk.request || 0) + 1; },
    'stop': ({ talk }) => talk.stopEverything(),
    'rest': ({ talk }) => talk.end(),
    'a new session': async ({ talk }) => { talk.end(); await talk.start({ voice: false }); },
    'an account change': ({ talk }) => talk.accountChanged(),
  };
  for (const [scenario, interrupt] of Object.entries(cases)) {
    const b = await delayed(t);
    b.talk.speechStart();
    const pending = b.thrift.warming;
    assert.ok(pending, scenario);
    await interrupt(b);
    b.open();
    await pending;
    assert.deepEqual(b.sent, [], scenario);
    assert.deepEqual(b.paid, [], scenario);
    assert.deepEqual(b.late, [], scenario);
    assert.equal(b.thrift.prepareAfter, 0, scenario);
    assert.ok(!b.thrift.refused.has('prewarm') && !b.thrift.warming, scenario);
  }
});

test('a stopped handshake cannot block or clear a newer one, and the new receipt is counted once', async (t) => {
  const b = await delayed(t);
  b.talk.speechStart();
  const previous = b.thrift.warming;
  b.talk.stopEverything();
  assert.equal(b.thrift.warming, null);
  const open = b.hold();
  b.talk.speechStart();
  const current = b.thrift.warming;
  assert.ok(current && current !== previous);
  b.open();
  await previous;
  assert.equal(b.thrift.warming, current);
  assert.deepEqual(b.sent, []);
  open();
  await current;
  assert.equal(b.sent.length, 1);
  assert.equal(b.sent[0].prompt_cache_options.prewarm, true);
  assert.ok(b.thrift.warm(TERRA));
  assert.deepEqual(b.paid, [{ usd: price, kind: 'think' }]);
  assert.deepEqual(b.late, []);
  assert.equal(b.agent.spent, price);
});

test('a reconnect cannot replay an obsolete speculative request after Saver takes effect', async (t) => {
  const b = await delayed(t, { automatic: false });
  b.talk.speechStart();
  const pending = b.thrift.warming;
  b.open();
  await tick();
  assert.equal(b.sent.length, 1);
  const reconnect = b.hold();
  b.reply(0, 'closed');
  await tick();
  b.agent.settings.sessionSaver = true;
  reconnect();
  await pending;
  assert.equal(b.sent.length, 1);
  assert.equal(b.socket.handlers.size, 0);
  assert.deepEqual(b.paid, []);
  assert.deepEqual(b.late, []);
});

test('a prewarm already sent can settle after Stop without charging a later job or session', async (t) => {
  for (const restarted of [false, true]) {
    const b = await delayed(t, { automatic: false });
    b.talk.speechStart();
    const pending = b.thrift.warming;
    b.open();
    await tick();
    assert.equal(b.sent.length, 1);
    if (restarted) {
      b.talk.end();
      await b.talk.start({ voice: false });
    } else b.talk.stopEverything();
    const next = b.thrift.begin();
    b.reply(0);
    b.reply(0);
    await pending;
    assert.equal(next.usd, 0);
    assert.equal(b.talk.cost, restarted ? 0 : price);
    assert.equal(b.agent.spent, restarted ? 0 : price);
    assert.deepEqual(b.late, restarted ? [{ usd: price, kind: 'think' }] : []);
    assert.deepEqual(b.paid, restarted ? [] : [{ usd: price, kind: 'think' }]);
    assert.ok(!b.thrift.warm(TERRA) && !b.thrift.idleWarmth);
  }
});

test('failed or incomplete cache writes with actual usage are counted exactly once', async (t) => {
  for (const kind of ['response.failed', 'response.incomplete']) {
    const b = await delayed(t, { automatic: false });
    b.talk.speechStart();
    const pending = b.thrift.warming;
    b.open();
    await tick();
    b.reply(0, kind);
    await pending;
    assert.deepEqual(b.paid, [{ usd: price, kind: 'think' }]);
    assert.equal(b.talk.cost, price);
    assert.equal(b.agent.spent, price);
    assert.equal(b.socket.handlers.size, 0);
    assert.ok(!b.thrift.warm(TERRA));
  }
});

function recording(t) {
  const messages = [], costs = [], windows = [], local = [];
  const voice = new Voice({ mode: () => 'natural', getKey: () => assert.fail('no real credentials') });
  const ws = {
    readyState: 1,
    send(json) { messages.push(JSON.parse(json)); },
    close() { ws.readyState = 3; },
  };
  voice.ws = ws;
  voice.ready = async () => ws;
  voice.on('cost', (usd) => costs.push(usd));
  voice.on('windows', (line) => windows.push(line));
  voice.on('audio', (frame) => local.push(frame));
  const requests = () => messages.filter((m) => m.type === 'response.create');
  const emit = (event) => {
    if (voice.ws === ws && ws.readyState === 1) voice.onEvent(event);
  };
  const acknowledge = () => emit({ type: 'response.created', response: { id: 'r1', metadata: requests()[0].response.metadata } });
  const finish = () => emit({ type: 'response.done', response: { id: 'r1', status: 'cancelled', usage: { output_tokens: 100 } } });
  t.after(() => voice.rest());
  return { voice, ws, messages, requests, costs, windows, local, emit, acknowledge, finish };
}

test('sixteen speech bursts during a rate limit make only one optional handshake per service', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1234567890 });
  for (const cached of [false, true]) {
    const { talk, socket, thrift } = await delayed(t);
    const { voice, ws, requests } = recording(t);
    talk.voice = voice;
    thrift.idleWarmth = cached; // exercises the connection-only path too
    const limited = () => Object.assign(Error('slow down'), { code: 'rate', after: 90000 });
    let responses = 0, voices = 0;
    socket.ready = async () => { responses++; throw limited(); };
    voice.ready = async () => { voices++; throw limited(); };
    for (let i = 0; i < 16; ++i) {
      talk.speechStart();
      talk.speechEnd(false);
      await tick();
    }
    assert.deepEqual([responses, voices], [1, 1]);
    t.mock.timers.tick(89999);
    voice.warm();
    talk.comes();
    await tick();
    assert.deepEqual([responses, voices], [1, 1], 'respect the longer retry delay');
    assert.equal(voice.offUntil, 0, 'no fallback penalty for a failed probe');
    // A real line and a real answer bypass the speculative cooldown.
    voice.ready = async () => { voices++; return ws; };
    socket.ready = async () => {
      responses++;
      return { send: (text) => socket.handlers.get(JSON.parse(text).stream_id)({ type: 'response.completed', response }) };
    };
    voice.say('My answer.');
    await socket.create({ model: TERRA });
    await tick();
    assert.deepEqual([responses, voices, requests().length], [2, 2, 1]);
    voice.stop();
    t.mock.timers.tick(1);
    talk.comes();
    voice.warm();
    await tick();
    assert.deepEqual([responses, voices], [3, 3]);
  }
});

test('Saver immediately cancels speech but the same account still gets its one usage receipt', async (t) => {
  for (const alreadyCreated of [true, false]) {
    const { talk, agent } = await delayed(t);
    const { voice, costs, messages, requests, windows, local, emit, acknowledge, finish } = recording(t);
    const { settings } = agent, get = settings.get;
    settings.get = (key) => key === 'voice' ? (settings.sessionSaver ? 'windows' : 'natural') : get(key);
    voice.localOnly = () => settings.sessionSaver;
    const win = { isFocused: () => true, isVisible: () => true };
    let coach;
    installCoach({
      settings, talk, agent, speaker: voice, onSettings() {}, onQuit: (fn) => t.after(fn),
      home: { window: () => win, page: (_, handlers) => { coach = handlers; }, tell() {} },
      parts: { start: { purse: { saved: { days: {}, kinds: {} }, last: 0 } } },
    });
    voice.say('An answer in progress.');
    await tick();
    assert.equal(requests().length, 1);
    if (alreadyCreated) acknowledge();
    coach.level({ level: 'cheapest', only: true });
    if (!alreadyCreated) acknowledge();
    assert.equal(voice.current, null);
    assert.equal(messages.filter((m) => m.type === 'response.cancel').length, 1);
    emit({ type: 'response.output_audio.delta', response_id: 'r1', delta: Buffer.alloc(480, 1).toString('base64') });
    finish();
    finish();
    assert.equal(costs.length, 1);
    assert.ok(costs[0] > 0);
    assert.equal(local.length, 0, 'no late playback');
    voice.say('A new answer.', { as: 'natural' });
    assert.deepEqual(windows, ['A new answer.']);
    assert.equal(requests().length, 1);
    voice.rest();
    assert.equal(voice.ws, null, 'ordinary rest still closes the old account');
  }
});

test('budget questions, refusals and explicit read aloud never make an over-limit voice request', async (t) => {
  const { voice, local, messages, windows, costs } = recording(t);
  const open = t.mock.method(voice, 'ready');
  voice.withinBudget = () => false;
  voice.warm();
  voice.check();
  voice.say('Do you want me to continue?', { urgent: true });
  voice.say('I will stop here.');
  voice.say('Read this aloud.', { as: 'natural' });
  voice.hold('Already here.', Buffer.alloc(480, 3));
  voice.say('Already here.');
  await tick();
  assert.deepEqual(windows, ['Do you want me to continue?', 'I will stop here.', 'Read this aloud.']);
  assert.equal(open.mock.callCount(), 0);
  assert.equal(local.length, 1, 'a free cached clip remains available');
  assert.deepEqual(messages, []);
  assert.deepEqual(costs, []);
});

test('a budget exhausted during a handshake keeps each line local and an approved refill unlocks only new work', async (t) => {
  const { voice, requests, windows, costs } = recording(t);
  let room = true;
  voice.withinBudget = () => room;
  voice.say('First sentence.');
  voice.say('Next sentence.', { more: true });
  room = false;
  await tick();
  assert.equal(requests().length, 0);
  assert.deepEqual(windows, ['First sentence.', 'Next sentence.']);
  assert.equal(voice.current, null);
  assert.equal(voice.queue.length, 0);
  room = true;
  voice.say('Approved now.');
  await tick();
  assert.equal(requests().length, 1);
  assert.match(requests()[0].response.input[0].content[0].text, /Approved now/);
  assert.deepEqual(costs, []);
});

test('the first streamed answer plays at 93 ms and the superseded status cannot speak at 2507 ms', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1234567890 });
  const { voice, acknowledge, finish, local, costs, requests, windows, messages } = recording(t);
  const first = Buffer.alloc(4800, 7), next = Buffer.alloc(4800, 9);
  voice.hold('All set.', first);
  voice.hold('Here is the next line.', next);
  voice.say('Looking now.', { kind: 'say' });
  await tick();
  acknowledge();
  t.mock.timers.tick(93);
  voice.say('All set.', { kind: 'speak' });
  assert.deepEqual(local.map((x) => x.pcm), [first]);
  voice.say('Here is the next line.', { kind: 'speak', more: true });
  assert.deepEqual(local.map((x) => x.pcm), [first, next]);
  assert.equal(messages.filter((m) => m.type === 'response.cancel').length, 1);
  t.mock.timers.tick(2414);
  finish();
  finish();
  assert.equal(costs.length, 1);
  assert.equal(requests().length, 1);
  assert.deepEqual(windows, []);
  assert.equal(local.length, 2);
});

test('continuations, questions and audible progress keep their place in the queue', async (t) => {
  for (const scenario of ['more', 'question', 'audible']) {
    const { voice, acknowledge, messages, emit, local } = recording(t);
    voice.hold('The answer.', Buffer.alloc(480, 7));
    voice.say(scenario === 'question' ? 'May I continue?' : 'Checking.', { kind: 'say' });
    await tick();
    acknowledge();
    if (scenario === 'audible') emit({ type: 'response.output_audio.delta', response_id: 'r1', delta: Buffer.alloc(480, 3).toString('base64') });
    voice.say('The answer.', { kind: 'speak', more: scenario === 'more' });
    assert.equal(voice.current.kind, 'say', scenario);
    assert.equal(voice.queue.length, 1, scenario);
    assert.equal(local.length, scenario === 'audible' ? 1 : 0, scenario);
    assert.ok(!messages.some((m) => m.type === 'response.cancel'), scenario);
    voice.stop();
  }
});
