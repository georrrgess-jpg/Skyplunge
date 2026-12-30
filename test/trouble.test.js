'use strict';
// Nothing of his fails without a word: his pages, his ears, his voice and his hands come back by themselves, and what
// he cannot mend he says once. And “why can't you hear me?” gets a true answer. For his files see dependable.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const { everyone } = require('./all-parts');
const { sleep } = require('./whole');
const { asked, causes, fine } = require('../src/main/trouble');
const { revive } = require('../src/main/revive');
const { news } = require('../src/main/safe-file');

/** All that he shows, as it is. */
function told(b) {
  const all = [];
  b.talk.on('caption', (c) => c.kind !== 'clear' && c.kind !== 'stream' && all.push(c));
  return all;
}

const WELL = { key: true, online: true, error: '', active: true, voice: true, muted: false, dozing: false, mic: 'ok', micName: 'Headset', micLevel: 80, voiceMode: 'natural', sound: { level: 50, muted: false }, pace: 'smart', mouse: 'fast', firstWords: 900 };

// --- what is asked ------------------------------------------------------------------------
test('he knows when they mean him, and leaves the rest alone', () => {
  const MEANT = {
    hear: ['Why can’t you hear me?', 'you can’t hear me', 'You don’t hear me!', 'Bob, why are you not listening?', 'are you deaf', 'is my microphone working?', 'My mic isn’t working', 'how come you can’t hear me anymore'],
    sound: ['Why is there no sound?', 'I can’t hear you', 'Why can’t I hear you?', 'there’s no sound', 'why are you so quiet?', 'why aren’t you talking', 'you’re not talking to me', 'I can’t hear anything'],
    slow: ['Why are you so slow?', 'you are really slow today', 'why is it taking so long', 'What’s taking you so long?', 'why so slow'],
    work: ['You’re not working', 'why aren’t you working?', 'What’s wrong with you?', 'are you stuck', 'why don’t you do anything', 'Bob is not working'],
  };
  for (const [about, all] of Object.entries(MEANT)) for (const s of all) assert.deepEqual([asked(s)?.about, asked(s)?.only], [about, false], s);
  for (const s of ['What’s wrong?', 'nothing works', 'it’s not working']) assert.deepEqual(asked(s), { about: 'job', only: true }, s);
  assert.deepEqual(causes('job', { ...WELL, muted: true, mic: 'none', dozing: true }), [], 'that is asked about the screen');
  for (const s of ['Why is Excel so slow?', 'why is there no sound in this video', 'I can’t hear the video', 'What’s wrong with this formula?', 'why is my computer so slow', 'no', 'be quiet', 'stop listening', 'is it working', 'speak louder']) assert.equal(asked(s), null, s);
});

