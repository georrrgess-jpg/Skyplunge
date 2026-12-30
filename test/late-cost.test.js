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

test('cards, rules, plans, holograms, tutorials, pictures, phone talk and reworded typing: a late bill stays with the session that asked', async (t) => {
  // Each part keeps its line to OpenAI to itself, so it is noted here as it is made.
  const made = [], note = (file, name) => { const all = require(file), Kind = all[name]; all[name] = class extends Kind { constructor(o) { super(o); made.push([name, this]); } }; };
  note('../src/main/text/once', 'Once');
  note('../src/main/art/images', 'ImageMaker');
  note('../src/main/tutorial/narrator', 'Narrator');
  const b = await require('./all-parts').everyone(t, { bare: true, real: true }), { talk, agent, ctx } = b, { thrift } = agent, owners = new Map();
  for (const part of ['learn', 'rules', 'buildplan', 'holo', 'tutorials', 'art']) {
    made.length = 0;
    // On its own once more, to know which line is whose. What else it does at the start is not looked at.
    try { require('../src/main/parts/' + part)({ ...ctx, parts: { ...ctx.parts } }); } catch (e) { if (!made.length) throw e; }
    owners.set(part, [...made]);
  }
  const booked = [];
  talk.addCost = (usd, here, by, kind, session) => booked.push([usd > 0, kind, session]);
  const late = async (what, kind, ask) => {
    booked.length = 0;
    const { session } = thrift;
    await ask(() => { thrift.session = session + 1; });
    assert.deepEqual(booked, [[true, kind, session]], what);
  };
  const line = (part, name) => owners.get(part).find(([n]) => n === name)[1];
  const once = (part) => late(part, 'think', (wake) => {
    const o = line(part, 'Once');
    o.writer.sure = async (said, { onCost }) => { wake(); onCost(0.01, 'think'); return { text: '{}' }; };
    return o.data('brief', {}, 'ask');
  });
  await once('learn');
  await once('rules');
  await once('buildplan');
  await once('holo');
  await once('tutorials');
  await late('the voice of a tutorial', 'speak', (wake) => { const { voice } = line('tutorials', 'Narrator'), session = voice.session(); wake(); voice.emit('cost', 0.01, session); });
  await late('art', 'picture', async (wake) => {
    const fake = await require('./fake-images').start(), maker = line('art', 'ImageMaker');
    process.env.BOB_API_BASE = fake.base;
    maker.getKey = () => 'k';
    try { const picture = maker.make({ prompt: 'A fox' }); wake(); await picture; } finally { delete process.env.BOB_API_BASE; await fake.close(); }
  });
  await late('talk', 'call', (wake) => {
    const call = talk.live;
    Object.assign(call, { may: () => true, Phone: class extends EventEmitter { start() { return new Promise(() => {}); } close() {} clock() { return 0; } } });
    call.ring({ named: true });
    const phone = call.ringing;
    call.cancel();
    wake();
    phone.emit('seconds', 30);
  });
  await late('typing', 'think', (wake) => {
    const { Typist } = require('../src/main/pen/typist'), typist = Object.create(Typist.prototype);
    Object.assign(typist, { talk, agent, pen: { left: { rest: 'Some words.' }, emit() {} }, writer: () => ({ change: async (rest, wish, { onCost }) => { wake(); onCost(0.01, 'think'); throw new Error('that is all'); } }) });
    return typist.reword('shorter').catch(() => {});
  });
});
