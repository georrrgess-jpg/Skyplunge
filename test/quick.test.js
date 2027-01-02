'use strict';
// What Bob answers by himself, what he hands over, and how he keeps going.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { smallTalk, sums, weatherQuestion, isQuestion } = require('../src/main/quick');
const { Weather, townFromZone } = require('../src/main/weather');
const { keyFor, lastProfile } = require('../src/main/browsers');
const { parseLine } = require('../src/main/parser');
const { spokenStyle } = require('../src/main/ink');
const { plan } = require('../src/main/local');
const { difference, GIVING_UP, NEEDS_USER } = require('../src/main/agent');
const { rig, sleep } = require('./rig');

const env = { findApp: (n) => (/^(chrome|edge|spotify)$/i.test(n) ? { name: n === 'chrome' ? 'Google Chrome' : n } : null), findWindow: () => null };

test('greetings and sums are answered on the spot', () => {
  for (const t of ['Hi Bob.', 'hi skydive', 'Hey!', 'Hello there', 'how are you?', 'Thanks Bob', 'Bob, what can you do?', 'Good morning.']) assert.ok(smallTalk(t)?.answer, t);
  for (const t of ['hi, open Chrome', 'thank you for the email', 'hello kitty', 'say hello to Dana', 'what can you do about this page']) assert.equal(smallTalk(t), null, t);
  assert.equal(smallTalk('thanks', { recent: false }), null);
  const want = { 'What is 15% of 80?': '12.', "what's twelve times seven": '84.', '2 + 2': '4.', 'what is 1,200 divided by 4': '300.', 'what is 10 - 4': '6.', 'square root of 144': '12.', 'what is 2 to the power of 10': '1,024.', 'half of 90': '45.' };
  for (const [q, a] of Object.entries(want)) assert.equal(sums(q)?.answer, a, q);
  for (const t of ['2024', '25-3', '3/4', 'what is 5', 'three little pigs', 'what are the 3 laws of motion', 'open 3 tabs', 'what is 1 / 0', 'one plus', '555-1234', 'One and two.', '613-555-0123', '1920x1080', 'What is 7-Eleven?', "What's 9/11?", '5 - 3']) assert.equal(sums(t), null, t);
});

test('weather questions are understood, look-alikes are not', () => {
  const w = (t) => weatherQuestion(t);
  assert.deepEqual(w("What's the weather?"), { place: '', when: 'now', about: 'all' });
  assert.deepEqual(w('hey bob what is the weather like in New York tomorrow'), { place: 'New York', when: 'tomorrow', about: 'all' });
  assert.deepEqual(w('Will it rain today?'), { place: '', when: 'today', about: 'rain' });
  assert.deepEqual(w("what's the temperature on Friday in Portland, Oregon?"), { place: 'Portland, Oregon', when: 'friday', about: 'temperature' });
  assert.equal(w('do I need an umbrella this weekend').when, 'weekend');
  for (const t of ['what is the weather channel', 'is it cold in the fridge', 'weather app', 'open the weather app', 'is it nice to work there', "it's going to be nice tomorrow", 'temperature for chicken', 'do I need a jacket for dinner', 'will it rain at night']) assert.equal(w(t), null, t);
  assert.equal(weatherQuestion('is it cold?', { forBob: false }), null);
  assert.ok(weatherQuestion('what is the weather for Paris', { forBob: false }));
});

test('only questions that need no screen skip it', () => {
  for (const t of ['Why is the sky blue?', 'Who won the game last night?', 'Tell me a joke.', 'Can you tell me the capital of France?', 'How tall is the Eiffel Tower?']) assert.ok(isQuestion(t), t);
  for (const t of ['What does this error mean?', 'Where is my file', 'What tabs do I have open?', 'how do I crop this', "what's on my screen", 'Open Chrome', 'Write an essay', 'can you see the button', 'can you close it']) assert.ok(!isQuestion(t), t);
  assert.ok(isQuestion('and Germany?', { after: true }));
  assert.ok(!isQuestion('and Germany?'));
});

