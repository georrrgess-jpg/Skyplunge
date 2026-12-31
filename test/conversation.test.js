'use strict';
// Real dispatch and speech boundaries, with a fake keyboard, browser and model.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig } = require('./rig');
const { ears, sound, used, BLOCK_MS } = require('./speech');
const { addressed } = require('../src/main/talk/addressed');
const { Listener } = require('../src/main/listen');
const { Wake } = require('../src/main/wake');

const tab = (title, id = 1, exe = 'chrome') => ({ id, exe, title, front: true });
const home = 'browser usual https://www.youtube.com';
const results = home + '/results?search_query=NFL%20highlights';
const query = 'Search for NFL highlights.';

async function ready(t, b = rig(t)) {
  b.talk.clearTheWay = () => {}; // no browser welcome screens on this computer
  await b.talk.start();
  t.after(() => assert.equal(b.requests.length + b.asides.length, 0, 'no model calls'));
  return b;
}

async function speak(talk, text, partial = text) {
  const turn = {};
  talk.speechStart();
  talk.onPartial(partial);
  talk.speechEnd(true);
  await talk.onFinal(text, turn);
  return turn;
}

test('another listener, mentions and commands about the program are distinct', () => {
  const front = () => assert.fail('an explicit name needs no window lookup');
  for (const text of [
    'Alexa, play my playlist.', 'Hey Siri, open YouTube.', 'Okay Google set a timer.',
    'Chat GPT, can you write a letter?', 'Hey, Copilot. Open Chrome.', 'Gemini tell me the news.',
    'Cortana, close the window.', 'Bixby turn off the lights.', 'Please turn that up, Alexa.',
    'Claude, summarize this document.', 'Hey Spotify, skip this song.', 'Alexa, call Bob.',
    'Sorry, that wasn’t for you.', 'I’m not talking to you.',
  ]) assert.equal(addressed(text, front), 'other', text);
  for (const text of [
    'Open Siri settings.', 'How does Alexa work?', 'Google train times.', 'Search YouTube for Siri.',
    'Hey Bob, Google NFL highlights.', 'Bob, open Copilot.', 'Is ChatGPT down?',
    'Alexa is offline.', 'ChatGPT vs Claude', 'Type hello, Alexa.', 'Open Spotify.',
  ]) assert.equal(addressed(text, front), '', text);
});

test('overheard commands cannot start shortcuts, answer approvals or become corrections', async (t) => {
  const { talk, log, agent, captions } = await ready(t);
  let missed = 0;
  talk.on('overheard', () => missed++);
  talk.lastTalk = Date.now();
  for (const text of ['Hey Siri, open Chrome and take a screenshot.', 'Hey Siri, open Chrome and take a screenshot.', 'Hey Google.', 'Open YouTube.']) {
    const turn = await speak(talk, text);
    assert.equal(turn.outcome, 'dropped', text);
    talk.onRevised('Open YouTube.', turn);
  }
  const approval = agent.approval = { id: 8 };
  agent.answer = () => assert.fail('answered for someone else');
  await speak(talk, 'Alexa, yes.');
  assert.equal(agent.approval, approval);
  agent.approval = null;
  assert.equal(missed, 5);
  assert.deepEqual(log, []);
  assert.deepEqual(captions, []);
  await speak(talk, 'Hey Siri.');
  await speak(talk, 'Bob, open YouTube.');
  assert.deepEqual(log, [home]);
});

test('meeting chatter needs both the words and the foreground, and leaves commands alone', async (t) => {
  const { input, talk, log } = await ready(t);
  for (const w of [tab('Call', 1, 'ms-teams'), tab('Meet - abc-defg-hij - Google Chrome'), tab('General', 1, 'discord')]) {
    input.windows = [w];
    talk.seen = null;
    for (const text of ['Can you hear me?', 'You’re on mute.', 'I’ll share my screen.']) {
      assert.equal((await speak(talk, text)).outcome, 'dropped', text);
    }
    assert.equal(talk.otherVoice('Bob, can you hear me?'), '');
    assert.equal(talk.otherVoice('Take a screenshot.'), '');
  }
  input.windows = [tab('News - Google Chrome')];
  talk.seen = null;
  assert.equal(talk.otherVoice('Can you hear me?'), '');
  await speak(talk, 'Open YouTube.');
  assert.deepEqual(log, [home]);
});

