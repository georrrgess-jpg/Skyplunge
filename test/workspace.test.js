'use strict';
// Cleanup runs only against the fake desktop in the rig and the in-process mock of UI Automation.
const { rig } = require('./rig');
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseCleanup } = require('../src/main/workspace/phrases');
const workspace = require('../src/main/parts/workspace');

async function setup(t, approval = 'never', parts = {}) {
  const b = rig(t, { approval }), { agent, talk, input, uia } = b;
  const original = { id: 1, exe: 'winword', title: 'Notes - Word', front: true };
  input.windows = [original];
  input.programOf = (id) => ({ pid: input.windows.find((w) => w.id === id)?.pid || id + 100 });
  input.popupsOver = () => [];
  b.create = (id = 2) => {
    input.windows.forEach((w) => { w.front = false; });
    const w = { id, exe: 'calculator', title: 'Calculator', front: true };
    input.windows.push(w);
    return w;
  };
  b.apps.find = (name) => /^calculator$/i.test(name) ? { name: 'Calculator' } : null;
  b.apps.launch = async () => b.create();
  const settings = agent.settings;
  b.parts = parts;
  b.space = workspace({ agent, input, uia, talk, settings, parts });
  await talk.start({ voice: false });
  return b;
}

test('cleanup can be a complete request, a final step, or the last clause in a task', () => {
  for (const phrase of ['clean up after yourself', 'Bob, after you’re done, clean up after yourself.', 'please clear your workspace', 'Clean up after yourself once you finish', 'close all the tabs and windows you opened']) {
    assert.deepEqual(parseCleanup(phrase), { text: '' }, phrase);
  }
  for (const end of [', then clean up after yourself', ' and after you’re done, clear your workspace', '. Clear your workspace.', ' when you are finished clean up after yourself']) {
    assert.deepEqual(parseCleanup('Compare the prices' + end), { text: 'Compare the prices' });
  }
  for (const phrase of ['How do you clean up after yourself?', 'Clear my workspace', 'Clear your workspace history', 'Don’t clean up after yourself', 'Translate "clean up after yourself"', 'Type this and clear your workspace', 'delete my work workspace', 'Save this as my work workspace']) {
    assert.equal(parseCleanup(phrase), null, phrase);
  }
});

test('immediate and compound requests close only the new app and restore prior focus without a model call', async (t) => {
  const b = await setup(t);
  await b.talk.submit('open calculator');
  await b.talk.submit('clean up after yourself');
  assert.deepEqual(b.log, ['close 2', 'focus 1']);
  assert.match(b.captions.at(-1), /closed 1 window/i);
  await b.talk.submit('Open calculator and then clear your workspace.');
  assert.deepEqual(b.log, ['close 2', 'focus 1', 'close 2', 'focus 1']);
  assert.equal(b.requests.length, 0);
});

test('a changed title, process, popup, touched window, or undo edit means leave it', async (t) => {
  const b = await setup(t);
  for (const change of [
    (w) => { w.title = '*Calculator'; }, (w) => { w.pid = 301; },
    () => { b.input.popupsOver = () => [77]; }, () => b.input.emit('user', { pressed: true }),
    () => b.agent.emit('filled', { win: 2 }),
    () => { b.parts.undo = { inside: { journal: { jobs: [{ at: Date.now(), steps: [{ op: 'typed', win: '2' }] }] } } }; },
  ]) {
    b.input.windows = b.input.windows.slice(0, 1);
    b.input.popupsOver = () => [];
    await b.agent.open('calculator');
    change(b.input.windows[1]);
    const { answer } = await b.space.request('');
    assert.match(answer, /left|couldn’t/i);
    assert.deepEqual(b.log, []);
  }
});

