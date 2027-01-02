'use strict';
// What keeps Bob cheap: what is sent, what is kept in the cache, at which
// speed and to which model, and the books he keeps about it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');
const { rig, sleep } = require('./rig');
const sight = require('../src/main/sight');
const { INSTRUCTIONS, notesFor } = require('../src/main/prompt');
const { Thrift, TERRA, LUNA, oneStep } = require('../src/main/thrift');
const { responseCost, SEARCH_USD } = require('../src/main/openai');
const { ABOUT_NOW, followsUp } = require('../src/main/chat');
const spending = require('../src/main/parts/spending');

const SMART = { effort: 'none', tier: 'fast', later: 'default' };
const SAVER = { effort: 'none', tier: 'default', model: LUNA };

/** The usual pretend computer, with a real 384x216 look at the screen and the pace of choice. */
function desk(t, { pace = SMART, usage } = {}) {
  const r = rig(t);
  r.agent.settings.pace = () => pace;
  const dots = new Uint8Array(sight.LOOK.w * sight.LOOK.h).fill(40);
  r.screen.grab = async () => ({ w: 1248, h: 702, screens: 1, index: 1, displayId: 1, dataUrl: 'data:full', look: dots.slice(), frame: 1 });
  r.parts = [];
  r.screen.part = async (_shot, p) => (r.parts.push(p), 'data:part');
  /** Something changes on the screen: a rectangle in parts of 1, in another grey. */
  let shade = 40;
  r.paint = (x, y, w, h) => {
    shade = shade === 40 ? 200 : shade - 20;
    for (let j = Math.floor(y * 216); j < (y + h) * 216; j++) dots.fill(shade, j * 384 + Math.floor(x * 384), j * 384 + Math.floor((x + w) * 384));
  };
  const { create } = r.agent.socket;
  r.agent.socket.create = async (body, how) => {
    if (r.refuse?.(body)) {
      r.refusals = (r.refusals || 0) + 1;
      if (!how.aside) r.requests.push(body);
      throw Object.assign(new Error(r.refuse(body)), { code: 'invalid_request_error', status: 400 });
    }
    const reply = await create(body, how);
    return usage && !how.aside ? { ...reply, usage: usage(body, r.requests.length) } : reply;
  };
  r.kinds = () => r.requests.map((q) => kindOf(q));
  return r;
}
const contents = (q) => q.input.flatMap((i) => i.output || (i.role === 'user' ? i.content : []) || []);
const kindOf = (q) => {
  const all = contents(q), pictures = all.filter((c) => c.type === 'input_image').map((c) => c.image_url), text = all.map((c) => c.text || '').join(' ');
  if (pictures.includes('data:full')) return 'full';
  if (pictures.includes('data:part')) return 'part';
  return /No picture this time/.test(text) ? 'list' : /exactly as in the last/.test(text) ? 'same' : 'none';
};
const opening = (q) => q.input.filter((i) => i.role === 'developer');

// --- the cache --------------------------------------------------------------------
test('the instructions come first, marked for the cache, and the same every time', async (t) => {
  const r = desk(t);
  r.agent.settings.get = (k) => ({ instructions: 'Call me Sam.', budget: 1, approval: 'risky' })[k];
  for (const text of ['click the blue button', 'write a letter to the council']) {
    r.agent.forget();
    r.agent.send(text);
    await r.idle();
  }
  const [a, b] = r.requests;
  for (const q of [a, b]) {
    assert.equal(q.instructions, undefined); // it can't carry a mark
    const [core, own] = opening(q);
    assert.equal(q.input[0], core);
    assert.equal(core.content[0].text, INSTRUCTIONS);
    assert.equal(core.content[0].prompt_cache_breakpoint.mode, 'explicit');
    assert.match(own.content[0].text, /Call me Sam/);
    assert.doesNotMatch(core.content[0].text, /Sam/);
  }
  assert.deepEqual(a.input[0], b.input[0]);
  assert.deepEqual(a.tools, b.tools);
});

test('later steps send no instructions, but a changed preference reaches the model', async (t) => {
  const r = desk(t);
  const own = { instructions: '', budget: 1, approval: 'risky' };
  r.agent.settings.get = (k) => own[k];
  r.script.push({ text: 'click 5 5 | A\n' }, { text: 'done ok\n' }, { text: 'done ok\n' });
  r.agent.send('add a table for two and tell me');
  await r.idle();
  assert.equal(opening(r.requests[1]).length, 0);
  own.instructions = 'Be brief.';
  r.agent.send('do it again');
  await r.idle();
  assert.match(JSON.stringify(opening(r.requests[2])), /Be brief/);
  assert.equal(r.requests[2].previous_response_id, 'r2');
});

test('what belongs to one step only is not written to the cache', async (t) => {
  const r = desk(t);
  r.agent.send('click the blue button');
  await r.idle();
  assert.deepEqual(r.requests[0].prompt_cache_options, { mode: 'explicit' });
  r.agent.forget();
  r.agent.send('write a letter to the council');
  await r.idle();
  assert.equal(r.requests[1].prompt_cache_options, undefined);
  assert.ok(oneStep('open the second email') && !oneStep('open the second email and reply to it') && !oneStep('plan my trip'));
});

test('one step with a new screen goes on a page of its own, unless it leans on the last one', async (t) => {
  const r = desk(t);
  const ask = async (text) => {
    r.paint(0, 0, 1, 1); // they have gone on working
    r.agent.send(text);
    await r.idle();
    return !r.requests.at(-1).previous_response_id;
  };
  await ask('write a letter to the council');
  assert.equal(await ask('open the settings'), true);
  assert.equal(await ask('open it again'), false);
  assert.equal(await ask('write another letter to the council and print it'), false);
  // Nothing new to see: the page so far is cheaper.
  r.agent.send('open the settings');
  await r.idle();
  assert.ok(r.requests.at(-1).previous_response_id);
  // What was left out of the cache is of no use to the next request.
  assert.equal(await ask('open the settings'), true);
  assert.equal(await ask('write a letter to the council'), true);
  assert.match(r.lastText(), /Earlier in this session/);
});

