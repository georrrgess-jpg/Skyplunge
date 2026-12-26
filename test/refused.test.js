'use strict';
require('./own-home');
// OpenAI turns him away for a reason that he does not know beforehand: the true reason reaches the log and the screen,
// without a key in it, and he goes on listening wherever there still is a way.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { Listener } = require('../src/main/listen');
const { Transcriber, connect, friendly, reasonOf, checkKey } = require('../src/main/openai');
const { trouble } = require('../src/main/talk/troubles');
const { causes } = require('../src/main/trouble');
const { everyone } = require('./all-parts');
const { sound, BLOCK_MS } = require('./speech');
const { start } = require('./fake-openai');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (ok, ms = 6000) => {
  for (const end = Date.now() + ms; !ok(); await sleep(5)) if (Date.now() > end) throw new Error('it never came');
};
const LOUD = sound(true), QUIET = sound(false);
const NO_MODEL = { code: null, message: 'Project `proj_abc123DEF456` does not have access to model `gpt-live-transcribe`' };

function pointedAt(t, base) {
  const was = process.env.BOB_API_BASE;
  process.env.BOB_API_BASE = base;
  t.after(() => void (was === undefined ? delete process.env.BOB_API_BASE : (process.env.BOB_API_BASE = was)));
}

async function ears(t, refuse, { Kind = Listener, thrifty = true, lively = false } = {}) {
  const fake = await start(), stt = new Kind(() => 'k'), log = [], now = { lively };
  pointedAt(t, fake.base);
  fake.ears = refuse;
  Object.assign(stt, { thrifty: () => thrifty, lively: () => now.lively });
  for (const e of ['final', 'error', 'lost', 'noted']) stt.on(e, (x) => log.push([e, x?.message ?? x]));
  stt.configure({ context: 'They talk to Bob.', keywords: ['Bob', 'Figma'] });
  t.after(async () => (stt.stop(), fake.close()));
  await stt.start();
  const say = async (ms = 700) => {
    for (let i = 0; i < 6; i++) stt.audio(QUIET);
    for (let i = 0; i < ms / BLOCK_MS; i++) stt.audio(LOUD, true), await sleep(BLOCK_MS - 1);
    for (let i = 0; i < 8; i++) stt.audio(QUIET, false), await sleep(BLOCK_MS - 1);
    stt.commit(500);
  };
  return { stt, fake, now, say, of: (e) => log.filter(([x]) => x === e).map(([, text]) => text) };
}

test('what OpenAI writes is kept for the log and the screen, without a key or a number of an account', () => {
  const e = friendly(400, 'odd_thing', 'Key sk-proj-abcd1234****wxyz of org-AbC123xyz may not. You don\'t have it, and it isn\'t there.', 'session.x');
  assert.equal(e.said, 'Key … of … may not. You don\'t have it, and it isn\'t there.');
  assert.equal(reasonOf(e), 'odd_thing, 400, session.x: Key … of … may not. You don\'t have it, and it isn\'t there.');
  assert.equal(friendly(400, 'x', `Invalid value: '${'secret words '.repeat(6)}'.`).said, 'Invalid value: \'…\'.', 'what was sent does not come back out');
  assert.equal(friendly(400, 'x', 'A user-provided org_name in proj_9aB8 is wrong.').said, 'A user-provided org_name in … is wrong.');
  assert.match(reasonOf(new TypeError('x is undefined')), /TypeError: x is undefined\n\s+at /);
});

test('a reason he does not know is quoted, one he knows is told in his own words, and his own faults are not put on OpenAI', () => {
  const odd = friendly(400, 'unknown_parameter', "Unknown parameter: 'reasoning.odd'.");
  assert.equal(trouble(odd), 'OpenAI refused that. It says: “Unknown parameter: \'reasoning.odd\'.”');
  assert.equal(trouble(odd, { title: 'Write to Dana' }), 'OpenAI refused that, so “Write to Dana” is not done yet. It says: “Unknown parameter: \'reasoning.odd\'.”');
  assert.ok(trouble(friendly(400, 'x', 'word '.repeat(80))).length < 220);
  const scopes = friendly(401, '', 'You have insufficient permissions for this operation. Missing scopes: api.model.request.');
  assert.equal(scopes.code, 'permission', 'the key is right, it only may not');
  assert.match(trouble(scopes), /not allowed to do what I need.*“All” permissions/);
  assert.equal(friendly(401, 'invalid_api_key', 'Incorrect API key provided').code, 'auth');
  assert.match(trouble(friendly(403, 'unsupported_country_region_territory', 'Country, region, or territory not supported')), /country.*VPN/);
  assert.equal(friendly(0, null, NO_MODEL.message).code, 'model_not_found');
  assert.equal(trouble(new TypeError("Cannot read properties of undefined (reading 'x')")), 'Something went wrong on my side. Please say it again.');
});