test('cleanup only closes the selected windows and never tries the omitted ones on a later cleanup', async (t) => {
  let asked = 0;
  const b = await setup(t, 'never', { review: { async files(rows, signal, kind) {
    assert.equal(kind, 'cleanup');
    assert.equal(rows.length, 11);
    assert.ok(rows.every((r) => r.title === 'Calculator' && r.detail.startsWith('Close window')));
    assert.equal(signal.aborted, false);
    assert.deepEqual(b.log, []);
    asked++;
    return new Set([0, 3]);
  } } });
  for (let i = 2; i <= 12; i++) b.space.remember(b.create(i), { target: 'Calculator' });
  await b.space.request('');
  await b.space.request('');
  assert.deepEqual(b.log, ['close 5', 'close 2']);
  assert.equal(asked, 1);
});

test('refusing leaves every item alone and approval is followed by a fresh identity check', async (t) => {
  const b = await setup(t, 'risky');
  await b.agent.open('calculator');
  let asked = 0;
  b.agent.askApproval = async () => ({ yes: !!asked++ });
  await b.space.request('');
  assert.equal(asked, 1);
  b.agent.askApproval = async () => {
    b.input.windows[1].title = 'Different window';
    return { yes: true };
  };
  const result = await b.space.request('');
  assert.match(result.answer, /changed/);
  assert.deepEqual(b.log, []);
});

test('a user window appearing alongside a launch does not become Bob’s', async (t) => {
  const b = await setup(t);
  b.apps.launch = async () => { b.create(2); b.create(3); };
  await b.agent.open('calculator');
  assert.match((await b.space.request('')).answer, /couldn’t verify/);
  assert.deepEqual(b.log, []);
});

test('a save question ends cleanup without an answer or a retry', async (t) => {
  const b = await setup(t);
  b.space.remember(b.create(2), { target: 'calculator' });
  b.space.remember(b.create(3), { target: 'calculator' });
  b.input.closeWindow = (id) => {
    b.log.push('close ' + id);
    b.input.popupsOver = () => [44];
  };
  assert.match((await b.space.request('')).answer, /asking a question/);
  await b.space.request('');
  assert.deepEqual(b.log, ['close 3']);
});

test('Explorer and Notepad never get a whole-window close, even with only one visible tab', async (t) => {
  const b = await setup(t);
  const w = Object.assign(b.create(), { exe: 'notepad', title: 'Untitled - Notepad' });
  b.uia.strip = [{ runtime: '7.2', selected: true, name: 'Untitled' }];
  b.uia.closeTab = async () => false;
  b.space.remember(w, { target: 'Notepad' });
  assert.match((await b.space.request('')).answer, /stayed open/);
  assert.deepEqual(b.log, []);
});

test('only a window still where Bob put it moves back, leaving file edits untouched', async (t) => {
  const was = { id: 1, exe: 'winword', name: 'Word', state: 'normal', x: 10, y: 10, w: 300, h: 500 };
  const after = { ...was, x: 500 };
  let at = after;
  const mover = { where: () => at, set: async (id, goal) => { at = goal; } };
  const inside = { done() {}, back: { run: () => assert.fail('cleanup must not undo the job') } };
  const b = await setup(t, 'never', { undo: { inside }, desk: { mover } });
  const step = { op: 'windows', was: [was], after: [after] };
  inside.done({ op: 'move', from: 'before', to: 'after' });
  inside.done(step);
  assert.match((await b.space.request('')).answer, /Put 1 window back/);
  assert.equal(at, was);
  inside.done(step);
  at = { ...after, x: 900 };
  assert.match((await b.space.request('')).answer, /moved or changed/);
  assert.equal(at.x, 900);
});

test('a standalone instruction during a job waits through a question and cleans up only on completion', async (t) => {
  const b = await setup(t);
  b.agent.emit('begin', { text: 'task' });
  b.agent.running = true;
  await b.agent.open('calculator');
  await b.talk.submit('After you’re done, clean up after yourself');
  assert.match(b.captions.at(-1), /when I’m done/);
  b.agent.running = false;
  b.agent.ended = { op: 'ask' };
  b.agent.emit('finished');
  assert.deepEqual(b.log, []);
  b.talk.jobs.current = { reply: true };
  b.agent.emit('begin', { text: 'answer' });
  b.talk.jobs.current = null;
  b.agent.ended = { op: 'done' };
  b.agent.emit('finished');
  await b.space.settled();
  assert.deepEqual(b.log, ['close 2', 'focus 1']);
});