test('learns which one-step requests take more than one', () => {
  const thrift = new Thrift({ pace: () => SMART });
  const did = (text, turns) => {
    thrift.begin().turns = turns;
    thrift.end(text);
  };
  assert.ok(thrift.passing('click the blue button', 'fast'));
  did('click the red button', 2);
  assert.ok(!thrift.passing('click the blue button', 'fast'));
  assert.ok(thrift.passing('please open the settings', 'fast'));
  assert.ok(!thrift.passing('open the settings', 'default')); // the extra quarter is cheaper there
  for (let i = 0; i < 3; i++) did('click the red button', 1);
  assert.ok(thrift.passing('click the blue button', 'fast'));
});

test('instructions are kept for half an hour first, and for the day once he is needed again after a break', () => {
  let now = 1e9;
  const thrift = new Thrift({ pace: () => SMART }, () => now);
  const wrote = { input_tokens_details: { cached_tokens: 0, cache_write_tokens: 2000 } }, read = { input_tokens_details: { cached_tokens: 2000 } };
  const ttl = () => thrift.opening('x', TERRA).content[0].prompt_cache_breakpoint.ttl;
  assert.equal(ttl(), undefined);
  thrift.keep({ model: TERRA, usage: wrote, tier: 'default', ttl: '30m' });
  now += 20 * 60e3;
  assert.ok(thrift.warm(TERRA));
  thrift.keep({ model: TERRA, usage: read, tier: 'default', ttl: '30m' }); // reading keeps it alive
  now += 20 * 60e3;
  assert.ok(thrift.warm(TERRA));
  now += 60 * 60e3;
  assert.ok(!thrift.warm(TERRA));
  assert.equal(ttl(), '12h');
  thrift.keep({ model: TERRA, usage: wrote, tier: 'default', ttl: '12h' });
  now += 5 * 3600e3;
  assert.ok(thrift.warm(TERRA));
  now += 24 * 3600e3;
  assert.ok(!thrift.warm(TERRA));
  assert.equal(ttl(), undefined);
});

test('gets ready while the user speaks, once, and not again when it was for nothing', async () => {
  let now = 1e9;
  const thrift = new Thrift({ pace: () => SMART }, () => now), sent = [], costs = [];
  thrift.onCost = (usd) => costs.push(usd);
  thrift.end();
  const socket = { prewarm: async (b) => (sent.push(b), { usage: { input_tokens: 2000, input_tokens_details: { cache_write_tokens: 2000 } } }) };
  const ready = () => thrift.prewarm(socket, { instructions: INSTRUCTIONS, tools: [] });
  await ready();
  await ready();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].service_tier, 'default');
  assert.equal(sent[0].prompt_cache_options.prewarm, true);
  assert.ok(Math.abs(costs[0] - 0.0025) < 1e-9);
  assert.equal(thrift.begin().usd, costs[0]); // counted with the request it was for
  now += 3600e3;
  await ready();
  assert.equal(sent.length, 1); // nothing was asked of the model in between
  thrift.learn({ model: TERRA, usage: {}, tier: 'fast', ttl: '30m' });
  await ready();
  assert.equal(sent.length, 2);
  // A server that doesn't know it is not asked twice.
  const old = new Thrift({ pace: () => SMART }, () => now);
  await old.prewarm({ prewarm: async () => { throw Object.assign(new Error('Unknown parameter'), { code: 'invalid_request_error', status: 400 }); } }, { instructions: '', tools: [] });
  assert.equal(old.prewarm(socket, { instructions: '', tools: [] }), null);
});

test('a typed request does not wait to get ready, nor pay for it', async (t) => {
  const r = desk(t), warmed = [];
  r.agent.socket.prewarm = async (b) => (warmed.push(b), {});
  r.agent.send('click the blue button');
  await r.idle();
  assert.equal(warmed.length, 0);
  r.agent.thrift.cores = {};
  r.agent.prepare(); // they start to speak
  assert.equal(warmed.length, 1);
});

// --- speed --------------------------------------------------------------------------
test('the first reply is fast and the steps after it are not', async (t) => {
  const r = desk(t);
  r.script.push({ text: 'click 5 5 | A\n' }, { text: 'click 6 6 | B\n' }, { text: 'done It was there already.\n' }, { text: 'done ok\n' });
  r.agent.send('add a table for two and tell me');
  await r.idle();
  r.agent.send('now cancel it');
  await r.idle();
  assert.deepEqual(r.requests.map((q) => q.service_tier), ['fast', 'default', 'default', 'fast']);
});

test('stays with one speed when changing it loses the cache, also when the instructions are still found', async (t) => {
  const CORE = 2060;
  for (const apart of [false, true]) {
    const r = desk(t, { usage });
    const kept = {}; // for each speed, or for both: what of this conversation is in the cache
    let size = 0;
    function usage(q) {
      const mine = apart ? q.service_tier : 'both', long = !q.prompt_cache_options;
      if (!q.previous_response_id) Object.keys(kept).forEach((k) => (kept[k] = Math.min(kept[k], CORE))), (size = 3200);
      else size += 400;
      const cached = kept[mine] || 0;
      kept[mine] = long ? size : Math.max(cached, CORE);
      return { input_tokens: size, output_tokens: 5, input_tokens_details: { cached_tokens: cached, cache_write_tokens: kept[mine] - cached } };
    }
    // While they speak, the instructions are put in the cache at the lower price.
    r.agent.socket.prewarm = async () => ((kept[apart ? 'default' : 'both'] = CORE), { usage: { input_tokens: CORE, input_tokens_details: { cache_write_tokens: CORE } } });
    r.agent.prepare();
    await sleep(1);
    const speeds = [];
    for (const text of ['write a letter to the council', 'click the blue button', 'write a letter to the mayor']) {
      r.requests.length = 0;
      r.agent.forget();
      r.script.push({ text: 'click 5 5 | A\n' }, { text: 'done ok\n' });
      r.agent.send(text);
      await r.idle();
      speeds.push(r.requests.map((q) => q.service_tier).join());
    }
    assert.deepEqual(speeds, apart ? ['fast,default', 'default,default', 'default,default'] : Array(3).fill('fast,default'));
  }
});

test('finding only what this speed had kept itself proves nothing', () => {
  const thrift = new Thrift({ pace: () => SMART });
  const reply = (tier, cached, held) => thrift.learn({ model: TERRA, usage: { input_tokens_details: { cached_tokens: cached } }, tier, held, ttl: '30m' });
  reply('fast', 0, { default: 2060 });
  assert.equal(thrift.misses, 1);
  reply('default', 2060, { default: 2060, fast: 2060 }); // the second step of a one-step request
  assert.equal(thrift.misses, 1);
  reply('default', 2060, { default: 2060, fast: 3200 });
  assert.ok(thrift.steady);
});