test('each true reason is told with the one press that mends it, and none is made up', () => {
  const CASES = [
    ['hear', { mic: 'blocked' }, 'blocked', 'micprivacy'], ['hear', { mic: 'none' }, 'none', 'sound'], ['hear', { mic: 'held' }, 'held', 'sound'], ['hear', { mic: 'silent' }, 'silent', 'voice'],
    ['hear', { micMuted: true }, 'micmuted', 'sound'], ['hear', { micLevel: 4 }, 'low', 'sound'], ['hear', { muted: true }, 'muted'], ['hear', { voice: false }, 'typing'], ['hear', { dozing: true }, 'dozing', true], ['hear', { micOther: true }, 'other', 'voice'],
    ['hear', { key: false }, 'key', 'settings'], ['hear', { key: false, keyLost: true }, 'key', 'settings'], ['hear', { online: false }, 'offline', 'network'], ['hear', { error: 'quota' }, 'quota', 'credit'], ['hear', { error: 'auth' }, 'auth', 'settings'],
    ['sound', { voiceMode: 'off' }, 'voiceoff', 'voiceon'], ['sound', { sound: { level: 50, muted: true } }, 'pcmuted', 'unmute'], ['sound', { sound: { level: 3, muted: false } }, 'pcquiet', 'louder'], ['sound', { sound: false }, 'nospeaker', 'sound'], ['sound', { voiceBroken: true, voiceMode: 'windows' }, 'novoice', 'natural'],
    ['slow', { sparing: true }, 'saving', true], ['slow', { pace: 'careful' }, 'pace', 'smart'], ['slow', { mouse: 'slow' }, 'mouse', 'mouse'], ['slow', { firstWords: 4200 }, 'openai', 'best'], ['slow', { yielding: true }, 'yielding'],
    ['work', { admin: 'Registry Editor' }, 'admin'], ['work', { question: 'Send it?' }, 'question'], ['work', { disk: true }, 'disk', 'storage'], ['work', { keysTaken: 'Ctrl Space' }, 'keys', 'keys'], ['work', { lame: ['your tasks'] }, 'lame'],
  ];
  for (const [about, wrong, id, press] of CASES) {
    const all = causes(about, { ...WELL, ...wrong });
    assert.deepEqual(all.map((c) => c.id), [id], `${about} ${JSON.stringify(wrong)}`);
    assert.equal(all[0].act?.data, press, id);
    assert.doesNotMatch(all[0].text, /undefined|NaN|—|\bnull\b/, id);
  }
  for (const about of ['hear', 'sound', 'slow', 'work']) {
    assert.deepEqual(causes(about, WELL), [], about);
    assert.match(fine(about, WELL).text, /[.]$/);
  }
  assert.match(causes('hear', { ...WELL, key: false, keyLost: true })[0].text, /password reset/);
  assert.match(fine('work', WELL).text, /I can hear you/);
  assert.doesNotMatch(fine('work', { ...WELL, voice: false }).text, /hear you/, 'his microphone is off, as they typed');
  assert.equal(causes('hear', { ...WELL, mic: 'none', online: false })[0].id, 'offline', 'the worst first');
});

test('asked, he answers with what he really knows, and nothing is sent to the model', async (t) => {
  const b = await everyone(t), captions = told(b), { talk, ctx } = b, { trouble } = ctx.parts, asks = b.requests.length + b.asides.length;
  let sound = { level: 62, muted: true };
  b.uia.sound = async (mic) => (mic ? { level: 90, muted: false } : sound);
  ctx.pc = Object.assign(ctx.pc, { setMuted: (on) => ((sound = { ...sound, muted: on }), true) });
  const say = async (text) => {
    captions.length = 0;
    talk.submit(text);
    await b.answered();
    await sleep(30);
    return captions.at(-1);
  };
  const quiet = await say('Why is there no sound?');
  assert.match(quiet.text, /Your PC is muted/);
  assert.deepEqual(quiet.acts[0], { label: 'Unmute it', send: 'island:mend', data: 'unmute' });
  trouble.state.mic = 'none';
  assert.match((await say('Why can’t you hear me?')).text, /can’t find a microphone/);
  assert.match((await say('can you hear me?')).text, /can’t find a microphone/, 'typed, “loud and clear” would be a lie');
  trouble.state.mic = 'ok';
  b.input.blocked = () => 'Registry Editor';
  assert.match((await say('What’s wrong?')).text, /“Registry Editor” runs as administrator/);
  assert.equal(b.requests.length + b.asides.length, asks);
});

// --- said by himself, once -------------------------------------------------------------------
test('a microphone that goes is told once, in plain words, and so is that it is back', async (t) => {
  const b = await everyone(t), captions = told(b), { talk } = b;
  talk.stt.wanted = true;
  captions.length = 0;
  const said = () => captions.map((c) => c.text);
  b.page('mic:health', { state: 'blocked' });
  b.page('mic:health', { state: 'blocked' });
  assert.equal(said().length, 1);
  assert.match(said()[0], /Windows is blocking the microphone/);
  assert.equal(captions[0].acts[0].data, 'micprivacy');
  assert.deepEqual(b.sent.filter((s) => s.channel === 'deaf').map((s) => s.data).at(-1), 'Microphone blocked', 'and the bar does not claim to listen');
  b.page('mic:health', { state: 'ok', name: 'Headset (046d:0a8f)' });
  assert.equal(said().at(-1), 'I can hear you again.');
  assert.equal(b.sent.filter((s) => s.channel === 'deaf').at(-1).data, '');
  assert.equal(b.ctx.parts.trouble.known().micName, 'Headset');
});

