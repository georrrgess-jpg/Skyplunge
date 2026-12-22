'use strict';
// Runs the real agent and session against a scripted model and a pretend
// computer, to pin down what happens when people interrupt, refuse and chat.
const test = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const { Agent } = require('../src/main/agent');
const { Session } = require('../src/main/session');
const { Input } = require('../src/main/input');
const backend = require(process.platform === 'win32' ? '../src/main/input/win32' : '../src/main/input/linux');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function rig(t, { approval = 'risky', budget = 1 } = {}) {
  const values = { approval, budget, instructions: '', mouse: 'fast' };
  const log = [], requests = [], script = [];
  const input = Object.assign(new EventEmitter(), {
    idle: 1e6, title: 'App', combo: async (k) => log.push(`key ${k.join('+')}`),
    click: async (x, y) => log.push(`click ${x}`), type: async (s) => log.push(`type ${s}`),
    glide: async () => {}, scroll: async () => log.push('scroll'), releaseAll() {}, startWatching() {}, stopWatching() {},
    windows: [], listWindows: () => input.windows, focusWindow: (id) => log.push(`focus ${id}`), windowInfo: () => ({ y: 0, scale: 1 }), closeWindow: (id) => log.push(`close ${id}`), foregroundTitle: () => input.title, userIdleFor: () => input.idle,
  });
  const socket = {
    generation: 1, ready: async () => {},
    create(body, { onDelta, signal }) {
      requests.push(body);
      const reply = script.shift() ?? { text: 'done ok\n' };
      return new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { code: 'aborted' })));
        onDelta('tool', reply.text);
        setTimeout(() => resolve({ id: `r${requests.length}`, usage: { input_tokens: reply.tokens || 10, output_tokens: 1 }, output: [{ type: 'custom_tool_call', call_id: `c${requests.length}` }] }), reply.ms || 5);
      });
    },
  };
  const screen = { grab: async () => ({ w: 1000, h: 500, screens: 1, index: 1, dataUrl: 'data:' }), settle: ({ max }) => sleep(max > 5000 ? max : 5), toPhysical: (_s, x, y) => ({ x, y }), followCursor() {}, ensure: async () => {}, release() {}, crop: async () => 'data:' };
  const settings = { get: (k) => values[k], pace: () => ({ effort: 'none', tier: 'fast' }), key: () => 'k' };
  const uia = { name: '', nameAt: async () => uia.name, focusedName: async () => uia.name, focusedIsPassword: async () => false, editable: true, focusedIsEditable: async () => uia.editable, strip: [], tabs: async () => uia.strip };
  const voice = { on: false, echo: '', talking: () => voice.on, isEcho: (s) => s === voice.echo, stop() {}, rest() {}, warm() {} };
  const apps = { list: [], find: (n) => (/^(chrome|spotify)$/i.test(n) ? { name: n } : null), launch: async (a) => log.push(`launch ${a.name}`) };
  const composer = { on: false, focused: () => composer.on, close: () => (composer.on = false) };
  const agent = new Agent({ socket, input, screen, uia, settings, composer, apps, openUrl: async (u) => log.push(`url ${u}`), saveScreenshot: async () => (log.push('shot'), 'x') });
  const talk = new Session({ agent, socket, screen, input, settings, uia, voice, apps, saveScreenshot: agent.saveScreenshot });
  Object.assign(talk.stt, { start: async () => {}, commit() {}, discard() {} });
  const questions = [], captions = [];
  talk.on('approval', (a) => a && questions.push(a));
  talk.on('caption', (c) => c.kind !== 'clear' && captions.push(c.text));
  const idle = async () => {
    for (let i = 0; i < 400 && agent.running; i++) await sleep(5);
    assert.ok(!agent.running, 'the job should have finished');
  };
  const say = (text) => {
    talk.speechStart();
    talk.speechEnd(true);
    talk.onFinal(text);
  };
  const lastText = () => JSON.stringify(requests.at(-1).input);
  t.after(() => talk.end());
  return { agent, talk, input, voice, uia, composer, script, requests, log, questions, captions, idle, say, lastText };
}

test('an approval covers one step only', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.script.push({ text: 'confirm Post it?\nkey f5\n' }, { text: 'click 5 5 Delete account\n' }, { text: 'done ok\n' });
  r.talk.submit('post it');
  await sleep(30);
  assert.equal(r.questions.length, 1);
  r.agent.answer(true);
  await sleep(60);
  assert.equal(r.questions.length, 2, 'the second risky step asks again');
  assert.ok(!r.log.includes('click 5'));
  r.agent.answer(false);
  await r.idle();
  assert.ok(!r.log.includes('click 5'));
});

