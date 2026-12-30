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

test('every small request on the side counts for the session it was asked in, however late its answer comes', async () => {
  const jpeg = Buffer.concat([Buffer.from([255, 216, 255]), Buffer.alloc(60), Buffer.from([255, 217])]).toString('base64');
  const label = { id: 'a', kind: 'text', label: 'Contact details' };
  const word = { text: 'Bonjour' };
  const signal = new AbortController().signal;
  const asks = {
    'a form': (ctx) => { const m = require('../src/main/paperwork/match'); return m.ask(ctx, m.prepare([label], {}), [0], signal); },
    'a window in another language': (ctx) => { const m = require('../src/main/translation/request'), cache = new Map(); return m.translate(ctx, m.prepare([[word]], 'English', cache), cache, signal, () => {}); },
    'a photo': (ctx) => require('../src/main/camera/ask').ask(ctx, { photo: 'data:image/jpeg;base64,' + jpeg, question: 'What is this?' }, signal),
    'a message that may be a scam': (ctx) => require('../src/main/guard/review').review(ctx, '{}', signal),
    'a document': (ctx) => { const m = require('../src/main/evidence/answers'); return m.answer(ctx, m.prepare([{ text: 'Total: 120', where: 'page 1' }], ['Total']), signal); },
    'a game': (ctx) => require('../src/main/sidekick/advice').identify(ctx, { name: 'A game' }, { kind: 'stuck' }, null, signal),
    'a video': (ctx) => require('../src/main/video/model').askModel(ctx, { instructions: '', payload: {} }, signal),
  };
  for (const [what, ask] of Object.entries(asks)) {
    const booked = [], thrift = { session: 1, refused: new Set(), pick: () => ({ model: 'm', effort: 'low', tier: 'default' }), cost: () => 0.02 };
    const agent = { spent: 0, limit: 1, thrift, socket: { once: async () => {
      thrift.session = 2;
      return { id: 'r', usage: {}, output: [{ type: 'web_search_call' }, { type: 'message', content: [{ type: 'output_text', text: '{}' }] }] };
    } } };
    // What becomes of the answer does not matter here, only where its bill goes.
    await ask({ agent, talk: { addCost: (usd, here, by, kind, session) => booked.push(session) }, settings: { key: () => 'k' } }).catch(() => {});
    assert.deepEqual([...new Set(booked)], [1], what);
  }
});

test('words that are changed or explained count for the session they were asked in', async () => {
  const { Lane } = require('../src/main/text/lane'), booked = [], thrift = { session: 1 };
  const agent = Object.assign(new EventEmitter(), { thrift, running: true, withinBudget: async () => true });
  const talk = Object.assign(new EventEmitter(), { epoch: 1, request: 1, by: null, setState() {}, addCost: (usd, here, by, kind, session) => booked.push(session) });
  const writer = { tell: async (words, wish, o) => { thrift.session = 2; o.onCost(0.01, 'think'); throw new Error('that is all'); } };
  const lane = new Lane({ talk, agent, writer }), signal = new AbortController().signal;
  lane.craft = { make: async (text, w, o) => { thrift.session = 2; o.onCost(0.01, 'think'); } };
  await lane.words({}, 'Some words', {}, signal);
  thrift.session = 1;
  await lane.tell({ text: 'Some words' }, { about: 'true', wish: 'Is it true?' }, signal).catch(() => {});
  assert.deepEqual(booked, [1, 1]);
});