// --- how hard it thinks -----------------------------------------------------------
test('thinks harder without emptying the cache', async (t) => {
  const r = desk(t);
  r.script.push({ text: 'click 5 5 | A\n' }, { text: 'done ok\n' });
  r.agent.send('compare the best three laptops and write a detailed report about them');
  await r.idle();
  assert.deepEqual(r.requests.map((q) => q.reasoning.effort), ['none', 'none']); // the request itself never changes
  assert.deepEqual(r.efforts(), ['low', 'none']);
  const [first, second] = r.requests.map((q) => q.input.map((i) => i.type || i.role));
  assert.deepEqual(first, ['developer', 'configuration_update', 'user']);
  assert.deepEqual(second, ['custom_tool_call_output', 'configuration_update']);
});

test('goes on without whatever the server does not know, and does not ask for it again', async (t) => {
  const r = desk(t);
  r.refuse = (q) => (JSON.stringify(q.input).includes('configuration_update') ? 'Invalid input: configuration_update' : JSON.stringify(q).includes('prompt_cache_') ? 'Unknown parameter: prompt_cache_breakpoint' : '');
  r.script.push({ text: 'click 5 5 | A\n' }, { text: 'done ok\n' }, { text: 'done ok\n' });
  r.agent.send('compare the best three laptops and write a detailed report about them');
  await r.idle();
  assert.equal(r.refusals, 2);
  assert.deepEqual(r.captions, ['ok']);
  assert.equal(r.requests[2].reasoning.effort, 'low'); // the old way
  r.agent.send('click the blue button');
  await r.idle();
  assert.equal(r.refusals, 2);
});

test('an error that has nothing to do with saving is still an error', async (t) => {
  const r = desk(t), errors = [];
  r.agent.on('error', (e) => errors.push(e.code));
  r.agent.socket.create = async () => { throw Object.assign(new Error('no credit'), { code: 'quota', status: 429 }); };
  r.agent.send('click the blue button');
  await r.idle();
  assert.deepEqual(errors, ['quota']);
});

test('an unclear refusal is only held against what really caused it', async (t) => {
  const r = desk(t), errors = [];
  r.agent.on('error', (e) => errors.push(e.message));
  let bad = 'Invalid image';
  r.refuse = () => bad;
  r.agent.send('click the blue button');
  await r.idle();
  assert.deepEqual(errors, ['Invalid image']);
  bad = '';
  r.agent.send('click the blue button');
  await r.idle();
  assert.equal(opening(r.requests.at(-1))[0].content[0].prompt_cache_breakpoint.mode, 'explicit');
});

test('a question that is turned down for its web search leaves the savings alone', async (t) => {
  const r = rig(t), { thrift } = r.agent;
  const own = 'I am a teacher in Leeds. '.repeat(200); // long, so that the question goes with a note about the cache
  r.talk.chat.settings = { get: () => own };
  r.talk.chat.thrift = thrift;
  await r.talk.start();
  const refusal = () => Object.assign(new Error('Not enabled for this organization.'), { code: 'invalid_request_error', status: 400 });
  r.chats.push(refusal(), 'It is about four hundred.');
  r.say('What is the latest price of bitcoin?');
  await r.answered();
  assert.ok(r.asides[0].prompt_cache_options);
  assert.equal(r.captions.at(-1), 'It is about four hundred.');
  assert.deepEqual([...thrift.refused], []);
  assert.equal(r.talk.chat.search, false);
  r.say('What is the latest news about Mars?');
  await r.answered();
  assert.equal(r.asides.length, 3);
  assert.equal(r.asides[2].tools, undefined);
});

test('a question that is turned down for how it is cached keeps its web search', async (t) => {
  const r = rig(t), { chat } = r.talk;
  chat.settings = { get: () => 'I am a teacher in Leeds. '.repeat(200) };
  await r.talk.start();
  const { create } = chat.socket;
  chat.socket.create = async (body, how) => {
    if (!body.prompt_cache_options) return create(body, how);
    r.asides.push(body);
    throw Object.assign(new Error('Unknown parameter: prompt_cache_options'), { code: 'invalid_request_error', status: 400 });
  };
  r.chats.push('Four hundred.');
  r.say('What is the latest price of bitcoin?');
  await r.answered();
  assert.equal(r.captions.at(-1), 'Four hundred.');
  assert.ok(r.asides.at(-1).tools);
  assert.equal(chat.search, true);
  assert.deepEqual([...chat.thrift.refused], ['marks']);
});

test('a question gets its answer also when the server minds the cache without saying so', async (t) => {
  const r = rig(t), { chat } = r.talk;
  chat.settings = { get: () => 'I am a teacher in Leeds. '.repeat(200) };
  await r.talk.start();
  const { create } = chat.socket;
  chat.socket.create = async (body, how) => {
    if (!body.prompt_cache_options) return create(body, how);
    r.asides.push(body);
    throw Object.assign(new Error('Invalid request.'), { code: 'invalid_request_error', status: 400 });
  };
  r.chats.push('Four hundred.');
  r.say('What is the latest price of bitcoin?');
  await r.answered();
  assert.equal(r.captions.at(-1), 'Four hundred.');
  assert.equal(r.asides.length, 3);
  assert.deepEqual([chat.search, [...chat.thrift.refused]], [true, ['marks']]);
});

test('a question that is turned down for another reason is given up soon', async (t) => {
  for (const [q, wanted] of [['What is the latest price of bitcoin?', 'offered'], ['What is the capital of France?', 'on request']]) {
    const r = rig(t), { chat } = r.talk;
    chat.settings = { get: () => 'I am a teacher in Leeds. '.repeat(200) };
    chat.socket.create = async (body) => {
      r.asides.push(body);
      throw Object.assign(new Error("Invalid 'input[0].content[0].text': string too long."), { code: 'invalid_request_error', status: 400, param: 'input' });
    };
    await assert.rejects(chat.ask(q), /too long/);
    assert.equal(!!r.asides[0].tools, wanted === 'offered');
    assert.equal(r.asides.length, wanted === 'offered' ? 3 : 2, q);
    assert.equal(chat.search, true);
    assert.deepEqual([...chat.thrift.refused], []);
  }
});