test('Enter on a focused Send button asks first', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.uia.name = 'Send ‪(Ctrl-Enter)‬';
  r.script.push({ text: 'key tab enter\n' });
  r.talk.submit('go');
  await sleep(30);
  assert.deepEqual(r.log, ['key tab']);
  assert.equal(r.questions.length, 1);
  r.agent.answer(true);
  await r.idle();
  assert.deepEqual(r.log, ['key tab', 'key enter']);
});

test('a yes spoken before the question appeared does not approve it', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.script.push({ text: 'confirm Send it?\nclick 5 5 Send\n' });
  r.talk.submit('send it');
  r.talk.speechStart(); // the user is already talking to someone
  r.talk.speechEnd(true);
  await sleep(30);
  assert.equal(r.questions.length, 1);
  r.talk.onFinal('Yeah, sure.');
  await sleep(20);
  assert.ok(r.agent.approval, 'still waiting');
  r.agent.answer(true, '', r.questions[0].id - 1);
  assert.ok(r.agent.approval, 'an answer to an older question is dropped');
  r.say('Yes, do it.');
  await r.idle();
  assert.ok(r.log.includes('click 5'));
});

test('saying yes with the mouse does not cancel the approved step', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.script.push({ text: 'confirm Send it?\nclick 5 5 Send\ndone Sent.\n' });
  r.talk.submit('send it');
  await sleep(30);
  r.input.idle = 0; // they just moved the mouse to the button
  r.agent.answer(true);
  await sleep(100);
  r.input.idle = 1e6;
  await r.idle();
  assert.ok(r.log.includes('click 5'));
  assert.equal(r.requests.length, 1);
});

test('refusing to go over budget ends the request', async (t) => {
  const r = rig(t, { budget: 0.1 });
  await r.talk.start();
  r.agent.spent = 0.2;
  r.talk.submit('something');
  await sleep(20);
  r.agent.answer(false);
  await sleep(40);
  assert.equal(r.questions.length, 1);
  await r.idle();
  assert.equal(r.requests.length, 0);
});

test('background talk does not end a running task', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.script.push({ text: 'click 1 1 a\n', ms: 60 }, { text: 'ignore\n' }, { text: 'click 2 2 b\ndone Finished.\n' });
  r.talk.submit('do the thing');
  await sleep(25);
  r.say('Yeah, see you at six.');
  await r.idle();
  assert.ok(r.log.includes('click 2'), r.log.join());
  assert.equal(r.captions.at(-1), 'Finished.');
});

test('stopping is immediate, and waking again does not revive the task', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.script.push({ text: 'wait 9000\nclick 9 9 late\n' });
  r.talk.submit('slow thing');
  await sleep(30);
  r.talk.end();
  await r.talk.start();
  await sleep(120);
  assert.ok(!r.agent.running, 'the wait was cut short');
  assert.equal(r.requests.length, 1);
  assert.deepEqual(r.log, []);
});

test('a request spoken in bursts keeps every part', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.script.push({ text: 'done hi\n' });
  r.talk.submit('hello');
  await r.idle();
  r.script.push({ text: '', ms: 5000 }, { text: '', ms: 5000 });
  r.say('Write to Dana');
  await sleep(30);
  r.say('about the invoice');
  await sleep(450);
  r.say('and keep it short');
  await r.idle();
  for (const part of ['Write to Dana', 'about the invoice', 'and keep it short']) assert.ok(r.lastText().includes(part), part);
});

test('Bob never types into his own text box', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.composer.on = true;
  r.input.type = async (s) => r.log.push(`type ${s} ${r.composer.on}`);
  r.script.push({ text: 'type hello\ndone ok\n' });
  r.talk.submit('type hello');
  await r.idle();
  assert.deepEqual(r.log, ['type hello false']);
});

test('double Escape works while Bob is typing, but his own Escape does not count', () => {
  const real = { ...backend };
  let down = false, panics = 0;
  Object.assign(backend, { escapeDown: () => down, anyKeyDown: () => false, cursor: () => ({ x: 0, y: 0 }), keyEvent() {} });
  try {
    const input = new Input();
    input.on('panic', () => panics++);
    const tap = (before) => {
      before();
      down = true;
      input.poll();
      down = false;
      input.poll();
    };
    tap(() => input.press('esc', true));
    tap(() => input.press('esc', true));
    assert.equal(panics, 0);
    input.ownEscAt = 0;
    tap(() => input.mark()); // mark() is what every typed character does
    tap(() => input.mark());
    assert.equal(panics, 1);
  } finally {
    Object.assign(backend, real);
  }
});