test('successive spoken requests use the launch while loading, then the confirmed page', async (t) => {
  const { talk, input, log } = await ready(t);
  const good = [];
  talk.on('caption', (c) => { if (c.success) good.push(c.text); });
  await speak(talk, 'Open YouTube.');
  await speak(talk, query);
  assert.deepEqual(log, [home, results]);
  input.windows = [tab('(3) NFL highlights - YouTube - Google Chrome')];
  await speak(talk, 'Search there for game recaps.');
  assert.deepEqual(log, [home, results, home + '/results?search_query=game%20recaps']);
  assert.equal(good.length, 3);
  await talk.submit('Search for game recaps on Reddit.');
  assert.equal(log.at(-1), 'browser usual https://www.reddit.com/search/?q=game%20recaps');
});

test('one request opens just the results, and remembers the chosen browser', async (t) => {
  const { talk, log, agent } = await ready(t);
  agent.browsers.find = (key) => key === 'chrome';
  await talk.submit('Open YouTube in Chrome and search for NFL highlights.');
  assert.deepEqual(log, [results.replace('usual', 'chrome')]);
  await talk.submit('Look up game recaps.');
  assert.equal(log.at(-1), home.replace('usual', 'chrome') + '/results?search_query=game%20recaps');
});

test('a different window, private page, misleading title, stale loading tab or old turn needs a site', async (t) => {
  const { talk, log, input, captions } = await ready(t);
  for (const [w, age] of [
    [tab('YouTube - Google Chrome', 2)], [tab('YouTube', 1, 'notepad')],
    [tab('YouTube - Google Search - Google Chrome')], [tab('Inbox - Google Chrome')],
    [tab('YouTube - Incognito - Google Chrome')], [tab('New Tab - Google Chrome'), 9000],
    [tab('YouTube - Google Chrome'), 121000],
  ]) {
    input.windows = [];
    await talk.submit('Open YouTube.');
    input.windows = [w];
    talk.last.at -= age || 0;
    await talk.submit(query);
    assert.match(captions.at(-1), /Which site/, w.title);
    assert.deepEqual(log.splice(0), [home], w.title);
    await talk.submit('cancel');
    assert.equal(talk.missing.open, null);
  }
  input.windows = [];
  await talk.submit('Open YouTube.');
  input.windows = [tab('Inbox - Google Chrome')];
  await talk.submit(query);
  await talk.submit('YouTube');
  assert.deepEqual(log, [home, results]);
});

test('a second request in flight waits only for its own launch and honours Stop', async (t) => {
  const { talk, log, agent } = await ready(t);
  const open = agent.open.bind(agent);
  for (const stop of [false, true]) {
    let release, arrived;
    const gate = new Promise((resolve) => { release = resolve; });
    const launched = new Promise((resolve) => { arrived = resolve; });
    agent.open = async (...args) => { await open(...args); arrived(); await gate; };
    const first = talk.submit('Open YouTube.');
    await launched;
    const second = talk.submit(query);
    assert.ok(talk.pendingPage);
    if (stop) talk.stopEverything();
    release();
    await Promise.all([first, second]);
    assert.deepEqual(log.splice(0), stop ? [home] : [home, results]);
    assert.equal(talk.pendingPage, null);
  }
  talk.speechStart();
  talk.speechEnd(true);
  talk.stopEverything();
  const turn = {};
  await talk.onFinal('Open YouTube.', turn);
  talk.onRevised('Open Chrome.', turn);
  assert.deepEqual(log, []);
});

test('a tab change between understanding and the queued shortcut cannot leak the search', async (t) => {
  const { talk, log, input, captions } = await ready(t);
  await talk.submit('Open YouTube.');
  const pending = talk.submit(query);
  input.windows = [tab('Inbox - Google Chrome')];
  await pending;
  assert.deepEqual(log, [home]);
  assert.match(captions.at(-1), /Which site/);
});