test('a microphone with a loose plug, which comes and goes, is told of once and not each time', async (t) => {
  const b = await everyone(t), captions = told(b), now = Date.now();
  let later = 0;
  t.mock.method(Date, 'now', () => now + later);
  b.talk.stt.wanted = true;
  captions.length = 0;
  for (let i = 0; i < 6; i++, later += 5000) {
    b.page('mic:health', { state: 'none' });
    assert.equal(b.sent.filter((s) => s.channel === 'deaf').at(-1).data, 'No microphone', 'the bar shows it each time');
    b.page('mic:health', { state: 'ok', name: 'Headset' });
  }
  assert.deepEqual(captions.map((c) => c.text.slice(0, 20)), ['I can’t find a micro', 'I can hear you again']);
  later += 15 * 60e3;
  b.page('mic:health', { state: 'none' });
  assert.equal(captions.length, 3, 'a quarter of an hour later it is news again');
});

test('a part that did not start is told of once, and not each time he is woken', async (t) => {
  const b = await everyone(t), captions = told(b), now = Date.now(), { trouble } = b.ctx.parts;
  let later = 0;
  t.mock.method(Date, 'now', () => now + later);
  b.ctx.lame = ['tasks', 'music'];
  captions.length = 0;
  for (let i = 0; i < 3; i++, later += 3600e3) {
    b.talk.emit('state', { state: 'off', detail: '' });
    b.talk.emit('state', { state: 'ready', detail: '' });
    trouble.look();
  }
  assert.deepEqual(captions.map((c) => c.text), ['My reminders and tasks and music did not start this time. Quit me from the icon by the clock and start me again.']);
});

test('that another program holds the wake shortcut is told once, and not at every start', async (t) => {
  const b = await everyone(t, { without: ['trouble'] }), said = [], { ctx } = b;
  let mine = false;
  const kept = {}, plain = ctx.settings;
  ctx.settings = Object.assign(Object.create(plain), { get: (k) => kept[k] ?? plain.get(k), set: (patch) => Object.assign(kept, patch) });
  Object.assign(ctx, { troubleMs: 0.001, keys: () => mine, announce: (title, text) => said.push(text) });
  const start = async () => (ctx.parts.trouble = require('../src/main/parts/trouble')(ctx), await sleep(60), ctx.parts.trouble);
  ctx.settings.set({ shortcut: 'Control+Space' });
  await start();
  const trouble = await start();
  assert.equal(said.length, 1);
  assert.match(said[0], /Ctrl Space doesn’t wake me/);
  assert.match(trouble.known().keysTaken, /Ctrl Space/, 'but it is still known, and shown');
  ctx.settings.set({ shortcut: 'Control+Alt+B' });
  await start();
  assert.equal(said.length, 2, 'another one is news');
  mine = true;
  assert.equal((await start()).known().keysTaken, '');
  mine = false;
  await start();
  assert.equal(said.length, 3, 'it was his, and is no more');
});

test('a full disk and a file that could not be read are told when he is up and nobody waits, not in the middle of a job', async (t) => {
  const b = await everyone(t), captions = told(b), own = b.ctx.app.getPath('userData');
  captions.length = 0;
  b.agent.running = true;
  news.emit('hurt', { file: `${own}/rules.json`, from: 'copy' });
  news.emit('hurt', { file: `${own}/sense.json`, from: '' });
  await sleep(20);
  assert.equal(captions.length, 0);
  b.agent.running = false;
  b.ctx.parts.trouble.look();
  assert.equal(captions.length, 1);
  assert.match(captions[0].text, /your automatic rules.*went back to the copy/);
  news.emit('unsaved', { file: `${own}/tasks.json`, code: 'ENOSPC' });
  b.ctx.parts.trouble.look();
  assert.match(captions.at(-1).text, /disk is full/);
  assert.equal(captions.at(-1).acts[0].data, 'storage');
  b.ctx.parts.trouble.look();
  assert.equal(captions.length, 2, 'his own notes, which he makes again, are not worth a word');
});

