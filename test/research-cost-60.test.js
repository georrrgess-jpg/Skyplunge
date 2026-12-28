'use strict';
// Real queue, session and ResponsesSocket with a scripted, disconnected wire.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig } = require('./rig');
const { ResponsesSocket, responseCost, SEARCH_USD } = require('../src/main/openai');
const { Settings } = require('../src/main/settings');

const hotels = 'Find three hotels in Paris with prices';
const two = 'Here are two hotels.\n\n- First $90\n- Second $95';
const three = 'Here are three hotels.\n\n- First $90\n- Second $95\n- Third $99';
const usage = { input_tokens: 2000, output_tokens: 250 };
const tick = () => new Promise((resolve) => setImmediate(resolve));

async function setup(t, saver = true) {
  const { talk, agent } = rig(t, { budget: 1 }), { settings, thrift } = agent;
  const socket = new ResponsesSocket(() => assert.fail('no connection or credentials'));
  const sent = [], paid = [], late = [];
  const wire = { send: (raw) => sent.push(JSON.parse(raw)) };
  socket.handlers = new Map();
  socket.ready = async () => wire;
  talk.socket = agent.socket = talk.chat.socket = socket;
  talk.chat.resetAccount();
  const get = settings.get;
  Object.assign(settings, { get: (key) => key === 'pace' ? 'careful' : get(key), values: { pace: 'careful' }, pace: Settings.prototype.pace, sessionSaver: saver });
  talk.on('paid', (r) => paid.push(r));
  talk.on('late-paid', (r) => late.push(r));
  await talk.start({ voice: false });
  t.after(() => {
    for (const finish of [...socket.handlers.values()]) finish({ type: 'closed' });
  });
  const hold = () => {
    const gate = Promise.withResolvers();
    socket.ready = () => gate.promise;
    return () => gate.resolve(wire);
  };
  const emit = (index, event) => socket.handlers.get(sent[index].stream_id)?.(event);
  const reply = (index, text, searches = 0, type = 'response.completed') => {
    if (text) emit(index, { type: 'response.output_text.delta', delta: text });
    const output = Array.from({ length: searches }, () => ({ type: 'web_search_call' }));
    if (text) output.push({ type: 'message', content: [{ type: 'output_text', text }] });
    emit(index, { type, response: { output, usage, error: { code: 'server_error' } } });
  };
  return { talk, agent, settings, thrift, socket, jobs: talk.jobs, sent, paid, late, hold, emit, reply };
}

test('one incomplete research job pays for its partial reply and five searches exactly once', async (t) => {
  const b = await setup(t), job = b.jobs.aside(hotels);
  await tick();
  assert.equal(b.sent[0].max_tool_calls, 5);
  b.reply(0, 'I found a hotel', 5, 'response.incomplete');
  await tick();
  assert.equal(job.ended, 'failed');
  assert.equal(job.spent.going, false);
  assert.equal(b.jobs.busy, false);
  assert.equal(b.sent.length, 1);
  assert.equal(b.socket.handlers.size, 0);
  const thinking = responseCost(b.sent[0].model, usage, 'default'), web = SEARCH_USD * 5;
  assert.deepEqual(b.paid, [{ usd: thinking, kind: 'think' }, { usd: web, kind: 'search' }]);
  assert.equal(job.spent.searches, 5);
  assert.equal(job.spent.usd, thinking + web);
  assert.equal(b.talk.cost, job.spent.usd);
  assert.equal(b.agent.spent, job.spent.usd);
});

test('a charged failure before any words and a short streamed answer without a receipt both stop', async (t) => {
  const b = await setup(t);
  const paid = b.jobs.aside(hotels);
  await tick();
  const output = [{ type: 'web_search_call' }, { type: 'web_search_call' }];
  b.emit(0, { type: 'response.failed', response: { output, error: { code: 'server_error' } } });
  await tick();
  assert.equal(paid.ended, 'failed');
  assert.equal(paid.spent.searches, 2);
  const cut = b.jobs.aside(hotels);
  await tick();
  b.emit(1, { type: 'response.output_text.delta', delta: 'A first match' });
  b.emit(1, { type: 'closed' });
  await tick();
  assert.equal(cut.ended, 'failed');
  assert.equal(b.sent.length, 2);
  assert.deepEqual(b.paid.filter((r) => r.usd), [{ usd: 2 * SEARCH_USD, kind: 'search' }]);
});