test('turned away at the door, he reads the reason that stands there', async (t) => {
  const answers = [
    [403, JSON.stringify({ error: { code: 'odd', message: 'Your organization must be verified first' } })], [401, JSON.stringify({ error: { message: 'Missing scopes: model.request' } })],
    [401, JSON.stringify({ error: { code: 'invalid_api_key', message: 'Incorrect API key' } })], [403, '<html>Company firewall</html>'], [503, ''],
  ];
  let at = 0;
  const server = http.createServer();
  server.on('upgrade', (req, socket) => {
    const [status, body] = answers[at++];
    socket.end(`HTTP/1.1 ${status} No\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n${body}`);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  pointedAt(t, `ws://127.0.0.1:${server.address().port}`);
  const got = [];
  for (const _ of answers) got.push(await connect('wss://api.openai.com/v1/responses', 'k').then(() => null, (e) => e));
  assert.deepEqual(got.map((e) => e.code), ['odd', 'permission', 'auth', '403', 'busy']);
  assert.match(trouble(got[0]), /It says: “Your organization must be verified first”/);
  assert.equal(trouble(got[3]), 'OpenAI refused the connection (403).', 'a page of somebody else is not quoted as theirs');
});

for (const [name, no, left] of [
  ['one it names', (x) => x.delay && { code: 'unknown_parameter', param: 'session.audio.input.transcription.delay', message: 'Unknown parameter.' }, ['keywords', 'model', 'prompt']],
  ['one it does not name', (x) => Object.keys(x).length > 1 && { code: 'invalid_value', message: 'Something is not right.' }, ['model']],
]) test(`a setting that OpenAI does not take is left out, ${name}, and not a word is lost`, async (t) => {
  let last;
  const e = await ears(t, (x) => ((last = x), no(x)), { Kind: Transcriber });
  e.fake.heard = ['Open Chrome.'];
  await e.say();
  await until(() => e.of('final').length);
  assert.deepEqual([e.of('final'), e.of('error')], [['Open Chrome.'], []]);
  assert.deepEqual(Object.keys(last).sort(), left);
  assert.equal(e.of('noted').length, 1, 'the log knows');
});

test('the live words are refused: he goes on with the others, also while he works, and what was being said counts', async (t) => {
  const e = await ears(t, (x) => (x.model === 'gpt-live-transcribe' ? NO_MODEL : null), { lively: true });
  e.fake.heard = ['Stop.', 'Open Chrome.'];
  await e.say();
  await until(() => e.of('final').length);
  await e.say();
  await until(() => e.of('final').length > 1);
  assert.deepEqual([e.of('final'), e.of('error'), e.of('lost')], [['Stop.', 'Open Chrome.'], [], []]);
  assert.match(e.of('noted')[0], /^Live listening does not work.*does not have access to model/);
  assert.doesNotMatch(e.of('noted').join(), /proj_/);
});

test('both ways refused: he says so with the reason, and does not go back and forth', async (t) => {
  let tries = 0;
  const e = await ears(t, () => (tries++, { code: 'odd', message: 'Not for you.' }));
  await e.say();
  await until(() => e.of('error').length);
  await sleep(600);
  assert.ok(tries < 12, `${tries} tries`);
  assert.ok(e.of('error').length <= 2, JSON.stringify(e.of('error')));
  assert.equal(e.of('error')[0], 'Not for you.');
});

test('the look at a key tells whether he may listen with it, and what else OpenAI minds', async (t) => {
  const fake = await start();
  t.after(() => fake.close());
  pointedAt(t, fake.base);
  assert.deepEqual(await checkKey('k'), { ok: true });
  fake.ears = (x) => (x.model === 'gpt-live-transcribe' ? NO_MODEL : null);
  assert.deepEqual(await checkKey('k'), { ok: true }, 'one way is enough');
  fake.ears = () => ({ code: 'odd', message: 'Not for you.' });
  const deaf = await checkKey('k');
  assert.equal(deaf.ok, true);
  assert.match(deaf.but, /can only type to me\. It says: “Not for you\.”/);
});

test('bob.log gets the reason once, and “why can’t you hear me?” knows it until he hears again', async (t) => {
  const b = await everyone(t), { talk, ctx } = b, lines = [], shown = [];
  ctx.note = (line) => lines.push(line);
  talk.on('caption', (c) => c.kind === 'error' && shown.push(c.text));
  const odd = friendly(0, 'odd', 'Not for you.');
  for (let i = 0; i < 3; i++) talk.stt.emit('error', odd);
  assert.deepEqual(lines, ['Listening broke off. odd: Not for you.']);
  assert.equal(shown[0], 'OpenAI refused that. It says: “Not for you.”');
  assert.match((await ctx.parts.trouble.why('hear')).answer, /can’t hear you.*type to me.*“Not for you\.”/);
  talk.stt.emit('heard', 'Hello');
  assert.equal(causes('hear', ctx.parts.trouble.known()).some((c) => c.id === 'unheard'), false);
  talk.fail(friendly(400, 'odd', 'No such thing.'), null);
  assert.match((await ctx.parts.trouble.why('work')).answer, /refused my last request\. It says: “No such thing\.”/);
  talk.emit('paid', { kind: 'think', usd: 0.01 });
  assert.equal(ctx.parts.trouble.known().refusal, '');
});