test('a line that opens and never answers is not waited for in silence', async (t) => {
  const b = await everyone(t), lines = [];
  b.talk.on('state', (s) => lines.push(s.detail));
  t.mock.timers.enable({ apis: ['setTimeout'] });
  b.talk.setState('thinking');
  t.mock.timers.tick(9000);
  b.talk.setState('thinking', 'Checking the weather');
  t.mock.timers.tick(20000);
  assert.deepEqual(lines, ['', 'Checking the weather'], 'that is not OpenAI');
  b.talk.setState('thinking', 'Thinking');
  t.mock.timers.tick(10000);
  assert.equal(lines.at(-1), 'OpenAI is slow to answer');
  b.talk.setState('ready');
  t.mock.timers.tick(60000);
  assert.equal(b.talk.state, 'ready');
});

// --- the pages -----------------------------------------------------------------------------------------
test('a page that falls, or never comes, is loaded again, ever more slowly, and then somebody is told', () => {
  const contents = Object.assign(new EventEmitter(), { reload: () => did.push('reload') }), did = [], waits = [], told = [];
  const win = { webContents: contents, isDestroyed: () => false, loadURL: async (u) => did.push(u) };
  revive(win, 'island', { url: 'bob://app/island.html', lost: () => told.push('lost'), hopeless: (p) => told.push(p), wait: (fn, ms) => (waits.push(ms), fn()) });
  contents.emit('did-fail-load', {}, -6, 'ERR_FILE_NOT_FOUND', '', true);
  contents.emit('did-fail-load', {}, -3, 'ERR_ABORTED', '', true);
  contents.emit('did-fail-load', {}, -6, 'ERR_FILE_NOT_FOUND', '', false);
  assert.deepEqual(did, ['bob://app/island.html'], 'not for a page that made way, nor for a picture in it');
  for (let i = 0; i < 4; i++) contents.emit('render-process-gone', {}, { reason: 'crashed' });
  contents.emit('render-process-gone', {}, { reason: 'clean-exit' });
  assert.deepEqual(did.slice(1), Array(4).fill('reload'));
  assert.deepEqual(waits, [100, 400, 2000, 30e3, 30e3]);
  assert.deepEqual(told.filter((x) => x !== 'lost'), ['island'], 'once');
});

test('a page that other parts watch as well is still loaded again, and one that its maker ends is left to them', () => {
  for (const [page, reloads] of [['home', 1], ['holo', 0], ['darkroom', 0], ['widgets', 1]]) {
    const contents = Object.assign(new EventEmitter(), { reload: () => did++ });
    let did = 0;
    revive({ webContents: contents, isDestroyed: () => false }, page, { wait: (fn) => fn() });
    contents.once('render-process-gone', () => {}); // a page of the paper, or the camera, that ends its own visit
    contents.once('render-process-gone', () => {});
    contents.emit('render-process-gone', {}, { reason: 'crashed' });
    assert.equal(did, reloads, page);
  }
});

test('a page that crashes for ever is tried ever more rarely and told of once, until it has stood for a while', () => {
  const contents = Object.assign(new EventEmitter(), { reload() {} }), waits = [], told = [];
  let now = 0;
  revive({ webContents: contents, isDestroyed: () => false }, 'capture', { now: () => now, hopeless: (p) => told.push(p), wait: (fn, ms) => (waits.push(ms), (now += ms), fn()) });
  const crash = (after) => ((now += after), contents.emit('render-process-gone', {}, { reason: 'crashed' }));
  for (let i = 0; i < 12; i++) crash(2000);
  assert.deepEqual(waits, [100, 400, 2000, 30e3, 30e3, 60e3, 120e3, 240e3, 480e3, 600e3, 600e3, 600e3]);
  assert.deepEqual(told, ['capture']);
  crash(6 * 60e3);
  assert.equal(waits.at(-1), 100, 'it had got over it');
});