test('a familiar command with late words launches 20 ms after the last word, once', async (t) => {
  const { talk, log, agent } = await ready(t);
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.now() });
  const stt = ears(talk);
  used(talk);
  const delta = (delta) => stt.onEvent({ type: 'conversation.item.input_audio_transcription.delta', item_id: 'one', delta });
  const samples = (count, loud) => {
    for (let i = 0; i < count; i++) {
      talk.audio(sound(loud));
      t.mock.timers.tick(BLOCK_MS);
    }
  };
  // A little under a second of audio, a quarter second of silence, then the
  // last part of the transcript arrives 100 ms behind the microphone.
  talk.speechStart();
  samples(14, true);
  delta('Open');
  samples(8, true);
  samples(8, false);
  talk.speechEnd(true);
  t.mock.timers.tick(100);
  delta(' YouTube.');
  t.mock.timers.tick(19);
  await talk.chain;
  assert.deepEqual(log, []);
  t.mock.timers.tick(1);
  await talk.chain;
  assert.deepEqual(log, [home]);
  t.mock.timers.tick(400);
  stt.onEvent({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'one', transcript: 'Open YouTube.' });
  await talk.chain;
  assert.deepEqual(log, [home]);
  assert.equal(stt.patience('Scroll down.'), 20);
  assert.equal(stt.patience('Next tab.'), 20);
  assert.equal(stt.patience('Search YouTube for the latest news.'), 35);
  assert.equal(stt.patience('Hey Siri, open YouTube.'), null);
  agent.approval = { id: 1 };
  assert.equal(stt.patience('Yes.'), null);
  assert.equal(stt.patience('Open Chrome.'), null);
  agent.approval = null;
});

test('short commands skip speculative skill scans and still give a matching skill priority', async (t) => {
  const { talk, log } = await ready(t);
  let checks = 0, matched = 0;
  talk.use({ order: -1, match(text, about) {
    if (about.practice) return null;
    checks++;
    return /^next tab/i.test(text) ? { care: 'certain', run: () => { matched++; return true; } } : null;
  } });
  for (const text of ['Open YouTube.', 'Open Chrome.', 'Scroll down.', 'Next tab.']) {
    checks = 0;
    talk.speechStart();
    talk.onPartial(text.split(' ')[0]);
    talk.onPartial(text);
    assert.equal(checks, 0, text);
    talk.sounded({ quiet: 1200 });
    talk.speechEnd(true);
    if (text === 'Next tab.') assert.equal(talk.stt.patience(text), null);
    else assert.equal(talk.stt.patience(text), 20);
    await talk.onFinal(text);
    assert.ok(checks <= 3, text + ' checked skills ' + checks + ' times');
  }
  assert.equal(matched, 1);
  assert.deepEqual(log, [home, 'browser chrome', 'scroll']);
});

test('the early volume shortcut acts before 256 ms and the final repeats no key', async (t) => {
  const { talk, log } = await ready(t);
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.now() });
  used(talk);
  talk.speechStart();
  for (let i = 0; i < 16; i++) {
    t.mock.timers.tick(BLOCK_MS);
    talk.audio(sound(true));
  }
  const last = Date.now();
  for (let i = 0; i < 4; i++) {
    t.mock.timers.tick(BLOCK_MS);
    talk.audio(sound(false));
    if (i === 2) talk.onPartial('Turn it up.');
  }
  assert.deepEqual(log, []);
  t.mock.timers.tick(35);
  await talk.chain;
  assert.equal(Date.now() - last, 163);
  assert.deepEqual(log, Array(5).fill('key volumeup'));
  t.mock.timers.tick(256 - (Date.now() - last));
  talk.speechEnd(true);
  await talk.onFinal('Turn it up.');
  assert.deepEqual(log, Array(5).fill('key volumeup'));
});

test('a named destination wins and another task ends the implicit search', async (t) => {
  const { talk, log, input, captions } = await ready(t);
  await talk.submit('Open YouTube.');
  await talk.submit('Search NFL highlights.');
  input.windows = [tab('NFL highlights - YouTube - Google Chrome')];
  assert.equal(talk.understand('Search Chrome for highlights.').complete, false);
  assert.equal(talk.understand('Search my files for highlights.').complete, false);
  assert.equal(talk.understand('Search for highlights on the web.').steps[0].where, 'google');
  await talk.submit('What is two plus two?');
  await talk.submit(query);
  assert.match(captions.at(-1), /Which site/);
  assert.deepEqual(log, [home, results]);
});