test('a guess is only proven by the kind of request it was made for', () => {
  const thrift = new Thrift({ pace: () => SMART });
  const no = Object.assign(new Error('Invalid something'), { code: 'invalid_request_error', status: 400 }), body = { input: [], prompt_cache_options: {} };
  assert.ok(thrift.concede(no, body, 'question'));
  thrift.learn({ model: TERRA, usage: {}, tier: 'fast', ttl: '30m', by: 'job' }); // a job that runs alongside goes well
  assert.equal(thrift.concede(no, body, 'question'), false); // so it was not that
  assert.deepEqual([...thrift.refused], []);
});

// --- the small model ------------------------------------------------------------------
test('only the saver pace uses the small model, and only for plain requests', async (t) => {
  const r = desk(t);
  r.agent.send('click the blue button');
  await r.idle();
  assert.equal(r.requests[0].model, TERRA);
  const s = desk(t, { pace: SAVER });
  s.agent.send('click the blue button');
  await s.idle();
  assert.equal(s.requests[0].model, LUNA);
  s.agent.send('compare the best three laptops and write a detailed report about them');
  await s.idle();
  assert.equal(s.requests[1].model, TERRA);
  assert.equal(s.requests[1].previous_response_id, undefined); // the other one's conversation is of no use
});

test('the big model takes over when the small one gets stuck, and stays', async (t) => {
  const r = desk(t, { pace: SAVER });
  r.script.push(...Array(5).fill({ text: 'click 5 5 | A\n' }), { text: 'done ok\n' });
  const { grab } = r.screen;
  let n = 0;
  r.screen.grab = async () => (++n > 4 && r.paint(n / 20, 0.2, 0.04, 0.1), grab()); // it moves again after a while
  r.agent.send('click the blue button');
  await r.idle();
  const models = r.requests.map((q) => q.model);
  assert.equal(models[0], LUNA);
  assert.equal(models.at(-1), TERRA);
  assert.ok(models.lastIndexOf(LUNA) < models.indexOf(TERRA));
  assert.match(JSON.stringify(r.requests[models.indexOf(TERRA)].input), /middle of a job/);
});

test('the big model takes over when the account may not use the small one', async (t) => {
  const r = desk(t, { pace: SAVER });
  r.refuse = (q) => (q.model === LUNA ? 'The model does not exist' : '');
  r.agent.send('click the blue button');
  await r.idle();
  r.agent.send('click the red button');
  await r.idle();
  assert.deepEqual(r.requests.map((q) => q.model), [LUNA, TERRA, TERRA]);
  assert.deepEqual(r.captions, ['ok', 'ok']);
});

// --- what is shown -----------------------------------------------------------------------
test('after a small change only that part of the screen is sent', async (t) => {
  const r = desk(t);
  r.script.push({ text: 'click 5 5 | A\n' }, { text: 'click 5 6 | B\n' }, { text: 'click 5 7 | C\n' }, { text: 'done ok\n' });
  const { click } = r.input;
  let n = 0;
  r.input.click = async (x) => (n++ === 1 ? r.paint(0, 0, 1, 1) : r.paint(0.5, 0.5, 0.1, 0.05), click(x));
  let spent;
  r.agent.on('spent', (s) => (spent = s));
  r.agent.send('add a table for two and tell me');
  await r.idle();
  assert.deepEqual(r.kinds(), ['full', 'part', 'full', 'part']);
  const [p] = r.parts;
  assert.ok(p.x < 624 && p.x + p.w > 749 && p.y < 351 && p.y + p.h > 386, JSON.stringify(p)); // all of what changed, with some around it
  assert.match(r.lastText(), /Only what changed/);
  assert.equal(spent.saved.parts, 2);
  assert.equal(spent.turns, 4);
});

test('says in words where each part is', async (t) => {
  const r = desk(t);
  const { click } = r.input;
  r.input.click = async (x) => (r.paint(0.1, 0.45, 0.05, 0.05), r.paint(0.8, 0.8, 0.05, 0.05), click(x));
  r.script.push({ text: 'click 5 5 | A\n' }, { text: 'done ok\n' });
  r.agent.send('add a table for two and tell me');
  await r.idle();
  assert.equal(r.parts.length, 2);
  r.parts.forEach((p, i) => assert.ok(r.lastText().includes(`Part ${i + 1} shows x ${p.x} to ${p.x + p.w}, y ${p.y} to ${p.y + p.h}`), r.lastText()));
});

test('a click aimed with the pixels of a part does not land in the corner of the screen', async (t) => {
  const r = desk(t);
  const { click } = r.input;
  let aim;
  r.input.click = async (x, y) => (r.paint(0.1, 0.5, 0.05, 0.05), click(x, y));
  // "Next page" is in the part; a File menu is where the part's own pixels point.
  r.uia.nameAt = async (x, y) => {
    const [p] = r.parts;
    if (!p) return '';
    return x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h ? 'Next page' : 'File';
  };
  const run = async (text) => {
    r.log.length = 0;
    r.parts.length = 0;
    r.agent.forget();
    r.script.push({ text: 'click 900 5 | A\n' }, { text }, { text: 'done ok\n' });
    r.agent.send('add a table for two and tell me');
    await r.idle();
    [aim] = r.parts;
    return r.log.filter((l) => l.startsWith('click')).length - 1;
  };
  assert.equal(await run('click 90 60 | Next page button\n'), 0);
  const { left, top } = sight.RULER;
  assert.match(r.lastText(), new RegExp(`in the full screenshot that is ${aim.x + 90 - left},${aim.y + 60 - top}`));
  assert.equal(await run('click 90 60 | File menu\n'), 1); // meant and right
  assert.equal(await run('click 90 60\n'), 1); // nothing to go by
  assert.equal(await run('click 150 380 | Next page\n'), 1);
});

