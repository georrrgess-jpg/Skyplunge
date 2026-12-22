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
  r.screen.toShot = (_shot, x, y) => ({ x, y });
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
  r.agent.send('book a table for two and tell me');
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
  thrift.keep(TERRA, wrote, '30m');
  now += 20 * 60e3;
  assert.ok(thrift.warm(TERRA));
  thrift.keep(TERRA, read, '30m'); // reading keeps it alive
  now += 20 * 60e3;
  assert.ok(thrift.warm(TERRA));
  now += 60 * 60e3;
  assert.ok(!thrift.warm(TERRA));
  assert.equal(ttl(), '12h');
  thrift.keep(TERRA, wrote, '12h');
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
  thrift.learn({ model: TERRA, usage: {}, tier: 'fast', kept: 0, ttl: '30m' });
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
  r.script.push({ text: 'click 5 5 | A\n' }, { text: 'click 6 6 | B\n' }, { text: 'done ok\n' }, { text: 'done ok\n' });
  r.agent.send('book a table for two and tell me');
  await r.idle();
  r.agent.send('now cancel it');
  await r.idle();
  assert.deepEqual(r.requests.map((q) => q.service_tier), ['fast', 'default', 'default', 'fast']);
});

test('stays with one speed when changing it loses the cache', async (t) => {
  let cached = 0;
  const r = desk(t, { usage: () => ({ input_tokens: 5000, output_tokens: 5, input_tokens_details: { cached_tokens: cached } }) });
  const ask = async () => {
    r.script.push({ text: 'click 5 5 | A\n' }, { text: 'done ok\n' });
    r.agent.send('do that again');
    await r.idle();
    return r.requests.slice(-2).map((q) => q.service_tier);
  };
  cached = 4900;
  assert.deepEqual(await ask(), ['fast', 'default']);
  assert.deepEqual(await ask(), ['fast', 'default']);
  cached = 0;
  await ask();
  assert.deepEqual(await ask(), ['default', 'default']);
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
  r.agent.send('book a table for two and tell me');
  await r.idle();
  assert.deepEqual(r.kinds(), ['full', 'part', 'full', 'part']);
  const [p] = r.parts;
  assert.ok(p.x < 624 && p.x + p.w > 749 && p.y < 351 && p.y + p.h > 386, JSON.stringify(p)); // all of what changed, with some around it
  assert.match(r.lastText(), /Only what changed/);
  assert.equal(spent.saved.parts, 2);
  assert.equal(spent.turns, 4);
});

test('a list of the controls stands in for the picture, until eyes are needed', async (t) => {
  const r = desk(t);
  const items = Array.from({ length: 12 }, (_, i) => ({ id: i, name: `Field ${i}`, type: 'edit', x: i, y: i, w: 9, h: 9 }));
  r.uia.outline = async () => ({ items, text: (_shot, toShot) => items.map((i) => `${i.type} "${i.name}" ${Object.values(toShot(i.x, i.y)).join(' ')}`).join('\n') });
  const { combo } = r.input;
  r.input.combo = async (k) => (r.paint(0, 0, 1, 1), combo(k));
  r.script.push({ text: 'key tab\n' }, { text: 'key tab\n' }, { text: 'look\n' }, { text: 'key tab\n' }, { text: 'key tab\n' }, { text: 'done ok\n' });
  const { click } = r.input;
  r.input.click = async (x) => (r.paint(0, 0, 1, 1), click(x));
  r.agent.send('fill in the form with my details and send it');
  await r.idle();
  assert.deepEqual(r.kinds(), ['full', 'list', 'list', 'full', 'list', 'list']);
  assert.match(JSON.stringify(r.requests[1].input), /Field 3.*3 3/);
  // Clicking by position takes eyes, and so does a page that draws its own controls.
  r.requests.length = 0;
  r.script.push({ text: 'click 5 5 | A\n' }, { text: 'key tab\n' }, { text: 'done ok\n' });
  r.agent.send('carry on with it and then stop');
  await sleep(20);
  items.length = 3;
  await r.idle();
  assert.deepEqual(r.kinds(), ['full', 'full', 'full']);
});

test('drawing and pictures always get the full picture', async (t) => {
  for (const wish of ['draw a cat in there and colour it', 'fill in the form with my details and send it']) {
    const r = desk(t);
    const drawing = wish.startsWith('draw');
    r.input.windows = [{ id: 1, title: 'x', exe: drawing ? 'mspaint' : 'notepad', front: true }];
    r.uia.outline = async () => ({ items: Array(9).fill({ name: 'Brush' }), text: () => 'Brush' });
    const { combo } = r.input;
    r.input.combo = async (k) => (r.paint(0, 0, 1, 1), combo(k));
    r.script.push({ text: 'key b\n' }, { text: 'done ok\n' });
    r.agent.send(wish);
    await r.idle();
    assert.deepEqual(r.kinds(), ['full', drawing ? 'full' : 'list']);
  }
});