test('a canceled or failed job cannot arm cleanup for the next job', async (t) => {
  const b = await setup(t);
  for (const what of ['drop', 'clear', 'failed']) {
    const job = { id: 'next', state: 'waiting' };
    b.talk.jobs.queue.push(job);
    const w = b.create(2 + b.input.windows.length);
    b.space.remember(w, { target: 'calculator', job });
    await b.space.request('');
    if (what === 'drop') b.talk.jobs.drop(job.id);
    else if (what === 'clear') b.talk.jobs.clear();
    else b.talk.jobs.queue = [];
    b.talk.jobs.settled(job, what === 'failed' ? 'failed' : 'done');
    b.talk.jobs.settled({ id: 'next' }, 'done');
    await b.space.settled();
    assert.deepEqual(b.log, []);
  }
});

test('a crew hand can disown a window, and a job passed to the foreground waits for that job', async (t) => {
  const b = await setup(t);
  const job = { id: 'side' }, next = { id: 'hands' };
  b.talk.jobs.asides.push(job);
  await b.space.request('');
  const touched = b.space.remember(b.create(2), { target: 'calculator', job });
  touched();
  b.space.remember(b.create(3), { target: 'calculator', job });
  b.space.transfer(job, next);
  b.talk.jobs.asides = [];
  b.talk.jobs.settled(job, 'done');
  assert.deepEqual(b.log, []);
  b.talk.jobs.settled(next, 'done');
  await b.space.settled();
  assert.deepEqual(b.log, ['close 3']);
});

async function browser(t) {
  const b = await setup(t);
  const w = { id: 22, title: 'My Inbox - Google Chrome', exe: 'chrome', front: true };
  b.input.windows = [w];
  const strip = [{ name: 'My Inbox', selected: true, runtime: '1' }];
  b.uia.tabs = async () => structuredClone(strip);
  b.uia.address = async () => ({ address: 'example.com/docs' });
  b.uia.closeTab = async (id, info, tab) => {
    b.log.push('tab ' + tab.runtime);
    strip.pop();
    strip[0].selected = true;
    w.title = 'My Inbox - Google Chrome';
    return true;
  };
  b.agent.browsers.launch = async () => {
    strip[0].selected = false;
    strip.push({ name: 'Docs', runtime: '2', selected: true });
    w.title = 'Docs - Google Chrome';
    return { exe: 'chrome' };
  };
  await b.agent.open('https://example.com/docs');
  await new Promise((r) => setImmediate(r));
  return Object.assign(b, { strip });
}

test('close the exact new tab without sending a key or touching preexisting tabs', async (t) => {
  const b = await browser(t);
  const result = await b.space.request('');
  assert.match(result.answer, /Closed 1 tab/);
  assert.deepEqual(b.log, ['tab 2']);
  assert.equal(b.strip[0].name, 'My Inbox');
});

function typeBeside(b, foreground) {
  const { Input } = require('../src/main/input');
  const observed = [];
  b.input.raw = { foreground };
  b.input.foreground = () => 1; // the virtual foreground Bob sees
  b.input.share = { beside: () => (observed.push('filtered'), true) };
  b.input.once('physical', (id) => observed.push(id));
  Input.prototype.noteUser.call(b.input, { x: 1400, y: 110 }, true);
  return observed;
}

test('a form edited on another monitor keeps its tab even when title, address and identity never changed', async (t) => {
  const b = await browser(t);
  assert.deepEqual(typeBeside(b, () => 22), [22, 'filtered']);
  assert.match((await b.space.request('')).answer, /might have unsaved work/);
  assert.deepEqual(b.log, []);
});