test('the forecast becomes one plain sentence, from as few requests as possible', async () => {
  const asked = [];
  const reply = (u) => u.includes('geocoding')
    ? { results: [{ name: 'Ottawa', admin1: 'Ohio', country: 'United States', country_code: 'US', latitude: 41, longitude: -84, timezone: 'America/New_York' }, { name: 'Ottawa', admin1: 'Ontario', country: 'Canada', country_code: 'CA', latitude: 45, longitude: -75, timezone: 'America/Toronto' }] }
    : { current: { temperature_2m: 20.6, apparent_temperature: 24.9, weather_code: 2, is_day: 1 }, daily: { time: ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'], weather_code: [2, 73, 0, 0, 0, 95, 0], temperature_2m_max: [24, -1, 3, 3, 3, 3, 3], temperature_2m_min: [13, -6, 0, 0, 0, 0, 0], precipitation_probability_max: [10, 90, 0, 0, 0, 80, 0] } };
  const w = new Weather({ fetch: async (u) => (asked.push(u), { ok: true, json: async () => reply(u) }), home: () => ({ town: 'Ottawa', zone: 'America/Toronto' }), fahrenheit: () => false });
  w.prepare(weatherQuestion("what's the weather"));
  const now = await w.answer(weatherQuestion("what's the weather"));
  assert.equal(now.answer, 'It’s 21 degrees and partly cloudy in Ottawa, and feels like 25. It should stay dry, with a high of 24.');
  assert.deepEqual([now.card.temp, now.card.icon], ['21°', 'partly']);
  assert.equal(asked.length, 2, 'the question reuses what was fetched while it was asked');
  assert.match(asked[1], /latitude=45/, 'the time zone settles which Ottawa');
  assert.match((await w.answer(weatherQuestion('will it snow tomorrow'))).answer, /^Yes, probably\. Tomorrow in Ottawa looks snowy/);
  assert.match((await w.answer(weatherQuestion('what is the weather this week'))).answer, /expect -6 to 24 degrees\. It’ll likely be wet on Tuesday and Saturday/);
  assert.match((await w.answer(weatherQuestion('weather in Ottawa, Ohio'))).answer, /Ottawa/);
  assert.match(asked.at(-1), /latitude=41/);
  assert.equal(asked.length, 4);
  assert.deepEqual(townFromZone('America/New_York'), { town: 'New York', zone: 'America/New_York' });
});

test('a browser opens on the profile that was used last', () => {
  assert.equal(keyFor('Google Chrome'), 'chrome');
  assert.equal(keyFor('Chrome Remote Desktop'), null);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-'));
  assert.equal(lastProfile(dir), null);
  for (const p of ['Default', 'Profile 2']) fs.mkdirSync(path.join(dir, p));
  const state = (profile) => fs.writeFileSync(path.join(dir, 'Local State'), JSON.stringify({ profile }));
  state({ last_used: 'Profile 2', info_cache: { Default: {}, 'Profile 2': {} } });
  assert.equal(lastProfile(dir), 'Profile 2');
  state({ last_used: 'Profile 9', info_cache: { Default: {} } });
  assert.equal(lastProfile(dir), 'Default', 'a profile that was deleted is not used');
  state({ last_used: '../../x', info_cache: {} });
  assert.equal(lastProfile(dir), null);
  fs.rmSync(dir, { recursive: true });
});

test('a site in a named browser is one instant step', () => {
  const one = (t) => plan(t, env).steps;
  for (const t of ['open YouTube in Chrome', 'open YouTube on Google Chrome', 'go to YouTube in Chrome', 'open Chrome and go to YouTube', 'open Chrome and open YouTube']) {
    const s = one(t);
    assert.deepEqual([s.length, s[0]?.target, s[0]?.browser, plan(t, env).complete], [1, 'https://www.youtube.com', 'chrome', true], t);
  }
  assert.equal(one('open YouTube')[0].browser, undefined);
  assert.equal(one('open the invoice in Chrome').length, 0);
  assert.equal(one('take me to reddit')[0].target, 'https://www.reddit.com');
});

test('drawing commands carry a colour and a size', () => {
  assert.deepEqual(parseLine('bubble 100 200 +blue +huge Hello\\nthere'), { op: 'bubble', x: 100, y: 200, color: '#3D8BFF', size: 52, label: 'Hello\nthere' });
  assert.deepEqual(parseLine('note 1 2 hey'), { op: 'bubble', x: 1, y: 2, label: 'hey' });
  assert.deepEqual(parseLine('pen 1 2 3,4 5 6 +#f0a +thick +fill').points.length, 3);
  assert.equal(parseLine('pen 1 2 3 4 +#f0a').color, '#ff00aa');
  assert.equal(parseLine('text 5 5 +size:900 Hi').size, 200);
  assert.equal(parseLine('circle 5 5 9 +sparkly Look').label, 'Look');
  assert.deepEqual(parseLine('style all +bigger +pink'), { op: 'style', which: 'all', scale: 1.4, color: '#FF5CA8' });
  assert.throws(() => parseLine('pen 1 2 3'));
  assert.throws(() => parseLine('style sparkly'));
  assert.deepEqual(parseLine('press Stay signed out | "Not now"'), { op: 'press', names: ['Stay signed out', 'Not now'] });
  assert.equal(parseLine('press enter').op, 'key');
  assert.equal(parseLine('press ctrl+s').op, 'key');
  for (const n of ['Home', 'Delete']) assert.equal(parseLine(`press ${n}`).op, 'press', 'a button, with its safety check');
  assert.equal(parseLine('text 500 250 +5 points').label, '+5 points');
  assert.deepEqual(spokenStyle('a bit bigger and light blue'), { scale: 1.4, color: '#7CC4FF' });
  assert.equal(spokenStyle('my cat'), null);
});

test('text on the screen is written and changed without the model', () => {
  const step = (t, inked = false) => plan(t, { ...env, inked: () => inked }).steps[0];
  assert.deepEqual([step('write hello on my screen in big red letters').label, step('write hello on my screen in big red letters').style], ['Hello', { size: 32, color: '#FF4D5E' }]);
  for (const t of ['write a poem on the screen', 'write my name on the screen', 'write down what is on the screen', 'write hello on the screen in French']) assert.equal(step(t), undefined, t);
  assert.deepEqual(step('make it bigger', true).which, 'last');
  assert.deepEqual(step('make the text blue', true).which, 'words');
  assert.equal(step('make the text bigger'), undefined, 'without a drawing it is about the document');
  assert.equal(step('make your text bigger').keep, true);
  assert.equal(step('change the colour to green', true).style.color, '#2BD576');
  assert.equal(step('make it funny', true), undefined);
  assert.equal(step('display battery percentage on my screen'), undefined);
  assert.equal(step('my location is wrong'), undefined);
  assert.equal(step('I live in Halifax').name, 'Halifax');
});

test('quick answers never touch the screen, and the main model hears of them', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.say('Hi Bob');
  assert.equal(r.captions.length, 1, 'answered at once');
  r.say("What's the weather?");
  await sleep(20);
  assert.equal(r.captions.at(-1), 'It’s 20 degrees.');
  r.chats.push('Paris is the capital. It has about 2.1 million people! Shall I go on?');
  r.say('What is the capital of France?');
  await r.answered();
  assert.deepEqual(r.spoken, ['Paris is the capital.', 'It has about 2.1 million people!', 'Shall I go on?']);
  assert.equal(r.requests.length, 0);
  assert.doesNotMatch(JSON.stringify(r.asides), /input_image/);
  assert.match(JSON.stringify(r.asides.at(-1)), /No “Sure” or “Great question” before the answer/);
  r.chats.push('About 84 million.');
  r.say('and Germany?');
  await r.answered();
  assert.equal(r.captions.at(-1), 'About 84 million.');
  assert.match(JSON.stringify(r.asides.at(-1)), /Paris is the capital/);
  r.say('Tidy up this page');
  await r.idle();
  assert.match(r.lastText(), /Paris is the capital/);
});

test('a question that turns out to need the screen goes on to the main model', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.chats.push('SCREEN', 'IGNORE', 'Screens are flat.');
  r.say('Why is Excel so slow?');
  await r.answered();
  await r.idle();
  assert.equal(r.requests.length, 1);
  assert.deepEqual(r.spoken, []);
  r.say('Who painted the Night Watch?');
  await r.answered();
  assert.equal(r.requests.length, 1);
  r.say('Tell me a fact about displays');
  await r.answered();
  assert.deepEqual(r.spoken, ['Screens are flat.']);
});