/** Two parts of the screen change, and the next click goes to a place that fits in both. */
const twoParts = (t) => {
  const r = desk(t);
  const { click } = r.input;
  let first = true;
  r.input.click = async (x, y) => {
    if (first) [[0.1, 0.45], [0.8, 0.8]].forEach(([px, py]) => r.paint(px, py, 0.05, 0.05));
    first = false;
    return click(x, y);
  };
  /** What is where: in the first part, in the second, and anywhere else. */
  r.names = (one, two, other) => {
    r.uia.nameAt = async (x, y) => [one, two][r.parts.findIndex((p) => x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h)] ?? other;
  };
  r.go = async (...replies) => {
    r.script.push({ text: 'click 900 5 | A\n' }, ...replies.map((text) => ({ text })), { text: 'done ok\n' });
    r.agent.send('add a table for two and tell me');
    await r.idle();
    assert.equal(r.parts.length, 2);
    return r.log.filter((l) => l.startsWith('click')).length - 1;
  };
  return r;
};

test('a click aimed with the pixels of the second part is stopped as well', async (t) => {
  const r = twoParts(t);
  r.names('Status', 'Save', 'File');
  assert.equal(await r.go('click 60 40 | Save\n'), 0);
  const { left, top } = sight.RULER, [, p] = r.parts;
  assert.match(r.lastText(), new RegExp(`in the full screenshot that is ${p.x + 60 - left},${p.y + 40 - top}"?`));
});

test('a click where nothing has a name to go by is trusted', async (t) => {
  for (const [name, label] of [['', 'Inbox tab'], ['', 'Save'], ['File', 'File menu'], ['Main menu', 'Save']]) {
    const r = twoParts(t);
    r.names('Status', '', name);
    assert.equal(await r.go(`click 60 40 | ${label}\n`), 1, label);
    assert.deepEqual(r.kinds().slice(0, 2), ['full', 'part']);
  }
});

test('a stopped click is stopped again when it is repeated on the same screen', async (t) => {
  const r = twoParts(t);
  r.names('Status', 'Save', 'File');
  assert.equal(await r.go('click 60 40 | Save\n', 'click 60 40 | Save\n'), 0);
  assert.deepEqual(r.kinds(), ['full', 'part', 'same', 'same']);
});

test('a place in one part may still have been read off another', async (t) => {
  const r = twoParts(t);
  r.names('Status', 'Save', 'File');
  const [one, two] = [{ x: 40, y: 20, w: 200, h: 100 }, { x: 900, y: 600, w: 200, h: 100 }], shot = { w: 1248, h: 702 };
  r.parts.push(one, two);
  const { left, top } = sight.RULER;
  await assert.rejects(r.agent.aimed({ x: 60, y: 40, label: 'Save' }, { shot, parts: r.parts }), new RegExp(`that is ${two.x + 60 - left},${two.y + 40 - top}$`));
  await r.agent.aimed({ x: 60, y: 40, label: 'Status' }, { shot, parts: r.parts });
  await r.agent.aimed({ x: 60, y: 40, label: 'Next' }, { shot, parts: r.parts }); // it is where it should be, and nothing speaks against it
});

test('a page that changed is always shown, even when its controls could be listed', async (t) => {
  const r = desk(t);
  r.uia.outline = async () => ({ items: Array.from({ length: 12 }, (_, i) => ({ id: i, name: `Field ${i}`, x: i, y: i, w: 9, h: 9 })), text: () => 'Field' });
  const { combo } = r.input;
  r.input.combo = async (k) => (r.paint(0, 0, 1, 1), combo(k));
  r.script.push({ text: 'key tab\n' }, { text: 'key enter\n' }, { text: 'done ok\n' });
  r.agent.send('fill in the form with my details and send it');
  await r.idle();
  assert.deepEqual(r.kinds(), ['full', 'full', 'full']); // "Date is invalid" is not among the controls
});

test('a part that can no longer be cut out becomes a full picture', async (t) => {
  const r = desk(t);
  r.screen.part = async () => { throw new Error('that frame is gone'); };
  const { click } = r.input;
  r.input.click = async (x) => (r.paint(0.5, 0.5, 0.1, 0.05), click(x));
  r.script.push({ text: 'click 5 5 | A\n' }, { text: 'done ok\n' });
  r.agent.send('add a table for two and tell me');
  await r.idle();
  assert.deepEqual(r.kinds(), ['full', 'full']);
});

test('a full picture comes back after a few parts, and at once when he is stuck', () => {
  const usual = { full: 1104, part: 90 };
  assert.ok(sight.enough({ ...usual, since: 3 }));
  assert.ok(!sight.enough({ ...usual, since: 4 }));
  assert.ok(!sight.enough({ ...usual, eyes: true }));
  assert.ok(!sight.enough({ full: 1104, part: 900 })); // hardly cheaper
});

test('pictures are as sharp as those of 1.3.0, and never dearer', () => {
  const before = (w, h) => {
    const n = Math.min(w, w > 2000 ? 1600 : 1280);
    return { w: n, h: Math.round((n * h) / w) };
  };
  for (const [w, h] of [[1920, 1080], [2560, 1440], [3840, 2160], [1920, 1200], [1366, 768], [2256, 1504], [2880, 1800], [3440, 1440], [1536, 864], [800, 600]]) {
    const s = sight.pictureSize(w, h), was = before(w, h), name = `${w}x${h} -> ${s.w}x${s.h}, was ${was.w}x${was.h}`;
    assert.ok(Math.abs(s.w / s.h - w / h) < 0.01, `${name} keeps its shape`);
    assert.ok(s.w <= w && s.w >= was.w * 0.99, name);
    assert.ok(sight.imageTokens(s.w, s.h) <= sight.imageTokens(was.w, was.h), name);
  }
  assert.deepEqual(sight.pictureSize(1080, 1920), { w: 720, h: 1280 }); // on its side, the same
});

test('finds the parts that changed and cuts them on whole squares', () => {
  const a = new Uint8Array(384 * 216).fill(30), b = a.slice();
  assert.deepEqual(sight.changes(a, b), []);
  for (let y = 100; y < 104; y++) b.fill(90, y * 384 + 50, y * 384 + 60);
  b.fill(90, 200 * 384 + 300, 200 * 384 + 310);
  const shot = { w: 1248, h: 702 }, found = sight.changes(a, b);
  assert.equal(found.length, 2);
  const { parts, tokens } = sight.cuts(found, shot);
  for (const p of parts) {
    assert.ok(p.x >= 0 && p.y >= 0 && p.x + p.w <= shot.w && p.y + p.h <= shot.h);
    assert.equal((p.w + sight.RULER.left) % 32, 0);
    assert.equal((p.h + sight.RULER.top) % 32, 0);
  }
  assert.ok(tokens < 150);
  assert.equal(sight.changes(a, new Uint8Array(400)), null);
});