// --- his ears --------------------------------------------------------------------------------------------------
test('a microphone that sends nothing, hangs or will not open is noticed, tried again, and heard once it is back', async (t) => {
  const { Pulse } = await import('../src/renderer/mic-pulse.js');
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  let now = 0, opened = 0;
  const told = [], p = new Pulse({ tell: (s) => told.push(s), again: () => opened++, now: () => now });
  const pass = (ms, block) => { for (; ms > 0; ms -= 100) { now += 100; if (block) p.beat(block); t.mock.timers.tick(100); } };
  const room = new Float32Array(512).fill(0.0004), zeros = new Float32Array(512);
  p.start();
  pass(9000, room);
  assert.deepEqual(told, ['ok'], 'a quiet room is no trouble');
  pass(9000, zeros);
  assert.deepEqual(told, ['ok', 'silent']);
  pass(200, room);
  assert.deepEqual(told, ['ok', 'silent', 'ok']);
  pass(9000, zeros);
  assert.equal(told.length, 3, 'one that is quiet between two words is given more time after that');
  pass(12000, zeros);
  pass(200, room);
  assert.deepEqual(told.splice(3), ['silent', 'ok']);
  pass(300000, zeros);
  assert.equal(told.length, 3, 'and after the second time it is left in peace');
  pass(4200);
  assert.equal(opened, 1, 'no blocks at all: opened again at once, and nobody is bothered');
  assert.equal(told.length, 3);
  for (let i = 0; i < 2; i++) (p.start(), pass(9000));
  assert.equal(told.at(-1), 'stalled');
  const was = opened;
  p.failed('blocked');
  pass(70000);
  assert.ok(opened - was >= 1);
  for (let i = 0; i < 6; i++) (p.failed('blocked'), pass(31000));
  assert.ok(opened - was >= 6, 'as long as it takes');
  assert.equal(told.filter((s) => s === 'blocked').length, 1);
});

test('in the welcome he says which of the reasons it is that he hears nothing, and goes on by himself once it is mended', async (t) => {
  const { listen } = await import('../src/renderer/home/mic-check.js');
  const had = ['navigator', 'AudioContext'].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  t.after(() => had.forEach(([k, d]) => (d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k])));
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  let error = 'NotAllowedError', loud = 0, open = 0, now = 0;
  t.mock.method(performance, 'now', () => now);
  const track = { stop: () => open--, addEventListener() {} }, define = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  define('navigator', { mediaDevices: { getUserMedia: async () => { if (error) throw Object.assign(new Error(error), { name: error }); open++; return { getTracks: () => [track] }; } } });
  define('AudioContext', class { createAnalyser() { return { getFloatTimeDomainData: (w) => w.fill(loud) }; } createMediaStreamSource() { return { connect() {} }; } close() {} });
  const said = [], pass = async (ms) => { for (; ms > 0; ms -= 50) { now += 50; t.mock.timers.tick(50); await Promise.resolve(); await Promise.resolve(); } };
  const stop = listen({ children: [] }, (words, press) => said.push([words, press?.help]), () => {});
  await pass(5000);
  assert.equal(said.length, 1, 'once');
  assert.match(said[0][0], /Windows is blocking/);
  assert.equal(said[0][1], 'micprivacy');
  error = 'NotFoundError';
  await pass(2500);
  assert.match(said.at(-1)[0], /can’t find a microphone/);
  error = '';
  await pass(2500);
  assert.match(said.at(-1)[0], /^Say something/);
  await pass(7000);
  assert.match(said.at(-1)[0], /sends nothing at all/);
  loud = 0.002;
  await pass(500);
  assert.match(said.at(-1)[0], /hardly anything/);
  loud = 0.3;
  await pass(1000);
  assert.deepEqual(said.at(-1), ['I hear you, loud and clear.', undefined]);
  stop();
  assert.equal(open, 0);
});