test('a chain of shortcuts runs in order without the model', async (t) => {
  const r = rig(t);
  await r.talk.start();
  await r.talk.submit('Take a screenshot and paste it into the chat');
  assert.deepEqual(r.log, ['shot', 'key ctrl+v']);
  assert.equal(r.requests.length, 0);
  assert.deepEqual(r.captions, ['Taking a screenshot and pasting it.', 'Took a screenshot and pasted it']);
});

test('with no text box selected, the model only has to find it', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.uia.editable = false;
  await r.talk.submit('Take a screenshot and paste it into the chat');
  await r.idle();
  assert.deepEqual(r.log, ['shot']);
  assert.match(r.lastText(), /on the clipboard/);
  assert.match(r.lastText(), /Do not repeat it/);
});

test('starts mid-sentence and never does the same step twice', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.talk.speechStart();
  r.talk.onPartial('Open Chrome');
  await sleep(5);
  assert.deepEqual(r.log, []);
  r.talk.onPartial('Open Chrome and');
  await sleep(5);
  assert.deepEqual(r.log, ['launch chrome'], 'before the sentence is over');
  assert.equal(r.captions[0], 'Opening chrome.');
  r.talk.onPartial('Open Chrome and open Spotify');
  r.talk.speechEnd(true);
  r.talk.onFinal('Open Chrome and open Spotify.');
  await sleep(30);
  assert.deepEqual(r.log, ['launch chrome', 'launch spotify']);
  assert.equal(r.requests.length, 0);
});

test('the model hears what was already started', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.talk.speechStart();
  r.talk.onPartial('Open Chrome and find');
  r.talk.speechEnd(true);
  r.talk.onFinal('Open Chrome and find me a flight.');
  await sleep(20);
  await r.idle();
  assert.deepEqual(r.log, ['launch chrome']);
  assert.match(r.lastText(), /already done the first part.*Opened chrome/);
  assert.match(r.lastText(), /find me a flight/);
});

test('half a sentence waits for its other half', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.say('Open the.');
  await sleep(40);
  assert.equal(r.requests.length, 0);
  r.say('Quarterly report.');
  await sleep(20);
  await r.idle();
  assert.equal(r.requests.length, 1);
  assert.match(r.lastText(), /Open the Quarterly report\./);
});

test('Bob ignores his own voice, even when it sounds like a yes', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.script.push({ text: 'confirm Send it?\nclick 5 5 Send\n' });
  r.talk.submit('message Dana');
  await sleep(30);
  r.voice.on = true;
  r.voice.echo = 'Send it.';
  r.say('Send it.');
  await sleep(20);
  assert.ok(r.agent.approval, 'still waiting for a person');
  r.voice.on = false;
  r.say('Yes.');
  await r.idle();
  assert.ok(r.log.includes('click 5'));
});

test('tab commands reach the browser, and closing a named tab picks the right one', async (t) => {
  const r = rig(t);
  r.input.windows = [{ id: 7, title: 'Notes', front: true, exe: 'notepad' }, { id: 8, title: 'YouTube - Google Chrome', exe: 'chrome' }];
  await r.talk.start();
  await r.talk.submit('close the chrome tab');
  assert.deepEqual(r.log, ['focus 8', 'key ctrl+w']);
  r.log.length = 0;
  r.input.windows = [{ id: 8, title: 'YouTube - Google Chrome', exe: 'chrome', front: true }];
  r.uia.strip = [{ name: 'YouTube', x: 100, y: 10 }, { name: 'Gmail', x: 300, y: 10 }];
  await r.talk.submit('close the gmail tab');
  assert.deepEqual(r.log, ['click 300']);
  await r.talk.submit('close the reddit tab');
  await r.idle();
  assert.match(r.lastText(), /no tab matches/);
});

test('stop cancels shortcuts that have not run yet', async (t) => {
  const r = rig(t);
  await r.talk.start();
  const slow = r.talk.apps.launch;
  r.talk.apps.launch = async (a) => (await sleep(30), slow(a));
  const job = r.talk.submit('open Chrome and Spotify');
  await sleep(10);
  r.talk.stopEverything();
  await job;
  await sleep(60);
  assert.deepEqual(r.log, ['launch chrome']);
  assert.equal(r.requests.length, 0);
});