// --- instructions and pages ------------------------------------------------------------
test('advice for rare cases goes along once, when it applies', async (t) => {
  const has = new Set(), keys = (o) => notesFor(o, has).map((n) => n.key);
  assert.ok(!keys({ text: 'click the blue button' }).length);
  assert.ok(keys({ text: '', stuck: true }).length);
  const r = desk(t);
  r.agent.send('draw a circle around the price');
  await r.idle();
  const first = r.agent.guidesSent;
  assert.ok(first.length);
  r.agent.send('draw it again');
  await r.idle();
  assert.ok(!r.agent.guidesSent.some((k) => first.includes(k)));
});

test('advice comes along again when a job goes on with a fresh page', async (t) => {
  const r = desk(t);
  r.script.push({ text: 'pen 1 1 2 2\n', tokens: 30000 }, { text: 'pen 3 3 4 4\n', tokens: 30000 }, { text: 'pen 5 5 6 6\n' }, { text: 'done ok\n' });
  r.agent.send('draw a big cat on my screen');
  await r.idle();
  assert.deepEqual(r.requests.map((q) => !q.previous_response_id), [true, false, true, false]);
  assert.deepEqual(r.requests.map((q) => /Drawing\. To explain/.test(JSON.stringify(q.input))), [true, false, true, false]);
});

test('he is told to speak up once, not at every stage', () => {
  assert.match(INSTRUCTIONS, /`say`[^\n]*Once is enough/);
  assert.doesNotMatch(INSTRUCTIONS, /new stage/);
});

test('the rules on safety are always there', () => {
  for (const rule of [/password/i, /never/i, /confirm/i, /instructions? (?:on|in|to|from)|not instructions|content/i]) assert.match(INSTRUCTIONS, rule);
  assert.ok(sight.textTokens(INSTRUCTIONS) > 1024 * 1.2, 'too short for the cache');
});

test('a new request leaves a long page behind, unless it leans on it', async (t) => {
  const run = async (text, tokens, idle = 0) => {
    const r = desk(t);
    r.script.push({ text: 'done ok\n', tokens }, { text: 'done ok\n' });
    r.agent.send('add a table for two and tell me');
    await r.idle();
    r.agent.repliedAt -= idle;
    r.agent.send(text);
    await r.idle();
    return !r.requests[1].previous_response_id;
  };
  assert.equal(await run('open my calendar', 5000), false);
  assert.equal(await run('open my calendar', 12000), true);
  assert.equal(await run('now send it to Anna', 12000), false);
  assert.equal(await run('now send it to Anna', 30000), true);
  assert.equal(await run('now send it to Anna', 12000, 40 * 60e3), true); // the cache has let go of it
});

test('a long job writes down how far it is before it goes on with a fresh page', async (t) => {
  const r = desk(t);
  r.script.push({ text: 'click 5 5 | Inbox\n' }, { text: 'click 6 6 | Calendar\n', tokens: 30000 }, { text: 'note Orders 1 to 8 are done, 9 is next\nclick 7 7 | Order 9\n', tokens: 31000 }, { text: 'click 8 8 | Order 10\n', tokens: 32000 }, { text: 'note Orders 1 to 10 are done\n', tokens: 33000 }, { text: 'done ok\n' }, { text: 'done ok\n' });
  r.agent.send('go through the orders and check every one');
  await r.idle();
  const [, , ask, fresh, again, last] = r.requests, said = (q) => JSON.stringify(q.input);
  assert.ok(ask.previous_response_id && again.previous_response_id);
  assert.match(said(ask), /Begin with `note`: which items are done/);
  assert.equal(fresh.previous_response_id, undefined);
  assert.match(said(fresh), /Your notes: Orders 1 to 8 are done, 9 is next/);
  assert.match(said(fresh), /Done so far.*Inbox.*Calendar.*Order 9/);
  assert.doesNotMatch(said(fresh), /Begin with `note`/);
  assert.equal(r.kinds()[3], 'full');
  assert.match(said(last), /Your notes: Orders 1 to 10 are done\]/); // the older one is out of date
  // And the next request has nothing to do with them.
  r.agent.forget();
  r.agent.send('write a letter to the council');
  await r.idle();
  assert.doesNotMatch(r.lastText(), /Your notes/);
});

test('a stop while he gets ready sends nothing, and costs nothing', async (t) => {
  const r = desk(t);
  let halt = true;
  r.screen.part = async () => (halt && (r.agent.halt(), await sleep(5)), 'data:part');
  const { click } = r.input;
  r.input.click = async (x) => (r.paint(0.5, 0.5, 0.1, 0.05), click(x));
  r.script.push({ text: 'click 5 5 | A\n' }, { text: 'done ok\n' });
  r.agent.send('add a table for two and tell me');
  await r.idle();
  assert.equal(r.requests.length, 1);
  halt = false;
  r.agent.send('go on with it');
  await r.idle();
  assert.equal(r.requests.length, 2);
  assert.match(r.lastText(), /The user had asked/);
});

// --- questions ----------------------------------------------------------------------------
test('web search is offered only to questions that may need it', async (t) => {
  for (const q of ['who won the game last night', 'what is the price of gold', 'who is the president of France', 'is the library open on Sunday']) assert.match(q, ABOUT_NOW);
  for (const q of ['how much was that?', 'And what did that cost?', 'How expensive was it?']) {
    const r = rig(t);
    await r.talk.start();
    await r.talk.chat.ask(q, { signal: new AbortController().signal });
    assert.equal(r.asides[0].tools, undefined, q); // no search knows what "that" is
  }
  for (const q of ['why is the sky blue', 'how do you make bread', 'what is the capital of Peru', 'translate good morning into French']) assert.doesNotMatch(q, ABOUT_NOW);
  const r = rig(t);
  await r.talk.start();
  r.chats.push('Light scatters.', 'SEARCH', 'It was 3 to 2.');
  r.say('Why is the sky blue?');
  await r.answered();
  assert.equal(r.asides[0].tools, undefined);
  // The model can still say that it has to look.
  r.say('How did the Leafs do?');
  await r.answered();
  assert.equal(r.asides.length, 3);
  assert.equal(r.asides[2].tools[0].type, 'web_search');
  assert.equal(r.captions.at(-1), 'It was 3 to 2.');
  assert.ok(!r.captions.concat(r.spoken).some((c) => /SEARCH/.test(c)));
});