test('a long broken reply delivered only in the final receipt is still shown as partial', async (t) => {
  const b = await setup(t), job = b.jobs.aside(hotels);
  await tick();
  const text = 'Here is the start.\n\n' + 'A complete line.\n'.repeat(20) + 'Cut here';
  b.emit(0, { type: 'response.incomplete', response: { usage, output: [{ type: 'message', content: [{ text }] }] } });
  await tick();
  assert.equal(job.partial, true);
  assert.match(job.result, /A complete line/);
  assert.doesNotMatch(job.result, /Cut here/);
  assert.equal(b.sent.length, 1);
});

test('an exhausted job keeps its first answer but cannot fund a correction or release dependent work', async (t) => {
  const b = await setup(t), job = b.jobs.aside(hotels);
  let ran = 0;
  const next = b.jobs.aside('Send the list', { after: [job], work: async () => (ran++, 'Sent.') });
  await tick();
  b.reply(0, two, 5);
  await tick();
  assert.equal(b.sent.length, 1);
  assert.equal(job.partial, true);
  assert.match(job.result, /Second \$95/);
  assert.equal(next.ended, 'failed');
  assert.equal(ran, 0);
});

test('a correction can spend only the remaining searches even if Saver is turned off', async (t) => {
  const b = await setup(t), job = b.jobs.aside(hotels);
  await tick();
  b.settings.sessionSaver = false;
  b.reply(0, two, 3);
  await tick();
  assert.deepEqual(b.sent.map((s) => s.max_tool_calls), [5, 2]);
  assert.match(JSON.stringify(b.sent[1].input), /One thing is missing/);
  b.reply(1, three, 2);
  await job.over;
  assert.equal(job.spent.searches, 5);
  assert.match(job.result, /Third \$99/);
  assert.ok(!job.partial);
  assert.equal(b.paid.length, 4);
});

test('enabling Saver during a correction subtracts earlier usage from the new limit', async (t) => {
  for (const used of [3, 5, 8]) {
    const b = await setup(t, false), job = b.jobs.aside(hotels);
    await tick();
    assert.equal(b.sent[0].max_tool_calls, 12);
    const open = b.hold();
    b.reply(0, two, used);
    await tick();
    b.settings.sessionSaver = true;
    open();
    await tick();
    if (used < 5) {
      assert.equal(b.sent[1].max_tool_calls, 5 - used);
      b.reply(1, three, 5 - used);
      await job.over;
      assert.equal(job.spent.searches, 5);
    } else {
      assert.equal(b.sent.length, 1);
      assert.equal(job.partial, true);
      assert.match(job.result, /Second/);
    }
  }
});

test('a slow connection rechecks Careful limits for both quick answers and research', async (t) => {
  const b = await setup(t, false), open = b.hold();
  const quick = b.talk.chat.ask('What are the latest headlines in Paris?');
  const job = b.jobs.aside(hotels);
  await tick();
  assert.equal(b.sent.length, 0);
  b.settings.sessionSaver = true;
  open();
  await tick();
  assert.deepEqual(b.sent.map((s) => s.max_tool_calls).sort(), [1, 5]);
  b.sent.forEach((s, i) => b.reply(i, s.max_tool_calls === 1 ? 'News.' : three));
  assert.equal((await quick).outcome, 'answered');
  await job.over;
  assert.equal(job.ended, 'done');
});

test('a dead socket retries once with the new cap, then stops', async (t) => {
  const b = await setup(t, false), job = b.jobs.aside(hotels);
  await tick();
  const open = b.hold();
  b.emit(0, { type: 'closed' });
  await tick();
  b.settings.sessionSaver = true;
  open();
  await tick();
  assert.deepEqual(b.sent.map((s) => s.max_tool_calls), [12, 5]);
  b.emit(1, { type: 'closed' });
  await tick();
  assert.equal(job.ended, 'failed');
  assert.equal(b.sent.length, 2);
});

test('a rejected cap, invalid input and a paid negative answer never launch another search', async (t) => {
  for (const param of ['max_tool_calls', 'input', null]) {
    const b = await setup(t), job = b.jobs.aside(hotels);
    await tick();
    if (param) b.emit(0, { type: 'error', status: 400, error: { code: 'invalid_request_error', message: 'Unknown parameter', param } });
    else b.reply(0, 'I couldn’t find any.', 1);
    await tick();
    assert.equal(job.ended, 'failed');
    assert.equal(b.sent.length, 1);
    if (param === 'max_tool_calls') assert.match(job.problem, /cheapest way/);
  }
});