test('stop, new speech and a failure all end a quick answer cleanly', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.chats.push('One sentence here. '.repeat(20));
  r.say('Tell me a story');
  await sleep(30);
  r.say('stop');
  const n = r.spoken.length;
  await sleep(60);
  assert.equal(r.spoken.length, n);
  r.chats.push('One sentence here. '.repeat(20));
  r.say('Tell me a story');
  await sleep(30);
  r.say('Hi Bob');
  const m = r.spoken.length;
  await sleep(60);
  assert.equal(r.spoken.length, m, 'the old story does not carry on over the new answer');
  // An account without web search still gets an answer.
  r.chats.push(Object.assign(new Error('tool not allowed'), { code: 'invalid' }), 'Blue.');
  r.say('What colour is the sky?');
  await r.answered();
  assert.equal(r.captions.at(-1), 'Blue.');
  assert.equal(r.asides.at(-1).tools, undefined);
});

test('a greeting not meant for Bob is left to the model, and small talk leaves a job alone', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.talk.lastTalk = 0;
  r.chats.push('IGNORE');
  r.say('Hey, how are you?');
  await r.answered();
  assert.deepEqual(r.captions, []);
  r.script.push({ text: 'click 5 5 A\n', ms: 200 }, { text: 'done finished\n' });
  r.say('Sort out this page');
  await sleep(20);
  r.say("Bob, what's the weather?");
  await r.idle();
  assert.deepEqual(r.captions, ['It’s 20 degrees.', 'finished']);
  assert.equal(r.requests.length, 2, 'the job was not interrupted');
});

