'use strict';
// Hold the connection at each handoff. All packets, credentials and replies
// stay in memory. Nothing is written to the user's settings or real desktop.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const Module = require('node:module');
const tick = () => new Promise((resolve) => setImmediate(resolve));
const aborted = (e) => e.code === 'aborted' || e.name === 'AbortError';

const connections = [];
class Wire extends EventEmitter {
  static OPEN = 1;
  constructor(_, { headers }) {
    super();
    this.who = headers.Authorization;
    this.sent = [];
    this.readyState = 0;
    connections.push(this);
  }
  open() { this.readyState = 1; this.emit('open'); }
  ping() { queueMicrotask(() => this.emit('pong')); }
  send(packet) { this.sent.push(JSON.parse(packet)); }
  complete(i, value) {
    this.emit('message', JSON.stringify({ type: 'response.completed', stream_id: this.sent[i].stream_id, response: value }));
  }
  close() { this.readyState = 3; this.emit('close'); }
  terminate() {
    if (this.readyState === 0) this.emit('error', new Error('closed before opening'));
    this.close();
  }
}
const load = Module._load;
let ResponsesSocket;
try {
  Module._load = function (id, ...rest) { return id === 'ws' ? Wire : load.call(this, id, ...rest); };
  ({ ResponsesSocket } = require('../src/main/openai'));
} finally {
  Module._load = load;
}
const { rig } = require('./rig');

function socket(t) {
  connections.length = 0;
  const state = { key: 'first' };
  const socket = new ResponsesSocket(() => state.key);
  t.after(() => socket.close());
  return { socket, change() { state.key = 'next'; socket.close(); } };
}

for (const stage of ['connecting', 'just opened', 'waiting for an answer']) {
  test('switching keys while ' + stage + ' does not move a pending request to the replacement account', async (t) => {
    const { socket: s, change } = socket(t);
    const previous = s.accountSignal;
    const old = assert.rejects(s.create({ input: 'before' }, { aside: true }), aborted);
    const first = connections[0];
    if (stage !== 'connecting') first.open();
    if (stage === 'waiting for an answer') await tick();
    change();
    const fresh = s.create({ input: 'after' }, { aside: true });
    const second = connections[1];
    await old;
    assert.equal(previous.aborted, true);
    assert.equal(s.accountSignal.aborted, false);
    assert.equal(first.readyState, 3);
    assert.equal(first.who, 'Bearer first');
    assert.equal(second.who, 'Bearer next');
    assert.deepEqual(first.sent.map((m) => m.input), stage === 'waiting for an answer' ? ['before'] : []);
    // The previous finally handler must not reset a new handshake.
    const ready = s.ready();
    assert.equal(connections.length, 2);
    second.open();
    assert.equal(await ready, second);
    await tick();
    assert.deepEqual(second.sent.map((m) => m.input), ['after']);
    if (first.sent.length) first.complete(0, 'wrong account');
    second.complete(0, 'right account');
    assert.equal(await fresh, 'right account');
    assert.equal(s.handlers.size, 0);
    assert.equal(connections.length, 2);
  });
}

test('a stalled or cancelled request never steals the answer or receipt for a later one', async (t) => {
  const { socket: s } = socket(t);
  const ctl = new AbortController(), late = [];
  const first = assert.rejects(s.create({ input: 'abandoned' }, { aside: true, signal: ctl.signal, onLate: (r) => late.push(r.id) }), aborted);
  const [wire] = connections;
  wire.open();
  await tick();
  ctl.abort();
  await first;
  const pending = Array.from({ length: 10 }, (_, i) => s.create({ input: i }, { aside: true }));
  await tick();
  assert.equal(new Set(wire.sent.map((m) => m.stream_id)).size, 11);
  wire.complete(0, { id: 'late', usage: { input_tokens: 1 } });
  assert.deepEqual(late, ['late']);
  for (let i = 10; i > 0; --i) wire.complete(i, wire.sent[i].input);
  assert.deepEqual(await Promise.all(pending), Array.from({ length: 10 }, (_, i) => i));
  assert.equal(s.handlers.size, 0);
});