test('a delayed research send cannot escape Saver on a legacy connection or a newly spent budget', async (t) => {
  for (const legacy of [true, false]) {
    const b = await setup(t, false), open = b.hold();
    b.talk.chat.unlimited = legacy;
    const job = b.jobs.aside(hotels);
    await tick();
    if (legacy) b.settings.sessionSaver = true;
    else b.agent.spent = b.agent.limit;
    open();
    await tick();
    assert.deepEqual(b.sent, []);
    assert.equal(job.ended, 'failed');
    assert.match(job.problem, legacy ? /cheapest way/ : /limit/);
    assert.equal(b.socket.handlers.size, 0);
  }
});

test('a date in a writing assignment does not offer paid search, real current topics still do', async (t) => {
  const b = await setup(t);
  for (const [text, search] of [
    ['Write a short birthday message for Sam today', false],
    ['Could you draft a wedding toast for tomorrow?', false],
    ['Please compose an invitation for next week', false],
    ['Translate this greeting now', false],
    ['Write a short message about today’s news', true],
    ['Write a letter with sources about the weather', true],
  ]) {
    const job = b.jobs.aside(text);
    await tick();
    const body = b.sent.at(-1);
    assert.equal(body.tools?.[0]?.type, search ? 'web_search' : undefined, text);
    assert.equal(body.max_tool_calls, search ? 5 : undefined, text);
    assert.equal(body.instructions.includes('use web search'), search, text);
    b.reply(b.sent.length - 1, 'Ready.\n\nHere it is.');
    await job.over;
  }
});

test('only empty transient failures get the bounded backoff, never a second round from the queue', async (t) => {
  const b = await setup(t);
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() });
  const job = b.jobs.aside(hotels);
  await tick();
  for (const [i, delay] of [1000, 3000, 20000].entries()) {
    assert.equal(b.sent.length, i + 1);
    b.emit(i, { type: 'response.incomplete' });
    await tick();
    t.mock.timers.tick(delay);
    await tick();
  }
  assert.equal(job.ended, 'failed');
  assert.equal(b.sent.length, 3);
  assert.deepEqual(b.paid, []);
  const recovered = b.jobs.aside(hotels);
  await tick();
  b.emit(3, { type: 'error', status: 503, error: { code: 'server_error' } });
  await tick();
  t.mock.timers.tick(1000);
  await tick();
  b.reply(4, three, 2);
  await recovered.over;
  assert.equal(recovered.ended, 'done');
  assert.equal(recovered.spent.searches, 2);
});

test('Stop interrupts a pending retry and leaves the next job alone', async (t) => {
  const b = await setup(t);
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() });
  const job = b.jobs.aside(hotels);
  await tick();
  b.emit(0, { type: 'error', status: 429, error: { message: 'Try again in 2s.' } });
  await tick();
  assert.equal(job.ended, undefined);
  b.talk.stopEverything();
  t.mock.timers.tick(5000);
  await tick();
  assert.equal(job.ended, 'stopped');
  assert.equal(b.sent.length, 1);
  const next = b.jobs.aside(hotels);
  await tick();
  b.reply(1, three, 1);
  await next.over;
  assert.equal(next.ended, 'done');
});

test('the running job still receives its own research costs', async (t) => {
  const b = await setup(t), ledger = b.thrift.begin();
  const job = b.jobs.aside(hotels, { own: true });
  await tick();
  b.reply(0, three, 3);
  await job.over;
  assert.ok(ledger.usd > 3 * SEARCH_USD);
  assert.equal(ledger.usd, job.spent.usd);
  assert.equal(ledger.usd, b.agent.spent);
});

test('old receipts still reach task accounting once, without debiting a newer job or session', async (t) => {
  for (const restart of [false, true]) {
    const b = await setup(t), task = 'synthetic-task', spent = [];
    b.talk.on('spent', (r) => spent.push(r));
    b.agent.by = task;
    const job = b.jobs.aside(hotels, { own: true });
    await tick();
    if (restart) {
      b.talk.end();
      await b.talk.start({ voice: false });
    } else b.talk.stopEverything();
    const next = b.thrift.begin();
    b.reply(0, 'Late result', 2, 'response.incomplete');
    b.reply(0, 'Duplicate', 2);
    await tick();
    const thinking = responseCost(b.sent[0].model, usage, 'default'), web = 2 * SEARCH_USD;
    const bill = [{ usd: thinking, kind: 'think' }, { usd: web, kind: 'search' }];
    assert.deepEqual(b.paid, restart ? [] : bill);
    assert.deepEqual(b.late, restart ? bill : []);
    assert.deepEqual(spent, [{ usd: thinking, by: task }, { usd: web, by: task }]);
    assert.equal(job.spent.usd, thinking + web);
    assert.equal(next.usd, 0);
    assert.equal(b.agent.spent, restart ? 0 : job.spent.usd);
    assert.equal(b.talk.cost, restart ? 0 : job.spent.usd);
  }
});
