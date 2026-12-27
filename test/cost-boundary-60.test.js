'use strict';
// Use the real streaming response dispatcher, with a wire that never opens
// a connection. Record each actual send and settle replies in chosen order.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ResponsesSocket, responseCost, SEARCH_USD } = require('../src/main/openai');
const { rig } = require('./rig');
const tick = () => new Promise((r) => setImmediate(r));
const current = 'What are the latest headlines from Paris?';
const sky = 'Why is the sky blue?';
const output = (text) => [{ type: 'message', content: [{ text }] }];
const usage = { input_tokens: 2000, output_tokens: 250 };
const search = { type: 'web_search_call' };
const close = (got, expected) => assert.ok(Math.abs(got - expected) < 1e-9, got + ' vs ' + expected);

async function setup(t) {
  const r = rig(t, { budget: .10 });
  const { talk, agent } = r;
  const socket = new ResponsesSocket(() => 'test');
  const sent = [], events = [];
  socket.handlers = new Map();
  socket.checkBudget = () => agent.checkBudget();
  const wire = { send(packet) {
    const body = JSON.parse(packet);
    sent.push(body);
    const event = events.shift();
    if (event) queueMicrotask(() => socket.handlers.get(body.stream_id)?.(event));
  } };
  socket.ready = async () => wire;
  talk.chat.socket = socket;
  await talk.start({ voice: false });
  talk.chat.resetAccount();
  t.after(() => socket.close());
  return { ...r, socket, wire, sent, events };
}

for (const end of ['incomplete', 'failed']) {
  test('a ' + end + ' result with usage is charged once, even when the reply is retried', async (t) => {
    const { talk, agent, events, sent } = await setup(t);
    const more = { input_tokens: 1000, output_tokens: 80 };
    events.push(
      { type: 'response.' + end, response: { usage, output: [search], error: { code: 'server_error', message: 'busy' } } },
      { type: 'response.completed', response: { usage: more, output: output('Scattering.') } },
    );
    await talk.answer(sky);
    assert.equal(sent.length, 2);
    const expected = SEARCH_USD + responseCost(sent[0].model, usage, sent[0].service_tier) + responseCost(sent[1].model, more, sent[1].service_tier);
    close(talk.cost, expected);
    close(agent.spent, expected);
    close(talk.chat.last.usd, expected);
    assert.equal(talk.chat.last.searches, 1);
  });
}

for (const end of ['completed', 'incomplete']) {
  test('a ' + end + ' empty answer cannot buy a retry after using up the session allowance', async (t) => {
    const { agent, talk, events, questions, sent, requests } = await setup(t);
    agent.spent = talk.cost = .099;
    agent.on('approval', (q) => setImmediate(() => agent.answer(false, '', q.id)));
    events.push({ type: 'response.' + end, response: { usage, output: [search] } });
    const result = await talk.answer(current);
    assert.equal(result.ok, false);
    assert.ok(agent.spent > .1);
    assert.equal(questions.length, 1);
    assert.equal(questions[0].budget, true);
    assert.equal(sent.length, 1);
    assert.equal(requests.length, 0);
  });
}

test('a delayed handshake cannot spend the last of an allowance already used by a different task', async (t) => {
  const { talk, agent, socket, wire, sent } = await setup(t);
  socket.ready = async () => { agent.spent = agent.limit; return wire; };
  const result = await talk.answer(sky);
  assert.equal(result.ok, false);
  assert.equal(sent.length, 0);
  assert.equal(socket.handlers.size, 0);
});

for (const saved of [false, true]) {
  test('a delayed web search obeys Saver at send time ' + (saved ? '(permanent)' : '(this session)'), async (t) => {
    const { talk, agent, socket, wire, sent, events } = await setup(t);
    const get = agent.settings.get;
    let pace = 'careful';
    agent.settings.get = (name) => name === 'pace' ? pace : get(name);
    socket.ready = async () => {
      if (saved) pace = 'saver';
      else agent.settings.sessionSaver = true;
      return wire;
    };
    events.push({ type: 'response.completed', response: { usage, output: output('A local example.') } });
    await talk.answer(current);
    assert.deepEqual(sent.map((m) => m.max_tool_calls), [1]);
    talk.chat.unlimited = true;
    await assert.rejects(talk.chat.ask('What are the latest headlines from Rome?'), { code: 'search_limit' });
    assert.equal(sent.length, 1);
  });
}

test('a no-search fallback after a transient failure is not saved as a verified current result', async (t) => {
  const { talk, events, sent } = await setup(t);
  events.push(
    { type: 'response.incomplete', response: { usage } },
    { type: 'response.completed', response: { usage, output: output('I could not verify that.') } },
    { type: 'response.completed', response: { usage, output: [search, ...output('New result.')] } },
  );
  const old = await talk.chat.ask(current);
  assert.equal(old.degraded, true);
  assert.ok(!old.looked);
  assert.equal(talk.chat.kept.size, 0);
  assert.equal((await talk.chat.ask(current)).text, 'New result.');
  assert.equal(sent.length, 3);
});

test('an aside that could not get an answer never falls through to the desktop', async (t) => {
  const { talk, events, sent, requests, captions } = await setup(t);
  events.push({ type: 'error', status: 401, error: { code: 'invalid_api_key', message: 'Denied' } });
  await talk.jobs.question(sky);
  assert.equal(sent.length, 1);
  assert.equal(requests.length, 0);
  assert.equal(talk.jobs.asides.length, 0);
  assert.ok(captions.some((text) => /key/i.test(text)));
});

test('a late receipt after rest is logged separately from the fresh session', async (t) => {
  const { talk, agent, socket, sent } = await setup(t);
  const retired = [];
  talk.on('late-paid', (r) => retired.push(r));
  const pending = talk.answer(current);
  await tick();
  assert.equal(sent.length, 1);
  talk.end();
  await pending;
  await talk.start({ voice: false });
  socket.handlers.get(sent[0].stream_id)({ type: 'response.completed', response: { usage, output: [search] } });
  assert.equal(talk.cost, 0);
  assert.equal(agent.spent, 0);
  assert.deepEqual(retired.map((r) => r.kind), ['think', 'search']);
  close(retired[0].usd, responseCost(sent[0].model, usage, sent[0].service_tier));
  close(retired[1].usd, SEARCH_USD);
  assert.equal(socket.handlers.size, 0);
});