test('Bob notices when nothing changes, thinks harder and changes route', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.views.push('a');
  r.script.push({ text: 'click 5 5 Go\n' }, { text: 'click 5 5 Go\n' }, { text: 'click 9 9 Go\n' }, { text: 'done ok\n' }, { text: 'done ok\n' });
  r.talk.submit('sort it out');
  await r.idle();
  const said = r.requests.map((q) => JSON.stringify(q.input));
  assert.match(said[1], /looks exactly the same as before/);
  assert.match(said[2], /Two tries in a row/);
  assert.match(said[3], /drop this approach/);
  assert.match(said[4], /nothing that you tried in this job has worked/, 'nor does he call it done');
  assert.deepEqual(r.efforts(), ['none', 'none', 'low', 'medium', 'medium']);
  // Progress resets it.
  r.views.splice(0, 9, '\x01', '~', '\x01');
  r.script.push({ text: 'click 5 5 Go\n' }, { text: 'done ok\n' });
  r.talk.submit('sort that out too');
  await r.idle();
  assert.equal(r.efforts().at(-1), 'none');
  assert.doesNotMatch(r.lastText(), /looks exactly/);
});

test('going round in circles counts as being stuck, filling in a form does not', () => {
  const look = (...marks) => marks.reduce((a, i) => (a.fill(200, i, i + 20), a), new Uint8Array(20736));
  assert.equal(difference(look(1), look(1)), 0);
  assert.ok(difference(look(), look(100)) > 0.0006);
});

test('giving up early is sent back, but not when only the user can help', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.script.push({ text: 'click 5 5 Go\ndone Sorry, I couldn’t open YouTube.\n' }, { text: 'open youtube.com in chrome\ndone YouTube is open.\n' });
  r.talk.submit('get me onto youtube somehow');
  await r.idle();
  assert.deepEqual(r.captions, ['YouTube is open.']);
  assert.ok(r.log.includes('browser chrome https://youtube.com'));
  assert.match(JSON.stringify(r.requests[1].input), /Do not give up so soon/);
  for (const t2 of ['I can’t get in without your password.', 'I couldn’t continue, it wants a code from your phone.']) assert.ok(NEEDS_USER.test(t2) && GIVING_UP.test(t2.replace(/’/g, "'")), t2);
  // After a "no", stopping is right.
  r.script.push({ text: 'confirm Post it?\nkey f5\n' }, { text: 'done Okay, I couldn’t post it then.\n' });
  r.talk.submit('post it');
  for (let i = 0; i < 100 && !r.agent.approval; i++) await sleep(5);
  r.agent.answer(false);
  await r.idle();
  assert.equal(r.captions.at(-1), 'Okay, I couldn’t post it then.');
});

test('buttons can be pressed by name, with the same safety check', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.uia.buttons = { 'Not now': { x: 70, y: 9 }, 'Send now': { x: 80, y: 9 } };
  r.script.push({ text: 'press Stay signed out | Not now\npress Send now\n' }, { text: 'done ok\n' });
  r.talk.submit('get past that and look around');
  for (let i = 0; i < 60 && !r.questions.length; i++) await sleep(5);
  assert.deepEqual(r.log, ['click 70']);
  assert.match(r.questions[0].question, /Send now/);
  r.agent.answer(false);
  await r.idle();
  assert.deepEqual(r.log, ['click 70']);
});

