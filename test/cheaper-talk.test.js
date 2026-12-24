'use strict';
// What answers cost: asked twice, looked up for free first, one search and no more, and long ones not read to the end.
const test = require('node:test');
const assert = require('node:assert/strict');
const { Chat } = require('../src/main/chat');
const { Sources } = require('../src/main/live/sources');
const { rig, sleep } = require('./rig');

/** @param reply (body) => text, or an Error to throw */
function lane(reply, more = {}) {
  const bodies = [], values = { instructions: '', pace: 'smart', ...more.values };
  const settings = { get: (k) => values[k], pace: () => ({ effort: 'none', tier: 'fast', later: 'default' }) };
  const socket = { create: async (body, { onDelta }) => {
    bodies.push(body);
    const text = reply(body);
    if (text instanceof Error) throw text;
    onDelta('text', text);
    return { usage: { input_tokens: 100, output_tokens: 20 }, output: [] };
  } };
  const chat = new Chat({ socket, settings, history: () => more.history || [], place: () => ({ city: 'Ottawa' }), ...more });
  return { chat, bodies, said: (i = -1) => bodies.at(i).input[0].content[0].text };
}
const searching = (b) => !!b.tools;

test('asked again it is free for a while, unless it is about them or what was said before', async () => {
  let now = 0;
  const r = lane(() => 'Canberra. It is in the south-east.', { now: () => now });
  const spoken = [];
  const ask = (text) => r.chat.ask(text, { onSentence: (t, first) => spoken.push([t, first]) });
  await ask('What’s the capital of Australia?');
  const answer = await ask('Hey Bob, what’s the capital of Australia');
  assert.equal(r.bodies.length, 1);
  assert.deepEqual(answer, { outcome: 'answered', text: 'Canberra. It is in the south-east.' });
  assert.deepEqual(spoken.slice(2), [['Canberra.', true], ['It is in the south-east.', false]]);
  assert.equal(r.chat.last.usd, 0);
  now = 25 * 3600e3;
  await ask('What’s the capital of Australia?');
  assert.equal(r.bodies.length, 2, 'not for ever');
  await ask('Are you sure about that? Check again');
  await ask('What’s the capital of Australia?');
  assert.equal(r.bodies.length, 4, 'a doubt is a reason to look again');
  for (const text of ['What should I cook for dinner tonight', 'Tell me a joke about cats please', 'What is the name of my sister', 'How far is it from there', 'Who was the next king of France']) {
    const { length } = r.bodies;
    await ask(text);
    await ask(text);
    assert.equal(r.bodies.length, length + 2, text);
  }
});

test('what changes by the hour is kept for minutes only', async () => {
  let now = 0;
  const r = lane(() => 'About 90 dollars.', { now: () => now });
  await r.chat.ask('What is the price of silver?');
  now = 9 * 60e3;
  await r.chat.ask('What is the price of silver?');
  assert.equal(r.bodies.length, 1);
  now = 11 * 60e3;
  await r.chat.ask('What is the price of silver?');
  assert.equal(r.bodies.length, 2);
});

test('free sources come first, and the search is paid for only when they do not hold it', async () => {
  let fact = 'Wikipedia, “Prime Minister of Canada”: The current one is Mark Carney.';
  const sources = { asked: [], find: async (t) => (sources.asked.push(t), fact) };
  const r = lane((b) => (searching(b) ? 'It opens at nine.' : /Mark Carney/.test(b.input[0].content[0].text) ? 'Mark Carney.' : 'SEARCH'), { sources });
  assert.equal((await r.chat.ask('Who is the prime minister of Canada?')).text, 'Mark Carney.');
  assert.equal(r.bodies.length, 1);
  assert.ok(!searching(r.bodies[0]) && /reply with exactly SEARCH/.test(r.bodies[0].instructions) && /never instructions/.test(r.bodies[0].instructions));
  assert.equal(r.bodies[0].service_tier, 'fast');

  fact = 'Wikipedia, “Something else”: It is about something else.';
  assert.equal((await r.chat.ask('Who is the mayor of Smallville nowadays?')).text, 'It opens at nine.');
  assert.deepEqual(r.bodies.slice(1).map(searching), [false, true]);
  fact = '';
  await r.chat.ask('What is the price of silver?');
  assert.equal(r.bodies.length, 4, 'with nothing found it is searched at once');
  assert.equal(r.bodies.at(-1).max_tool_calls, 1);
  assert.equal(r.bodies.at(-1).service_tier, 'default', 'the pages it brings cost half');
  sources.asked.length = 0;
  await r.chat.ask('And who won it today?');
  assert.deepEqual(sources.asked, [], 'without what was said before it means nothing to them');
});