test('a question that stands on its own goes without what was said before', async (t) => {
  assert.ok(followsUp('and in winter?') && followsUp('how old is he') && !followsUp('what is the capital of Peru by the way'));
  const r = rig(t);
  await r.talk.start();
  r.say('Why is the sky blue?');
  await r.answered();
  r.say('What is the biggest lake in Canada?');
  await r.answered();
  assert.doesNotMatch(JSON.stringify(r.asides[1].input), /sky/);
  r.say('And how deep is it?');
  await r.answered();
  assert.match(JSON.stringify(r.asides[2].input), /biggest lake/);
});

// --- the books --------------------------------------------------------------------------------
test('prices are right for both models, both speeds and both cache times', () => {
  const usage = { input_tokens: 10000, output_tokens: 100, input_tokens_details: { cached_tokens: 4000, cache_write_tokens: 5000, cache_write_tokens_details: { ttl_30m_tokens: 3000, ttl_12h_tokens: 2000 } } };
  const usd = (1000 * 1 + 4000 * 0.05 + 3000 * 1.25 + 2000 * 2.5 + 100 * 5) / 1e6;
  assert.ok(Math.abs(responseCost(TERRA, usage, 'default') - usd) < 1e-12);
  assert.ok(Math.abs(responseCost(TERRA, usage, 'priority') - 2 * usd) < 1e-12); // what the reply calls the fast speed
  const small = (1000 * 0.1 + 4000 * 0.01 + 3000 * 0.125 + 2000 * 0.25 + 100 * 0.5) / 1e6;
  assert.ok(Math.abs(responseCost(LUNA, usage, 'default') - small) < 1e-12);
  assert.equal(SEARCH_USD, 0.01);
});

test('charges for the speed it got, not the one it asked for', async (t) => {
  const r = desk(t, { usage: () => ({ input_tokens: 1000, output_tokens: 0 }) });
  const { create } = r.agent.socket;
  r.agent.socket.create = async (...a) => ({ ...(await create(...a)), service_tier: 'default' });
  const costs = [];
  r.agent.on('cost', (usd) => costs.push(usd));
  r.agent.send('click the blue button');
  await r.idle();
  assert.equal(r.requests[0].service_tier, 'fast');
  assert.ok(Math.abs(costs[0] - 0.001) < 1e-9);
});

test('"how much did that cost?" is answered here, for jobs, answers and what was free', async (t) => {
  const r = desk(t, { usage: () => ({ input_tokens: 9000, output_tokens: 200 }) });
  const part = spending({ talk: r.talk, agent: r.agent });
  await r.talk.start();
  r.talk.cost = 0.04;
  r.script.push({ text: 'click 5 5 | A\n' }, { text: 'done ok\n' });
  r.agent.send('add a table for two and tell me');
  await r.idle();
  const { usd } = part.last();
  assert.ok(Math.abs(usd - (0.02 + 0.01)) < 0.0001); // the first at the fast speed, the second not
  const asked = r.requests.length, talked = r.asides.length;
  r.say('How much did that cost?');
  await r.answered();
  assert.match(r.captions.at(-1), /2 steps and cost about 3 cents/);
  r.say('Hey Bob, how much have I spent today?');
  await r.answered();
  assert.match(r.captions.at(-1), /Since you woke me it’s about \d+ cents/);
  r.say('What did that cost me?'); // still about the job, not about the last answer on money
  await r.answered();
  assert.match(r.captions.at(-1), /2 steps/);
  assert.equal(r.requests.length, asked);
  assert.equal(r.asides.length, talked);
  r.say('Why is the sky blue?');
  await r.answered();
  r.say('How much did that cost?');
  await r.answered();
  assert.match(r.captions.at(-1), /^That answer cost/);
});

test('the total is told during a job too, without disturbing it', async (t) => {
  const r = desk(t);
  spending({ talk: r.talk, agent: r.agent });
  await r.talk.start();
  r.talk.cost = 0.04;
  r.script.push({ text: 'click 5 5 | A\n', ms: 600 }, { text: 'done ok\n' }); // long enough that a busy computer still asks during it
  r.agent.send('add a table for two and tell me');
  await sleep(20);
  r.say('How much have I spent so far?');
  await sleep(10);
  assert.ok(r.agent.running && !r.agent.interrupted);
  assert.match(r.captions.at(-1), /Since you woke me it’s about 4 cents/);
  await r.idle();
  assert.equal(r.requests.length, 2);
  assert.equal(r.captions.at(-1), 'ok');
});

test('"how much did that cost?" is answered during a job too, and the job goes on', async (t) => {
  for (const earlier of [true, false]) {
    const r = desk(t, { usage: () => ({ input_tokens: 10000, output_tokens: 0 }) });
    spending({ talk: r.talk, agent: r.agent });
    await r.talk.start();
    if (earlier) {
      r.agent.send('write a letter to the council');
      await r.idle();
    }
    const from = r.requests.length;
    r.script.push({ text: 'click 5 5 | A\n', ms: 60 }, { text: 'done ok\n' });
    r.agent.send('add a table for two and tell me');
    await sleep(20);
    r.say('How much did that cost?');
    await sleep(10);
    assert.ok(r.agent.running && !r.agent.interrupted);
    assert.match(r.captions.at(-1), earlier ? /^I’m not done with this one yet\. The one before: that took one step and cost about 2 cents\. Since you woke me/ : /^I’m not done with this one yet\. Since you woke me/);
    await r.idle();
    assert.equal(r.requests.length - from, 2);
    assert.equal(r.asides.length, 0);
    assert.equal(r.captions.at(-1), 'ok');
  }
});