test('a synchronous write failure leaves no timer or event handler on the socket', async (t) => {
  const { socket: s } = socket(t);
  const pending = s.create({ input: 'one' });
  const [wire] = connections;
  wire.send = () => { throw Error('test write failed'); };
  wire.open();
  await assert.rejects(pending, /test write failed/);
  assert.equal(s.handlers.size, 0);
});

test('an account change interrupts question backoff before a second call and clears answer caches', async (t) => {
  const { socket: s, change } = socket(t);
  const { chat } = rig(t).talk;
  chat.socket = s;
  chat.resetAccount();
  chat.kept.set('old', { text: 'private' });
  const attempted = [];
  s.create = async (body) => {
    attempted.push(body);
    throw Object.assign(Error('try later'), { code: 'rate', after: 50 });
  };
  const pending = assert.rejects(chat.ask('Why is the sky blue?'), aborted);
  await tick();
  assert.equal(attempted.length, 1);
  change();
  chat.resetAccount();
  await pending;
  assert.equal(chat.kept.size, 0);
  assert.equal(chat.last, null);
  assert.equal(attempted.length, 1);
});

test('a delayed free source cannot feed its results to a different account', async (t) => {
  const { socket: s, change } = socket(t);
  const { chat } = rig(t).talk;
  chat.socket = s;
  let finish;
  chat.sources = { find: () => new Promise((resolve) => (finish = resolve)) };
  const pending = assert.rejects(chat.ask('What is the current stock price of Microsoft today?'), aborted);
  await tick();
  assert.equal(typeof finish, 'function');
  change();
  finish('private answer');
  await pending;
  assert.equal(connections.length, 0);
  assert.equal(chat.kept.size, 0);
});

test('switching a key during approval retires context and pending consent, preserving spend and limits', async (t) => {
  const { talk, agent } = rig(t);
  await talk.start({ voice: false });
  talk.cost = agent.spent = .37;
  agent.limit = .5;
  agent.remember('user', 'private question');
  agent.note('private answer');
  agent.previousId = 'old';
  agent.pendingImages = ['screenshot'];
  agent.facts = ['secret'];
  talk.lastLine = talk.lastVoice = 'private reply';
  talk.chat.kept.set('old', { text: 'private' });
  const decision = agent.askApproval('Can I proceed?');
  const prompt = agent.approval.id;
  let retired = 0;
  talk.on('account-changed', () => ++retired);
  talk.accountChanged();
  agent.answer(true, '', prompt);
  assert.equal((await decision).yes, false);
  assert.equal(retired, 1);
  assert.deepEqual([agent.spent, agent.limit, talk.cost], [.37, .5, .37]);
  assert.deepEqual([agent.history, agent.sideNotes, agent.pendingImages, agent.facts], [[], [], [], []]);
  assert.equal(agent.previousId, null);
  assert.equal(talk.chat.kept.size, 0);
  assert.equal(talk.lastLine + talk.lastVoice, '');
});

test('a late task cannot emit a stale caption, speak, or submit work after replacement', async (t) => {
  const { talk, captions, spoken, log } = rig(t);
  await talk.start({ voice: false });
  let release;
  const old = talk.requests.run({ account: talk.account }, async () => {
    await new Promise((resolve) => (release = resolve));
    talk.emit('caption', { kind: 'say', text: 'private' });
    talk.emit('speak', { text: 'private' });
    return talk.submit('Press Ctrl+W');
  });
  talk.accountChanged();
  release();
  assert.equal((await old).retryBlocked, true);
  assert.equal(captions.includes('private'), false);
  assert.equal(spoken.includes('private'), false);
  assert.equal(log.includes('key ctrl+w'), false);
  await talk.submit('What is 21 + 21?');
  assert.ok(captions.some((c) => /42/.test(c)));
});

test('the next request waits for interrupted work to finish clearing late notes', async (t) => {
  const { talk, agent, captions } = rig(t);
  await talk.start({ voice: false });
  agent.running = true;
  talk.accountChanged();
  const next = talk.submit('What is 15 + 15?');
  await tick();
  assert.equal(captions.some((line) => /30/.test(line)), false);
  agent.note('late old note');
  agent.running = false;
  agent.emit('finished');
  await next;
  assert.equal(agent.retiring, null);
  assert.equal(agent.sideNotes.includes('late old note'), false);
  assert.ok(captions.some((line) => /30/.test(line)));
});