// --- his voice -----------------------------------------------------------------------------------------------------
test('a Windows voice that never begins, or never says that it is done, does not leave him deaf', async (t) => {
  const { VoiceGuard, standsStill } = await import('../src/renderer/voice-guard.js');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let over = 0;
  const lost = [], now = () => 0, g = new VoiceGuard({ over: () => over++, lost: (why) => lost.push(why), now });
  g.begins('Opening Chrome.');
  t.mock.timers.tick(6000);
  assert.deepEqual([over, lost.length], [1, 1]);
  g.begins('Opening Chrome.');
  g.begun();
  t.mock.timers.tick(5000 + 15 * 150 - 1);
  assert.equal(over, 1);
  t.mock.timers.tick(1);
  assert.deepEqual([over, lost.length], [2, 1], 'it was heard, so there is nothing to tell');
  g.begins('Hello.');
  g.begun();
  g.done();
  t.mock.timers.tick(60000);
  assert.equal(over, 2);
  g.failed('interrupted');
  assert.equal(lost.length, 1);
  assert.equal(standsStill(1, 0), false);
  assert.equal(standsStill(1, 2000), false);
  assert.equal(standsStill(1, 3000), true);
  assert.equal(standsStill(1.1, 3100), false);
});

// --- his hands and eyes ------------------------------------------------------------------------------------------------
test('a worker that dies is started again, and nobody waits for its answer', async (t) => {
  const { Uia } = require('../src/main/uia');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const u = Object.create(Uia.prototype), worker = {};
  let started = 0, answer = 1;
  Object.assign(u, { worker, ready: true, pending: new Map([[1, { worker, answer: (r) => (answer = r) }]]), spawn: () => started++ });
  u.fell(worker);
  assert.equal(answer, null);
  t.mock.timers.tick(100);
  assert.equal(started, 1);
  for (let i = 0; i < 3; i++) u.fell(worker);
  t.mock.timers.tick(1000);
  assert.equal(started, 3, 'one that falls again and again gets half a minute');
  t.mock.timers.tick(30000);
  assert.equal(started, 4);
  u.fell(worker);
  u.worker = null;
  t.mock.timers.tick(40000);
  assert.equal(started, 4, 'not after he has been closed');
});

test('what goes to a window that runs as administrator is not lost in silence', async () => {
  const { Input } = require('../src/main/input');
  const input = new Input(), { raw } = input, was = { ...raw }, sent = [];
  Object.assign(raw, { outOfReach: () => true, titleOf: () => 'Registry Editor', foreground: () => 7, vkFor: () => 1, windowAt: () => 7, typeChunk: (s) => sent.push(s), keyEvent: () => sent.push('key'), cursor: () => ({ x: 5, y: 5 }), moveTo() {}, button: () => sent.push('click') });
  try {
    for (const go of [() => input.type('hello'), () => input.combo(['ctrl', 's']), () => input.click(5, 5)]) await assert.rejects(go, /“Registry Editor” runs as administrator/);
    assert.deepEqual(sent, []);
    assert.equal(input.blocked(7), 'Registry Editor');
    raw.outOfReach = () => false;
    await input.type('hello');
    assert.deepEqual(sent, ['hello']);
  } finally {
    for (const k of Object.keys(raw)) if (!(k in was)) delete raw[k];
    Object.assign(raw, was);
  }
});

test('a live picture that stands still is opened again', async () => {
  const { Screen } = require('../src/main/screen');
  const s = Object.create(Screen.prototype);
  let moved = false;
  Object.assign(s, { live: 'x', ensure: async () => {}, call: async () => moved });
  await s.settle({ expectChange: true });
  assert.equal(s.live, 'x', 'once may be');
  moved = true;
  await s.settle({ expectChange: true });
  moved = false;
  await s.settle({ expectChange: true });
  assert.equal(s.live, 'x');
  await s.settle({ expectChange: false });
  await s.settle({ expectChange: true });
  assert.equal(s.live, null);
});