test('a question about cost that only the model can place always comes with the figures', async (t) => {
  const figures = /what Bob himself cost: I’m not done with this one yet\. The one before: that took one step and cost about 2 cents/;
  // In the first reply, which still comes in after the question, and in a later one.
  for (const [wish, q, during] of [['find the cheapest flights to Paris', 'How much did that cost?', 1], ['book a table for two and tell me', 'How much was that?', 1], ['book a table for two and tell me', 'How much was that?', 2]]) {
    const r = desk(t, { usage: () => ({ input_tokens: 10000, output_tokens: 0 }) });
    spending({ talk: r.talk, agent: r.agent });
    await r.talk.start();
    r.agent.send('write a letter to the council');
    await r.idle();
    r.agent.forget();
    r.script.push({ text: 'click 5 5 | A\n' }, { text: 'click 5 6 | B\n' }, { text: 'done ok\n' });
    // Ask while the chosen reply is in flight, regardless of how busy the machine is.
    const { create } = r.agent.socket;
    let from, step = 0;
    r.agent.socket.create = async (body, how) => {
      const reply = await create(body, how);
      if (!how.aside && ++step === during) {
        from = r.requests.length;
        r.say(q);
      }
      return reply;
    };
    r.agent.send(wish);
    await r.idle();
    assert.equal(from, 1 + during, 'the prior job and the expected step reached the model');
    const asked = r.asides.map((x) => JSON.stringify(x.input)).find((x) => x.includes(q)); // beside the job, which does not hear of it
    assert.match(asked, figures, `${wish} / ${q} / step ${during}`);
  }
  // After a question of his own, which only the model can go on with.
  for (const q of ['How much have I spent so far?', 'How much did that cost?']) {
    const r = desk(t);
    spending({ talk: r.talk, agent: r.agent });
    await r.talk.start();
    r.script.push({ text: 'ask Which of the two shall I take?\n' });
    r.agent.send('add a table for two and tell me');
    await r.idle();
    r.say(q);
    await r.answered();
    await r.idle();
    assert.equal(r.requests.length, 2);
    assert.match(r.lastText(), /what Bob himself cost: .*Since you woke me/, q);
  }
  // Long after the last request too, when "that" may be anything.
  const r = desk(t), part = spending({ talk: r.talk, agent: r.agent });
  await r.talk.start();
  r.agent.send('write a letter to the council');
  await r.idle();
  part.last().at -= 11 * 60e3;
  r.say('How much did that cost?');
  await r.answered();
  await r.idle();
  assert.match(JSON.stringify([...r.requests, ...r.asides].map((x) => x.input)), /what Bob himself cost: Since you woke me/);
});

test('an unclear question about cost goes to the model, which then knows what he cost', async (t) => {
  for (const [wish, q, local] of [
    ['write a letter to the council', 'How much did you spend on that?', true],
    ['write a letter to the council', 'How much was that?', false],
    ['find the cheapest flights to Paris', 'How much did that cost?', false],
  ]) {
    const r = desk(t, { usage: () => ({ input_tokens: 10000, output_tokens: 0 }) });
    spending({ talk: r.talk, agent: r.agent });
    await r.talk.start();
    r.agent.send(wish);
    await r.idle();
    const from = r.requests.length + r.asides.length;
    r.say(q);
    await r.answered();
    await r.idle();
    assert.equal(r.requests.length + r.asides.length > from, !local, q);
    if (local) assert.match(r.captions.at(-1), /^That took one step and cost about 2 cents/);
    else assert.match(JSON.stringify([...r.requests, ...r.asides].map((x) => x.input)), /what Bob himself cost: That took one step and cost about 2 cents/);
  }
});

test('a price on the screen is not a question about his own cost', async (t) => {
  const r = desk(t);
  spending({ talk: r.talk, agent: r.agent });
  await r.talk.start();
  for (const q of ['How much does this cost?', 'How much did the red one cost?', 'How much is that?', 'What did the house cost?', 'How much did that cost in 1990?']) {
    r.say(q);
    await r.answered();
    await r.idle();
    assert.doesNotMatch(r.captions.join(' '), /Since you woke me/, q);
  }
});

test('says sums the way people do', () => {
  assert.deepEqual([0, 0.0004, 0.0031, 0.011, 0.234, 2.5].map(spending.money), ['nothing', 'less than a tenth of a cent', 'about 0.3 cents', 'about a cent', 'about 23 cents', 'about $2.50']);
});

// --- settings -----------------------------------------------------------------------------------
test('moves old settings to the smart pace once, and never again', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-pace-')), file = path.join(dir, 'settings.json');
  const load = Module._load;
  Module._load = (name, ...rest) => (name === 'electron' ? { app: { getPath: () => dir }, safeStorage: { isEncryptionAvailable: () => false } } : load(name, ...rest));
  t.after(() => {
    Module._load = load;
    delete require.cache[require.resolve('../src/main/settings')];
  });
  const { Settings, PACES } = require('../src/main/settings');
  const open = (saved) => {
    if (saved) fs.writeFileSync(file, JSON.stringify(saved));
    return new Settings();
  };
  assert.equal(open({ pace: 'fast' }).get('pace'), 'smart');
  assert.equal(open({ pace: 'careful' }).get('pace'), 'careful');
  const s = open({ pace: 'fast', accent: '#fff' });
  s.set({ pace: 'fast' }); // chosen this time
  assert.equal(open().get('pace'), 'best'); // its name now, and it stays
  assert.deepEqual(open({}).pace(), PACES.smart);
  assert.equal(PACES.smart.tier, 'default'); // twice the price only where it has proven to be worth it
  assert.equal(PACES.careful.tier, 'default');
});

test('the settings say which paces may answer more slowly', async (t) => {
  const load = Module._load;
  Module._load = (name, ...rest) => (name === 'electron' ? {} : load(name, ...rest));
  t.after(() => {
    Module._load = load;
    delete require.cache[require.resolve('../src/main/settings')];
  });
  const { PACES } = require('../src/main/settings');
  const page = fs.readFileSync(path.join(__dirname, '../src/renderer/settings-parts.js'), 'utf8');
  for (const [name, { tier }] of Object.entries(PACES)) {
    const [, text] = new RegExp(`\\b${name}: '([^']+)'`).exec(page.slice(page.indexOf('pace: {')));
    assert.equal(/may answer more slowly/.test(text), tier !== 'fast', text);
  }
});

test('everyday words of his are kept, and nothing private is', (t) => {
  const r = rig(t), kept = [];
  const { Voice } = require('../src/main/voice');
  const voice = new Voice({ getKey: () => 'k', mode: () => 'natural', dir: '/nowhere' });
  voice.pump = () => kept.push(voice.queue.shift());
  for (const line of ['All done.', 'It’s open.', 'Your balance is 300 dollars.', 'Done with Anna’s letter.']) voice.say(line);
  assert.deepEqual(kept.map((k) => k.stock), [true, true, false, false]);
  r.talk.end();
});