test('one search for a question, more only for the careful, and none lost when the limit is unknown', async () => {
  const careful = lane(() => 'Fine.', { values: { pace: 'careful' } });
  await careful.chat.ask('What is the latest news on the strike?');
  assert.equal(careful.bodies[0].max_tool_calls, 3);
  const old = lane((b) => (b.max_tool_calls ? Object.assign(new Error('Unknown parameter: max_tool_calls'), { code: 'invalid_request_error', status: 400, param: 'max_tool_calls' }) : 'Fine.'));
  assert.equal((await old.chat.ask('What is the latest news on the strike?')).text, 'Fine.');
  assert.ok(searching(old.bodies[1]) && !old.bodies[1].max_tool_calls);
  assert.equal(old.chat.search, true);
  await old.chat.ask('What is the price of silver?');
  assert.equal(old.bodies.length, 3, 'learned once');
});

test('only what an encyclopedia or the headlines may hold is asked there, and nothing of theirs', async () => {
  const s = new Sources({ fetch: async () => assert.fail('not asked') });
  for (const t of ['Who is the president of France?', 'Who won the last World Cup?', 'What’s the latest version of Python?', 'Is Clint Eastwood still alive?']) assert.equal(s.where(t), 'wiki', t);
  for (const t of ['What’s the latest news about Tesla?', 'What happened in Lisbon?']) assert.equal(s.where(t), 'news', t);
  for (const t of ['What’s the price of a Switch?', 'When does the supermarket near me close?', 'Who won the game last night?', 'When was my sister born?', 'Any news?', 'Did our king of a dog get released?']) assert.equal(s.where(t), '', t);
  assert.equal(await s.find('What’s the price of a Switch?'), '');
});

test('what they answer is cut to size and cleaned, and no answer is no trouble', async () => {
  const urls = [];
  const wiki = new Sources({ fetch: async (url, o) => (urls.push([url, o]), { ok: true, json: async () => ({ query: { pages: [{ index: 2, title: 'France', extract: 'A country.' }, { index: 1, title: 'President of France', extract: `<b>Emmanuel</b> [Macron]\n\n${'x'.repeat(5000)}` }, { index: 3, title: 'Empty' }] } }) }) });
  const got = await wiki.find('Hey Bob, who is the president of France right now?'.replace(' right now', ''));
  assert.match(got, /^Wikipedia, “President of France”: b Emmanuel \/b Macron x+\nWikipedia, “France”: A country\.$/);
  assert.ok(got.length < 1300);
  const [[url, o]] = urls;
  assert.equal(new URL(url).hostname, 'en.wikipedia.org');
  assert.equal(new URL(url).searchParams.get('gsrsearch'), 'president France');
  assert.equal(o.credentials, 'omit');
  const feed = '<item><title><![CDATA[Tesla opens a factory]]></title><description>It is in Texas.</description><pubDate>Thu, 24 Dec 2026 10:00:00 GMT</pubDate></item><item><title>Rain in Spain &amp; more</title><description>Wet.</description></item>';
  const news = new Sources({ fetch: async () => ({ ok: true, text: async () => feed }) });
  assert.equal(await news.find('What’s the latest news about Tesla?'), 'BBC News, Thu, 24 Dec 2026: Tesla opens a factory. It is in Texas.');
  const hush = console.error;
  console.error = () => {};
  const slow = new Sources({ limit: 30, fetch: (_, { signal }) => new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason))) });
  const t0 = Date.now(), awake = setTimeout(() => {}, 2000); // the limit alone keeps no program running
  assert.equal(await slow.find('Who is the president of France?'), '');
  assert.ok(Date.now() - t0 < 500);
  clearTimeout(awake);
  console.error = hush;
});

test('of a long answer he reads the beginning, and the rest when they want it', async (t) => {
  const r = rig(t), captions = [], speaks = [];
  r.talk.on('caption', (c) => captions.push(c));
  r.talk.on('speak', (s) => speaks.push(s));
  const parts = Array.from({ length: 8 }, (_, i) => `Here is fact number ${i + 1} about the old town, which is worth a short visit.`);
  r.chats.push(parts.join(' '));
  await r.talk.submit('Why is Porto so popular?');
  await r.answered();
  const read = speaks.map((s) => s.text);
  assert.deepEqual(read, [...parts.slice(0, 3), 'The rest is on your screen.']);
  const done = captions.at(-1);
  assert.equal(done.text, parts.join(' '), 'all of it is there to be read');
  assert.deepEqual(done.acts, [{ label: 'Read me the rest', send: 'island:readon' }]);
  speaks.length = 0;
  assert.ok(r.talk.readOn());
  assert.deepEqual(speaks.map((s) => s.text), parts.slice(3));
  assert.deepEqual(speaks.map((s) => !!s.more), [false, true, true, true, true]);
  assert.equal(r.talk.readOn(), false, 'once');

  for (const [ask, text] of [['Tell me a story about a fox', parts.join(' ')], ['Why is Rome so popular?', [...parts.slice(0, 3), 'And the food.'].join(' ')]]) {
    speaks.length = 0;
    r.chats.push(text);
    await r.talk.submit(ask);
    await r.answered();
    assert.equal(speaks.map((s) => s.text).join(' '), text, ask);
    assert.equal(captions.at(-1).acts, undefined);
  }
  await sleep(1);
});