test('a plan is shown, moves along and goes away', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.script.push({ text: 'plan Open it | Read it | Write it down\nkey f5\n' }, { text: 'step 3\nkey f5\n' }, { text: 'done ok\n' });
  r.talk.submit('do the whole thing');
  await r.idle();
  assert.deepEqual(r.plans.map((p) => p && p.at), [1, 3, null]);
});

test('a sign-in screen in front of a page is stepped past', async (t) => {
  const r = rig(t);
  await r.talk.start();
  const show = (title) => (r.input.windows = [{ id: 1, title, exe: 'chrome', front: true }]);
  show('Sign in to Chrome');
  r.uia.buttons = { 'Stay signed out': { x: 33, y: 9 } };
  const click = r.input.click;
  r.input.click = async (...a) => (await click(...a), show('YouTube - Google Chrome'));
  r.say('open YouTube in Chrome');
  for (let i = 0; i < 100 && !r.log.includes('click 33'); i++) await sleep(50);
  await sleep(300);
  assert.deepEqual(r.log.filter((l) => !/^focus/.test(l)), ['browser chrome https://www.youtube.com', 'click 33']);
  assert.equal(r.requests.length, 0, 'no need for the model');
  // With no way round it by name, the model takes over.
  show('Who’s using Chrome?');
  r.uia.buttons = {};
  r.script.push({ text: 'done YouTube is open.\n' });
  r.say('open YouTube in Chrome');
  for (let i = 0; i < 100 && !r.requests.length; i++) await sleep(50);
  await r.idle();
  assert.match(r.lastText(), /is in the way/);
});

test('a sign-in screen that is slow to be ready is waited for, and pressed again when the first press did nothing', async (t) => {
  const r = rig(t);
  await r.talk.start();
  const show = (title) => (r.input.windows = [{ id: 1, title, exe: 'chrome', front: true }]);
  show('Google Chrome');
  r.uia.buttons = {};
  const from = Date.now(), { click } = r.input;
  let clicks = 0;
  r.input.click = async (...a) => { await click(...a); if (++clicks === 2) show('YouTube - Google Chrome'); };
  setTimeout(() => (r.uia.buttons = { 'Stay signed out': { x: 33, y: 9 } }), 1700);
  r.say('open YouTube in Chrome');
  for (let i = 0; i < 160 && clicks < 2; i++) await sleep(50);
  assert.equal(clicks, 2, `after ${Date.now() - from} ms`);
  await sleep(1300);
  assert.equal(clicks, 2);
  assert.equal(r.requests.length, 0, 'no need for the model');
});

test('a welcome with several pages is left behind page by page, without the model', async (t) => {
  const r = rig(t);
  await r.talk.start();
  const pages = ['Stay signed out', 'No thanks', 'Skip'], seen = [], { click } = r.input;
  const show = () => {
    r.uia.buttons = pages.length ? { [pages[0]]: { x: 33, y: 9 } } : {};
    r.input.windows = [{ id: 1, title: pages.length ? 'Google Chrome' : 'YouTube - Google Chrome', exe: 'chrome', front: true }];
  };
  show();
  r.input.click = async (...a) => { await click(...a); seen.push(pages.shift()); show(); };
  r.say('open YouTube in Chrome');
  for (let i = 0; i < 160 && pages.length; i++) await sleep(50);
  await sleep(500);
  assert.deepEqual(seen, ['Stay signed out', 'No thanks', 'Skip']);
  assert.equal(r.requests.length, 0);
});

test('the last page of Chrome’s welcome is left by its only way on', async (t) => {
  const r = rig(t);
  await r.talk.start();
  const pages = ['Stay signed out', 'Start browsing'], seen = [], { click } = r.input;
  const show = () => {
    r.uia.buttons = pages.length ? { [pages[0]]: { x: 33, y: 9 } } : {};
    r.input.windows = [{ id: 1, title: pages.length ? 'Google Chrome' : 'YouTube - Google Chrome', exe: 'chrome', front: true }];
  };
  show();
  r.input.click = async (...a) => { await click(...a); seen.push(pages.shift()); show(); };
  r.say('open YouTube in Chrome');
  for (let i = 0; i < 160 && pages.length; i++) await sleep(50);
  await sleep(500);
  assert.deepEqual(seen, ['Stay signed out', 'Start browsing']);
  assert.equal(r.requests.length, 0, 'no need for the model');
});