test('a different voice app cannot take over a live turn, and dictation is literal', async (t) => {
  const { talk, input, log } = await ready(t);
  const { Call } = require('../src/main/talk/call');
  const live = Object.assign(Object.create(Call.prototype), {
    talk, agent: talk.agent, may: () => true, line: {}, speaker: talk.voice, owed: [], quiet: [],
    last: { answered: true, text: 'Open Chrome.', at: Date.now() },
  });
  talk.live = live;
  live.takes = () => assert.fail('handed to live conversation');
  await speak(talk, 'Hey Siri, could you play something on Spotify?');
  live.task('late');
  assert.deepEqual(log, []);
  assert.equal(live.pending, '');
  talk.live = null;
  input.windows = [tab('ChatGPT - Google Chrome')];
  talk.seen = null;
  assert.equal(talk.otherVoice('Regenerate your last response.'), 'other');
  assert.equal(talk.otherVoice('Bob, regenerate your last response.'), '');
  assert.equal(talk.otherVoice('Open YouTube.'), '');
  const words = [];
  talk.scribe = { on: true, takes: (text) => !!words.push(text) };
  await speak(talk, 'Hey Siri, open Google.');
  assert.deepEqual(words, ['Hey Siri, open Google.']);
  talk.scribe = null;
});

test('direct play and sidekick requests stay out of speculation, review, live conversation and corrections', async (t) => {
  const b = rig(t), { talk, screen, agent } = b;
  const hits = [];
  let releases = 0;
  screen.ensure = agent.nearly = agent.prepare = () => assert.fail('warmed up over a game');
  screen.release = () => { releases++; };
  talk.play = { match: (s) => /^come out and play/i.test(s) ? { run: (source) => hits.push(['play', source]) } : null };
  talk.sidekick = {
    holdScreen: () => true,
    match: (s, { direct, turn }) => /^weak spot/i.test(s) ? { run() {
      if (turn) turn.sidekick = true;
      hits.push(['game', direct]);
    } } : null,
  };
  await ready(t, b);
  talk.live = { begins() {}, ends() {}, takes: () => assert.fail('handed to live'), revised: () => assert.fail('revised') };
  talk.review = { match: () => assert.fail('reviewed'), hold: () => assert.fail('speculated') };
  for (const text of ['Come out and play.', 'Weak spot?']) {
    assert.equal(talk.stt.patience(text), null);
    const turn = await speak(talk, text);
    talk.onRevised('Open Chrome.', turn);
    await talk.submit(text, { direct: 'typed' });
    await talk.submit(text, { direct: 'typed', by: 'task' });
    await talk.submit(text, { direct: 'spoken', whole: true });
  }
  // A step of a task has no source of its own; a part of a sentence has the one of the sentence, which only together() hands on.
  assert.deepEqual(hits, ['play', 'game'].flatMap((who) => ['spoken', 'typed', null, 'spoken'].map((source) => [who, source])));
  assert.ok(releases > 0);
  talk.review = talk.live = null;
  assert.deepEqual(b.log, []);
});

test('skills see a direct source only for the unchanged user request', async (t) => {
  const { talk } = await ready(t);
  const calls = [];
  const names = ['translate this window', 'keep going', 'is this real?', 'fill out this form', 'my details'];
  talk.use({ match: (text, { direct }) => names.includes(text) ? { care: 'certain', run: () => { calls.push([text, direct]); return true; } } : null });
  for (const text of names) {
    await speak(talk, text);
    await talk.submit(text, { direct: 'typed' });
    await talk.submit(text, { reviewed: true, direct: 'typed' });
  }
  assert.deepEqual(calls, names.flatMap((s) => ['spoken', 'typed', null].map((direct) => [s, direct])));
});