test('an uncertain physical foreground protects every candidate', async (t) => {
  const b = await browser(t);
  assert.deepEqual(typeBeside(b, () => { throw new Error('foreground unavailable'); }), [0, 'filtered']);
  assert.match((await b.space.request('')).answer, /left/);
  assert.deepEqual(b.log, []);
});

test('typing on the other monitor interrupts a close already sent to the UIA worker', async (t) => {
  const b = await browser(t);
  const before = b.input.listenerCount('physical');
  let canceled;
  b.uia.closeTab = async (id, info, tab, signal) => {
    typeBeside(b, () => id);
    canceled = signal.aborted;
    return false;
  };
  assert.match((await b.space.request('')).answer, /interrupted/);
  assert.equal(canceled, true);
  assert.equal(b.input.listenerCount('physical'), before);
  assert.deepEqual(b.log, []);
});

test('a crew window touched before registration stays open and an untouched one still closes', async (t) => {
  const b = await setup(t);
  const job = { id: 'side', kind: 'pc', state: 'background' };
  b.talk.jobs.asides.push(job);
  const window = b.create(2);
  typeBeside(b, () => 2);
  b.space.remember(window, { target: 'calculator', job });
  b.space.remember(b.create(3), { target: 'calculator', job });
  await b.space.request('');
  b.talk.jobs.asides = [];
  b.talk.jobs.settled(job, 'done');
  await b.space.settled();
  assert.deepEqual(b.log, ['close 3']);
});

for (const what of ['same title replacement', 'address changed', 'user added a tab', 'private', 'user pressed a key']) {
  test('leave the tab when ' + what, async (t) => {
    const b = await browser(t);
    if (what === 'same title replacement') b.strip[1].runtime = '3';
    if (what === 'address changed') b.uia.address = async () => ({ address: 'example.com/form' });
    if (what === 'user added a tab') b.strip.push({ name: 'Third', runtime: '3' });
    if (what === 'private') b.uia.address = async () => ({ address: 'example.com/docs', hidden: true });
    if (what === 'user pressed a key') b.input.emit('user', { pressed: true });
    assert.match((await b.space.request('')).answer, /left/);
    assert.deepEqual(b.log, []);
  });
}

test('UIA reads optional tab IDs and invokes only the identified tab’s own Close button', () => {
  const { pretend } = require('./pretend-uia');
  const tab = { type: 50019, x: 120, y: 20, w: 120, h: 32, name: 'Docs', runtime: [42, -9, 3], selected: true };
  const close = { type: 50000, x: 155, y: 20, w: 18, h: 18, name: 'Close', in: tab };
  pretend.things = [tab, close, { ...close, in: null }];
  const msg = { kind: 'tabs', hwnd: 1, bottom: 64 };
  assert.deepEqual(pretend.ask(msg), [{ name: 'Docs', x: 120, y: 20 }]);
  const [got] = pretend.ask({ ...msg, identity: true });
  assert.equal(got.runtime, '42.-9.3');
  const ask = { ...msg, ...got, kind: 'closeTab', stop: new Int32Array(new SharedArrayBuffer(4)) };
  assert.equal(pretend.ask({ ...ask, runtime: '5' }), false);
  for (const extra of [{ ...tab, selected: false }, { ...tab, runtime: [99] }, { ...close }]) {
    pretend.things.push(extra);
    assert.equal(pretend.ask(ask), false, 'ambiguous tab, selection or Close button');
    pretend.things.pop();
  }
  for (const key of ['away', 'off']) {
    tab[key] = true;
    assert.equal(pretend.ask(ask), false, 'hidden or disabled tab');
    delete tab[key];
  }
  assert.equal(pretend.ask(ask), true);
  Atomics.store(ask.stop, 0, 1);
  assert.equal(pretend.ask(ask), false);
  assert.deepEqual(pretend.did, ['invoke Close']);
  assert.equal(pretend.arrays, 0);
});