test('the way past a sign-in screen is never a button that agrees to something', async (t) => {
  const r = rig(t);
  await r.talk.start();
  const asked = [];
  r.uia.find = async (_w, names, o) => (asked.push(o), null);
  r.input.windows = [{ id: 1, title: 'Sign in - Google Accounts - Google Chrome', exe: 'chrome', front: true }];
  r.script.push({ text: 'ask Please sign in.\n' });
  r.say('open gmail in Chrome');
  for (let i = 0; i < 100 && !r.requests.length; i++) await sleep(50);
  await r.idle();
  assert.ok(asked.length && asked.every((o) => o.exact), 'only whole names count');
  assert.match(r.lastText(), /is in the way/, 'a sign-in page is noticed although Chrome’s own name says Google');
  // A page that merely says "Welcome to" is the page.
  r.input.windows = [{ id: 1, title: 'Welcome to Python.org - Google Chrome', exe: 'chrome', front: true }];
  const n = r.requests.length;
  r.say('open python.org in Chrome');
  await sleep(1300);
  assert.equal(r.requests.length, n);
});

test('stop holds while Bob is stepping past a screen', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.input.windows = [{ id: 1, title: 'Sign in to Chrome', exe: 'chrome', front: true }];
  r.uia.buttons = { Skip: { x: 33, y: 9 } };
  let signal;
  r.input.click = async (_x, _y, o) => (signal = o.signal, await sleep(300));
  r.say('open YouTube in Chrome');
  for (let i = 0; i < 100 && !signal; i++) await sleep(50);
  r.talk.stopEverything();
  assert.ok(signal.aborted);
  await sleep(400);
  assert.equal(r.requests.length, 0);
});

test('an answer to Bob’s question is not a sum, and a misheard question is dropped', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.script.push({ text: 'ask How many, and how much?\n' }, { text: 'done Thanks.\n' });
  r.talk.submit('order them');
  await r.idle();
  r.say('5 plus 2');
  await r.idle();
  assert.equal(r.captions.at(-1), 'Thanks.');
  r.chats.push('Vienna. '.repeat(40));
  const turn = {};
  r.talk.speechStart();
  r.talk.speechEnd(true);
  r.talk.onFinal('What is the capital of Austria?', turn);
  await sleep(20);
  r.script.push({ text: 'done Canberra.\n' });
  r.talk.onRevised('What is the capital of Australia?', turn);
  const n = r.spoken.length;
  await r.answered();
  await r.idle();
  assert.equal(r.spoken.length, n);
  assert.equal(r.captions.at(-1), 'Canberra.');
});

test('talk in the room neither loses nor mutes an answer', async (t) => {
  const r = rig(t);
  await r.talk.start();
  const create = r.agent.socket.create;
  r.agent.socket.create = async (b, o) => (o.aside && (await sleep(60)), create.call(r.agent.socket, b, o));
  r.chats.push('Frank Herbert wrote it.');
  r.say('Who wrote the novel Dune?');
  await sleep(15);
  r.talk.speechStart();
  r.talk.speechEnd(false); // a cough
  await r.answered();
  assert.deepEqual(r.spoken, ['Frank Herbert wrote it.']);
  r.chats.push('Jane Austen wrote it.');
  r.say('Who wrote the novel Emma?');
  await sleep(15);
  r.say('Mm-hmm, pass the salt.');
  await r.answered();
  await r.idle();
  assert.equal(r.spoken.at(-1), 'Jane Austen wrote it.');
  assert.equal(r.requests.length, 0, 'and nobody is asked about the salt');
});

test('asking the user something is not giving up', () => {
  for (const s of ["You can't miss it, it's on the left.", "Your flight can't be changed online."]) assert.ok(!GIVING_UP.test(s), s);
  for (const s of ["I couldn't open it.", "Sorry, couldn't find the button.", "The page won't load.", "I'm stuck on this screen."]) assert.ok(GIVING_UP.test(s), s);
});

test('one passing error does not switch web search off', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.chats.push(Object.assign(new Error('slow down'), { code: 'rate' }), 'Blue.', 'Red.');
  r.say('What is the latest news about Dune?');
  await r.answered();
  r.say('What is the latest news about Mars?');
  await r.answered();
  assert.deepEqual(r.asides.map((a) => !!a.tools), [true, false, true]);
});