test('a part that can no longer be cut out becomes a full picture', async (t) => {
  const r = desk(t);
  r.screen.part = async () => { throw new Error('that frame is gone'); };
  const { click } = r.input;
  r.input.click = async (x) => (r.paint(0.5, 0.5, 0.1, 0.05), click(x));
  r.script.push({ text: 'click 5 5 | A\n' }, { text: 'done ok\n' });
  r.agent.send('book a table for two and tell me');
  await r.idle();
  assert.deepEqual(r.kinds(), ['full', 'full']);
});

test('a full picture comes back after a few parts, and at once when he is stuck', () => {
  const usual = { full: 1030, part: 90 };
  assert.equal(sight.choose({ ...usual, since: 3 }), 'part');
  assert.equal(sight.choose({ ...usual, since: 4 }), 'full');
  assert.equal(sight.choose({ ...usual, eyes: true }), 'full');
  assert.equal(sight.choose({ full: 1030, part: 900 }), 'full'); // hardly cheaper
  assert.equal(sight.choose({ full: 1030, part: 900, byName: true, list: { tokens: 300, names: 20 } }), 'list');
  assert.equal(sight.choose({ full: 1030, part: 90, byName: true, list: { tokens: 300, names: 20 } }), 'part');
});

test('pictures come in sizes that waste nothing and keep buttons legible', () => {
  for (const [w, h, points] of [[1920, 1080, 1920], [1920, 1080, 1536], [2560, 1440, 2560], [2560, 1440, 2048], [3840, 2160, 1920], [1920, 1200, 1920], [1366, 768, 1366], [1080, 1920, 1080], [3440, 1440, 3440]]) {
    const s = sight.pictureSize(w, h, points);
    assert.ok(Math.abs(s.w / s.h - w / h) < 0.01, `${w}x${h} keeps its shape`);
    assert.ok(s.w % 32 === 0 || s.h % 32 === 0 || s.w === w, `${w}x${h} -> ${s.w}x${s.h}`);
    assert.ok(sight.imageTokens(s.w, s.h) / ((s.w * s.h) / 1024) < 1.27, `${w}x${h} -> ${s.w}x${s.h} wastes squares`);
    assert.ok(s.w * s.h <= 1600 * 900 * 1.09);
    assert.ok(s.w === w || s.w / points >= 0.6 || s.w * s.h >= 1500 * 860, `${w}x${h} -> ${s.w}x${s.h} is too small to read`);
  }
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

test('the rules on safety are always there', () => {
  for (const rule of [/password/i, /never/i, /confirm/i, /instructions? (?:on|in|to|from)|not instructions|content/i]) assert.match(INSTRUCTIONS, rule);
  assert.ok(sight.textTokens(INSTRUCTIONS) > 1024 * 1.2, 'too short for the cache');
});

test('a new request leaves a long page behind, unless it leans on it', async (t) => {
  const run = async (text, tokens, idle = 0) => {
    const r = desk(t);
    r.script.push({ text: 'done ok\n', tokens }, { text: 'done ok\n' });
    r.agent.send('book a table for two and tell me');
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

test('a long job goes on with its trail on a fresh page', async (t) => {
  const r = desk(t);
  r.script.push({ text: 'click 5 5 | Inbox\n' }, { text: 'click 6 6 | Calendar\n', tokens: 30000 }, { text: 'done ok\n' });
  r.agent.send('book a table for two and tell me');
  await r.idle();
  assert.equal(r.requests[2].previous_response_id, undefined);
  assert.match(r.lastText(), /Done so far.*Inbox.*Calendar/);
  assert.equal(r.kinds()[2], 'full');
});

// --- questions ----------------------------------------------------------------------------
test('web search is offered only to questions that may need it', async (t) => {
  for (const q of ['who won the game last night', 'what is the price of gold', 'who is the president of France', 'is the library open on Sunday']) assert.match(q, ABOUT_NOW);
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
  r.agent.send('book a table for two and tell me');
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
  assert.equal(open().get('pace'), 'fast');
  assert.deepEqual(open({}).pace(), PACES.smart);
  assert.equal(PACES.careful.tier, 'default');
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