test('the real Listener and wake gate never give learned spellings, quoted names or early guesses direct authority', async (t) => {
  const b = rig(t), { talk, agent } = b, values = { spellings: {}, wakeBare: true, wakeWord: true };
  const settings = { key: () => 'k', get: (k) => values[k], set: (patch) => Object.assign(values, patch) };
  require('../src/main/parts/names')({ talk, settings });
  const wake = new Wake({
    talk, agent, settings, capture() {}, bar() {}, typing: () => false, wake() {}, rest() {},
  });
  const given = [], original = [];
  talk.play = { match: (s) => /^come out and play[.!?]*$/i.test(s) ? { run: (direct) => given.push(['play', direct]) } : null };
  talk.sidekick = { match: (s, { direct }) => /^weak spot[.!?]*$/i.test(s) ? { run: () => given.push(['game', direct]) } : null };
  talk.translation = { match: (s, { direct }) => /^translate this window[.!?]*$/i.test(s) ? { care: 'certain', run: () => { given.push(['translate', direct]); return true; } } : null };
  talk.use(talk.translation);
  await ready(t, b);
  const stt = ears(talk, Listener);
  stt.wanted = true;
  stt.on('final', (_, turn) => original.push(turn.original));
  for (const [name, spelling] of [['coconut', 'Come Out'], ['plum', 'Weak Spot'], ['papaya', 'Translate This']]) {
    await talk.submit('When I say ' + name + ' I mean ' + spelling);
    assert.equal(values.spellings[name], spelling);
  }
  const hear = async (text, call) => {
    if (call) {
      wake.doze();
      wake.called({ call });
      assert.ok(talk.gate);
    }
    talk.speechStart();
    for (let i = 0; i < 40; i++) talk.audio(sound(true));
    talk.speechEnd(true);
    stt.onEvent({ type: 'conversation.item.input_audio_transcription.completed', item_id: String(original.length), transcript: text });
    await new Promise(setImmediate);
    assert.equal(original.at(-1), text);
  };
  await hear('Coconut and play.');
  await hear('Plum?');
  await hear('Papaya window.');
  await hear('Hey Bob, coconut and play.', 'hey');
  assert.deepEqual(given.splice(0), [['play', null], ['game', null], ['translate', null], ['play', null]]);
  await hear('Say Hey Bob, come out and play.', 'hey');
  await hear('Repeat Hey Bob, weak spot?', 'hey');
  await hear('Ask Hey Bob, translate this window.', 'hey');
  assert.deepEqual(given, []);
  await hear('Hey Bop, weak spot?', 'hey');
  for (const text of ['Come out and play.', 'Weak spot?', 'Translate this window.']) {
    stt.final(text, { settled: text });
  }
  assert.deepEqual(given.splice(0), [['game', null], ['play', null], ['game', null], ['translate', null]]);
  await hear('Bob, come out and play.', 'bob');
  await hear('Bob, weak spot?', 'bob');
  await hear('Hey, Bob! Translate this window.', 'hey');
  assert.deepEqual(given, [['play', 'spoken'], ['game', 'spoken'], ['translate', 'spoken']]);
  assert.deepEqual(b.log, []);
});

test('forms and translation stay local even over an approval, on errors and after a revised transcript', async (t) => {
  const { talk, agent, log, captions } = await ready(t);
  const calls = [], seen = [], forms = ['Fill out this form. My first name is SampleName.', 'My details, phone number SampleDigits.'];
  talk.on('transcript', ({ text }) => seen.push(text));
  talk.on('asked', (text) => seen.push(text));
  talk.paperwork = { match: (text) => /^(?:fill out this form|my details)/i.test(text) ? { run() {
    calls.push('form');
    if (/digits/i.test(text)) throw new Error(text);
    return { answer: 'Open Paperwork.' };
  } } : null };
  talk.translation = { match: (text, { direct }) => /^translate this window/i.test(text) ? { run() {
    calls.push(direct);
    throw new Error('No window');
  } } : null };
  talk.work = agent.send = () => assert.fail('sent to ordinary work');
  talk.live = { begins() {}, ends() {}, takes: () => assert.fail('handed to live'), revised: () => assert.fail('revised') };
  for (const text of forms.concat('Translate this window.')) {
    assert.equal(talk.stt.patience(text), null);
    const turn = await speak(talk, text);
    talk.onRevised('Open Chrome.', turn);
    talk.onRevised(text, { settled: 'Translate.', outcome: 'sent', epoch: talk.epoch });
    await talk.submit(text, { direct: 'typed' });
  }
  const approval = agent.approval = { id: 12 };
  await speak(talk, forms[0]);
  await talk.submit('Translate this window.', { direct: 'typed' });
  const controls = [];
  talk.translation = { match: (text) => /^(?:pause|stop) translating/i.test(text) ? { care: 'now', run: () => controls.push(text) } : null };
  await speak(talk, 'Pause translating.');
  await talk.submit('Stop translating.', { direct: 'typed' });
  assert.deepEqual(controls, ['Pause translating.', 'Stop translating.']);
  assert.equal(agent.approval, approval);
  assert.deepEqual(calls, ['form', 'form', 'form', 'form', 'spoken', 'typed', 'form']);
  assert.doesNotMatch(JSON.stringify([agent.history, seen, talk.said, talk.sent, captions]), /SampleName|SampleDigits/);
  assert.deepEqual(log, []);
  agent.approval = talk.live = null;
});
